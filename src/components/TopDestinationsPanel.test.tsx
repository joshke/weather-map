import { fireEvent, render, screen } from '@testing-library/react'
import { TopDestinationsPanel } from './TopDestinationsPanel'
import type { WeatherLocation } from '../types/weather'

const makeLocation = (
  id: string,
  score: number,
  avgTempC: number,
  avgSunHours: number,
): WeatherLocation => ({
  id,
  name: id,
  country: 'Testland',
  location: { lat: 0, lon: 0 },
  current: {
    temperatureC: avgTempC,
    weatherCode: 0,
    isDay: true,
    cloudCoverPct: 20,
    windKph: 9,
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
  score,
})

describe('TopDestinationsPanel', () => {
  it('renders ranked locations and emits selection events', () => {
    const onSelect = vi.fn()
    const onToggleFavorite = vi.fn()
    const locations = [
      makeLocation('alpha', 0.99, 24, 8),
      makeLocation('beta', 0.74, 18, 6),
      makeLocation('gamma', 0.5, 14, 4),
    ]

    render(
      <TopDestinationsPanel
        locations={locations}
        onSelect={onSelect}
        activeLocationId="beta"
        favoriteIds={[]}
        onToggleFavorite={onToggleFavorite}
      />,
    )

    expect(screen.getByRole('button', { name: /^alpha/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^beta/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^gamma/i })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /^beta/i }))
    expect(onSelect).toHaveBeenCalledWith(locations[1])
  })
})
