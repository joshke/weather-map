import { NextRequest, NextResponse } from 'next/server'
import { proxyJsonWithCache } from '../../../../lib/server/proxyCache'

export const runtime = 'nodejs'

const FORECAST_ENDPOINT = 'https://api.open-meteo.com/v1/forecast'
const FORECAST_TTL_MS = 15 * 60 * 1000

const DEFAULT_CURRENT = 'temperature_2m,weather_code,is_day,cloud_cover,wind_speed_10m'
const DEFAULT_DAILY =
  'temperature_2m_mean,temperature_2m_min,temperature_2m_max,sunshine_duration,weather_code'

const buildUpstreamUrl = (searchParams: URLSearchParams): string => {
  const upstream = new URL(FORECAST_ENDPOINT)

  upstream.searchParams.set('latitude', searchParams.get('latitude') ?? '')
  upstream.searchParams.set('longitude', searchParams.get('longitude') ?? '')
  upstream.searchParams.set('current', searchParams.get('current') ?? DEFAULT_CURRENT)
  upstream.searchParams.set('daily', searchParams.get('daily') ?? DEFAULT_DAILY)
  upstream.searchParams.set('forecast_days', searchParams.get('forecast_days') ?? '7')
  upstream.searchParams.set('timezone', searchParams.get('timezone') ?? 'auto')

  return upstream.toString()
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  const latitude = searchParams.get('latitude')
  const longitude = searchParams.get('longitude')

  if (!latitude || !longitude) {
    return NextResponse.json(
      { error: 'latitude and longitude query parameters are required' },
      { status: 400 },
    )
  }

  const upstreamUrl = buildUpstreamUrl(searchParams)
  const cacheKey = `forecast:${upstreamUrl}`

  try {
    const result = await proxyJsonWithCache(cacheKey, upstreamUrl, FORECAST_TTL_MS)

    const headers = {
      'x-weather-cache': result.cacheHit ? 'HIT' : 'MISS',
      'x-weather-stale': result.stale ? 'HIT' : 'MISS',
      'cache-control': 'public, max-age=60, s-maxage=900, stale-while-revalidate=3600',
    }

    return NextResponse.json(result.payload, {
      status: result.status,
      headers,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Weather proxy request failed'
    return NextResponse.json(
      { error: message },
      { status: 502 },
    )
  }
}
