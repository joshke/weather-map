import type { MapViewport, WeatherLocation } from '../types/weather'

export const REGION_OPTIONS = [
  'All Europe',
  'Mediterranean',
  'Nordics',
  'Western Europe',
  'Central Europe',
  'Eastern Europe',
  'Balkans',
] as const

export type RegionOption = (typeof REGION_OPTIONS)[number]

const COUNTRY_TO_REGION: Record<string, RegionOption> = {
  Portugal: 'Mediterranean',
  Spain: 'Mediterranean',
  France: 'Western Europe',
  'United Kingdom': 'Western Europe',
  Ireland: 'Western Europe',
  Netherlands: 'Western Europe',
  Belgium: 'Western Europe',
  Luxembourg: 'Western Europe',
  Germany: 'Central Europe',
  Switzerland: 'Central Europe',
  Austria: 'Central Europe',
  Italy: 'Mediterranean',
  Malta: 'Mediterranean',
  Iceland: 'Nordics',
  Norway: 'Nordics',
  Sweden: 'Nordics',
  Finland: 'Nordics',
  Denmark: 'Nordics',
  Poland: 'Eastern Europe',
  Czechia: 'Central Europe',
  Slovakia: 'Central Europe',
  Hungary: 'Central Europe',
  Slovenia: 'Balkans',
  Croatia: 'Balkans',
  'Bosnia and Herzegovina': 'Balkans',
  Serbia: 'Balkans',
  Montenegro: 'Balkans',
  Albania: 'Balkans',
  'North Macedonia': 'Balkans',
  Kosovo: 'Balkans',
  Greece: 'Mediterranean',
  Bulgaria: 'Eastern Europe',
  Romania: 'Eastern Europe',
  Moldova: 'Eastern Europe',
  Ukraine: 'Eastern Europe',
  Belarus: 'Eastern Europe',
  Lithuania: 'Eastern Europe',
  Latvia: 'Eastern Europe',
  Estonia: 'Eastern Europe',
  Russia: 'Eastern Europe',
  Turkey: 'Mediterranean',
  Cyprus: 'Mediterranean',
  Georgia: 'Eastern Europe',
}

export const getRegionForCountry = (country: string): RegionOption => {
  return COUNTRY_TO_REGION[country] ?? 'All Europe'
}

export const getCountryOptions = (locations: WeatherLocation[]): string[] => {
  return [...new Set(locations.map((location) => location.country))].sort((a, b) =>
    a.localeCompare(b),
  )
}

export const filterLocations = (
  locations: WeatherLocation[],
  region: RegionOption,
  country: string,
): WeatherLocation[] => {
  return locations.filter((location) => {
    if (region !== 'All Europe' && getRegionForCountry(location.country) !== region) {
      return false
    }

    if (country !== 'All' && location.country !== country) {
      return false
    }

    return true
  })
}

type ScopeDetection = {
  region: RegionOption
  country: string
  visibleCount: number
}

const isInBounds = (
  lat: number,
  lon: number,
  bounds: MapViewport['bounds'],
): boolean => {
  return (
    lat >= bounds.south &&
    lat <= bounds.north &&
    lon >= bounds.west &&
    lon <= bounds.east
  )
}

const toDistanceSquared = (latA: number, lonA: number, latB: number, lonB: number): number => {
  const latDelta = latA - latB
  const lonDelta = (lonA - lonB) * Math.cos((((latA + latB) / 2) * Math.PI) / 180)
  return latDelta * latDelta + lonDelta * lonDelta
}

const toDominantKey = <T extends string>(entries: Map<T, number>): T | null => {
  let winner: T | null = null
  let winnerCount = -1

  for (const [key, count] of entries) {
    if (count > winnerCount) {
      winner = key
      winnerCount = count
    }
  }

  return winner
}

export const detectViewportScope = (
  locations: WeatherLocation[],
  viewport: MapViewport,
): ScopeDetection => {
  if (locations.length === 0) {
    return {
      region: 'All Europe',
      country: 'All',
      visibleCount: 0,
    }
  }

  const visible = locations.filter((location) =>
    isInBounds(location.location.lat, location.location.lon, viewport.bounds),
  )

  const candidateLocations = visible.length > 0
    ? visible
    : [locations.reduce((closest, location) => {
        const currentDistance = toDistanceSquared(
          location.location.lat,
          location.location.lon,
          viewport.center.lat,
          viewport.center.lon,
        )
        const closestDistance = toDistanceSquared(
          closest.location.lat,
          closest.location.lon,
          viewport.center.lat,
          viewport.center.lon,
        )

        return currentDistance < closestDistance ? location : closest
      })]

  const regionCounts = new Map<RegionOption, number>()
  for (const location of candidateLocations) {
    const region = getRegionForCountry(location.country)
    regionCounts.set(region, (regionCounts.get(region) ?? 0) + 1)
  }

  const dominantRegion = toDominantKey(regionCounts) ?? 'All Europe'
  const regionLocations = candidateLocations.filter(
    (location) => getRegionForCountry(location.country) === dominantRegion,
  )

  const countryCounts = new Map<string, number>()
  for (const location of regionLocations) {
    countryCounts.set(location.country, (countryCounts.get(location.country) ?? 0) + 1)
  }

  const dominantCountry = toDominantKey(countryCounts)
  const dominantCountryCount = dominantCountry ? (countryCounts.get(dominantCountry) ?? 0) : 0
  const dominantCountryShare = regionLocations.length > 0
    ? dominantCountryCount / regionLocations.length
    : 0

  const shouldPinCountry =
    dominantCountry !== null &&
    viewport.zoom >= 6 &&
    dominantCountryShare >= 0.65 &&
    regionLocations.length <= 28

  return {
    region: dominantRegion,
    country: shouldPinCountry && dominantCountry ? dominantCountry : 'All',
    visibleCount: visible.length,
  }
}
