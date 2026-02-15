import { useState } from 'react'
import type { HeatMetric } from '../types/weather'
import { useWeatherAppStore } from '../store/weatherAppStore'

const METRIC_LABELS: Record<HeatMetric, string> = {
  currentTemp: 'Current Temp',
  avgTemp7d: '7-Day Avg Temp',
  sunshine7d: '7-Day Sunshine',
}

export const LayerControls = () => {
  const [isOpen, setIsOpen] = useState(false)
  const showCityLayer = useWeatherAppStore((state) => state.showCityLayer)
  const showHeatLayer = useWeatherAppStore((state) => state.showHeatLayer)
  const heatMetric = useWeatherAppStore((state) => state.heatMetric)
  const heatFrame = useWeatherAppStore((state) => state.heatFrame)
  const playing = useWeatherAppStore((state) => state.playing)
  const setShowCityLayer = useWeatherAppStore((state) => state.setShowCityLayer)
  const setShowHeatLayer = useWeatherAppStore((state) => state.setShowHeatLayer)
  const setHeatMetric = useWeatherAppStore((state) => state.setHeatMetric)
  const setHeatFrame = useWeatherAppStore((state) => state.setHeatFrame)
  const togglePlaying = useWeatherAppStore((state) => state.togglePlaying)
  const frameLabel = heatFrame === 0 ? 'Current frame' : `Day ${heatFrame} frame`

  return (
    <div className={`layer-control-dock ${isOpen ? 'open' : ''}`}>
      <button
        type="button"
        className="layer-control-button"
        aria-expanded={isOpen}
        aria-controls="layer-controls-panel"
        onClick={() => setIsOpen((open) => !open)}
      >
        Layers
      </button>

      {isOpen ? (
        <section id="layer-controls-panel" className="panel layer-controls" aria-label="Layer controls">
          <h2>Layers</h2>

          <label className="toggle-row">
            <input
              type="checkbox"
              checked={showCityLayer}
              onChange={(event) => setShowCityLayer(event.target.checked)}
            />
            <span>City bubbles</span>
          </label>

          <label className="toggle-row">
            <input
              type="checkbox"
              checked={showHeatLayer}
              onChange={(event) => setShowHeatLayer(event.target.checked)}
            />
            <span>Heatmap</span>
          </label>

          <label className="field">
            <span>Heat metric</span>
            <select
              value={heatMetric}
              onChange={(event) => setHeatMetric(event.target.value as HeatMetric)}
              disabled={!showHeatLayer}
            >
              {(Object.keys(METRIC_LABELS) as HeatMetric[]).map((metric) => (
                <option key={metric} value={metric}>
                  {METRIC_LABELS[metric]}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>{frameLabel}</span>
            <input
              type="range"
              min={0}
              max={7}
              step={1}
              value={heatFrame}
              disabled={!showHeatLayer}
              onChange={(event) => setHeatFrame(Number(event.target.value))}
            />
          </label>

          <button
            type="button"
            className="playback-toggle"
            disabled={!showHeatLayer}
            onClick={togglePlaying}
          >
            {playing ? 'Pause Playback' : 'Play 7-Day Loop'}
          </button>
        </section>
      ) : null}
    </div>
  )
}
