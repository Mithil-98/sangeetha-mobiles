import { QueryClientProvider } from '@tanstack/react-query'
import { MotionConfig } from 'motion/react'
import { RouterProvider } from 'react-router/dom'
import { queryClient } from './lib/queryClient'
import { router } from './router'

function App() {
  return (
    // QueryClientProvider makes the data cache available to every page.
    <QueryClientProvider client={queryClient}>
      {/* reducedMotion="user" turns animations off for visitors who have
          "reduce motion" enabled in their operating system. */}
      <MotionConfig reducedMotion="user">
        <RouterProvider router={router} />
      </MotionConfig>
    </QueryClientProvider>
  )
}

export default App
