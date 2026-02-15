import clsx from 'clsx'
import type { WeatherLocation } from '../types/weather'
import { formatHours, formatTemp } from '../lib/format'
import { getWeatherCodeInfo } from '../lib/weatherCode'

type TopDestinationsPanelProps = {
  locations: WeatherLocation[]
  activeLocationId?: string
  favoriteIds: string[]
  onSelect: (location: WeatherLocation) => void
  onToggleFavorite: (location: WeatherLocation) => void
}

export const TopDestinationsPanel = ({
  locations,
  activeLocationId,
  favoriteIds,
  onSelect,
  onToggleFavorite,
}: TopDestinationsPanelProps) => {
  const getCardTone = (weatherCode: number) => {
    if (weatherCode === 0 || weatherCode === 1) return 'clear'
    if (weatherCode === 2 || weatherCode === 3) return 'cloudy'
    if (weatherCode === 45 || weatherCode === 48) return 'fog'
    if ((weatherCode >= 51 && weatherCode <= 67) || (weatherCode >= 80 && weatherCode <= 82)) return 'rain'
    if ((weatherCode >= 71 && weatherCode <= 77) || weatherCode === 85 || weatherCode === 86) return 'snow'
    if (weatherCode >= 95) return 'storm'
    return 'mild'
  }

  const getWeeklyHighLow = (location: WeatherLocation) => {
    const temps = location.sevenDay.dailyTempsC.filter(
      (temp): temp is number => typeof temp === 'number' && Number.isFinite(temp),
    )

    if (temps.length === 0) {
      return { high: location.sevenDay.avgTempC, low: location.sevenDay.avgTempC }
    }

    return {
      high: Math.max(...temps),
      low: Math.min(...temps),
    }
  }

  return (
    <section className="panel ranking" aria-label="Top destinations">
      <h2>Top Destinations</h2>
      <ol>
        {locations.slice(0, 12).map((location) => {
          const isFavorite = favoriteIds.includes(location.id)
          const { high, low } = getWeeklyHighLow(location)
          const condition = getWeatherCodeInfo(location.current.weatherCode).label
          const tone = getCardTone(location.current.weatherCode)

          return (
            <li key={location.id}>
              <div className="destination-entry">
                <button
                  type="button"
                  className={clsx('destination-row', `tone-${tone}`, {
                    active: location.id === activeLocationId,
                    night: !location.current.isDay,
                  })}
                  onClick={() => onSelect(location)}
                >
                  <span className="card-glow" aria-hidden="true" />
                  <span className="card-city-block">
                    <span className="city-name">{location.name}</span>
                    <span className="city-subtitle">
                      {location.country} · Sun7 {formatHours(location.sevenDay.avgSunHours)}
                    </span>
                  </span>
                  <span className="now-temp">{formatTemp(location.current.temperatureC)}</span>
                  <span className="condition">{condition}</span>
                  <span className="high-low">
                    H: {formatTemp(high)} T: {formatTemp(low)}
                  </span>
                  <span className="score">Score {Math.round(location.score * 100)}</span>
                </button>

                <button
                  type="button"
                  className={clsx('favorite-toggle', { active: isFavorite })}
                  onClick={() => onToggleFavorite(location)}
                  aria-label={`Toggle favorite for ${location.name}`}
                >
                  {isFavorite ? '★' : '☆'}
                </button>
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
