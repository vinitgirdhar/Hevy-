import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'

// Vite rejects unknown Host headers; allow ngrok tunnels for phone testing.
const tunnelHosts = ['.ngrok-free.app', '.ngrok.app', '.ngrok-free.dev', '.ngrok.io']

// Build number = the service worker's shell version (hevy-shell-vNNN), bumped once per release.
// It ships with every deploy, so About shows the same number on every device running that release.
function buildNumber(): number {
  const m = readFileSync('public/sw.js', 'utf8').match(/hevy-shell-v(\d+)/)
  if (!m) throw new Error('public/sw.js: SHELL version (hevy-shell-vNNN) not found')
  return Number(m[1])
}

export default defineConfig(() => {
  const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }
  return {
    plugins: [react()],
    define: { __BUILD__: JSON.stringify(`${pkg.version} (${buildNumber()})`) },
    server: { allowedHosts: tunnelHosts },
    preview: { allowedHosts: tunnelHosts },
  }
})
