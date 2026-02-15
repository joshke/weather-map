'use client'

import { useEffect, useMemo } from 'react'
import dynamic from 'next/dynamic'
import { useMutation } from '@tanstack/react-query'
import { FavoritesComparePanel } from './components/FavoritesComparePanel'
import { FiltersPanel } from './components/FiltersPanel'
import { LayerControls } from './components/LayerControls'
import { LocationWeatherCard } from './components/LocationWeatherCard'
import { SearchBox } from './components/SearchBox'
import { TopDestinationsPanel } from './components/TopDestinationsPanel'
import { useCityWeather } from './hooks/useCityWeather'
import { useGridWeather } from './hooks/useGridWeather'
import { fetchForecastPoint } from './lib/openMeteoClient'
import { detectViewportScope, filterLocations, getCountryOptions, type RegionOption } from './lib/regions'
import { computeBalancedScores, computeSevenDayStats } from './lib/scoring'
import { useWeatherAppStore } from './store/weatherAppStore'
import type { GeocodeResult, LatLon, WeatherLocation } from './types/weather'

const DynamicWeatherMap = dynamic(
  () => import('./components/WeatherMap').then((module) => module.WeatherMap),
  {
    ssr: false,
    loading: () => <div className="map-status">Loading interactive map…</div>,
  },
)

const toWeatherLocationFromPoint = (
  id: string,
  name: string,
  country: string,
  point: LatLon,
  forecast: Awaited<ReturnType<typeof fetchForecastPoint>>,
): WeatherLocation => {
  return {
    id,
    name,
    country,
    location: point,
    current: {
      temperatureC: forecast.current.temperature_2m,
      weatherCode: forecast.current.weather_code,
      isDay: forecast.current.is_day === 1,
      cloudCoverPct: forecast.current.cloud_cover,
      windKph: forecast.current.wind_speed_10m,
    },
    sevenDay: computeSevenDayStats(forecast.daily),
    score: 0,
  }
}

function App() {
  const showHeatLayer = useWeatherAppStore((state) => state.showHeatLayer)
  const playing = useWeatherAppStore((state) => state.playing)
  const sidebarOpen = useWeatherAppStore((state) => state.sidebarOpen)
  const detailCardClosed = useWeatherAppStore((state) => state.detailCardClosed)
  const selectedLocation = useWeatherAppStore((state) => state.selectedLocation)
  const favoriteIds = useWeatherAppStore((state) => state.favoriteIds)
  const lastViewport = useWeatherAppStore((state) => state.lastViewport)
  const advanceHeatFrame = useWeatherAppStore((state) => state.advanceHeatFrame)
  const selectLocation = useWeatherAppStore((state) => state.selectLocation)
  const toggleFavorite = useWeatherAppStore((state) => state.toggleFavorite)
  const removeFavorite = useWeatherAppStore((state) => state.removeFavorite)
  const toggleSidebar = useWeatherAppStore((state) => state.toggleSidebar)
  const openDetailCard = useWeatherAppStore((state) => state.openDetailCard)
  const closeDetailCard = useWeatherAppStore((state) => state.closeDetailCard)

  const cityWeatherQuery = useCityWeather()
  const gridWeatherQuery = useGridWeather(showHeatLayer)
  const allCityLocations = useMemo(() => cityWeatherQuery.data ?? [], [cityWeatherQuery.data])

  const autoScope = useMemo(() => {
    if (!lastViewport || allCityLocations.length === 0) {
      return {
        region: 'All Europe' as RegionOption,
        country: 'All',
        visibleCount: 0,
      }
    }

    return detectViewportScope(allCityLocations, lastViewport)
  }, [allCityLocations, lastViewport])

  const region = autoScope.region
  const country = autoScope.country
  const countries = useMemo(() => getCountryOptions(allCityLocations), [allCityLocations])
  const effectiveCountry = country === 'All' || countries.includes(country) ? country : 'All'
  const scopedByViewport = region !== 'All Europe' || effectiveCountry !== 'All'

  const filteredCityLocations = useMemo(() => {
    const filtered = filterLocations(allCityLocations, region, effectiveCountry)
    if (filtered.length === 0) {
      return []
    }

    return computeBalancedScores(filtered)
  }, [allCityLocations, effectiveCountry, region])

  const effectiveCityLocations = useMemo(() => {
    if (filteredCityLocations.length > 0) {
      return filteredCityLocations
    }

    return scopedByViewport ? [] : allCityLocations
  }, [allCityLocations, filteredCityLocations, scopedByViewport])

  const heatLocations = useMemo(() => {
    if (!showHeatLayer) {
      return []
    }

    if (gridWeatherQuery.data && gridWeatherQuery.data.length > 0) {
      return gridWeatherQuery.data
    }

    return effectiveCityLocations
  }, [effectiveCityLocations, gridWeatherQuery.data, showHeatLayer])

  const activeSelectedLocation =
    selectedLocation ?? effectiveCityLocations[0] ?? allCityLocations[0] ?? null

  const favoriteLocations = useMemo(() => {
    if (favoriteIds.length === 0 || allCityLocations.length === 0) {
      return []
    }

    const byId = new Map(allCityLocations.map((location) => [location.id, location]))
    return favoriteIds
      .map((id) => byId.get(id))
      .filter((location): location is WeatherLocation => Boolean(location))
  }, [allCityLocations, favoriteIds])

  const playbackEnabled = playing && showHeatLayer

  useEffect(() => {
    if (!playbackEnabled) {
      return
    }

    const timer = setInterval(() => {
      advanceHeatFrame()
    }, 1300)

    return () => {
      clearInterval(timer)
    }
  }, [advanceHeatFrame, playbackEnabled])

  const pointWeatherMutation = useMutation({
    mutationFn: async ({
      id,
      name,
      countryName,
      point,
    }: {
      id: string
      name: string
      countryName: string
      point: LatLon
    }) => {
      const forecast = await fetchForecastPoint(point)
      return toWeatherLocationFromPoint(id, name, countryName, point, forecast)
    },
    onSuccess: (location) => {
      selectLocation(location)
    },
  })

  const hasGlobalError = cityWeatherQuery.isError

  const globalErrorMessage = useMemo(() => {
    if (cityWeatherQuery.isError) {
      return (cityWeatherQuery.error as Error).message
    }
    return null
  }, [cityWeatherQuery.error, cityWeatherQuery.isError])

  const handleMapClick = (point: LatLon) => {
    const roundedLat = point.lat.toFixed(2)
    const roundedLon = point.lon.toFixed(2)

    openDetailCard()
    pointWeatherMutation.mutate({
      id: `picked-${roundedLat}-${roundedLon}`,
      name: `Picked point (${roundedLat}, ${roundedLon})`,
      countryName: 'Map selection',
      point,
    })
  }

  const handleSearchSelect = (location: GeocodeResult) => {
    const point = { lat: location.latitude, lon: location.longitude }
    const label = location.admin1 ? `${location.name}, ${location.admin1}` : location.name

    openDetailCard()
    pointWeatherMutation.mutate({
      id: `search-${location.id}`,
      name: label,
      countryName: location.country,
      point,
    })
  }

  const handleSelectRankedCity = (location: WeatherLocation) => {
    selectLocation(location)
  }

  const handleToggleFavorite = (location: WeatherLocation) => {
    toggleFavorite(location.id)
  }

  return (
    <div className="explorer-shell">
      <main className="map-shell">
        <DynamicWeatherMap
          cityLocations={effectiveCityLocations}
          heatLocations={heatLocations}
          onMapClick={handleMapClick}
        />

        <LayerControls />

        {cityWeatherQuery.isLoading || (showHeatLayer && gridWeatherQuery.isLoading) ? (
          <div className="map-status">Loading weather layers…</div>
        ) : null}

        {hasGlobalError && globalErrorMessage ? (
          <div className="map-status error">Weather fetch issue: {globalErrorMessage}</div>
        ) : null}

        {!detailCardClosed && (pointWeatherMutation.isPending || selectedLocation) ? (
          <div className="map-detail-overlay">
            <LocationWeatherCard
              location={selectedLocation}
              loadingPoint={pointWeatherMutation.isPending}
              isFavorite={Boolean(selectedLocation && favoriteIds.includes(selectedLocation.id))}
              onToggleFavorite={handleToggleFavorite}
              onClose={closeDetailCard}
            />
          </div>
        ) : null}
      </main>

      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-inner">
          <section className="panel sidebar-header">
            <h1>Europe Weather Scout</h1>
            <p>Find warm and sunny travel picks with region filtering and 7-day map playback.</p>
          </section>

          <SearchBox onSelect={handleSearchSelect} />

          <FiltersPanel
            region={region}
            country={effectiveCountry}
            countries={countries}
            autoDetected
            autoHint={
              autoScope.visibleCount > 0
                ? `${autoScope.visibleCount} cities in current map view`
                : 'No mapped cities visible at this zoom'
            }
            onRegionChange={() => undefined}
            onCountryChange={() => undefined}
          />

          {cityWeatherQuery.isLoading ? (
            <section className="panel ranking">
              <h2>Top Destinations</h2>
              <p>Loading ranked destinations…</p>
            </section>
          ) : (
            <TopDestinationsPanel
              locations={effectiveCityLocations}
              activeLocationId={activeSelectedLocation?.id}
              favoriteIds={favoriteIds}
              onSelect={handleSelectRankedCity}
              onToggleFavorite={handleToggleFavorite}
            />
          )}

          <FavoritesComparePanel
            locations={favoriteLocations}
            onSelect={handleSelectRankedCity}
            onRemove={removeFavorite}
          />

          {pointWeatherMutation.isError ? (
            <p className="panel error">
              Could not fetch selected point: {(pointWeatherMutation.error as Error).message}
            </p>
          ) : null}
        </div>
      </aside>

      <button
        type="button"
        className="sidebar-toggle"
        onClick={toggleSidebar}
      >
        {sidebarOpen ? 'Close Picks' : 'Top Picks'}
      </button>
    </div>
  )
}

export default App
