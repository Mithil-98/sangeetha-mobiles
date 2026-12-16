import { QueryClient } from '@tanstack/react-query'
import { ApiError } from '../services/apiClient'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Treat data as fresh for a minute before re-fetching in the background.
      staleTime: 60_000,
      // Retry network hiccups and server errors, but not "not found" or
      // "bad request": asking again will not change the answer.
      retry: (failureCount, error) => {
        if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false
        return failureCount < 2
      },
    },
  },
})
