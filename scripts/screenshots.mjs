// Captures the README screenshots from the running dev server (npm run dev) with demo data.
// Usage: node scripts/screenshots.mjs [baseUrl]   — uses your installed Chrome/Edge, no browser download.
import { chromium } from 'playwright-core'
import { existsSync, mkdirSync } from 'node:fs'

const BASE = process.argv[2] ?? 'http://localhost:5173'
const OUT = 'docs/screenshots'
const browsers = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
]
const executablePath = browsers.find((p) => existsSync(p))
if (!executablePath) throw new Error('No Chrome/Edge found')
mkdirSync(OUT, { recursive: true })

const browser = await chromium.launch({ executablePath })
const page = await browser.newPage({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, colorScheme: 'dark', isMobile: true, hasTouch: true })
const wait = (ms) => page.waitForTimeout(ms)

// fresh profile that skips onboarding, then demo history
await page.goto(BASE)
await page.evaluate(() => {
  localStorage.clear()
  localStorage.setItem(
    'viva-heavy',
    JSON.stringify({
      state: { profile: { name: 'Alex', weeklyGoal: 4, theme: 'dark', accent: 'yellow', restSeconds: 90, bodyModel: 'male', onboarded: true } },
      version: 1,
    }),
  )
})
await page.reload()
await wait(3200)
await page.evaluate(async () => {
  const m = await import('/src/store.ts')
  m.useStore.getState().loadDemo()
})
await wait(600)

const tab = async (label) => {
  await page.locator('.tab', { hasText: label }).click()
  await wait(900)
}
const shot = async (name) => {
  await wait(700)
  await page.screenshot({ path: `${OUT}/${name}.png` })
  console.log('saved', name)
}

await tab('Sets')
await shot('01-workouts')

await tab('Body')
await shot('02-recovery')

await tab('Today')
await shot('03-today')

await tab('Sessions')
await shot('04-sessions')

await tab('Sets')
await page.locator('.row', { hasText: 'Upper2' }).first().click()
await wait(900)
await shot('05-workout')

await page.locator('.ex-row', { hasText: 'Incline Dumbbell Press' }).click()
await wait(1000)
await shot('06-exercise')

await page.locator('.fab').click()
await wait(900)
await shot('07-record-set')

await browser.close()
