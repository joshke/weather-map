import { buildHeatmapSamplesFromWeather } from './grid'
import type { WeatherLocation } from '../types/weather'

const makeLocation = (
  id: string,
  lat: number,
  lon: number,
  temp: number,
  avgTemp?: number,
  avgSun?: number,
): WeatherLocation => ({
  id,
  name: id,
  country: 'Testland',
  location: { lat, lon },
  current: {
    temperatureC: temp,
    weatherCode: 1,
    isDay: true,
    cloudCoverPct: 10,
    windKph: 8,
  },
  sevenDay: {
    avgTempC: avgTemp ?? temp,
    avgSunHours: avgSun ?? 0,
    totalSunHours: (avgSun ?? 0) * 7,
    dailyTempsC: [
      avgTemp ?? temp,
      avgTemp ?? temp,
      avgTemp ?? temp,
      avgTemp ?? temp,
      avgTemp ?? temp,
      avgTemp ?? temp,
      avgTemp ?? temp,
    ],
    dailySunHours: [
      avgSun ?? 0,
      avgSun ?? 0,
      avgSun ?? 0,
      avgSun ?? 0,
      avgSun ?? 0,
      avgSun ?? 0,
      avgSun ?? 0,
    ],
    dailyMinTempsC: [
      avgTemp ?? temp,
      avgTemp ?? temp,
      avgTemp ?? temp,
      avgTemp ?? temp,
      avgTemp ?? temp,
      avgTemp ?? temp,
      avgTemp ?? temp,
    ],
    dailyMaxTempsC: [
      avgTemp ?? temp,
      avgTemp ?? temp,
      avgTemp ?? temp,
      avgTemp ?? temp,
      avgTemp ?? temp,
      avgTemp ?? temp,
      avgTemp ?? temp,
    ],
    dailyWeatherCodes: [1, 1, 1, 1, 1, 1, 1],
  },
  score: 0,
})

describe('buildHeatmapSamplesFromWeather', () => {
  it('returns interpolated full-grid heat samples', () => {
    const points = buildHeatmapSamplesFromWeather(
      [
        makeLocation('hot', 0, 0, 30, 20, 8),
        makeLocation('cold', 2, 2, 10, 12, 4),
      ],
      {
        metric: 'currentTemp',
        step: 1,
        bounds: {
          minLat: 0,
          maxLat: 2,
          minLon: 0,
          maxLon: 2,
        },
      },
    )

    expect(points).toHaveLength(9)

    const [northWest, southEast] = [points[0], points[8]]
    expect(northWest?.[2]).toBeGreaterThan(0.9)
    expect(southEast?.[2]).toBeLessThan(0.15)

    const normalized = points.every((point) => point[2] >= 0 && point[2] <= 1)
    expect(normalized).toBe(true)
  })
})
