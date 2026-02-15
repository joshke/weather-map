import type { WeatherLocation } from '../types/weather'
import { formatHours, formatTemp } from '../lib/format'
import { getWeatherCodeInfo } from '../lib/weatherCode'

type LocationWeatherCardProps = {
  location: WeatherLocation | null
  loadingPoint: boolean
  isFavorite: boolean
  onToggleFavorite: (location: WeatherLocation) => void
  onClose: () => void
}

const MetricIcon = ({
  icon,
}: {
  icon: 'temp' | 'condition' | 'cloud' | 'wind' | 'avgTemp' | 'sun'
}) => {
  if (icon === 'temp') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M10 4a2 2 0 1 1 4 0v8.2a4 4 0 1 1-4 0z" fill="currentColor" />
      </svg>
    )
  }

  if (icon === 'condition') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="4" fill="currentColor" />
        <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.2 2.2M16.9 16.9l2.2 2.2M19.1 4.9l-2.2 2.2M7.1 16.9l-2.2 2.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    )
  }

  if (icon === 'cloud') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M7.5 18a4.5 4.5 0 1 1 .9-8.9A5.6 5.6 0 0 1 19.6 11a3.9 3.9 0 0 1-.6 7z" fill="currentColor" />
      </svg>
    )
  }

  if (icon === 'wind') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M3 9h12a2 2 0 1 0-2-2M3 13h16a2 2 0 1 1-2 2M3 17h9a2 2 0 1 0-2 2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    )
  }

  if (icon === 'avgTemp') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 6v12M7 11l5-5 5 5M17 13l-5 5-5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    )
  }

  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3a1 1 0 0 1 1 1v1.4a6.8 6.8 0 0 1 5.6 5.6H20a1 1 0 1 1 0 2h-1.4a6.8 6.8 0 0 1-5.6 5.6V20a1 1 0 1 1-2 0v-1.4A6.8 6.8 0 0 1 5.4 13H4a1 1 0 1 1 0-2h1.4A6.8 6.8 0 0 1 11 5.4V4a1 1 0 0 1 1-1m0 4.2A4.8 4.8 0 1 0 12 17a4.8 4.8 0 0 0 0-9.6" fill="currentColor" />
    </svg>
  )
}

const MetricTile = ({
  label,
  value,
  icon,
}: {
  label: string
  value: string
  icon: 'temp' | 'condition' | 'cloud' | 'wind' | 'avgTemp' | 'sun'
}) => (
  <div className="metric-tile">
    <span className="metric-icon" aria-hidden="true">
      <MetricIcon icon={icon} />
    </span>
    <div>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  </div>
)

const DailyWeatherIcon = ({ code }: { code: number }) => {
  if (code === 0 || code === 1) {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="4.2" fill="currentColor" />
        <path
          d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.2 5.2l2.2 2.2M16.6 16.6l2.2 2.2M18.8 5.2l-2.2 2.2M7.4 16.6l-2.2 2.2"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      </svg>
    )
  }

  if (code === 2 || code === 3 || code === 45 || code === 48) {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M7.5 18a4.5 4.5 0 1 1 .9-8.9A5.6 5.6 0 0 1 19.6 11a3.9 3.9 0 0 1-.6 7z" fill="currentColor" />
      </svg>
    )
  }

  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M7.5 14.4a4.4 4.4 0 1 1 .8-8.7A5.3 5.3 0 0 1 19.1 7.5a3.6 3.6 0 0 1-.5 6.9z" fill="currentColor" />
        <path d="M9 18.2l-1 2M13 18.2l-1 2M17 18.2l-1 2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    )
  }

  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M7.5 14.4a4.4 4.4 0 1 1 .8-8.7A5.3 5.3 0 0 1 19.1 7.5a3.6 3.6 0 0 1-.5 6.9z" fill="currentColor" />
        <circle cx="8.5" cy="19" r="1.1" fill="currentColor" />
        <circle cx="12" cy="20.1" r="1.1" fill="currentColor" />
        <circle cx="15.8" cy="19" r="1.1" fill="currentColor" />
      </svg>
    )
  }

  if (code >= 95) {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M7.5 14.4a4.4 4.4 0 1 1 .8-8.7A5.3 5.3 0 0 1 19.1 7.5a3.6 3.6 0 0 1-.5 6.9z" fill="currentColor" />
        <path d="M12.8 15.4l-1.8 2.9h1.7l-1.5 3.2" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    )
  }

  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M7.5 18a4.5 4.5 0 1 1 .9-8.9A5.6 5.6 0 0 1 19.6 11a3.9 3.9 0 0 1-.6 7z" fill="currentColor" />
    </svg>
  )
}

const weatherIconTone = (code: number): string => {
  if (code === 0 || code === 1) return 'sun'
  if (code === 2 || code === 3) return 'cloud'
  if (code === 45 || code === 48) return 'fog'
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain'
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow'
  if (code >= 95) return 'storm'
  return 'cloud'
}

export const LocationWeatherCard = ({
  location,
  loadingPoint,
  isFavorite,
  onToggleFavorite,
  onClose,
}: LocationWeatherCardProps) => {
  if (loadingPoint) {
    return (
      <section className="panel detail-card" aria-live="polite">
        <header className="detail-loading-header">
          <p>Loading selected location weather…</p>
          <button type="button" className="detail-close" aria-label="Close weather details" onClick={onClose}>
            ✕
          </button>
        </header>
      </section>
    )
  }

  if (!location) {
    return null
  }

  const weather = getWeatherCodeInfo(location.current.weatherCode)
  const dayFormatter = new Intl.DateTimeFormat('en-US', { weekday: 'short' })
  const dailyRows = Array.from({ length: 7 }, (_, dayIndex) => {
    const date = new Date()
    date.setDate(date.getDate() + dayIndex)

    const fallbackTemp = location.sevenDay.dailyTempsC[dayIndex] ?? location.current.temperatureC
    const low = location.sevenDay.dailyMinTempsC[dayIndex] ?? fallbackTemp
    const high = location.sevenDay.dailyMaxTempsC[dayIndex] ?? fallbackTemp
    const weatherCode = location.sevenDay.dailyWeatherCodes[dayIndex] ?? location.current.weatherCode

    return {
      id: `${location.id}-day-${dayIndex}`,
      label: dayIndex === 0 ? 'Today' : dayFormatter.format(date),
      weatherCode,
      low,
      high,
    }
  })

  const lows = dailyRows.map((row) => row.low)
  const highs = dailyRows.map((row) => row.high)
  const weekMin = Math.min(...lows)
  const weekMax = Math.max(...highs)
  const tempSpan = Math.max(1, weekMax - weekMin)

  return (
    <section className="panel detail-card" aria-live="polite">
      <header>
        <div className="detail-heading">
          <h2>{location.name}</h2>
          <p>{location.country}</p>
        </div>
        <div className="detail-header-actions">
          <button type="button" className="detail-close" aria-label="Close weather details" onClick={onClose}>
            ✕
          </button>
          <button
            type="button"
            className="favorite-inline"
            onClick={() => onToggleFavorite(location)}
          >
            {isFavorite ? '★ Saved' : '☆ Save'}
          </button>
        </div>
      </header>

      <div className="detail-grid">
        <MetricTile label="Current" value={formatTemp(location.current.temperatureC)} icon="temp" />
        <MetricTile label="Condition" value={weather.label} icon="condition" />
        <MetricTile
          label="Cloud cover"
          value={`${Math.round(location.current.cloudCoverPct)}%`}
          icon="cloud"
        />
        <MetricTile label="Wind" value={`${Math.round(location.current.windKph)} km/h`} icon="wind" />
        <MetricTile label="7-day avg temp" value={formatTemp(location.sevenDay.avgTempC)} icon="avgTemp" />
        <MetricTile label="7-day sunshine" value={formatHours(location.sevenDay.avgSunHours)} icon="sun" />
      </div>

      <section className="forecast-panel" aria-label="7-day forecast">
        <p className="forecast-heading">7-Day Forecast</p>
        <ol className="forecast-list">
          {dailyRows.map((row) => {
            const startPct = ((row.low - weekMin) / tempSpan) * 100
            const widthPct = (Math.max(row.high - row.low, 0.1) / tempSpan) * 100
            const label = getWeatherCodeInfo(row.weatherCode).label

            return (
              <li key={row.id} className="forecast-row">
                <span className="forecast-day">{row.label}</span>
                <span className={`forecast-icon tone-${weatherIconTone(row.weatherCode)}`} title={label}>
                  <DailyWeatherIcon code={row.weatherCode} />
                </span>
                <span className="forecast-low">{Math.round(row.low)}°</span>
                <span className="forecast-track" aria-hidden="true">
                  <span
                    className="forecast-range"
                    style={{
                      left: `${startPct}%`,
                      width: `${widthPct}%`,
                    }}
                  />
                </span>
                <span className="forecast-high">{Math.round(row.high)}°</span>
              </li>
            )
          })}
        </ol>
      </section>
    </section>
  )
}
