import { useCallback, useEffect, useMemo, useRef } from 'react'
import { CircleMarker, MapContainer, Popup, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet'
import L, { type LatLngBounds, type Point } from 'leaflet'
import { EUROPE_BOUNDS, EUROPE_CENTER, EUROPE_MAX_ZOOM, EUROPE_MIN_ZOOM } from '../config/map'
import { formatHours, formatTemp } from '../lib/format'
import { computeMetricBounds, toHeatIntensity } from '../lib/scoring'
import type { LatLon, MapViewport, WeatherLocation } from '../types/weather'
import { useWeatherAppStore } from '../store/weatherAppStore'

type WeatherMapProps = {
  cityLocations: WeatherLocation[]
  heatLocations: WeatherLocation[]
  onMapClick: (point: LatLon) => void
}

type HeatSource = {
  lat: number
  lon: number
  intensity: number
}

const HEAT_GRADIENT_STOPS: Array<[number, [number, number, number]]> = [
  [0, [26, 66, 184]],
  [0.22, [39, 126, 230]],
  [0.45, [56, 201, 210]],
  [0.62, [112, 206, 135]],
  [0.78, [223, 203, 78]],
  [0.92, [239, 131, 47]],
  [1, [233, 71, 42]],
]

const HEAT_DRAW_DEBOUNCE_MS = 220
const HEAT_INTERACTION_OPACITY = 0.22
const HEAT_IDLE_OPACITY = 0.9
const HEAT_PANE = 'heatmapPane'
const DEG_TO_RAD = Math.PI / 180

const clamp = (value: number, minValue: number, maxValue: number): number => {
  return Math.min(maxValue, Math.max(minValue, value))
}

const toDistanceSquared = (latA: number, lonA: number, latB: number, lonB: number): number => {
  const latDelta = latA - latB
  const lonDelta = (lonA - lonB) * Math.cos((((latA + latB) / 2) * Math.PI) / 180)
  return latDelta * latDelta + lonDelta * lonDelta
}

const toGradientColor = (value: number): [number, number, number] => {
  const normalized = clamp(value, 0, 1)

  for (let index = 0; index < HEAT_GRADIENT_STOPS.length - 1; index += 1) {
    const [startAt, startColor] = HEAT_GRADIENT_STOPS[index] as [number, [number, number, number]]
    const [endAt, endColor] = HEAT_GRADIENT_STOPS[index + 1] as [number, [number, number, number]]
    if (normalized < startAt || normalized > endAt) {
      continue
    }

    const ratio = clamp((normalized - startAt) / (endAt - startAt || 1), 0, 1)
    const red = Math.round(startColor[0] + (endColor[0] - startColor[0]) * ratio)
    const green = Math.round(startColor[1] + (endColor[1] - startColor[1]) * ratio)
    const blue = Math.round(startColor[2] + (endColor[2] - startColor[2]) * ratio)

    return [red, green, blue]
  }

  return HEAT_GRADIENT_STOPS[HEAT_GRADIENT_STOPS.length - 1]?.[1] ?? [233, 71, 42]
}

const sampleHeatIntensity = (
  lat: number,
  lon: number,
  cosLat: number,
  sources: HeatSource[],
  denominator: number,
  cutoffDistanceSquared: number,
): number => {
  let weightedIntensity = 0
  let totalWeight = 0
  let nearestDistanceSquared = Number.POSITIVE_INFINITY
  let nearestIntensity = 0

  for (let index = 0; index < sources.length; index += 1) {
    const source = sources[index]
    if (!source) {
      continue
    }

    const latDelta = lat - source.lat
    const lonDelta = (lon - source.lon) * cosLat
    const distanceSquared = latDelta * latDelta + lonDelta * lonDelta
    if (distanceSquared < nearestDistanceSquared) {
      nearestDistanceSquared = distanceSquared
      nearestIntensity = source.intensity
    }

    if (distanceSquared > cutoffDistanceSquared) {
      continue
    }

    const weight = Math.exp(-distanceSquared / denominator)

    weightedIntensity += source.intensity * weight
    totalWeight += weight
  }

  if (totalWeight === 0) {
    return nearestIntensity * 0.9
  }

  return clamp(weightedIntensity / totalWeight, 0, 1)
}

const estimateSourceSpacing = (sources: HeatSource[], bounds: LatLngBounds): number => {
  const padded = bounds.pad(0.12)
  const inView = sources.filter((source) =>
    padded.contains([source.lat, source.lon]),
  )

  const candidates = (inView.length > 1 ? inView : sources).slice(0, 240)
  if (candidates.length < 2) {
    return 1.7
  }

  let totalNearestDistance = 0
  let count = 0

  for (let i = 0; i < candidates.length; i += 1) {
    const source = candidates[i]
    let nearestDistanceSquared = Number.POSITIVE_INFINITY

    for (let j = 0; j < candidates.length; j += 1) {
      if (i === j) {
        continue
      }

      const other = candidates[j]
      const distanceSquared = toDistanceSquared(source.lat, source.lon, other.lat, other.lon)
      if (distanceSquared < nearestDistanceSquared) {
        nearestDistanceSquared = distanceSquared
      }
    }

    if (Number.isFinite(nearestDistanceSquared)) {
      totalNearestDistance += Math.sqrt(nearestDistanceSquared)
      count += 1
    }
  }

  if (count === 0) {
    return 1.7
  }

  return clamp(totalNearestDistance / count, 0.45, 4.2)
}

const filterSourcesForViewport = (
  sources: HeatSource[],
  bounds: LatLngBounds,
  sourceSpacing: number,
): HeatSource[] => {
  if (sources.length <= 3) {
    return sources
  }

  const padding = clamp(0.22 + sourceSpacing * 0.18, 0.22, 0.9)
  const expandedBounds = bounds.pad(padding)
  const filtered = sources.filter((source) => expandedBounds.contains([source.lat, source.lon]))

  return filtered.length > 0 ? filtered : sources
}

const clusterSourcesForPerformance = (
  sources: HeatSource[],
  bounds: LatLngBounds,
  sourceSpacing: number,
  zoom: number,
): HeatSource[] => {
  if (sources.length < 220) {
    return sources
  }

  const zoomBlend = clamp((zoom - EUROPE_MIN_ZOOM) / (EUROPE_MAX_ZOOM - EUROPE_MIN_ZOOM), 0, 1)
  const clusteringStrength = 1 - zoomBlend
  if (clusteringStrength < 0.35) {
    return sources
  }

  const bucketSizeDegrees = clamp(
    sourceSpacing * (1.15 + clusteringStrength * 2.7),
    sourceSpacing * 1.25,
    sourceSpacing * 5.4,
  )

  const south = bounds.getSouth()
  const west = bounds.getWest()

  const buckets = new Map<
    string,
    { latSum: number; lonSum: number; intensitySum: number; count: number }
  >()

  for (let index = 0; index < sources.length; index += 1) {
    const source = sources[index]
    if (!source) {
      continue
    }

    const row = Math.floor((source.lat - south) / bucketSizeDegrees)
    const col = Math.floor((source.lon - west) / bucketSizeDegrees)
    const key = `${row},${col}`

    const bucket = buckets.get(key)
    if (bucket) {
      bucket.latSum += source.lat
      bucket.lonSum += source.lon
      bucket.intensitySum += source.intensity
      bucket.count += 1
    } else {
      buckets.set(key, {
        latSum: source.lat,
        lonSum: source.lon,
        intensitySum: source.intensity,
        count: 1,
      })
    }
  }

  if (buckets.size === 0 || buckets.size >= sources.length) {
    return sources
  }

  return Array.from(buckets.values()).map((bucket) => ({
    lat: bucket.latSum / bucket.count,
    lon: bucket.lonSum / bucket.count,
    intensity: clamp(bucket.intensitySum / bucket.count, 0, 1),
  }))
}

const applyBoxBlur = (
  source: Float32Array,
  width: number,
  height: number,
  radius: number,
  horizontalPass: Float32Array,
  output: Float32Array,
): Float32Array => {
  if (radius <= 0) {
    return source
  }

  for (let row = 0; row < height; row += 1) {
    for (let col = 0; col < width; col += 1) {
      let sum = 0
      let samples = 0
      for (let dx = -radius; dx <= radius; dx += 1) {
        const x = col + dx
        if (x < 0 || x >= width) {
          continue
        }
        sum += source[row * width + x]
        samples += 1
      }
      horizontalPass[row * width + col] = samples > 0 ? sum / samples : 0
    }
  }

  for (let row = 0; row < height; row += 1) {
    for (let col = 0; col < width; col += 1) {
      let sum = 0
      let samples = 0
      for (let dy = -radius; dy <= radius; dy += 1) {
        const y = row + dy
        if (y < 0 || y >= height) {
          continue
        }
        sum += horizontalPass[y * width + col]
        samples += 1
      }
      output[row * width + col] = samples > 0 ? sum / samples : 0
    }
  }

  return output
}

type HeatRasterBuffers = {
  width: number
  height: number
  intensities: Float32Array
  horizontalPass: Float32Array
  smoothed: Float32Array
  imageData: ImageData
}

const ensureHeatRasterBuffers = (
  width: number,
  height: number,
  previous: HeatRasterBuffers | null,
): HeatRasterBuffers => {
  if (previous && previous.width === width && previous.height === height) {
    return previous
  }

  const length = width * height

  return {
    width,
    height,
    intensities: new Float32Array(length),
    horizontalPass: new Float32Array(length),
    smoothed: new Float32Array(length),
    imageData: new ImageData(width, height),
  }
}

const renderHeatRaster = (
  sources: HeatSource[],
  bounds: LatLngBounds,
  mapSize: Point,
  zoom: number,
  sourceSpacing: number,
  previousBuffers: HeatRasterBuffers | null,
): HeatRasterBuffers => {
  const zoomBlend = clamp((zoom - EUROPE_MIN_ZOOM) / (EUROPE_MAX_ZOOM - EUROPE_MIN_ZOOM), 0, 1)
  const sourcePenalty =
    sources.length > 360 ? 0.74 : sources.length > 240 ? 0.84 : sources.length > 160 ? 0.92 : 1
  const resolutionScale = (0.34 + zoomBlend * 0.38) * sourcePenalty
  const width = Math.round(clamp(Math.floor(mapSize.x * resolutionScale), 300, 940))
  const height = Math.round(clamp(Math.floor(mapSize.y * resolutionScale), 220, 720))
  const sigmaDegrees = clamp(sourceSpacing * (2.08 - zoomBlend * 0.44), 0.65, 4.8)
  const blurRadius = Math.round(clamp(5 - zoomBlend * 2, 2, 5))

  const south = bounds.getSouth()
  const north = bounds.getNorth()
  const west = bounds.getWest()
  const east = bounds.getEast()

  const buffers = ensureHeatRasterBuffers(width, height, previousBuffers)
  const bytes = buffers.imageData.data
  const intensities = buffers.intensities

  const sigmaSquared = sigmaDegrees * sigmaDegrees
  const denominator = 2 * sigmaSquared
  const cutoffDistanceSquared = sigmaSquared * 12
  const latStep = (north - south) / (height - 1 || 1)
  const lonStep = (east - west) / (width - 1 || 1)

  for (let row = 0; row < height; row += 1) {
    const lat = north - row * latStep
    const cosLat = Math.cos(lat * DEG_TO_RAD)
    const rowOffset = row * width
    for (let col = 0; col < width; col += 1) {
      const lon = west + col * lonStep

      const intensity = sampleHeatIntensity(
        lat,
        lon,
        cosLat,
        sources,
        denominator,
        cutoffDistanceSquared,
      )
      intensities[rowOffset + col] = intensity
    }
  }

  const smoothed = applyBoxBlur(
    intensities,
    width,
    height,
    blurRadius,
    buffers.horizontalPass,
    buffers.smoothed,
  )

  for (let index = 0; index < smoothed.length; index += 1) {
    const intensity = clamp(Math.pow(smoothed[index] ?? 0, 0.88), 0, 1)
    const offset = index * 4

    if (intensity <= 0.03) {
      bytes[offset] = 0
      bytes[offset + 1] = 0
      bytes[offset + 2] = 0
      bytes[offset + 3] = 0
      continue
    }

    const [red, green, blue] = toGradientColor(intensity)
    const alphaBase = clamp((intensity - 0.03) / 0.97, 0, 1)
    const alpha = Math.round(30 + alphaBase * 190)

    bytes[offset] = red
    bytes[offset + 1] = green
    bytes[offset + 2] = blue
    bytes[offset + 3] = alpha
  }

  return buffers
}

const getTempColor = (temp: number): string => {
  if (temp < 0) return '#2d6cdf'
  if (temp < 8) return '#32a5f6'
  if (temp < 16) return '#39c16f'
  if (temp < 24) return '#f2ad43'
  return '#eb5f32'
}

const RasterHeatLayer = ({
  active,
  sources,
}: {
  active: boolean
  sources: HeatSource[]
}) => {
  const map = useMap()
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const contextRef = useRef<CanvasRenderingContext2D | null>(null)
  const buffersRef = useRef<HeatRasterBuffers | null>(null)
  const boundsRef = useRef<LatLngBounds | null>(null)
  const frameRef = useRef<number | null>(null)
  const debounceTimerRef = useRef<number | null>(null)

  const removeCanvas = useCallback(() => {
    if (!canvasRef.current) {
      return
    }

    L.DomUtil.remove(canvasRef.current)
    canvasRef.current = null
    contextRef.current = null
  }, [])

  const ensureCanvas = useCallback(() => {
    if (canvasRef.current && contextRef.current) {
      return
    }

    const pane = map.getPane(HEAT_PANE) ?? map.createPane(HEAT_PANE)
    pane.style.zIndex = '350'
    pane.style.pointerEvents = 'none'

    const canvas = L.DomUtil.create('canvas', 'weather-raster-overlay') as HTMLCanvasElement
    canvas.classList.add('leaflet-zoom-animated')
    canvas.style.position = 'absolute'
    canvas.style.top = '0'
    canvas.style.left = '0'
    canvas.style.opacity = String(HEAT_IDLE_OPACITY)
    canvas.style.pointerEvents = 'none'
    pane.appendChild(canvas)

    const context = canvas.getContext('2d', { alpha: true })
    if (!context) {
      L.DomUtil.remove(canvas)
      return
    }

    context.imageSmoothingEnabled = true
    canvasRef.current = canvas
    contextRef.current = context
  }, [map])

  const layoutCanvasToBounds = useCallback((bounds: LatLngBounds) => {
    if (!canvasRef.current) {
      return
    }

    const northWest = map.latLngToLayerPoint(bounds.getNorthWest())
    const southEast = map.latLngToLayerPoint(bounds.getSouthEast())
    const pixelSize = southEast.subtract(northWest)

    L.DomUtil.setPosition(canvasRef.current, northWest)
    canvasRef.current.style.width = `${Math.max(0, pixelSize.x)}px`
    canvasRef.current.style.height = `${Math.max(0, pixelSize.y)}px`
  }, [map])

  const drawOverlay = useCallback(() => {
    if (!active || sources.length === 0) {
      removeCanvas()
      return
    }

    ensureCanvas()
    if (!canvasRef.current || !contextRef.current) {
      return
    }

    const paddedBounds = map.getBounds().pad(0.18)
    boundsRef.current = paddedBounds
    const roughSourceSpacing = estimateSourceSpacing(sources, paddedBounds)
    const filteredSources = filterSourcesForViewport(sources, paddedBounds, roughSourceSpacing)
    const spacingBeforeCluster = estimateSourceSpacing(filteredSources, paddedBounds)
    const clusteredSources = clusterSourcesForPerformance(
      filteredSources,
      paddedBounds,
      spacingBeforeCluster,
      map.getZoom(),
    )
    const renderSources = clusteredSources
    const sourceSpacing = estimateSourceSpacing(renderSources, paddedBounds)
    const buffers = renderHeatRaster(
      renderSources,
      paddedBounds,
      map.getSize(),
      map.getZoom(),
      sourceSpacing,
      buffersRef.current,
    )
    buffersRef.current = buffers

    layoutCanvasToBounds(paddedBounds)

    const canvas = canvasRef.current
    const context = contextRef.current
    if (canvas.width !== buffers.width || canvas.height !== buffers.height) {
      canvas.width = buffers.width
      canvas.height = buffers.height
      context.imageSmoothingEnabled = true
    }

    context.putImageData(buffers.imageData, 0, 0)
    canvas.style.opacity = String(HEAT_IDLE_OPACITY)
  }, [active, ensureCanvas, layoutCanvasToBounds, map, removeCanvas, sources])

  const scheduleDraw = useCallback((immediate = false) => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current)
      debounceTimerRef.current = null
    }

    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current)
      frameRef.current = null
    }

    const runDraw = () => {
      frameRef.current = requestAnimationFrame(() => {
        frameRef.current = null
        drawOverlay()
      })
    }

    if (immediate) {
      runDraw()
      return
    }

    debounceTimerRef.current = window.setTimeout(() => {
      debounceTimerRef.current = null
      runDraw()
    }, HEAT_DRAW_DEBOUNCE_MS)
  }, [drawOverlay])

  useEffect(() => {
    scheduleDraw(true)

    const cancelPendingDraws = () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current)
        debounceTimerRef.current = null
      }

      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current)
        frameRef.current = null
      }

      ensureCanvas()
      if (canvasRef.current) {
        canvasRef.current.style.opacity = String(HEAT_INTERACTION_OPACITY)
      }
    }

    const handleSettled = () => scheduleDraw(false)
    const handleResize = () => scheduleDraw(true)
    const handleZoomAnim = (event: { zoom: number; center: unknown }) => {
      if (!canvasRef.current || !boundsRef.current) {
        return
      }

      const canvas = canvasRef.current
      const scale = map.getZoomScale(event.zoom)
      const offset = (map as unknown as {
        _latLngBoundsToNewLayerBounds: (bounds: LatLngBounds, zoom: number, center: unknown) => { min: Point }
      })._latLngBoundsToNewLayerBounds(boundsRef.current, event.zoom, event.center).min

      // Match Leaflet's ImageOverlay zoom animation so the heat field stays visible during wheel zoom.
      L.DomUtil.setTransform(canvas, offset, scale)
    }

    map.on('zoomstart', cancelPendingDraws)
    map.on('movestart', cancelPendingDraws)
    map.on('zoomend', handleSettled)
    map.on('moveend', handleSettled)
    map.on('resize', handleResize)
    map.on('zoomanim', handleZoomAnim as never)

    return () => {
      map.off('zoomstart', cancelPendingDraws)
      map.off('movestart', cancelPendingDraws)
      map.off('zoomend', handleSettled)
      map.off('moveend', handleSettled)
      map.off('resize', handleResize)
      map.off('zoomanim', handleZoomAnim as never)

      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current)
        frameRef.current = null
      }

      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current)
        debounceTimerRef.current = null
      }

      removeCanvas()
    }
  }, [ensureCanvas, map, removeCanvas, scheduleDraw])

  return null
}

const MapClickHandler = ({ onMapClick }: { onMapClick: (point: LatLon) => void }) => {
  useMapEvents({
    click(event) {
      onMapClick({ lat: event.latlng.lat, lon: event.latlng.lng })
    },
  })

  return null
}

const MapViewportController = ({
  focusLocation,
}: {
  focusLocation: LatLon | null
}) => {
  const map = useMap()

  useEffect(() => {
    if (!focusLocation) {
      return
    }

    map.flyTo([focusLocation.lat, focusLocation.lon], Math.max(map.getZoom(), 6), {
      animate: true,
      duration: 0.8,
    })
  }, [focusLocation, map])

  return null
}

const MapInteractionTracker = () => {
  const map = useMap()

  useEffect(() => {
    const container = map.getContainer()
    const root = document.documentElement

    const setInteracting = (next: boolean) => {
      container.classList.toggle('interacting', next)
      root.classList.toggle('map-interacting', next)
    }

    const handleZoomStart = () => setInteracting(true)
    const handleMoveStart = () => setInteracting(true)
    const handleZoomEnd = () => setInteracting(false)
    const handleMoveEnd = () => setInteracting(false)

    map.on('zoomstart', handleZoomStart)
    map.on('movestart', handleMoveStart)
    map.on('zoomend', handleZoomEnd)
    map.on('moveend', handleMoveEnd)

    return () => {
      map.off('zoomstart', handleZoomStart)
      map.off('movestart', handleMoveStart)
      map.off('zoomend', handleZoomEnd)
      map.off('moveend', handleMoveEnd)
      setInteracting(false)
    }
  }, [map])

  return null
}

const MapViewportReporter = () => {
  const map = useMap()
  const setLastViewport = useWeatherAppStore((state) => state.setLastViewport)

  const reportViewport = useCallback(() => {
    const center = map.getCenter()
    const bounds = map.getBounds()

    const viewport: MapViewport = {
      center: {
        lat: center.lat,
        lon: center.lng,
      },
      bounds: {
        south: bounds.getSouth(),
        north: bounds.getNorth(),
        west: bounds.getWest(),
        east: bounds.getEast(),
      },
      zoom: map.getZoom(),
    }

    setLastViewport(viewport)
  }, [map, setLastViewport])

  useEffect(() => {
    reportViewport()
  }, [reportViewport])

  useMapEvents({
    moveend: reportViewport,
    zoomend: reportViewport,
  })

  return null
}

export const WeatherMap = ({
  cityLocations,
  heatLocations,
  onMapClick,
}: WeatherMapProps) => {
  const showCityLayer = useWeatherAppStore((state) => state.showCityLayer)
  const showHeatLayer = useWeatherAppStore((state) => state.showHeatLayer)
  const heatMetric = useWeatherAppStore((state) => state.heatMetric)
  const heatFrame = useWeatherAppStore((state) => state.heatFrame)
  const selectedLocation = useWeatherAppStore((state) => state.selectedLocation)
  const focusLocation = useWeatherAppStore((state) => state.focusLocation)
  const selectLocation = useWeatherAppStore((state) => state.selectLocation)

  const heatSources = useMemo(() => {
    if (!showHeatLayer) {
      return []
    }

    const sourceLocations = heatLocations.length > 0 ? heatLocations : cityLocations
    if (sourceLocations.length === 0) {
      return []
    }

    const metricBounds = computeMetricBounds(sourceLocations, heatFrame)
    return sourceLocations.map((location) => ({
      lat: location.location.lat,
      lon: location.location.lon,
      intensity: toHeatIntensity(heatMetric, location, metricBounds, heatFrame),
    }))
  }, [cityLocations, heatLocations, heatFrame, heatMetric, showHeatLayer])

  return (
    <MapContainer
      className="map-root"
      center={EUROPE_CENTER}
      zoom={4}
      minZoom={EUROPE_MIN_ZOOM}
      maxZoom={EUROPE_MAX_ZOOM}
      zoomSnap={0.25}
      zoomDelta={0.5}
      wheelPxPerZoomLevel={80}
      maxBounds={EUROPE_BOUNDS}
      maxBoundsViscosity={1}
      scrollWheelZoom
      zoomControl={false}
      preferCanvas
      renderer={L.canvas({ padding: 0.2 })}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; CARTO'
        url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"
        updateWhenZooming={false}
        updateWhenIdle
        keepBuffer={2}
      />

      <MapClickHandler onMapClick={onMapClick} />
      <MapInteractionTracker />
      <MapViewportReporter />
      <MapViewportController focusLocation={focusLocation} />
      <RasterHeatLayer active={showHeatLayer} sources={heatSources} />

      {showCityLayer
        ? cityLocations.map((location) => {
            const dayIndex = Math.max(0, Math.min(6, heatFrame - 1))
            const frameTemp =
              heatFrame === 0
                ? location.current.temperatureC
                : (location.sevenDay.dailyTempsC[dayIndex] ?? location.current.temperatureC)
            const color = getTempColor(frameTemp)
            const radius = 5 + location.score * 12

            return (
              <CircleMarker
                key={location.id}
                center={[location.location.lat, location.location.lon]}
                radius={radius}
                pathOptions={{
                  color,
                  fillColor: color,
                  fillOpacity: 0.85,
                  weight: 1,
                }}
                eventHandlers={{
                  click: () => {
                    selectLocation(location)
                  },
                }}
              >
                <Tooltip
                  permanent
                  direction="center"
                  offset={[0, 0]}
                  opacity={1}
                  className="city-temp-tooltip"
                >
                  {`${Math.round(frameTemp)}°`}
                </Tooltip>
                <Popup>
                  <strong>{location.name}</strong>
                  <br />
                  {location.country}
                  <br />
                  {heatFrame === 0 ? 'Current' : `Day ${heatFrame}`} temp: {formatTemp(frameTemp)}
                  <br />
                  Current: {formatTemp(location.current.temperatureC)}
                  <br />
                  7-day avg: {formatTemp(location.sevenDay.avgTempC)}
                  <br />
                  Sun avg: {formatHours(location.sevenDay.avgSunHours)}
                </Popup>
              </CircleMarker>
            )
          })
        : null}

      {selectedLocation ? (
        <CircleMarker
          center={[selectedLocation.location.lat, selectedLocation.location.lon]}
          radius={11}
          pathOptions={{
            color: '#071525',
            fillColor: '#ffd24d',
            fillOpacity: 0.5,
            weight: 2,
          }}
        />
      ) : null}
    </MapContainer>
  )
}
