// Daily keep-alive for the free Supabase project (run by Vercel Cron, see vercel.json).
// Calls the tiny public.ping() function from supabase/06_keepalive.sql so the database never idles into a pause.
export default async function handler(req, res) {
  // Vercel Cron sends this header when CRON_SECRET is set; reject anyone else poking the endpoint.
  if (process.env.CRON_SECRET && req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ ok: false, error: 'unauthorized' })
  }
  const url = process.env.VITE_SUPABASE_URL
  const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) return res.status(500).json({ ok: false, error: 'Supabase env vars missing' })

  try {
    const r = await fetch(`${url}/rest/v1/rpc/ping`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: '{}',
    })
    const body = await r.text()
    return res.status(r.ok ? 200 : 502).json({ ok: r.ok, status: r.status, pingedAt: r.ok ? JSON.parse(body) : undefined })
  } catch (e) {
    return res.status(502).json({ ok: false, error: e instanceof Error ? e.message : 'ping failed' })
  }
}
