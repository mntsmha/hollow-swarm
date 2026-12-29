# HOLLOW SWARM — Game Design & Architecture Document (v0.2)

**Genre:** Landscape Action Wave Roguelike  
**Target Platforms:** Mobile Landscape (Capacitor -> Android / Google Play) & Web  
**Visual Identity:** *Subterranean Ink, Bone & Ember* — charcoal-basalt stone caverns (`#0e0c0d`–`#181416`), jagged craggy rock perimeter walls, crisp dark ink silhouettes (`#090708`), warm bone-ivory (`#e8dec8`), ember amber (`#e68a2e`), deep crimson warnings (`#c4283c`), and muted organic venom olive (`#7fa650`). Zero neon `shadowBlur` blobs and zero SaaS card boxes.  
**Core Engine:** Vite + TypeScript + HTML5 Canvas 2D (fixed 60Hz simulation, zero external game engines, organic Web Audio API foley).

---

## 1. Architectural Rules (For Daily Iteration)

Keep dependencies strictly **Data-Driven** and **Unidirectional**:

```
src/core/types.ts  (pure types, formations, burrows & math — imports nothing)
       ▲
src/data/*         (pure tuning tables — imports only types/config)
       ▲
src/entities/*     (stateful actors — Player cloak physics, Enemy gait/boids, Projectile/AcidPuddle, XpGem)
       ▲
src/systems/*      (Wave Director, Boids Collision, Combat, Particle, Subterranean Canvas Renderer)
       ▲
src/core/Game.ts   (orchestrator — owns world state, transitions, audio & UI hooks)
```

### Folder Responsibilities

| Folder | Owns | Rule |
| :--- | :--- | :--- |
| `src/core/` | `GameLoop` (60Hz fixed step + hit-stop), `Camera` (dynamic zoom + trauma shake), `InputManager` (floating sculpted touch joystick + keyboard), `Game` (state machine), `types.ts` | Never hardcode wave counts, enemy stats, or upgrade numbers here. |
| `src/data/` | `config.ts`, `weapons.ts`, `enemies.ts`, `upgrades.ts`, `waves.ts` | **First place to edit** when balancing or adding new waves, enemies, weapons, or relics. |
| `src/entities/` | `Player.ts`, `Enemy.ts`, `Projectile.ts`, `XpGem.ts` | Local kinematics, procedural cloak chain, stride distance, and state timers only. |
| `src/systems/` | `WaveSystem.ts`, `CollisionSystem.ts`, `CombatSystem.ts`, `ParticleSystem.ts`, `RenderSystem.ts` | Single-responsibility systems with bounded pools for locked 60 FPS on mobile GPUs. |
| `src/audio/` | `AudioEngine.ts` | Procedural organic Web Audio foley with per-category throttling, global polyphony cap, warmth filter & compressor. |
| `src/ui/` | `UIManager.ts` | Carved Relic Tablets, segmented Shell HUD, sculpted Dash medallion, living Start screen & Epitaph Game Over. |

---

## 2. Wave Director & Pacing Rules (`src/data/waves.ts`, `src/systems/WaveSystem.ts`)

No continuous random enemy faucets. Every wave runs on a **Pulse-and-Breathing Director**:

1. **Choreographed Beats & Breathers:**
   - Enemies enter in intentional tactical formations (`skitter_arc`, `flank_pincer`, `goliath_vanguard`, `spitter_perimeter`, `encircle_ring`, `escort_screen`).
   - Every formation is followed by **`2.0–3.0s` of relative breathing room** (`breatherAfter`) so players read threats, harvest bone shards, and reposition before the next surge.
2. **Telegraphed Burrows (`0.85s`):**
   - No enemy pops into existence unannounced. Every queued unit creates a `PendingBurrow` that cracks open the cavern stone with branching fissures, subterranean glow, and flying stone grit for **`0.85s`** before erupting.
3. **Fair Escalation & Strict Per-Archetype Live Caps:**
   - Live caps count **both active enemies AND pending burrows** so caps can never be exceeded:
   - **Wave I — Hollow Skitter:** `Skitter Mite` only (`maxChargers: 0`, `maxSpitters: 0`, `maxTotal: 14`). Teaches stride, auto-aim, and i-frame Dash.
   - **Wave II — Iron Vanguard:** Introduces `Horned Goliath` at **max `1–2` alive simultaneously** (`maxChargers: 2`, `maxSpitters: 0`, `maxTotal: 18`) as high-tension centerpiece moments amid Mites.
   - **Wave III — Bile Perimeter:** Introduces `Venom Tick` emerging along outer arena flanks (`maxSpitters: 3`, `maxChargers: 2`, `maxTotal: 22`).
   - **Wave IV+ & Endless:** Coordinated pincers, shielded spitter screens, and flanking escorts with disciplined caps (`maxChargers <= 4`, `maxSpitters <= 5`, `maxTotal <= 38`) so the cavern always stays readable.
4. **Swarm Separation Physics (`src/systems/CollisionSystem.ts`):**
   - Soft **Boids repulsion** (`1.95×` shell radius quadratic falloff + organic flanking tangent) paired with firm non-overlapping shell constraints ensures insects move as a living encircling swarm rather than stacking into one unreadable lump.

---

## 3. Audio Engineering Standards (`src/audio/AudioEngine.ts`)

- **Organic Tone Palette:** Zero harsh 8-bit square waves or unfiltered buzzes. Master bus passes through an `8.2kHz` warmth low-pass filter and a `DynamicsCompressorNode`.
  - **Bone Needle Shot:** Low-passed woody quill pluck + delicate air flick.
  - **Armor Hit:** Dull low-passed carapace knock (`460–720Hz`).
  - **Insect Death:** Two-stage granular chitin crackle + dampened low body thump.
  - **Dash:** Sculpted bandpass wind shear (+ ember hiss with *Ember Wake*).
  - **XP Shards:** Calm crystalline D-minor pentatonic glass harmonics.
- **Anti-Machinegun Guardrails:**
  - **Per-Category Throttling:** Minimum gap per sound type (`shot: 85ms`, `hit: 72ms`, `death: 75ms`, `xp: 68ms`, `spit: 110ms`, `burrow: 220ms`, `telegraph: 240ms`).
  - **Global Polyphony Cap:** Maximum `12` concurrent non-priority voices; critical cues (player hurt, Dash, wave clear, relic selection) always bypass saturation cleanly.

---

## 4. Visual Identity & Anti-AI Craft Rules (`src/systems/RenderSystem.ts`, `src/style.css`)

- **Forbidden Patterns:** No `shadowBlur` neon circles, no flat cold navy backdrops, no SaaS dark-gray card boxes or `OFFENSE`/`SURVIVAL` web badges.
- **Subterranean Ink, Bone & Ember Palette (`src/data/config.ts`):**
  - Cavern Stone: `#0e0c0d` → `#181416` with jagged protruding rock cliff perimeter walls
  - Bone-Ivory (Hunter & Carved UI): `#e8dec8` / `#f7f0e2`
  - Ember Amber: `#e68a2e` / `#f5b55d`
  - Deep Crimson Warnings: `#c4283c`
  - Muted Organic Venom: `#7fa650` / `#475e2c`
- **Creature Craft:** Every actor features a ground drop shadow, crisp ink silhouette (`#090708`), and curved **carapace specular highlight arc**:
  - **Hunter:** 6-node procedural flowing cloak trailing behind movement/Dash, bone horned mask, radial lantern light, and crisp sweeping bone slash arcs on volley release.
  - **Skitter Mite:** Segmented head + abdomen + 6 articulated 2-jointed legs driven by real alternating tripod gait.
  - **Horned Goliath:** 3 overlapping dorsal armor plates + curved stag horns + jagged crimson claw-scratch telegraph lane carved onto the floor before charging.
  - **Venom Tick:** Spindly 2-jointed legs + semi-transparent pulsing olive venom sac firing ink-ringed bile globs that burst into evaporating bubbling `AcidPuddle` hazards.
- **UI & Typography:**
  - `Cinzel` engraved display headings + `DM Sans` crisp tabular numbers.
  - **Carved Relic Tablets:** Chamfered stone monoliths with double-etched ink/bone frames, custom multi-stroke SVG relic illustrations, Roman numeral rank progression (`I → II`), and tactile touch confirmation glow.
  - **HUD:** Segmented 5-notch Shell Health Gauge, compact top-center Wave Crest, sculpted translucent circular Dash Medallion with radial ember cooldown ring, and carved compass touch joystick.

---

## 5. Capacitor & Google Play Readiness

- Relative Vite bundle (`base: './'`) works seamlessly on GitHub Pages (`https://mntsmha.github.io/hollow-swarm/`) and inside Capacitor WebView (`dist/`).
- Landscape-tuned layouts verified at `800×400` and `915×412` with `viewport-fit=cover` and CSS safe-area insets.
- Automated deployment on every `main` push via `.github/workflows/deploy.yml`.

---

## 6. Daily Development Roadmap

- **v0.1:** Initial playable vertical slice, core 60Hz engine, 3 enemies, 8 upgrades, GitHub Pages pipeline.
- **v0.2 (Current):** Pulse-and-Breathing Wave Director, strict live archetype caps, 0.85s Telegraphed Burrows, Soft Boids Swarm Separation, Organic Throttled Web Audio, Subterranean Ink/Bone/Ember Canvas & Carved Relic Tablet UI Overhaul.
- **v0.3 (Next):** Persistent LocalStorage Best Wave & Run History, Wave 5 Broodmother Boss encounter with multi-phase scratch/burrow telegraphs, and Capacitor Android wrapper + haptic feedback.
