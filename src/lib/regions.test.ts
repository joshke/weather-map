import { detectViewportScope } from './regions'
import type { MapViewport, WeatherLocation } from '../types/weather'

const makeLocation = (
  id: string,
  country: string,
  lat: number,
  lon: number,
): WeatherLocation => ({
  id,
  name: id,
  country,
  location: { lat, lon },
  current: {
    temperatureC: 20,
    weatherCode: 0,
    isDay: true,
    cloudCoverPct: 10,
    windKph: 12,
  },
  sevenDay: {
    avgTempC: 20,
    avgSunHours: 8,
    totalSunHours: 56,
    dailyTempsC: [20, 20, 20, 20, 20, 20, 20],
    dailyMinTempsC: [18, 18, 18, 18, 18, 18, 18],
    dailyMaxTempsC: [22, 22, 22, 22, 22, 22, 22],
    dailySunHours: [8, 8, 8, 8, 8, 8, 8],
    dailyWeatherCodes: [0, 0, 0, 0, 0, 0, 0],
  },
  score: 0,
})

describe('detectViewportScope', () => {
  const locations = [
    makeLocation('paris', 'France', 48.8566, 2.3522),
    makeLocation('lyon', 'France', 45.764, 4.8357),
    makeLocation('berlin', 'Germany', 52.52, 13.405),
  ]

  it('detects dominant region and country at high zoom', () => {
    const viewport: MapViewport = {
      center: { lat: 47.5, lon: 3.5 },
      bounds: {
        south: 44,
        north: 50,
        west: -1,
        east: 7,
      },
      zoom: 7,
    }

    const scope = detectViewportScope(locations, viewport)
    expect(scope.region).toBe('Western Europe')
    expect(scope.country).toBe('France')
    expect(scope.visibleCount).toBe(2)
  })

  it('keeps country as All when zoom is broad', () => {
    const viewport: MapViewport = {
      center: { lat: 50, lon: 8 },
      bounds: {
        south: 42,
        north: 56,
        west: -6,
        east: 16,
      },
      zoom: 4,
    }

    const scope = detectViewportScope(locations, viewport)
    expect(scope.region).toBe('Western Europe')
    expect(scope.country).toBe('All')
    expect(scope.visibleCount).toBe(3)
  })
})
