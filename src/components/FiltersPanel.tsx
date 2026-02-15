import type { RegionOption } from '../lib/regions'
import { REGION_OPTIONS } from '../lib/regions'

type FiltersPanelProps = {
  region: RegionOption
  country: string
  countries: string[]
  autoDetected?: boolean
  autoHint?: string
  onRegionChange: (region: RegionOption) => void
  onCountryChange: (country: string) => void
}

export const FiltersPanel = ({
  region,
  country,
  countries,
  autoDetected = false,
  autoHint,
  onRegionChange,
  onCountryChange,
}: FiltersPanelProps) => {
  return (
    <section className="panel filters-panel" aria-label="Travel filters">
      <h2>Scope</h2>
      {autoDetected ? <p className="scope-note">{autoHint ?? 'Auto-detected from current map view'}</p> : null}

      <label className="field">
        <span>Region</span>
        <select
          value={region}
          disabled={autoDetected}
          onChange={(event) => onRegionChange(event.target.value as RegionOption)}
        >
          {REGION_OPTIONS.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </label>

      <label className="field">
        <span>Country</span>
        <select
          value={country}
          disabled={autoDetected}
          onChange={(event) => onCountryChange(event.target.value)}
        >
          <option value="All">All</option>
          {countries.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </label>
    </section>
  )
}
