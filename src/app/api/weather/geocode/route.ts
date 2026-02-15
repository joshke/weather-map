import { NextRequest, NextResponse } from 'next/server'
import { proxyJsonWithCache } from '../../../../lib/server/proxyCache'

export const runtime = 'nodejs'

const GEOCODE_ENDPOINT = 'https://geocoding-api.open-meteo.com/v1/search'
const GEOCODE_TTL_MS = 24 * 60 * 60 * 1000

const buildUpstreamUrl = (searchParams: URLSearchParams): string => {
  const upstream = new URL(GEOCODE_ENDPOINT)

  upstream.searchParams.set('name', searchParams.get('name') ?? '')
  upstream.searchParams.set('count', searchParams.get('count') ?? '8')
  upstream.searchParams.set('language', searchParams.get('language') ?? 'en')
  upstream.searchParams.set('format', searchParams.get('format') ?? 'json')

  return upstream.toString()
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  const name = searchParams.get('name')?.trim() ?? ''

  if (name.length < 2) {
    return NextResponse.json(
      { error: 'name query parameter with at least 2 characters is required' },
      { status: 400 },
    )
  }

  const upstreamUrl = buildUpstreamUrl(searchParams)
  const cacheKey = `geocode:${upstreamUrl}`

  try {
    const result = await proxyJsonWithCache(cacheKey, upstreamUrl, GEOCODE_TTL_MS)

    const headers = {
      'x-weather-cache': result.cacheHit ? 'HIT' : 'MISS',
      'x-weather-stale': result.stale ? 'HIT' : 'MISS',
      'cache-control': 'public, max-age=300, s-maxage=86400, stale-while-revalidate=172800',
    }

    return NextResponse.json(result.payload, {
      status: result.status,
      headers,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Geocode proxy request failed'
    return NextResponse.json(
      { error: message },
      { status: 502 },
    )
  }
}
