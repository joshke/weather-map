import { create } from 'zustand'
import type { HeatMetric, LatLon, MapViewport, WeatherLocation } from '../types/weather'

type WeatherAppState = {
  showCityLayer: boolean
  showHeatLayer: boolean
  heatMetric: HeatMetric
  heatFrame: number
  playing: boolean
  sidebarOpen: boolean
  detailCardClosed: boolean
  selectedLocation: WeatherLocation | null
  focusLocation: LatLon | null
  favoriteIds: string[]
  lastViewport: MapViewport | null
  setShowCityLayer: (next: boolean) => void
  setShowHeatLayer: (next: boolean) => void
  setHeatMetric: (metric: HeatMetric) => void
  setHeatFrame: (frame: number) => void
  advanceHeatFrame: () => void
  setPlaying: (next: boolean) => void
  togglePlaying: () => void
  setSidebarOpen: (open: boolean) => void
  toggleSidebar: () => void
  openDetailCard: () => void
  closeDetailCard: () => void
  setSelectedLocation: (location: WeatherLocation | null) => void
  setFocusLocation: (point: LatLon | null) => void
  selectLocation: (location: WeatherLocation) => void
  setLastViewport: (viewport: MapViewport) => void
  toggleFavorite: (locationId: string) => void
  removeFavorite: (locationId: string) => void
}

const clampFrame = (frame: number): number => {
  if (Number.isNaN(frame) || !Number.isFinite(frame)) {
    return 0
  }
  return Math.min(7, Math.max(0, Math.round(frame)))
}

export const useWeatherAppStore = create<WeatherAppState>((set, get) => ({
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
  setShowCityLayer: (next) => {
    set({ showCityLayer: next })
  },
  setShowHeatLayer: (next) => {
    if (!next) {
      set({ showHeatLayer: false, playing: false })
      return
    }

    set({ showHeatLayer: true })
  },
  setHeatMetric: (metric) => {
    set({ heatMetric: metric })
  },
  setHeatFrame: (frame) => {
    set({ heatFrame: clampFrame(frame) })
  },
  advanceHeatFrame: () => {
    set((state) => ({ heatFrame: state.heatFrame >= 7 ? 0 : state.heatFrame + 1 }))
  },
  setPlaying: (next) => {
    if (!get().showHeatLayer && next) {
      set({ playing: false })
      return
    }
    set({ playing: next })
  },
  togglePlaying: () => {
    set((state) => ({
      playing: state.showHeatLayer ? !state.playing : false,
    }))
  },
  setSidebarOpen: (open) => {
    set({ sidebarOpen: open })
  },
  toggleSidebar: () => {
    set((state) => ({ sidebarOpen: !state.sidebarOpen }))
  },
  openDetailCard: () => {
    set({ detailCardClosed: false })
  },
  closeDetailCard: () => {
    set({ detailCardClosed: true })
  },
  setSelectedLocation: (location) => {
    set({ selectedLocation: location })
  },
  setFocusLocation: (point) => {
    set({ focusLocation: point })
  },
  selectLocation: (location) => {
    set({
      selectedLocation: location,
      focusLocation: location.location,
      sidebarOpen: false,
      detailCardClosed: false,
    })
  },
  setLastViewport: (viewport) => {
    set({ lastViewport: viewport })
  },
  toggleFavorite: (locationId) => {
    set((state) => ({
      favoriteIds: state.favoriteIds.includes(locationId)
        ? state.favoriteIds.filter((id) => id !== locationId)
        : [...state.favoriteIds, locationId],
    }))
  },
  removeFavorite: (locationId) => {
    set((state) => ({
      favoriteIds: state.favoriteIds.filter((id) => id !== locationId),
    }))
  },
}))
