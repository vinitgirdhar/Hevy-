// Playground for every Glass Kit component. In this repo: `npm run dev`, then open /components/demo/
import { useState, type CSSProperties } from 'react'
import { createRoot } from 'react-dom/client'
import { GlassDiv, HoldReorder, HueSlider, Segmented, SwipeRow, TabBar } from '../index'
import '../glass.css'

const page: CSSProperties = {
  position: 'relative',
  minHeight: '100dvh',
  margin: 0,
  padding: '24px 16px 120px',
  display: 'grid',
  gap: 24,
  alignContent: 'start',
  maxWidth: 480,
  marginInline: 'auto',
  color: 'var(--text)',
  fontFamily: '-apple-system, system-ui, sans-serif',
}
const card: CSSProperties = { padding: '14px 16px', background: 'var(--surface)' }

function Demo() {
  const [tab, setTab] = useState<'home' | 'search' | 'me'>('home')
  const [unit, setUnit] = useState<'kg' | 'lb'>('kg')
  const [theme, setTheme] = useState<'dark' | 'light'>('dark')
  const [accent, setAccent] = useState('#e4ff3a')
  const [rows, setRows] = useState(['Bench press', 'Squat', 'Deadlift', 'Overhead press', 'Row'])

  document.documentElement.dataset.theme = theme
  document.documentElement.style.setProperty('--accent', accent)
  document.body.style.margin = '0'
  document.body.style.background = theme === 'dark' ? 'radial-gradient(circle at 30% 10%, #3a2a6b, #000 70%)' : 'radial-gradient(circle at 30% 10%, #ffd6a5, #f2f2f7 70%)'

  return (
    <div style={page}>
      <h1 style={{ margin: 0 }}>Glass Kit</h1>
      <Segmented value={theme} options={[['dark', 'Dark'], ['light', 'Light']]} onChange={setTheme} />
      <Segmented value={unit} size="sm" options={[['kg', 'kg'], ['lb', 'lb']]} onChange={setUnit} />
      <HueSlider value={accent} onChange={setAccent} />
      <GlassDiv className="glass" style={{ padding: 16, borderRadius: 22 }}>
        Liquid glass surface
      </GlassDiv>
      <div style={{ borderRadius: 22, overflow: 'hidden' }}>
        {['Swipe me left', 'Or right'].map((t) => (
          <SwipeRow
            key={t}
            start={{ label: 'Pin', icon: null, color: '#3d8bff', onTrigger: () => alert('Pinned ' + t) }}
            end={{ label: 'Delete', icon: null, color: '#ff453a', destructive: true, onTrigger: () => alert('Deleted ' + t) }}
          >
            <div style={card}>{t}</div>
          </SwipeRow>
        ))}
      </div>
      <HoldReorder
        items={rows}
        keyOf={(r) => r}
        render={(r) => <div style={card}>{r} (hold to drag)</div>}
        onMove={(from, to) =>
          setRows((rs) => {
            const next = rs.filter((_, i) => i !== from)
            next.splice(to, 0, rs[from])
            return next
          })
        }
      />
      <TabBar
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'home', label: 'Home', icon: <span style={{ fontSize: 22 }}>⌂</span> },
          { id: 'search', label: 'Search', icon: <span style={{ fontSize: 22 }}>⌕</span> },
          { id: 'me', label: 'Me', icon: <span style={{ fontSize: 22 }}>◉</span> },
        ]}
        className="demo-fixed"
      />
      <style>{'.tabbar.demo-fixed{position:fixed}'}</style>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<Demo />)
