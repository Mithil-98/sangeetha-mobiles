import { useEffect, useState } from 'react'

/**
 * The current time, refreshed every `everyMs` (default: each minute, on the
 * minute) and when the tab comes back into view. For live countdowns.
 */
export function useNow(everyMs = 60_000): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    let timer: number
    const tick = () => {
      setNow(new Date())
      const wait = everyMs >= 60_000 ? everyMs - (Date.now() % 60_000) : everyMs
      timer = window.setTimeout(tick, wait)
    }
    timer = window.setTimeout(tick, everyMs >= 60_000 ? 60_000 - (Date.now() % 60_000) : everyMs)
    const onVisible = () => {
      if (document.visibilityState === 'visible') setNow(new Date())
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [everyMs])
  return now
}
