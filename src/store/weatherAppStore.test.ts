import { useWeatherAppStore } from './weatherAppStore'
import type { WeatherLocation } from '../types/weather'

const makeLocation = (id: string, lat: number, lon: number): WeatherLocation => ({
  id,
  name: id,
  country: 'Testland',
  location: { lat, lon },
  current: {
    temperatureC: 20,
    weatherCode: 0,
    isDay: true,
    cloudCoverPct: 10,
    windKph: 5,
  },
  sevenDay: {
    avgTempC: 21,
    avgSunHours: 7,
    totalSunHours: 49,
    dailyTempsC: [21, 21, 21, 21, 21, 21, 21],
    dailyMinTempsC: [17, 17, 17, 17, 17, 17, 17],
    dailyMaxTempsC: [24, 24, 24, 24, 24, 24, 24],
    dailySunHours: [7, 7, 7, 7, 7, 7, 7],
    dailyWeatherCodes: [0, 0, 0, 0, 0, 0, 0],
  },
  score: 0.8,
})

const resetStore = () => {
  useWeatherAppStore.setState({
    showCityLayer: true,
    showHeatLayer: true,
    heatMetric: 'currentTemp',
    heatFrame: 0,
    playing: false,
    sidebarOpen: false,
    detailCardClosed: false,
    selectedLocation: null,
    focusLocation: null,
    favoriteIds: [],
    lastViewport: null,
  })
}

describe('useWeatherAppStore', () => {
  beforeEach(() => {
    resetStore()
  })

  it('selectLocation syncs selected, focus and panel flags', () => {
    const location = makeLocation('alpha', 48.8, 2.3)

    useWeatherAppStore.setState({
      sidebarOpen: true,
      detailCardClosed: true,
    })
    useWeatherAppStore.getState().selectLocation(location)

    const state = useWeatherAppStore.getState()
    expect(state.selectedLocation?.id).toBe('alpha')
    expect(state.focusLocation).toEqual(location.location)
    expect(state.sidebarOpen).toBe(false)
    expect(state.detailCardClosed).toBe(false)
  })

  it('disabling heat layer pauses playback', () => {
    useWeatherAppStore.setState({ playing: true, showHeatLayer: true })
    useWeatherAppStore.getState().setShowHeatLayer(false)

    const state = useWeatherAppStore.getState()
    expect(state.showHeatLayer).toBe(false)
    expect(state.playing).toBe(false)
  })

  it('toggles favorites by location id', () => {
    const state = useWeatherAppStore.getState()

    state.toggleFavorite('alpha')
    expect(useWeatherAppStore.getState().favoriteIds).toEqual(['alpha'])

    state.toggleFavorite('alpha')
    expect(useWeatherAppStore.getState().favoriteIds).toEqual([])
  })
})
