import { z } from 'zod'
import type { ForecastPointResult, GeocodeResult, LatLon } from '../types/weather'

const FORECAST_PATH = '/api/weather/forecast'
const GEOCODE_PATH = '/api/weather/geocode'

const BATCH_SIZE = 20
const CONCURRENCY_LIMIT = 1
const FORECAST_RETRY_LIMIT = 2
const FORECAST_RETRY_DELAY_MS = 250

const DEFAULT_TIMEZONE = 'UTC'
const FORECAST_DAYS = 7

const currentSchema = z.object({
  temperature_2m: z.number(),
  weather_code: z.number(),
  is_day: z.number(),
  cloud_cover: z.number(),
  wind_speed_10m: z.number(),
})

const dailySchema = z.object({
  temperature_2m_mean: z.array(z.number().nullable()),
  temperature_2m_min: z.array(z.number().nullable()).optional(),
  temperature_2m_max: z.array(z.number().nullable()).optional(),
  sunshine_duration: z.array(z.number().nullable()),
  weather_code: z.array(z.number().nullable()).optional(),
})

const forecastItemSchema = z.object({
  latitude: z.number(),
  longitude: z.number(),
  timezone: z.string(),
  current: currentSchema,
  daily: dailySchema,
})

const geocodeItemSchema = z.object({
  id: z.number(),
  name: z.string(),
  country: z.string(),
  latitude: z.number(),
  longitude: z.number(),
  admin1: z.string().optional(),
})

const geocodeResponseSchema = z.object({
  results: z.array(geocodeItemSchema).optional(),
})

export class OpenMeteoError extends Error {
  readonly status?: number

  constructor(message: string, status?: number) {
    super(message)
    this.name = 'OpenMeteoError'
    this.status = status
  }
}

const chunk = <T,>(items: T[], size: number): T[][] => {
  const chunks: T[][] = []
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size))
  }
  return chunks
}

const runWithConcurrency = async <T, U>(
  items: T[],
  limit: number,
  task: (item: T, index: number) => Promise<U>,
): Promise<U[]> => {
  const results = new Array<U>(items.length)
  let cursor = 0

  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const currentIndex = cursor
      cursor += 1
      results[currentIndex] = await task(items[currentIndex], currentIndex)
    }
  })

  await Promise.all(workers)
  return results
}

const resolveBaseOrigin = (): string => {
  if (typeof window !== 'undefined') {
    return window.location.origin
  }

  return process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'
}

const buildForecastUrl = (points: LatLon[]): string => {
  const url = new URL(FORECAST_PATH, resolveBaseOrigin())
  url.searchParams.set('latitude', points.map((point) => point.lat.toFixed(4)).join(','))
  url.searchParams.set('longitude', points.map((point) => point.lon.toFixed(4)).join(','))
  url.searchParams.set(
    'current',
    'temperature_2m,weather_code,is_day,cloud_cover,wind_speed_10m',
  )
  url.searchParams.set(
    'daily',
    'temperature_2m_mean,temperature_2m_min,temperature_2m_max,sunshine_duration,weather_code',
  )
  url.searchParams.set('forecast_days', '7')
  url.searchParams.set('timezone', 'auto')
  return url.toString()
}

const buildGeocodeUrl = (query: string): string => {
  const url = new URL(GEOCODE_PATH, resolveBaseOrigin())
  url.searchParams.set('name', query)
  url.searchParams.set('count', '8')
  url.searchParams.set('language', 'en')
  url.searchParams.set('format', 'json')
  return url.toString()
}

const clampForecastArray = (value: unknown): Array<number | null> => {
  if (!Array.isArray(value)) {
    return Array.from({ length: FORECAST_DAYS }, () => null)
  }

  const withNulls = value.map((entry) =>
    entry === null || (typeof entry === 'number' && Number.isFinite(entry)) ? entry : null,
  )

  const padded = [...withNulls, ...Array.from({ length: FORECAST_DAYS }, () => null)]
  return padded
    .slice(0, FORECAST_DAYS)
    .map((entry) => (entry !== null && typeof entry === 'number' && Number.isFinite(entry) ? entry : null))
}

const fallbackForecast = (point: LatLon): ForecastPointResult => ({
  location: {
    lat: point.lat,
    lon: point.lon,
  },
  timezone: DEFAULT_TIMEZONE,
  current: {
    temperature_2m: 0,
    weather_code: -1,
    is_day: 1,
    cloud_cover: 0,
    wind_speed_10m: 0,
  },
  daily: {
    temperature_2m_mean: Array.from({ length: FORECAST_DAYS }, () => null),
    temperature_2m_min: Array.from({ length: FORECAST_DAYS }, () => null),
    temperature_2m_max: Array.from({ length: FORECAST_DAYS }, () => null),
    sunshine_duration: Array.from({ length: FORECAST_DAYS }, () => null),
    weather_code: Array.from({ length: FORECAST_DAYS }, () => null),
  },
})

const parseForecastPayloadTolerant = (
  payload: unknown,
  points: LatLon[],
): ForecastPointResult[] => {
  if (!Array.isArray(payload) && (typeof payload !== 'object' || payload === null)) {
    return points.map((point) => fallbackForecast(point))
  }

  const payloadList = Array.isArray(payload) ? payload : [payload]
  const results: ForecastPointResult[] = []

  for (let index = 0; index < points.length; index += 1) {
    const point = points[index]
    const raw = payloadList[index]
    const parsed = forecastItemSchema.safeParse(raw)

    if (!parsed.success) {
      results.push(fallbackForecast(point))
      continue
    }

    const entry = parsed.data

    results.push({
      location: {
        lat: entry.latitude,
        lon: entry.longitude,
      },
      timezone: entry.timezone,
      current: entry.current,
      daily: {
        temperature_2m_mean: clampForecastArray(entry.daily.temperature_2m_mean),
        temperature_2m_min: clampForecastArray(entry.daily.temperature_2m_min),
        temperature_2m_max: clampForecastArray(entry.daily.temperature_2m_max),
        sunshine_duration: clampForecastArray(entry.daily.sunshine_duration),
        weather_code: clampForecastArray(entry.daily.weather_code),
      },
    })
  }

  return results
}

const sleep = async (ms: number): Promise<void> => {
  await new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

const fetchForecastChunk = async (points: LatLon[]): Promise<ForecastPointResult[]> => {
  const response = await safeFetch(buildForecastUrl(points), 'forecast')

  const payload = await response.json()
  const parsed = parseForecastPayloadTolerant(payload, points)

  return parsed
}

const fetchForecastChunkWithRetry = async (
  points: LatLon[],
  attempt = 1,
): Promise<ForecastPointResult[]> => {
  if (points.length === 0) {
    return []
  }

  try {
    return await fetchForecastChunk(points)
  } catch {
    if (attempt >= FORECAST_RETRY_LIMIT) {
      if (points.length === 1) {
        return [fallbackForecast(points[0] as LatLon)]
      }

      const midpoint = Math.ceil(points.length / 2)
      const left = points.slice(0, midpoint)
      const right = points.slice(midpoint)

      const [leftData, rightData] = await Promise.all([
        fetchForecastChunkWithRetry(left),
        fetchForecastChunkWithRetry(right),
      ])

      return [...leftData, ...rightData]
    }

    await sleep(FORECAST_RETRY_DELAY_MS * attempt)
    return fetchForecastChunkWithRetry(points, attempt + 1)
  }
}

export const fetchForecastBatch = async (points: LatLon[]): Promise<ForecastPointResult[]> => {
  if (points.length === 0) {
    return []
  }

  const pointChunks = chunk(points, BATCH_SIZE)
  const chunkResults = await runWithConcurrency(pointChunks, CONCURRENCY_LIMIT, fetchForecastChunkWithRetry)

  return chunkResults.flat()
}

export const fetchForecastPoint = async (point: LatLon): Promise<ForecastPointResult> => {
  const [result] = await fetchForecastBatch([point])
  if (!result) {
    throw new OpenMeteoError('No forecast data returned for point')
  }
  return result
}

const parseErrorMessage = async (response: Response): Promise<string> => {
  try {
    const body = await response.clone().text()
    return body ? body.slice(0, 160) : response.statusText
  } catch {
    return response.statusText
  }
}

const safeFetch = async (url: string, context: 'forecast' | 'geocode'): Promise<Response> => {
  const response = await fetch(url)

  if (!response.ok) {
    const body = await parseErrorMessage(response)
    if (context === 'forecast') {
      throw new OpenMeteoError(
        `Failed to fetch weather forecast (${response.status} ${response.statusText}): ${body}`,
        response.status,
      )
    }

    throw new OpenMeteoError(
      `Failed to fetch geocoding results (${response.status} ${response.statusText}): ${body}`,
      response.status,
    )
  }

  return response
}

export const searchLocations = async (query: string): Promise<GeocodeResult[]> => {
  const trimmedQuery = query.trim()
  if (trimmedQuery.length < 2) {
    return []
  }

  const response = await safeFetch(buildGeocodeUrl(trimmedQuery), 'geocode')

  const payload = await response.json()
  const parsed = geocodeResponseSchema.safeParse(payload)

  if (!parsed.success) {
    throw new OpenMeteoError(
      `Invalid geocoding payload: ${parsed.error.issues[0]?.message ?? 'unknown schema error'}`,
    )
  }

  return (parsed.data.results ?? []).map((result) => ({
    id: result.id,
    name: result.name,
    country: result.country,
    latitude: result.latitude,
    longitude: result.longitude,
    admin1: result.admin1,
  }))
}
