// Account data and actions, built on TanStack Query. The signed-in customer
// is cached under one key, so the header, checkout and account pages all
// update together when someone signs in or out.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  fetchMyOrder,
  fetchMyOrders,
  fetchSession,
  register,
  signIn,
  signOut,
} from '../services/accountService'
import { clearSearchHistory } from '../store/searchHistoryStore'
import { clearRecentlyViewed } from '../store/recentlyViewedStore'
import type { SessionInfo } from '../types/account'

const SESSION_KEY = ['session'] as const
const MY_ORDERS_KEY = ['my-orders'] as const

export function useSession() {
  const query = useQuery({
    queryKey: SESSION_KEY,
    queryFn: ({ signal }) => fetchSession(signal),
    staleTime: 5 * 60 * 1000,
  })
  return { ...query, customer: query.data?.customer ?? null }
}

/** After signing in or creating an account: remember who is signed in. */
function useSignedIn() {
  const queryClient = useQueryClient()
  return (session: SessionInfo) => {
    queryClient.setQueryData(SESSION_KEY, session)
    queryClient.removeQueries({ queryKey: MY_ORDERS_KEY })
  }
}

export function useSignIn() {
  const onSuccess = useSignedIn()
  return useMutation({ mutationFn: signIn, onSuccess })
}

export function useRegister() {
  const onSuccess = useSignedIn()
  return useMutation({ mutationFn: register, onSuccess })
}

export function useSignOut() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: signOut,
    onSuccess: () => {
      queryClient.setQueryData<SessionInfo>(SESSION_KEY, { customer: null })
      // Forget the previous customer's orders, so the next person can't see them.
      queryClient.removeQueries({ queryKey: MY_ORDERS_KEY })
      // Same for recent searches and recently viewed phones on this device.
      clearSearchHistory()
      clearRecentlyViewed()
    },
  })
}

export function useMyOrders(enabled: boolean) {
  return useQuery({
    queryKey: MY_ORDERS_KEY,
    queryFn: ({ signal }) => fetchMyOrders(signal),
    enabled,
  })
}

export function useMyOrder(orderNumber: string, enabled: boolean) {
  return useQuery({
    queryKey: [...MY_ORDERS_KEY, orderNumber],
    queryFn: ({ signal }) => fetchMyOrder(orderNumber, signal),
    enabled,
  })
}

/** Call after placing an order, so "My orders" shows it. */
export function useRefreshMyOrders() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: MY_ORDERS_KEY })
}
