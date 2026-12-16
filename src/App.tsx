import { MotionConfig } from 'motion/react'
import { RouterProvider } from 'react-router/dom'
import { router } from './router'

function App() {
  return (
    // reducedMotion="user" turns animations off for visitors who have
    // "reduce motion" enabled in their operating system.
    <MotionConfig reducedMotion="user">
      <RouterProvider router={router} />
    </MotionConfig>
  )
}

export default App
