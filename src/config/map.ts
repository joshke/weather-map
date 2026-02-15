import type { LatLngBoundsExpression, LatLngExpression } from 'leaflet'

export const EUROPE_BOUNDS: LatLngBoundsExpression = [
  [34, -25],
  [72, 45],
]

export const EUROPE_CENTER: LatLngExpression = [50.5, 12.5]

export const EUROPE_MIN_ZOOM = 3
export const EUROPE_MAX_ZOOM = 9

export const HEATMAP_GRID_STEP = 2.25
export const HEATMAP_RENDER_STEP = 0.4
