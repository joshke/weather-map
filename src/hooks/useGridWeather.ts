import { useQuery } from '@tanstack/react-query'
import { EUROPE_BOUNDS, HEATMAP_GRID_STEP } from '../config/map'
import { createGridPoints } from '../lib/grid'
import { fetchForecastBatch } from '../lib/openMeteoClient'
import { computeSevenDayStats } from '../lib/scoring'
import type { WeatherLocation } from '../types/weather'

const GRID_STALE_TIME_MS = 60 * 60 * 1000

const [[MIN_LAT, MIN_LON], [MAX_LAT, MAX_LON]] = EUROPE_BOUNDS as [[number, number], [number, number]]
const GRID_POINTS = createGridPoints(MIN_LAT, MAX_LAT, MIN_LON, MAX_LON, HEATMAP_GRID_STEP)

export const useGridWeather = (enabled: boolean) => {
  return useQuery({
    queryKey: ['grid-weather', HEATMAP_GRID_STEP],
    enabled,
    staleTime: GRID_STALE_TIME_MS,
    queryFn: async () => {
      const forecasts = await fetchForecastBatch(GRID_POINTS)

      return forecasts.map((forecast, index): WeatherLocation => {
        const point = GRID_POINTS[index]
        const sevenDay = computeSevenDayStats(forecast.daily)

        return {
          id: `grid-${point.lat}-${point.lon}`,
          name: `Grid ${point.lat.toFixed(1)}, ${point.lon.toFixed(1)}`,
          country: 'Grid point',
          location: point,
          current: {
            temperatureC: forecast.current.temperature_2m,
            weatherCode: forecast.current.weather_code,
            isDay: forecast.current.is_day === 1,
            cloudCoverPct: forecast.current.cloud_cover,
            windKph: forecast.current.wind_speed_10m,
          },
          sevenDay,
          score: 0,
        }
      })
    },
  })
}
