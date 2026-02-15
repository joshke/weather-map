import { fireEvent, render, screen } from '@testing-library/react'
import { LayerControls } from './LayerControls'
import { useWeatherAppStore } from '../store/weatherAppStore'

describe('LayerControls', () => {
  beforeEach(() => {
    useWeatherAppStore.setState({
      showCityLayer: true,
      showHeatLayer: true,
      heatMetric: 'currentTemp',
      heatFrame: 0,
      playing: false,
    })
  })

  it('toggles layer checkboxes and updates heat metric', () => {
    render(<LayerControls />)

    fireEvent.click(screen.getByRole('button', { name: 'Layers' }))

    fireEvent.click(screen.getByLabelText('City bubbles'))
    expect(useWeatherAppStore.getState().showCityLayer).toBe(false)

    fireEvent.click(screen.getByLabelText('Heatmap'))
    expect(useWeatherAppStore.getState().showHeatLayer).toBe(false)

    fireEvent.change(screen.getByLabelText('Heat metric'), {
      target: { value: 'sunshine7d' },
    })
    expect(useWeatherAppStore.getState().heatMetric).toBe('sunshine7d')

    fireEvent.change(screen.getByRole('slider'), {
      target: { value: '4' },
    })
    expect(useWeatherAppStore.getState().heatFrame).toBe(4)

    fireEvent.click(screen.getByRole('button', { name: 'Play 7-Day Loop' }))
    expect(useWeatherAppStore.getState().playing).toBe(false)

    fireEvent.click(screen.getByLabelText('Heatmap'))
    fireEvent.click(screen.getByRole('button', { name: 'Play 7-Day Loop' }))
    expect(useWeatherAppStore.getState().playing).toBe(true)
  })
})
