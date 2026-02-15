export type LatLon = {
  lat: number
  lon: number
}

export type MapViewport = {
  center: LatLon
  bounds: {
    south: number
    north: number
    west: number
    east: number
  }
  zoom: number
}

export type HeatMetric = 'currentTemp' | 'avgTemp7d' | 'sunshine7d'

export type CurrentWeather = {
  temperatureC: number
  weatherCode: number
  isDay: boolean
  cloudCoverPct: number
  windKph: number
}

export type SevenDayStats = {
  avgTempC: number
  avgSunHours: number
  totalSunHours: number
  dailyTempsC: Array<number | null>
  dailyMinTempsC: Array<number | null>
  dailyMaxTempsC: Array<number | null>
  dailySunHours: Array<number | null>
  dailyWeatherCodes: Array<number | null>
}

export type WeatherLocation = {
  id: string
  name: string
  country: string
  location: LatLon
  current: CurrentWeather
  sevenDay: SevenDayStats
  score: number
}

export type DailyPayload = {
  temperature_2m_mean: Array<number | null>
  temperature_2m_min?: Array<number | null>
  temperature_2m_max?: Array<number | null>
  sunshine_duration: Array<number | null>
  weather_code?: Array<number | null>
}

export type ForecastPointResult = {
  location: LatLon
  timezone: string
  current: {
    temperature_2m: number
    weather_code: number
    is_day: number
    cloud_cover: number
    wind_speed_10m: number
  }
  daily: DailyPayload
}

export type GeocodeResult = {
  id: number
  name: string
  country: string
  latitude: number
  longitude: number
  admin1?: string
}
