import type { HeatMetric, LatLon, WeatherLocation } from '../types/weather'
import { computeMetricBounds, toHeatIntensity } from './scoring'

type HeatSampleSource = {
  lat: number
  lon: number
  intensity: number
}

export type HeatmapBounds = {
  minLat: number
  maxLat: number
  minLon: number
  maxLon: number
}

export type HeatmapOptions = {
  bounds: HeatmapBounds
  metric: HeatMetric
  step: number
  forecastDay?: number
  contrast?: number
  kernelSigmaDegrees?: number
  minDistanceDegrees?: number
}

export const createGridPoints = (
  minLat: number,
  maxLat: number,
  minLon: number,
  maxLon: number,
  step: number,
): LatLon[] => {
  const points: LatLon[] = []
  for (let lat = minLat; lat <= maxLat; lat += step) {
    for (let lon = minLon; lon <= maxLon; lon += step) {
      points.push({
        lat: Number(lat.toFixed(2)),
        lon: Number(lon.toFixed(2)),
      })
    }
  }
  return points
}

const clamp = (value: number, minValue: number, maxValue: number): number => {
  if (Number.isNaN(value) || !Number.isFinite(value)) {
    return 0
  }

  return Math.min(maxValue, Math.max(minValue, value))
}

const applyContrast = (value: number, contrast: number): number => {
  const centered = value - 0.5
  const contrasted = centered * contrast + 0.5
  return clamp(contrasted, 0, 1)
}

const toDistance = (latA: number, lonA: number, latB: number, lonB: number): number => {
  const dLat = latA - latB
  const dLon = (lonA - lonB) * Math.cos((latA * Math.PI) / 180)
  return Math.sqrt(dLat * dLat + dLon * dLon)
}

export const buildHeatmapSamplesFromWeather = (
  weatherLocations: WeatherLocation[],
  options: HeatmapOptions,
): Array<[number, number, number]> => {
  if (weatherLocations.length === 0 || options.step <= 0) {
    return []
  }

  const metricBounds = computeMetricBounds(weatherLocations, options.forecastDay ?? 0)
  const samplePoints = createGridPoints(
    options.bounds.minLat,
    options.bounds.maxLat,
    options.bounds.minLon,
    options.bounds.maxLon,
    options.step,
  )

  if (samplePoints.length === 0) {
    return []
  }

  const minDistance = clamp(options.minDistanceDegrees ?? 0.18, 0.01, 0.9)
  const contrast = clamp(options.contrast ?? 1.12, 0.8, 2.4)
  const sigma = clamp(options.kernelSigmaDegrees ?? 7.2, 2.2, 16)
  const gaussianDenominator = 2 * sigma * sigma

  const sources: HeatSampleSource[] = weatherLocations.map((location) => ({
    lat: location.location.lat,
    lon: location.location.lon,
    intensity: toHeatIntensity(options.metric, location, metricBounds, options.forecastDay ?? 0),
  }))

  const hasUniformIntensity = metricBounds.currentTemp.min === metricBounds.currentTemp.max &&
    metricBounds.avgTemp7d.min === metricBounds.avgTemp7d.max &&
    metricBounds.sunshine7d.min === metricBounds.sunshine7d.max

  const baseIntensity = hasUniformIntensity ? 0.6 : 0

  return samplePoints.map(({ lat, lon }) => {
    let nearest: { distance: number; intensity: number } | null = null
    let weightedValue = 0
    let totalWeight = 0

    for (const source of sources) {
      const distance = toDistance(lat, lon, source.lat, source.lon)
      if (!nearest || distance < nearest.distance) {
        nearest = { distance, intensity: source.intensity }
      }

      const weight = Math.exp(-(distance * distance) / gaussianDenominator)
      weightedValue += source.intensity * weight
      totalWeight += weight
    }

    if (!nearest) {
      return [lat, lon, 0]
    }

    if (nearest.distance <= minDistance) {
      return [lat, lon, applyContrast(nearest.intensity, contrast)]
    }

    const intensity = totalWeight > 0 ? weightedValue / totalWeight : baseIntensity

    return [lat, lon, applyContrast(intensity, contrast)]
  })
}
