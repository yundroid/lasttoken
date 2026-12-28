# Last Token

First-person endless reflex game for phones (landscape). `docs/GDD.md` is the single source of truth; read the relevant section before changing behaviour.

## Working agreement
- Talk to the user in Turkish. Code, identifiers and commit messages are in English.
- One stage (GDD §11) = one branch = one PR. **Stop after each stage until the user has tried it on a phone and approved.**
- Never report something as working if it was not verified. PRs separate "denendi" from "telefonda denenmeli".
- New dependencies need a written reason; third-party assets and libraries go into `THIRD_PARTY.md` with their licence.
- No keys, certificates or passwords in the repo.

## Commands
- `npm run dev`: dev server (`?debug=1` developer panel, `?seed=7` fixed seed, `?debug=1&layer=1..4` start layer)
- `npm run check`: lint, typecheck, unit tests, build (run before every push)
- `npm run test`: Vitest, including the 200-seed autopilot proofs (normal and with the network at full strength)
- `npm run android`: build and copy the web game into `android/`; the APK itself is built by `.github/workflows/android.yml`
- `npm run build && npm run e2e`: Playwright against the production build

## Architecture
- `src/config/`: every tunable number, colour and the game name (`APP_NAME`; also written in `public/manifest.webmanifest`)
- `src/core/`: `Simulation` (one run), fixed 120 Hz `FixedLoop`, seeded hash, pacing, autopilot
- `src/world/`: `SafePaths` first, then `BlockField` carves blocks around them; swept collision
- `src/adapt/`: the learning network. `DodgeObserver` finds decisions, `Habits` averages them, `Pressure` freezes the reaction per 16 m stretch before it is built, `insight.ts` picks remarks and the result sentence
- `src/world/forks.ts`: prediction gates. Every lateral band becomes a lane, alternately safe and risky; the lane under the player decides the factor
- `src/world/events.ts`: timetable of world events, placed between prediction gates. Only `overheat` changes the simulation; the others are drawn by the renderer
- `src/config/layers.ts`, `src/render/blockGeometry.ts`, `STYLE` in `shaders.ts`: colours, block shapes and surfaces of the four layers. `layerAt` decides which one is where
- `src/config/shop.ts`, `src/core/shop.ts`, `src/ui/shopPanel.ts`: the workshop. Bought features are written into the tuning of a run by `applyPerks`
- `src/core/tutorial.ts`: the 20-second lesson, a normal simulation with gentle tuning in which hits are forgiven
- `src/audio/`: all sounds are synthesised in the menu, in small pieces (`synth.ts`), no audio files; music layers fade in with speed
- `src/input/`: `tiltMath` (pure) + `TiltInput` (all platform differences) + `DigitalInput`
- `src/render/`: Three.js only here. Reads the simulation, never writes to it
- `src/ui/`, `src/i18n/`, `src/storage/`: DOM, texts, versioned save
- `android/`: Capacitor shell, app id `com.yundroid.lasttoken`. Copied web assets are git-ignored
- `src/game.ts`: the app state machine that wires everything together

## Invariants
1. No vehicle or character on screen, only the light dot in the exact centre.
2. Collision radius 0.18; blocks at least 1 wide; collision boxes are never larger than the visible shape.
3. There is always a passable way. Nothing (events, difficulty, adaptation) may break the safe path. The autopilot test must pass on 200 seeds × 10,000 m.
4. The safe path uses at most 60% of the lateral speed available at that point.
5. `core`, `world`, `adapt` import neither Three.js nor DOM, and never use `Math.random` or the clock (enforced by ESLint).
6. Same seed + same starting habits + same steering = same run. Simulation tuning is snapshotted at run start.
7. Crash to playing again takes under 1 second.
8. No allocation per frame during a run: reuse the pools and typed arrays.
9. Must not resemble other games, see GDD §3.

## Pitfalls
- Bright lines across a block are the mark of hallucinations. No real block of any layer may have them.
- Anything that changes speed must go through `WorldEvents.speedFactor`, because the safe path plans with it.
- Every new text needs both tables in `strings.ts`. A change of language rebuilds the whole `Ui`; keep no other references to its elements.
- Block shapes must stay inside the unit footprint and fill it at the bottom, see `SHAPES`.
- Focus slows the time fed into the fixed loop, never the 120 Hz step itself.
- Blocks beside a rewarded narrow gap must be real, and a real block must never look like a hallucination.
- E2E tests about real runs mark the lesson as done first; only tests titled "first start" see it.
- World builders must read habits through `Pressure`, never from `Habits` directly: otherwise blocks and safe path could disagree, or a debug view could change the world.
- The network's reaction reaches the player only after the already visible world has passed (about 9 s at the start, 3 s at top speed).
- `screen.orientation.angle` has opposite signs on iOS and Android for the same pose. `TiltInput` decides the landscape side from gravity; do not "simplify" this.
- In the background animation frames stop, so the first frame afterwards has a huge time gap. Timers must use the clamped `dt`.
- Rows of blocks are shifted sideways at random. Without it, slot borders line up into straight lanes that never crash.
- The Capacitor CLI needs Node 24. The Android SDK (dl.google.com) is not reachable from the cloud session, so Android builds are verified by the APK workflow.
- TypeScript stays on 6.0 until typescript-eslint supports 7. `@playwright/test` is pinned to match the browser of the cloud environment.
