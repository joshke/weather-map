import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { searchLocations } from '../lib/openMeteoClient'

const SEARCH_STALE_TIME_MS = 24 * 60 * 60 * 1000

const useDebouncedValue = (value: string, delayMs: number): string => {
  const [debounced, setDebounced] = useState(value)

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setDebounced(value)
    }, delayMs)

    return () => {
      window.clearTimeout(timeout)
    }
  }, [value, delayMs])

  return debounced
}

export const useSearch = (query: string) => {
  const debouncedQuery = useDebouncedValue(query, 300)

  return useQuery({
    queryKey: ['search', debouncedQuery],
    staleTime: SEARCH_STALE_TIME_MS,
    enabled: debouncedQuery.trim().length >= 2,
    queryFn: async () => {
      return searchLocations(debouncedQuery)
    },
  })
}
