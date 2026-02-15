import { useMemo, useState } from 'react'
import { useSearch } from '../hooks/useSearch'
import type { GeocodeResult } from '../types/weather'

type SearchBoxProps = {
  onSelect: (location: GeocodeResult) => void
}

const formatResult = (result: GeocodeResult): string => {
  if (result.admin1) {
    return `${result.name}, ${result.admin1}, ${result.country}`
  }
  return `${result.name}, ${result.country}`
}

export const SearchBox = ({ onSelect }: SearchBoxProps) => {
  const [query, setQuery] = useState('')
  const { data = [], isLoading, isError, error } = useSearch(query)

  const visibleResults = useMemo(() => {
    return data.slice(0, 8)
  }, [data])

  return (
    <section className="panel search-box" aria-label="Search cities">
      <h2>Search</h2>
      <input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Find a city in Europe"
        autoComplete="off"
        aria-label="Find a city"
      />

      {query.trim().length >= 2 && isLoading ? <p className="hint">Searching…</p> : null}
      {isError ? <p className="error">{(error as Error).message}</p> : null}

      {visibleResults.length > 0 ? (
        <ul className="result-list" role="listbox" aria-label="Search results">
          {visibleResults.map((result) => (
            <li key={result.id}>
              <button type="button" onClick={() => onSelect(result)}>
                {formatResult(result)}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}
