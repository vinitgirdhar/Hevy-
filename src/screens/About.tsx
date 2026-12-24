import { useEffect, useState } from 'react'
import { Cloud, Copy, RefreshCw } from '../components/icons'
import { NavHeader, Row, toast } from '../components/ui'
import { TILE } from '../theme'
import { supabase } from '../lib/cloud'

// __BUILD__ is "5.1.0 (143)": package.json version, service-worker release number
const [VERSION, BUILD = ''] = __BUILD__.split(' ')

/** iOS-style About page: the app icon, name and version front and centre, then the useful bits. */
export function About() {
  const [id, setId] = useState<string>()
  useEffect(() => {
    supabase?.auth.getSession().then(({ data }) => setId(data.session?.user.id))
  }, [])

  return (
    <div className="scroll about">
      <NavHeader title="" />
      <div className="about-hero">
        <img src="/icons/icon-512.png" alt="" className="about-icon" />
        <h1>HEVY</h1>
        <div className="about-version">
          Version {VERSION} <span>Build {BUILD.replace(/\D/g, '')}</span>
        </div>
      </div>

      <div className="group">
        <Row
          tint={TILE.blue}
          icon={<Cloud />}
          label="Account ID"
          sub={id ? 'Your private, anonymous ID: no email or login needed' : 'Created the first time you’re online'}
          value={id ? `${id.slice(0, 8)}…` : '—'}
          onClick={
            id
              ? () =>
                  navigator.clipboard.writeText(id).then(
                    () => toast('Account ID copied'),
                    () => toast(id),
                  )
              : undefined
          }
          chevron={!!id}
        />
        <Row tint={TILE.green} icon={<RefreshCw />} label="Reload app" sub="Picks up the newest version" chevron onClick={() => location.reload()} />
      </div>
      {id && (
        <p className="tiny" style={{ textAlign: 'center', margin: '10px 24px 0', display: 'flex', gap: 6, justifyContent: 'center', alignItems: 'center' }}>
          <Copy size={12} /> Tap the ID to copy it
        </p>
      )}

      <p className="about-foot">Made for lifting. Your workouts stay on your phone and are backed up privately.</p>
    </div>
  )
}
