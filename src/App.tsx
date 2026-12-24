import { memo, useCallback, useEffect, useRef, useState, type PointerEvent } from 'react'
import { ChevronUp } from './components/icons'
import { useNav, type Presentation, type Route, type Screen } from './nav'
import { useStore } from './store'
import { TabBar } from './components/TabBar'
import { Boot } from './components/Boot'
import { useInstall } from './lib/install'
import { ModeCtx, Toast } from './components/ui'
import { fmtClock, plural } from './lib/format'
import { haptic } from './lib/haptics'
import { useLiquidGlass } from './lib/liquidGlass'
import { ConfirmHost } from './components/Confirm'
import { Confetti } from './components/Confetti'
import { FireDefs } from './components/LiveFlame'
import { Onboarding } from './screens/Onboarding'
import { WhatsNew } from './components/WhatsNew'
import { RecoveryAlert } from './components/RecoveryAlert'
import { SetsTab } from './screens/SetsTab'
import { SessionsTab, StartSessionSheet } from './screens/SessionsTab'
import { SessionDetail } from './screens/SessionDetail'
import { BodyTab } from './screens/BodyTab'
import { MuscleDetail } from './screens/MuscleDetail'
import { TodayTab, MetricDetail, CalendarSheet } from './screens/TodayTab'
import { RoutineScreen, RoutineEditor, startRoutine } from './screens/Routines'
import { PlanWizard } from './screens/PlanWizard'
import { ExercisesScreen, ExerciseNew, ExercisePicker } from './screens/Exercises'
import { ExerciseDetail } from './screens/ExercisePage'
import { EditSet } from './screens/EditSet'
import { EditSession } from './screens/EditSession'
import { RecordSet } from './screens/RecordSet'
import { EffortSheet } from './screens/EffortSheet'
import { WorkoutLogger } from './screens/WorkoutLogger'
import { Settings, Account, DeleteAccount } from './screens/Settings'
import { About } from './screens/About'
import { FormSheet } from './screens/FormSheet'
import { ExportData } from './screens/ExportData'
import { ImportWorkouts } from './screens/ImportWorkouts'
import { ReorderWorkout } from './screens/ReorderWorkout'
import { FinishWorkout } from './screens/FinishWorkout'
import { StreakSheet } from './screens/StreakSheet'
import { BadgeSheet, Trophies } from './screens/Trophies'
import { Victory } from './screens/Victory'
import { AISheet } from './screens/AISheet'
import { ShareCards } from './screens/ShareCards'
import { PlanImport } from './screens/PlanImport'
import { PlanPaste } from './screens/PlanPaste'
import { BackdropStudio } from './screens/BackdropStudio'
import { isAwaitingPlan, shouldOfferPlan, snoozePlan } from './lib/planImport'

function renderRoute(r: Route) {
  switch (r.kind) {
    case 'routine':
      return <RoutineScreen id={r.id} />
    case 'routineEdit':
      return <RoutineEditor id={r.id} />
    case 'plan':
      return <PlanWizard />
    case 'exercises':
      return <ExercisesScreen library={r.library} />
    case 'picker':
      return <ExercisePicker onPick={r.onPick} title={r.title} suggest={r.suggest} single={r.single} />
    case 'exercise':
      return <ExerciseDetail id={r.id} pane={r.pane} />
    case 'editSet':
      return <EditSet exerciseId={r.exerciseId} sessionId={r.sessionId} setId={r.setId} />
    case 'deleteAccount':
      return <DeleteAccount />
    case 'startSession':
      return <StartSessionSheet />
    case 'effort':
      return <EffortSheet title={r.title} value={r.value} onPick={r.onPick} />
    case 'record':
      return <RecordSet exerciseId={r.exerciseId} />
    case 'exerciseNew':
      return <ExerciseNew id={r.id} />
    case 'session':
      return <SessionDetail id={r.id} />
    case 'sessionEdit':
      return <EditSession id={r.id} />
    case 'share':
      return <ShareCards what={r.what} />
    case 'muscle':
      return <MuscleDetail id={r.id} at={r.at} />
    case 'metric':
      return <MetricDetail metric={r.metric} />
    case 'calendar':
      return <CalendarSheet onPick={r.onPick} />
    case 'settings':
      return <Settings />
    case 'account':
      return <Account />
    case 'streak':
      return <StreakSheet />
    case 'trophies':
      return <Trophies />
    case 'badge':
      return <BadgeSheet id={r.id} />
    case 'victory':
      return <Victory id={r.id} />
    case 'ai':
      return <AISheet />
    case 'planImport':
      return <PlanImport text={r.text} />
    case 'planPaste':
      return <PlanPaste />
    case 'about':
      return <About />
    case 'backdrops':
      return <BackdropStudio />
    case 'form':
      return <FormSheet id={r.id} />
    case 'export':
      return <ExportData format={r.format} />
    case 'importApps':
      return <ImportWorkouts />
    case 'reorderWorkout':
      return <ReorderWorkout />
    case 'finishWorkout':
      return <FinishWorkout dropped={r.dropped} onFinish={r.onFinish} />
  }
}

type Behind = '' | 'behind-push' | 'behind-sheet'

/** Effect a layer gets from the nearest live screen above it (iOS parallax / card-sheet recession). */
function behindClass(stack: Screen[], i: number): Behind {
  const live = stack.slice(i + 1).filter((x) => !x.closing)
  const above = live[0]
  // a card sheet pushes everything under it back together, or a lower layer peeks out beside it
  if (live.some((x) => x.mode === 'sheet')) return 'behind-sheet'
  if (!above || above.mode === 'half') return ''
  return 'behind-push'
}

const EDGE = 28
const SHEET_GRAB = 72

/** Interactive dismiss: drag from the left edge to go back (pages) or pull the top down (sheets). */
function useDragDismiss(mode: Presentation, onDismiss: () => void) {
  const [offset, setOffset] = useState(0)
  const drag = useRef<{ x: number; y: number; t: number; live: boolean } | null>(null)

  return {
    offset,
    handlers: {
      onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
        const r = e.currentTarget.getBoundingClientRect()
        const ok = mode === 'push' ? e.clientX - r.left < EDGE : e.clientY - r.top < SHEET_GRAB
        if (ok) drag.current = { x: e.clientX, y: e.clientY, t: Date.now(), live: false }
      },
      onPointerMove: (e: PointerEvent<HTMLDivElement>) => {
        if (!drag.current) return
        const d = drag.current
        const v = mode === 'push' ? e.clientX - d.x : e.clientY - d.y
        // capture lazily so plain taps on the back/close button still click
        if (!drag.current.live && v > 8) {
          drag.current.live = true
          try {
            e.currentTarget.setPointerCapture(e.pointerId)
          } catch {
            // pointer already gone; tracking still works without capture
          }
        }
        if (drag.current.live) setOffset(Math.max(0, v))
      },
      onPointerUp: (e: PointerEvent<HTMLDivElement>) => {
        const d = drag.current
        drag.current = null
        if (!d?.live) return
        const v = Math.max(0, mode === 'push' ? e.clientX - d.x : e.clientY - d.y)
        const size = mode === 'push' ? e.currentTarget.offsetWidth : e.currentTarget.offsetHeight
        const velocity = v / Math.max(1, Date.now() - d.t)
        if (v > size * 0.33 || velocity > 0.6) {
          haptic()
          onDismiss()
        } else setOffset(0)
      },
      onPointerCancel: () => {
        drag.current = null
        setOffset(0)
      },
    },
  }
}

function ScreenLayer({ screen, z, behind }: { screen: Screen; z: number; behind: Behind }) {
  const pop = useNav((s) => s.pop)
  const { offset, handlers } = useDragDismiss(screen.mode, pop)
  const closing = screen.closing ? 'closing' : ''
  const dragStyle = offset ? { transform: screen.mode === 'push' ? `translateX(${offset}px)` : `translateY(${offset}px)` } : undefined
  return (
    <ModeCtx.Provider value={screen.mode}>
      {screen.mode !== 'push' && (
        <div className={`sheet-backdrop ${closing}`} style={{ zIndex: z - 1, opacity: offset ? Math.max(0.2, 1 - offset / 400) : undefined }} onClick={pop} />
      )}
      <div
        className={`${screen.mode === 'push' ? 'page' : screen.mode === 'half' ? 'sheet half' : 'sheet'} ${closing} ${offset ? 'dragging-layer' : ''} ${behind}`}
        style={{ zIndex: z, ...dragStyle }}
        {...handlers}
      >
        {renderRoute(screen.route)}
      </div>
    </ModeCtx.Provider>
  )
}

function MiniBar() {
  const active = useStore((s) => s.active)!
  const openWorkout = useNav((s) => s.openWorkout)
  const bar = useRef<HTMLButtonElement>(null)
  useLiquidGlass(bar, { scale: -80, border: 0.1, mapBlur: 10, blur: 6 })
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  const done = active.exercises.reduce((a, e) => a + e.sets.filter((s) => s.done).length, 0)
  return (
    <button ref={bar} className="minibar glass" onClick={() => openWorkout(true)}>
      <span className="pulse" />
      <span className="label" style={{ textAlign: 'left' }}>
        <b className="ellipsis">{active.name}</b>
        <span className="num">
          {fmtClock(now - active.startedAt)} · {plural(done, 'set')}
        </span>
      </span>
      <span className="gbtn icon accent" style={{ height: 42, width: 42, minWidth: 42 }}>
        <ChevronUp size={22} />
      </span>
    </button>
  )
}

let launchHandled = false

// The tabs take no props: memo keeps App's re-renders (every tab tap, every screen opened or closed) from
// redrawing all four of them, which stalled the tab bar's lens mid-glide.
const TABS = { sets: memo(SetsTab), sessions: memo(SessionsTab), body: memo(BodyTab), today: memo(TodayTab) }
const Logger = memo(WorkoutLogger)
// each open page/sheet redraws only when its own entry or its parallax state changes
const Layer = memo(ScreenLayer)

export function App() {
  // the Home Screen app shows a static logo straight from index.html (#splash); the browser gets the animated boot
  const [booting, setBooting] = useState(() => !useInstall.getState().installed)
  const { tab, setTab, stack, workoutOpen } = useNav()
  // only whether a workout is running: subscribing to the workout itself redrew every tab on each keystroke
  const active = useStore((s) => !!s.active)
  const onboarded = useStore((s) => !!s.profile.onboarded)
  // every weight on screen is formatted from the unit; remounting the tabs redraws them all at once
  const unit = useStore((s) => s.profile.weightUnit ?? 'kg')
  const done = useCallback(() => setBooting(false), [])

  // Home-screen shortcuts / deep links: ?tab=body|today|sessions|sets, ?action=quick
  useEffect(() => {
    if (launchHandled) return // StrictMode runs effects twice in dev
    launchHandled = true
    const q = new URLSearchParams(location.search)
    const t = q.get('tab')
    if (t === 'sets' || t === 'sessions' || t === 'body' || t === 'today') setTab(t)
    if (q.get('action') === 'quick') startRoutine()
    if (q.toString()) history.replaceState(history.state, '', location.pathname)
  }, [setTab])
  // back from ChatGPT / Claude with a plan on the clipboard: ask for it right away, front and centre
  useEffect(() => {
    const offer = () => {
      if (document.visibilityState !== 'visible' || !shouldOfferPlan()) return
      if (document.querySelector('.boot, #splash')) return void setTimeout(offer, 300) // after the launch logo
      const open = useNav.getState().stack.some((x) => !x.closing && (x.route.kind === 'planPaste' || x.route.kind === 'planImport'))
      if (open) return
      snoozePlan() // pops up by itself once per request; AI Coach keeps a banner to reopen it
      useNav.getState().push({ kind: 'planPaste' }, 'half')
    }
    const t = setTimeout(offer, 700) // also on launch, after the splash
    // phones don't reliably report "the app came back" after another app was in front (Android intent
    // launches, iOS in-app browser), so listen to every return signal and also check while a plan is awaited
    const events = ['visibilitychange', 'focus', 'pageshow'] as const
    for (const e of events) (e === 'visibilitychange' ? document : window).addEventListener(e, offer)
    const poll = setInterval(() => isAwaitingPlan() && offer(), 1500)
    return () => {
      clearTimeout(t)
      clearInterval(poll)
      for (const e of events) (e === 'visibilitychange' ? document : window).removeEventListener(e, offer)
    }
  }, [])
  const mini = active && !workoutOpen

  return (
    <div className="app">
      <div key={`base-${unit}`} className={`base ${behindClass(stack, -1)}`}>
        {(['sets', 'sessions', 'body', 'today'] as const).map((t) => (
          <div key={t} hidden={tab !== t} inert={tab !== t} data-tab={t} className={`tab-panel ${mini ? 'with-mini' : ''}`}>
            {(() => {
              const Tab = TABS[t]
              return <Tab />
            })()}
          </div>
        ))}
        {mini && <MiniBar />}
        <TabBar tab={tab} onChange={setTab} />
      </div>
      {workoutOpen && active && <Logger key={`logger-${unit}`} />}
      {stack.map((s, i) => (
        <Layer key={s.key} screen={s} z={50 + i * 2} behind={behindClass(stack, i)} />
      ))}
      <Toast />
      <Confetti />
      <FireDefs />
      <ConfirmHost />
      {!onboarded && <Onboarding />}
      {onboarded && !booting && <WhatsNew />}
      {onboarded && !booting && <RecoveryAlert />}
      {booting && <Boot onDone={done} />}
    </div>
  )
}
