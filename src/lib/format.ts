export const formatTemp = (value: number): string => `${value.toFixed(1)}°C`

export const formatHours = (value: number): string => `${value.toFixed(1)} h`

export const clamp = (value: number, min: number, max: number): number => {
  return Math.min(max, Math.max(min, value))
}
