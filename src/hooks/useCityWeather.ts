import { useQuery } from '@tanstack/react-query'
import { EUROPE_CITIES } from '../data/europeCities'
import { fetchForecastBatch } from '../lib/openMeteoClient'
import { computeBalancedScores, computeSevenDayStats } from '../lib/scoring'
import type { WeatherLocation } from '../types/weather'

const CITY_STALE_TIME_MS = 30 * 60 * 1000

const toCityWeatherLocation = (
  city: (typeof EUROPE_CITIES)[number],
  forecast: Awaited<ReturnType<typeof fetchForecastBatch>>[number],
): WeatherLocation => {
  const sevenDay = computeSevenDayStats(forecast.daily)

  return {
    id: city.id,
    name: city.name,
    country: city.country,
    location: {
      lat: city.lat,
      lon: city.lon,
    },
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
}

export const useCityWeather = () => {
  return useQuery({
    queryKey: ['city-weather'],
    staleTime: CITY_STALE_TIME_MS,
    queryFn: async () => {
      const points = EUROPE_CITIES.map((city) => ({ lat: city.lat, lon: city.lon }))
      const forecasts = await fetchForecastBatch(points)

      const locations = EUROPE_CITIES.map((city, index) => {
        const forecast = forecasts[index]
        if (!forecast) {
          throw new Error(`Missing weather payload for city: ${city.name}`)
        }
        return toCityWeatherLocation(city, forecast)
      })

      return computeBalancedScores(locations)
    },
  })
}
