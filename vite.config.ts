import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync, writeFileSync } from 'node:fs'

// Vite rejects unknown Host headers; allow ngrok tunnels for phone testing.
const tunnelHosts = ['.ngrok-free.app', '.ngrok.app', '.ngrok-free.dev', '.ngrok.io']

// Build number auto-increments on every production build (stored in build-number.json);
// shown in Settings → Version so you can tell which build a device runs.
function buildNumber(isBuild: boolean): number {
  const file = 'build-number.json'
  let n = 0
  try {
    n = JSON.parse(readFileSync(file, 'utf8')).build ?? 0
  } catch {
    // first build
  }
  if (isBuild) writeFileSync(file, JSON.stringify({ build: ++n }, null, 2) + '\n')
  return n
}

export default defineConfig(({ command }) => {
  const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }
  return {
    plugins: [react()],
    define: { __BUILD__: JSON.stringify(`${pkg.version} (${buildNumber(command === 'build')})`) },
    server: { allowedHosts: tunnelHosts },
    preview: { allowedHosts: tunnelHosts },
  }
})
