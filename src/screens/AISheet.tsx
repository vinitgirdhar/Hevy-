import { useMemo, useState } from 'react'
import { BarChart3, ChevronDown, ClipboardList, Copy, HeartPulse, MessageCircle, PenLine, Sparkles, TrendingUp, Wand2, Zap } from 'lucide-react'
import { useStore } from '../store'
import { NavHeader, Segmented, toast } from '../components/ui'
import { buildAIPrompt, sendToAI, type AITarget } from '../lib/exporters'
import { haptic } from '../lib/haptics'
import { TILE } from '../theme'
import { PLAN_FORMAT, awaitPlan, isAwaitingPlan } from '../lib/planImport'
import { useNav } from '../nav'

type Intent = 'analysis' | 'plateau' | 'progress' | 'plan' | 'recovery' | 'custom'

// ponytail: presets live here for now; move to the backend alongside programs if they need editing remotely.
const INTENTS: Array<{ id: Intent; title: string; sub: string; icon: typeof Zap; color: string; ask: string }> = [
  {
    id: 'analysis',
    title: 'Full analysis',
    sub: 'Progress, weak points, balance',
    icon: BarChart3,
    color: TILE.blue,
    ask: 'Analyse my progress, weak points, recovery and volume balance per muscle. Be specific and reference my actual numbers, then give me a concrete plan for next week with sets, reps and target weights.',
  },
  {
    id: 'plateau',
    title: 'Break a plateau',
    sub: 'Stuck lifts & what to change',
    icon: Zap,
    color: TILE.orange,
    ask: 'I feel stuck. Find which lifts have stalled (flat or falling estimated 1RM), explain the most likely causes from my log (volume, intensity, frequency, recovery), and give me a 4-week plan to break through with exact sets, reps, loads and a deload if needed.',
  },
  {
    id: 'progress',
    title: 'Progress faster',
    sub: 'Next targets for every lift',
    icon: TrendingUp,
    color: TILE.green,
    ask: 'Give me a progressive-overload plan: for each exercise I do, set next session’s target weight and reps based on my recent sets, and tell me when to add weight versus reps.',
  },
  {
    id: 'plan',
    title: 'New plan',
    sub: 'Fresh weekly program',
    icon: ClipboardList,
    color: TILE.violet,
    ask: 'Design a new weekly training program for me based on my log: keep what works, fix muscle-volume gaps, and lay out each day with exercises, sets, reps, rest and starting weights.',
  },
  {
    id: 'recovery',
    title: 'Recovery check',
    sub: 'Am I overdoing it?',
    icon: HeartPulse,
    color: TILE.red,
    ask: 'Look at my recovery percentages, weekly sets per muscle and session frequency. Tell me if I’m under- or over-training anything and what to train today and over the next 3 days.',
  },
  { id: 'custom', title: 'Ask your own', sub: 'Write your question', icon: PenLine, color: TILE.gray, ask: '' },
]

// plans come back as workouts: these intents ask for the importable format and show the paste-back step
const BUILDS_WORKOUTS: Intent[] = ['plan', 'plateau']

export function AISheet() {
  const { profile, exercises, routines, sessions } = useStore()
  const push = useNav((s) => s.push)
  const [days, setDays] = useState<'7' | '30' | '90'>('30')
  const [intent, setIntent] = useState<Intent>(() => (isAwaitingPlan() ? 'plan' : 'analysis'))
  const builds = BUILDS_WORKOUTS.includes(intent)
  const [custom, setCustom] = useState('')
  const [showPreview, setShowPreview] = useState(false)
  const preset = INTENTS.find((i) => i.id === intent)!
  const ask = intent === 'custom' ? custom.trim() : builds ? preset.ask + '\n' + PLAN_FORMAT : preset.ask
  const prompt = useMemo(
    () => buildAIPrompt({ profile, exercises, routines, sessions }, Number(days), ask || undefined),
    [profile, exercises, routines, sessions, days, ask],
  )

  const send = (target: AITarget) => {
    if (intent === 'custom' && !custom.trim()) return toast('Type your question first')
    haptic()
    // set before leaving: coming back to HEVY then pops up "Paste your new plan" (App.tsx)
    if (builds) awaitPlan()
    const fitted = sendToAI(target, prompt)
    toast(fitted ? 'Opening chat with your log…' : 'Log copied — paste it into the chat')
  }

  return (
    <div className="scroll ai">
      <NavHeader title="AI Coach" />
      {isAwaitingPlan() && (
        <button className="card ai-await" onClick={() => push({ kind: 'planPaste' }, 'half')}>
          <Wand2 size={20} color="var(--accent-text)" />
          <span>
            <b>Got your plan from the AI?</b>
            <small>Tap to paste it and build the workouts</small>
          </span>
        </button>
      )}
      <div className="section-title">What do you want?</div>
      <div className="intent-grid">
        {INTENTS.map(({ id, title, sub, icon: Icon, color }) => (
          <button
            key={id}
            className={`intent ${intent === id ? 'on' : ''}`}
            onClick={() => {
              haptic()
              setIntent(id)
            }}
          >
            <span className="tile" style={{ background: color }}>
              <Icon />
            </span>
            <b>{title}</b>
            <span className="tiny">{sub}</span>
          </button>
        ))}
      </div>

      {intent === 'custom' && (
        <textarea
          className="field ai-ask"
          placeholder="e.g. Why is my bench stuck at 80 kg? / Plan a 3-day week around my back pain"
          value={custom}
          maxLength={500}
          onChange={(e) => setCustom(e.target.value)}
          autoFocus
        />
      )}

      <div className="section-title">Data to include</div>
      <Segmented
        value={days}
        onChange={setDays}
        options={[
          ['7', 'Last 7 days'],
          ['30', '30 days'],
          ['90', '90 days'],
        ]}
      />

      <div className="stack" style={{ marginTop: 18 }}>
        <button className="btn" onClick={() => send('chatgpt')}>
          <MessageCircle size={20} /> Open in ChatGPT
        </button>
        <button className="btn" style={{ background: '#d97757', color: '#fff' }} onClick={() => send('claude')}>
          <Sparkles size={20} /> Open in Claude
        </button>
        <button
          className="btn secondary"
          onClick={() =>
            navigator.clipboard.writeText(prompt).then(
              () => toast('Copied to clipboard'),
              () => toast('Clipboard blocked'),
            )
          }
        >
          <Copy size={18} /> Copy only
        </button>
      </div>
      {builds && (
        <p className="tiny" style={{ margin: '14px 4px 0', textAlign: 'center' }}>
          Copy the AI’s reply and come back: HEVY asks you to paste it and builds the workouts.
        </p>
      )}

      <button className="preview-toggle" onClick={() => setShowPreview(!showPreview)} aria-expanded={showPreview}>
        <span>Preview prompt</span>
        <span className="tiny num">{prompt.length.toLocaleString()} chars</span>
        <ChevronDown size={18} style={{ transform: showPreview ? 'rotate(180deg)' : undefined, transition: 'transform .3s var(--ios)' }} />
      </button>
      {showPreview && <pre className="card tiny ai-preview">{prompt}</pre>}
    </div>
  )
}
