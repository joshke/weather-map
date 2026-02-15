import { computeBalancedScores, computeSevenDayStats, toHeatIntensity } from './scoring'
import type { WeatherLocation } from '../types/weather'

const makeLocation = (
  id: string,
  avgTempC: number,
  avgSunHours: number,
  currentTemp: number,
): WeatherLocation => ({
  id,
  name: id,
  country: 'Testland',
  location: { lat: 0, lon: 0 },
  current: {
    temperatureC: currentTemp,
    weatherCode: 0,
    isDay: true,
    cloudCoverPct: 10,
    windKph: 8,
  },
  sevenDay: {
    avgTempC,
    avgSunHours,
    totalSunHours: avgSunHours * 7,
    dailyTempsC: [avgTempC, avgTempC, avgTempC, avgTempC, avgTempC, avgTempC, avgTempC],
    dailyMinTempsC: [avgTempC, avgTempC, avgTempC, avgTempC, avgTempC, avgTempC, avgTempC],
    dailyMaxTempsC: [avgTempC, avgTempC, avgTempC, avgTempC, avgTempC, avgTempC, avgTempC],
    dailySunHours: [avgSunHours, avgSunHours, avgSunHours, avgSunHours, avgSunHours, avgSunHours, avgSunHours],
    dailyWeatherCodes: [0, 0, 0, 0, 0, 0, 0],
  },
  score: 0,
})

describe('computeSevenDayStats', () => {
  it('returns average temperature and sunshine values', () => {
    const stats = computeSevenDayStats({
      temperature_2m_mean: [10, 12, 14, 16, 18, 20, 22],
      temperature_2m_min: [6, 8, 10, 11, 13, 15, 17],
      temperature_2m_max: [12, 14, 16, 18, 20, 22, 24],
      sunshine_duration: [3600, 7200, 3600, 0, 10800, 5400, 3600],
      weather_code: [1, 2, 3, 45, 63, 71, 0],
    })

    expect(stats.avgTempC).toBe(16)
    expect(stats.totalSunHours).toBeCloseTo(9.5)
    expect(stats.avgSunHours).toBeCloseTo(1.357, 3)
    expect(stats.dailyMinTempsC[0]).toBe(6)
    expect(stats.dailyMaxTempsC[6]).toBe(24)
    expect(stats.dailyWeatherCodes[3]).toBe(45)
  })
})

describe('computeBalancedScores', () => {
  it('sorts with balanced warmth and sunshine score', () => {
    const ranked = computeBalancedScores([
      makeLocation('cool-sunny', 15, 8, 14),
      makeLocation('hot-cloudy', 25, 3, 26),
      makeLocation('hot-sunny', 25, 8, 24),
    ])

    expect(ranked[0]?.id).toBe('hot-sunny')
    expect(ranked.map((location) => location.id)).toEqual([
      'hot-sunny',
      'cool-sunny',
      'hot-cloudy',
    ])
    expect(ranked[0]?.score).toBeGreaterThan(ranked[1]?.score ?? 0)
    expect(ranked[1]?.score).toBe(ranked[2]?.score)
  })
})

describe('toHeatIntensity', () => {
  it('normalizes each metric into 0..1', () => {
    const location = makeLocation('spot', 20, 6, 18)
    const bounds = {
      currentTemp: { min: 10, max: 30 },
      avgTemp7d: { min: 0, max: 40 },
      sunshine7d: { min: 0, max: 12 },
    }

    expect(toHeatIntensity('currentTemp', location, bounds)).toBeCloseTo(0.4)
    expect(toHeatIntensity('avgTemp7d', location, bounds)).toBeCloseTo(0.5)
    expect(toHeatIntensity('sunshine7d', location, bounds)).toBeCloseTo(0.5)
  })
})
