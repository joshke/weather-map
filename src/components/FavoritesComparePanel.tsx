import type { WeatherLocation } from '../types/weather'
import { formatHours, formatTemp } from '../lib/format'

type FavoritesComparePanelProps = {
  locations: WeatherLocation[]
  onSelect: (location: WeatherLocation) => void
  onRemove: (locationId: string) => void
}

export const FavoritesComparePanel = ({
  locations,
  onSelect,
  onRemove,
}: FavoritesComparePanelProps) => {
  if (locations.length === 0) {
    return (
      <section className="panel favorites-panel" aria-label="Favorites compare">
        <h2>Favorites Compare</h2>
        <p>Save picks from the ranking list to compare them side by side.</p>
      </section>
    )
  }

  return (
    <section className="panel favorites-panel" aria-label="Favorites compare">
      <h2>Favorites Compare</h2>
      <ul className="favorites-grid">
        {locations.map((location) => (
          <li key={location.id}>
            <button
              type="button"
              className="favorite-card"
              onClick={() => onSelect(location)}
            >
              <strong>{location.name}</strong>
              <span>{location.country}</span>
              <span>Now {formatTemp(location.current.temperatureC)}</span>
              <span>Avg7 {formatTemp(location.sevenDay.avgTempC)}</span>
              <span>Sun7 {formatHours(location.sevenDay.avgSunHours)}</span>
            </button>
            <button
              type="button"
              className="favorite-remove"
              onClick={() => onRemove(location.id)}
              aria-label={`Remove ${location.name} from favorites`}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
