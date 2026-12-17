import { Component, type ReactNode } from 'react'

interface GlobeBoundaryProps {
  onError: () => void
  children: ReactNode
}

/**
 * Catches anything the 3D globe throws (no WebGL, a failed chunk download,
 * a driver problem) so the page falls back to the 2D list instead of breaking.
 */
export class GlobeBoundary extends Component<GlobeBoundaryProps, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch() {
    this.props.onError()
  }

  render() {
    return this.state.failed ? null : this.props.children
  }
}
