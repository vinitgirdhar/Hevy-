# HEVY for iOS 26 (SwiftUI + Liquid Glass)

Native Swift 6 / SwiftUI iOS 26 port of the HEVY gym tracker with **100% feature parity** with the web app.

## Highlights

- **Native iOS 26 Liquid Glass UI**: Built with `TabView` `.tabBarMinimizeBehavior(.onScrollDown)`, `.tabViewBottomAccessory` for the floating active-workout mini bar, `GlassEffectContainer`, `.glassEffect(.regular.interactive())`, Vivid & Matte finishes, full-spectrum accent hue picker, and 10 ambient gradient wallpapers (Backdrop Studio).
- **Complete Sports-Science Brain (`HEVY/Brain/`)**: Exact 1-to-1 Swift port of all 13 pure calculation engines — exponential muscle recovery with personalized age/sex/experience half-lives & 6-week calibrated capacity, Epley 1RM, PR detection, double progression & plateau micro-jumps, bodyweight load fractions, sub-region muscle anatomy breakdown, opposite-muscle superset recommendations, and custom weekly plan builder.
- **Full Bundled Exercise Catalog**: All **515 exercises**, **60 core staples**, **364 bundled `.webp` demonstration images** (182 animated 2-frame exercises), **182 form cue sheets**, and exact Male/Female Front & Back vector SVG anatomy maps rendered natively in SwiftUI `Canvas`.
- **Active Workout Logger**: Drop sets, supersets, sequential set catch-up, to-failure effort dial (1–5 RIR), beginner form cue sheet, floating Liquid Glass rest timer with local notifications, OLED pure-black standby screensaver, and 6-level finish rating dial (Easy → Gandfaad) with 60fps additive fire particles.
- **Cross-Compatible Cloud Backup & Data Portability**: Compatible with the HEVY web app's Supabase schema & 16-character recovery codes, plus full JSON backup, CSV spreadsheet export, Hevy/Strong/FitNotes CSV import, AI Coach (ChatGPT/Claude) prompt builder + automatic plan paste import, and 6 CoreGraphics share cards & transparent Instagram/Snapchat story stickers.

## Project Structure

- `project.yml` — XcodeGen project specification (`HEVY` app target + `HEVYTests` Swift Testing target, iOS 26.0, Swift 6.0)
- `HEVY/Models/` — Codable domain models & theme/palette math
- `HEVY/Brain/` — All 13 sports-science & planning engines
- `HEVY/Services/` — Actor persistence, Supabase REST/Storage/RPC client, fuzzy search, CSV/JSON importers & exporters, CoreGraphics share card renderer, notifications & haptics
- `HEVY/Store/` — `@Observable` `AppStore` & `NavigationRouter`
- `HEVY/Components/` — SVG path parser, interactive `BodyMapView`, Liquid Glass kit, scrubbable charts, `EffortDial`, orbital `IconRing`, `FireCanvasView`, `IdleDimOverlay`
- `HEVY/Views/` — All 29 screens across `Sets`, `Sessions`, `Body`, `Today`, `Exercises`, `Workout`, `Settings`, and `Onboarding`
- `HEVY/Resources/` — `exercise_library.json`, `body_anatomy.json`, and `ex/*.webp`
- `HEVYTests/` — Swift Testing unit test suite verifying parity with the web algorithms

## Opening in Xcode (macOS)

```bash
cd "iOS app"
brew install xcodegen
xcodegen generate
open HEVY.xcodeproj
```

## Installing `HEVY.ipa` on Your iPhone (iOS 26+)

The compiled unsigned `HEVY.ipa` can be installed on any iPhone running **iOS 26.0+** using:

- **AltStore** or **SideStore** (free Apple ID, auto-refreshes over Wi-Fi)
- **Sideloadly** (Windows/macOS USB or Wi-Fi signing with your free Apple ID)
- **Xcode** (open `HEVY.xcodeproj`, select your Team in Signing & Capabilities, and hit Run)
