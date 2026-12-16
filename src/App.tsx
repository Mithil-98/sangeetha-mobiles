import { MotionConfig } from 'motion/react'
import { SiteLayout } from './layouts/SiteLayout'
import { DesignPreviewPage } from './pages/DesignPreviewPage'

function App() {
  return (
    // reducedMotion="user" turns animations off for visitors who have
    // "reduce motion" enabled in their operating system.
    <MotionConfig reducedMotion="user">
      <SiteLayout>
        <DesignPreviewPage />
      </SiteLayout>
    </MotionConfig>
  )
}

export default App
