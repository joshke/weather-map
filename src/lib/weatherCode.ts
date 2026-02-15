type WeatherCodeInfo = {
  label: string
  sunnyFactor: number
}

const WEATHER_CODE_MAP: Record<number, WeatherCodeInfo> = {
  0: { label: 'Clear sky', sunnyFactor: 1 },
  1: { label: 'Mainly clear', sunnyFactor: 0.85 },
  2: { label: 'Partly cloudy', sunnyFactor: 0.7 },
  3: { label: 'Overcast', sunnyFactor: 0.4 },
  45: { label: 'Fog', sunnyFactor: 0.25 },
  48: { label: 'Depositing rime fog', sunnyFactor: 0.2 },
  51: { label: 'Light drizzle', sunnyFactor: 0.3 },
  53: { label: 'Moderate drizzle', sunnyFactor: 0.25 },
  55: { label: 'Dense drizzle', sunnyFactor: 0.2 },
  56: { label: 'Light freezing drizzle', sunnyFactor: 0.2 },
  57: { label: 'Dense freezing drizzle', sunnyFactor: 0.15 },
  61: { label: 'Slight rain', sunnyFactor: 0.25 },
  63: { label: 'Moderate rain', sunnyFactor: 0.2 },
  65: { label: 'Heavy rain', sunnyFactor: 0.1 },
  66: { label: 'Light freezing rain', sunnyFactor: 0.15 },
  67: { label: 'Heavy freezing rain', sunnyFactor: 0.05 },
  71: { label: 'Slight snow fall', sunnyFactor: 0.3 },
  73: { label: 'Moderate snow fall', sunnyFactor: 0.2 },
  75: { label: 'Heavy snow fall', sunnyFactor: 0.1 },
  77: { label: 'Snow grains', sunnyFactor: 0.2 },
  80: { label: 'Slight rain showers', sunnyFactor: 0.25 },
  81: { label: 'Moderate rain showers', sunnyFactor: 0.2 },
  82: { label: 'Violent rain showers', sunnyFactor: 0.1 },
  85: { label: 'Slight snow showers', sunnyFactor: 0.2 },
  86: { label: 'Heavy snow showers', sunnyFactor: 0.1 },
  95: { label: 'Thunderstorm', sunnyFactor: 0.1 },
  96: { label: 'Thunderstorm with slight hail', sunnyFactor: 0.08 },
  99: { label: 'Thunderstorm with heavy hail', sunnyFactor: 0.05 },
}

const FALLBACK: WeatherCodeInfo = {
  label: 'Unknown conditions',
  sunnyFactor: 0.35,
}

export const getWeatherCodeInfo = (code: number): WeatherCodeInfo => {
  return WEATHER_CODE_MAP[code] ?? FALLBACK
}
