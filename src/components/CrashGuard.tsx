import { Component, type ReactNode } from 'react'

/**
 * If a screen ever throws while drawing, show a calm way back instead of a black screen.
 * Your data is untouched (it lives in storage, not in the crashed screen), so a reload brings everything back.
 */
export class CrashGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="crash">
        <b>Something went wrong</b>
        <span>Your workouts are safe. Reload to carry on.</span>
        <button className="btn" onClick={() => location.reload()}>
          Reload
        </button>
      </div>
    )
  }
}
