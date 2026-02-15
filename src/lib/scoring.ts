import type {
  DailyPayload,
  HeatMetric,
  SevenDayStats,
  WeatherLocation,
} from '../types/weather'
import { clamp } from './format'

export type Range = {
  min: number
  max: number
}

export type Bounds = {
  currentTemp: Range
  avgTemp7d: Range
  sunshine7d: Range
}

const readDailyValue = (values: Array<number | null>, forecastDay: number): number => {
  if (forecastDay <= 0) {
    return values[0] ?? 0
  }

  const index = Math.max(0, Math.min(6, forecastDay - 1))
  return values[index] ?? 0
}

const safeAverage = (values: Array<number | null>): number => {
  const filtered = values.filter((value): value is number => value !== null)
  if (filtered.length === 0) {
    return 0
  }
  const sum = filtered.reduce((acc, value) => acc + value, 0)
  return sum / filtered.length
}

const normalize = (value: number, min: number, max: number): number => {
  if (Number.isNaN(value)) {
    return 0
  }
  if (max <= min) {
    return 0.5
  }
  return clamp((value - min) / (max - min), 0, 1)
}

export const computeSevenDayStats = (daily: DailyPayload): SevenDayStats => {
  const dailyTempsC = daily.temperature_2m_mean
    .slice(0, 7)
    .map((value) => (typeof value === 'number' && Number.isFinite(value) ? value : null))
  const dailyMinTempsC = (daily.temperature_2m_min ?? daily.temperature_2m_mean)
    .slice(0, 7)
    .map((value) => (typeof value === 'number' && Number.isFinite(value) ? value : null))
  const dailyMaxTempsC = (daily.temperature_2m_max ?? daily.temperature_2m_mean)
    .slice(0, 7)
    .map((value) => (typeof value === 'number' && Number.isFinite(value) ? value : null))

  const avgTempC = safeAverage(daily.temperature_2m_mean)
  const dailySunHours = daily.sunshine_duration
    .slice(0, 7)
    .map((value) => (typeof value === 'number' && Number.isFinite(value) ? value / 3600 : null))
  const dailyWeatherCodes = (daily.weather_code ?? [])
    .slice(0, 7)
    .map((value) =>
      typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : null,
    )

  const sunshineHours = dailySunHours.filter((value): value is number => value !== null)

  const totalSunHours = sunshineHours.reduce((acc, value) => acc + value, 0)
  const avgSunHours = sunshineHours.length > 0 ? totalSunHours / sunshineHours.length : 0

  return {
    avgTempC,
    avgSunHours,
    totalSunHours,
    dailyTempsC,
    dailyMinTempsC,
    dailyMaxTempsC,
    dailySunHours,
    dailyWeatherCodes,
  }
}

export const getMetricValue = (
  metric: HeatMetric,
  location: WeatherLocation,
  forecastDay = 0,
): number => {
  if (metric === 'currentTemp') {
    if (forecastDay <= 0) {
      return location.current.temperatureC
    }

    return readDailyValue(location.sevenDay.dailyTempsC, forecastDay)
  }

  if (metric === 'avgTemp7d') {
    return location.sevenDay.avgTempC
  }

  if (forecastDay <= 0) {
    return location.sevenDay.avgSunHours
  }

  return readDailyValue(location.sevenDay.dailySunHours, forecastDay)
}

export const computeMetricBounds = (locations: WeatherLocation[], forecastDay = 0): Bounds => {
  const currentTemps = locations.map((location) => getMetricValue('currentTemp', location, forecastDay))
  const avgTemps = locations.map((location) => location.sevenDay.avgTempC)
  const sunHours = locations.map((location) => getMetricValue('sunshine7d', location, forecastDay))

  const toRange = (values: number[]): Range => {
    if (values.length === 0) {
      return { min: 0, max: 1 }
    }
    return {
      min: Math.min(...values),
      max: Math.max(...values),
    }
  }

  return {
    currentTemp: toRange(currentTemps),
    avgTemp7d: toRange(avgTemps),
    sunshine7d: toRange(sunHours),
  }
}

export const computeBalancedScores = (locations: WeatherLocation[]): WeatherLocation[] => {
  const bounds = computeMetricBounds(locations)

  return locations
    .map((location) => {
      const normalizedTemp = normalize(
        location.sevenDay.avgTempC,
        bounds.avgTemp7d.min,
        bounds.avgTemp7d.max,
      )
      const normalizedSun = normalize(
        location.sevenDay.avgSunHours,
        bounds.sunshine7d.min,
        bounds.sunshine7d.max,
      )

      return {
        ...location,
        score: Number((0.5 * normalizedTemp + 0.5 * normalizedSun).toFixed(4)),
      }
    })
    .sort((a, b) => b.score - a.score)
}

export const toHeatIntensity = (
  metric: HeatMetric,
  location: WeatherLocation,
  normalization: Bounds,
  forecastDay = 0,
): number => {
  if (metric === 'currentTemp') {
    return normalize(
      getMetricValue('currentTemp', location, forecastDay),
      normalization.currentTemp.min,
      normalization.currentTemp.max,
    )
  }

  if (metric === 'avgTemp7d') {
    return normalize(
      location.sevenDay.avgTempC,
      normalization.avgTemp7d.min,
      normalization.avgTemp7d.max,
    )
  }

  return normalize(
    getMetricValue('sunshine7d', location, forecastDay),
    normalization.sunshine7d.min,
    normalization.sunshine7d.max,
  )
}
