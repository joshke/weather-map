import { HttpResponse, http } from 'msw'
import { setupServer } from 'msw/node'
import { fetchForecastBatch, fetchForecastPoint } from './openMeteoClient'

const makeForecastEntry = (lat: number, lon: number) => ({
  latitude: lat,
  longitude: lon,
  timezone: 'Europe/Berlin',
  current: {
    temperature_2m: 20,
    weather_code: 1,
    is_day: 1,
    cloud_cover: 30,
    wind_speed_10m: 10,
  },
  daily: {
    temperature_2m_mean: [20, 21, 22, 23, 24, 25, 26],
    temperature_2m_min: [15, 16, 17, 18, 19, 20, 21],
    temperature_2m_max: [24, 25, 26, 27, 28, 29, 30],
    sunshine_duration: [3600, 7200, 3600, 5400, 7200, 3600, 7200],
    weather_code: [1, 1, 2, 2, 3, 3, 1],
  },
})

const server = setupServer(
  http.get('http://localhost:3000/api/weather/forecast', ({ request }) => {
    const url = new URL(request.url)
    const latValues = url.searchParams
      .get('latitude')
      ?.split(',')
      .map((value: string) => Number(value))
      .filter((value) => !Number.isNaN(value))
    const lonValues = url.searchParams
      .get('longitude')
      ?.split(',')
      .map((value: string) => Number(value))
      .filter((value) => !Number.isNaN(value))

    const latitudes = latValues ?? []
    const longitudes = lonValues ?? []

    return HttpResponse.json(
      latitudes.map((lat: number, index: number) => makeForecastEntry(lat, longitudes[index] ?? 0)),
    )
  }),
)

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' })
})

afterEach(() => {
  server.resetHandlers()
})

afterAll(() => {
  server.close()
})

describe('openMeteoClient', () => {
  it('parses valid forecast payloads', async () => {
    const result = await fetchForecastPoint({ lat: 48.85, lon: 2.35 })

    expect(result.location.lat).toBeCloseTo(48.85)
    expect(result.current.temperature_2m).toBe(20)
    expect(result.daily.sunshine_duration).toHaveLength(7)
  })

  it('returns fallback values for malformed payload', async () => {
    server.use(
      http.get('http://localhost:3000/api/weather/forecast', () => {
        return HttpResponse.json({ unexpected: true })
      }),
    )

    const result = await fetchForecastPoint({ lat: 40, lon: 10 })

    expect(result.current.temperature_2m).toBe(0)
    expect(result.location.lat).toBeCloseTo(40)
    expect(result.location.lon).toBeCloseTo(10)
  })

  it('chunks point requests and issues expected number of calls', async () => {
    let requestCount = 0

    server.use(
      http.get('http://localhost:3000/api/weather/forecast', ({ request }) => {
        requestCount += 1

        const url = new URL(request.url)
        const latitudes = url.searchParams
          .get('latitude')
          ?.split(',')
          .map((value: string) => Number(value)) ?? []
        const longitudes = url.searchParams
          .get('longitude')
          ?.split(',')
          .map((value: string) => Number(value)) ?? []

        return HttpResponse.json(
          latitudes.map((lat: number, index: number) => makeForecastEntry(lat, longitudes[index] ?? 0)),
        )
      }),
    )

    const points = Array.from({ length: 53 }, (_, index) => ({
      lat: 35 + index * 0.1,
      lon: -10 + index * 0.1,
    }))

    const result = await fetchForecastBatch(points)

    expect(result).toHaveLength(53)
    expect(requestCount).toBe(3)
  })
})
