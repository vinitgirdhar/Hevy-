# Glass Kit

Liquid-glass surfaces, spring-physics switches and iOS-style gestures, pulled out of this app so any React project can use them.
Only dependency: **React 18+**. No icon library, no state library.

## Use it in another app

1. Copy this whole `components/` folder into the other project (for example to `src/glass-kit/`). The `demo/` folder and `hue.test.ts` are optional.
2. Import the styles once, near your app root:
   ```ts
   import './glass-kit/glass.css'
   ```
3. Import components:
   ```tsx
   import { TabBar, Segmented, GlassDiv, SwipeRow, HoldReorder, HueSlider } from './glass-kit'
   ```

Live playground in this repo: `npm run dev`, then open `/components/demo/`.

## Components

| Component | What it does |
|---|---|
| `TabBar` | Floating glass tab bar. A glass lens follows your finger, stretches with speed, rubber-bands past the ends and springs onto the tab you release on. |
| `Segmented` | Segmented switch with the same spring lens as its thumb. `size="sm"` gives a compact pill. |
| `GlassDiv` / `GlassButton` / `GlassLabel` | Any element in the frosted glass material. Add `className="glass"` for the base tint and rim. |
| `SwipeRow` | iOS swipe actions. A short swipe reveals a pill button, a long swipe commits it, `destructive` collapses the row. |
| `HoldReorder` | Press and hold a row to lift it. Drag it while the other rows slide aside; the list auto-scrolls near its edges. |
| `HueSlider` | Full-spectrum accent colour picker (`hueToHex` / `hexToHue` are exported too). |

Hooks and helpers: `useSpringLens` (the physics behind TabBar and Segmented, for building your own sliding control), `useLiquidGlass`, `haptic` / `tick` (Android vibrate, iOS 18+ switch haptic) and `watchTaps` (a light haptic on every button tap).

## Examples

```tsx
<TabBar
  value={tab}
  onChange={setTab}
  tabs={[
    { id: 'home', label: 'Home', icon: <Home size={26} /> },
    // icon can be a function to change it when active
    { id: 'me', label: 'Me', icon: (on) => <User size={26} strokeWidth={on ? 2.3 : 1.9} /> },
  ]}
/>

<Segmented value={unit} onChange={setUnit} options={[['kg', 'kg'], ['lb', 'lb']]} size="sm" />

<SwipeRow end={{ label: 'Delete', icon: null, color: '#ff453a', destructive: true, onTrigger: remove }}>
  <div className="my-row">Swipe me</div>
</SwipeRow>

<HoldReorder items={list} keyOf={(x) => x.id} render={(x) => <Row item={x} />} onMove={(from, to) => move(from, to)} />
```

## Theming

Tokens live at the top of `glass.css`. Override them on `:root` (for example `--accent`, `--glass`, `--tabbar-h`).

- Dark is the default. Set `data-theme="light"` on `<html>` for light.
- Set `data-finish="matte"` on `<html>` to remove the sheen.
- `prefers-reduced-motion` and `prefers-reduced-transparency` are respected.

## Notes

- `TabBar` is `position: absolute` at the bottom of its nearest positioned parent. Give it `className` with `position: fixed` to pin it to the viewport.
- `SwipeRow` takes `zoom` when it sits inside content scaled with CSS `zoom`, so the row tracks the finger 1:1.
- Physics tuning (spring stiffness and damping, stretch, hysteresis) is in the constants at the top of `springLens.ts`.
- This folder is a copy: the app itself still uses `src/components` and `src/lib`. A fix made in one place has to be copied to the other.
