# Europe Weather Scout

Interactive full-screen Europe weather explorer built with Next.js + React + TypeScript.

## Features

- Full Europe map as the main canvas with a modern iOS-style glass sidebar
- Sidebar "Top Picks" list (clickable bars) showing:
  - Current temperature
  - 7-day average temperature
  - 7-day average sunshine
- Two map layers:
  - City bubble layer (size by travel score, color by current temperature)
  - Interpolated heatmap layer
- Heatmap metric switching:
  - Current temperature
  - 7-day average temperature
  - 7-day average sunshine
- Click any map point to fetch current + 7-day weather summary
- Search by city and jump directly to it

## Backend Cache Proxy

Server-side proxy routes in Next.js:

- `GET /api/weather/forecast`
- `GET /api/weather/geocode`

Proxy behavior:

- Forwards requests to Open-Meteo upstream APIs
- Caches responses in server memory (TTL-based)
- Returns cache metadata header: `x-weather-cache: HIT|MISS`
- Adds aggressive cache hints:
  - Forecast route: `s-maxage=900`, `stale-while-revalidate=3600`
  - Geocode route: `s-maxage=86400`, `stale-while-revalidate=172800`

Client-side caching is also enabled via React Query:

- City weather stale time: 30 minutes
- Heat grid stale time: 60 minutes
- Search stale time: 24 hours

## Data Source

Public Open-Meteo APIs (no API key required):

- Forecast upstream: `https://api.open-meteo.com/v1/forecast`
- Geocode upstream: `https://geocoding-api.open-meteo.com/v1/search`

## Scripts

- `npm run dev` - start Next.js development server
- `npm run lint` - run ESLint
- `npm run test` - run Vitest suite
- `npm run build` - production build (`next build`)
- `npm run start` - serve production build

## Notes

- Units are metric (Celsius, km/h, sunshine hours)
- Ranking formula is balanced:
  - `score = 0.5 * normalizedAvgTemp + 0.5 * normalizedAvgSunshine`

## License

This project is licensed under the MIT License. See the [LICENSE](./LICENSE) file for details.
