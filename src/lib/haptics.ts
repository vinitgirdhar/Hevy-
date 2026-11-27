// iOS Safari has no vibrate API, but toggling an <input switch> (iOS 18+) fires the system haptic.
let label: HTMLLabelElement | null = null

export function haptic(): void {
  try {
    if (navigator.vibrate) {
      navigator.vibrate(8)
      return
    }
    if (!label) {
      const input = document.createElement('input')
      input.type = 'checkbox'
      input.setAttribute('switch', '')
      input.id = '__haptic'
      input.style.display = 'none'
      label = document.createElement('label')
      label.htmlFor = '__haptic'
      label.style.display = 'none'
      document.body.append(input, label)
    }
    label.click()
  } catch {
    // haptics are a nicety; never break a tap over them
  }
}
