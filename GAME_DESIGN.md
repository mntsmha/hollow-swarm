# سِرب الأعماق (HOLLOW SWARM) — Game Design & Architecture Document (v0.3)

**Genre:** Landscape Action Wave Roguelike  
**Target Platforms:** Mobile Landscape (Capacitor -> Android / Google Play) & Web  
**Visual Identity:** *Dark Hand-Inked Subterranean Indie* — real hand-inked PNG sprites, multi-frame walk cycles, seamless weathered basalt stone floor (`public/assets/sprites/`), sculpted carapace bone health masks & carved stone monolith UI frames (`public/assets/ui/`), warm golden XP shards, and molten ember floor fissures. Zero geometric range clutter, zero SaaS CSS cards, and zero procedural oscillator beeps.  
**Localization:** Full Classical/Modern Standard Arabic (`lang="ar" dir="rtl"`) centralized in `src/data/strings.ts`, rendered with **Reem Kufi**, **Amiri**, and **Cairo** (`tabular-nums`), while preserving fixed **LTR** touch gameplay controls (floating left thumbstick, right Dash medallion).  
**Core Engine:** Vite + TypeScript + HTML5 Canvas 2D (fixed 60Hz simulation, real PNG sprite pipeline, sample-based OGG Vorbis audio engine).

---

## 1. Architectural Rules (For Daily Iteration)

Keep dependencies strictly **Data-Driven** and **Unidirectional**:

```
src/core/types.ts       (pure types, formations, burrows & math — imports nothing)
       ▲
src/data/*              (strings.ts, config.ts, weapons.ts, enemies.ts, upgrades.ts, waves.ts)
       ▲
src/core/AssetLoader.ts (async preloader for public/assets/sprites/*.png)
       ▲
src/entities/*          (Player warrior stride/cloak/weapon swing, Enemy gait/boids, Projectile/FirePatch/AcidPuddle, XpGem)
       ▲
src/systems/*           (WaveSystem, CollisionSystem, CombatSystem, ParticleSystem, RenderSystem)
       ▲
src/core/Game.ts        (orchestrator — owns world state, transitions, OGG audio & RTL UI hooks)
```

### Folder Responsibilities

| Folder | Owns | Rule |
| :--- | :--- | :--- |
| `public/assets/sprites/` | Real hand-inked PNG sprite sheets (`player_body_sheet.png`, `player_cloak_sheet.png`, `enemy_*_sheet.png`), `player_weapon.png`, `floor_tile.png`, `slash_arc.png`, `xp_shard.png`, `ember_fissure.png`, `acid_puddle.png`, `orbital_sickle.png`, and projectile PNGs. | Loaded at runtime via relative `./assets/sprites/...` paths (`AssetLoader.ts`) so Vite dev, GitHub Pages subpath, and Capacitor work identically. |
| `public/assets/ui/` | Sculpted Carapace Health Masks (`mask_full/cracked/broken.png`), carved stone monolith frames (`tablet_frame.png`, `slab_panel.png`), HUD wave crest (`wave_crest.png`), carved CTA plate (`btn_carved.png`), circular Dash medallion (`dash_seal.png`), and 8 hand-inked relic icons (`icons/icon_*.png`). | CSS custom properties resolved dynamically against `document.baseURI` in `UIManager.ts` to prevent relative stylesheet subpath issues. |
| `public/assets/audio/` | 20 studio-baked OGG Vorbis audio files (`slash_1/2`, `hit_soft/heavy`, `enemy_death/big`, `dash/dash_ember`, `xp_chime_1/2/3`, `player_hurt`, `burrow`, `telegraph`, `spit`, `explosion`, `wave_clear`, `relic_pick`, `gameover`, and 16s seamless `ambient_cave.ogg`). | Preloaded & decoded into `AudioBuffer` instances by `AudioEngine.ts` with pitch jitter and category rate-limiting. |
| `src/core/` | `GameLoop` (60Hz fixed step + hit-stop), `Camera` (dynamic zoom + trauma shake), `InputManager` (fixed left-half floating joystick + keyboard), `AssetLoader`, `Game`, `types.ts`. | Never hardcode wave counts, enemy stats, or upgrade text here. |
| `src/data/` | `strings.ts` (centralized Arabic copy), `config.ts`, `weapons.ts`, `enemies.ts`, `upgrades.ts`, `waves.ts`. | **Single source of truth** for localization, balancing, waves, enemies, and relics. |
| `src/entities/` | `Player.ts`, `Enemy.ts`, `Projectile.ts`, `XpGem.ts`. | Local kinematics, cloak inertia, weapon swing timing, stride phase, and state timers only. |
| `src/systems/` | `WaveSystem.ts`, `CollisionSystem.ts`, `CombatSystem.ts`, `ParticleSystem.ts`, `RenderSystem.ts`. | Single-responsibility systems with bounded pools and reusable offscreen hit-flash buffer for locked 60 FPS. |
| `src/audio/` | `AudioEngine.ts`. | Sample-based OGG playback, stereo ambient cave wind/drone loop with automatic modal ducking, per-category throttling, and master dynamics compressor. |
| `src/ui/` | `UIManager.ts`. | Sculpted Carapace Health Masks (crack/shatter/gleam animations), carved basalt relic tablets, Fullscreen toggle, mute/pause controls, and Arabic RTL screens. |

---

## 2. Real Visual Asset Pipeline (`public/assets/sprites/`, `public/assets/ui/`)

1. **Cohesive Dark Hand-Inked Subterranean Style:**
   - All hero, enemy, VFX, and UI artwork shares thick black hand-inked outlines, weathered bone-ivory/charcoal-basalt brushwork, and warm amber/crimson/olive accents processed through a unified Python (Pillow/NumPy/SciPy) chroma-key, edge de-fringe, and color-grading pipeline.
2. **Top-Down Armored Hunter (Zero Worm Silhouette):**
   - Rendered in 3 articulated sprite layers:
     - `player_cloak_sheet.png` (4-frame billowing tattered triangular cloth cape anchored beneath broad shoulders with natural turn lag and dash stretch).
     - `player_body_sheet.png` (4-frame top-down armored warrior stride with broad dark chitin pauldrons and horned bone skull mask).
     - `player_weapon.png` (curved bone-and-iron scythe-needle blade gripped in the right gauntlet, swinging dynamically through a sharp 136° cleave arc synced with `slash_arc.png`).
3. **High-Contrast Animated Subterranean Insects:**
   - All 3 enemies use 4-frame hip-pivot alternating tripod walk-cycle sprite sheets with crisp contrast against the low-value seamless `floor_tile.png` basalt flagstones:
     - `enemy_swarmer_sheet.png` (**قُراد الجُحور** — bronze-rust chitin mite with bone pincers).
     - `enemy_charger_sheet.png` (**الجالوت المُقرَّن** — 3-plate crimson-fissured armored stag-beetle tank with ivory horns).
     - `enemy_spitter_sheet.png` (**نافثة السُّموم** — dark-chitin arachnid tick with pulsing translucent olive venom sac).
4. **Combat Readability & Clutter Cleanup:**
   - Static geometric player range circle removed entirely; reach reads organically from blade slashes and darts.
   - Bug death floor stains reduced in size/opacity (`<= 0.24`) and fade out completely within `4.2s`.
   - *Ember Wake* dash trails render cracked molten basalt `ember_fissure.png` floor decals paired with crisp upward-rising golden `ember_spark` streaks (zero blurry orange boxes).
   - Distracting `LEVEL X` world popups removed in favor of a subtle golden ground shimmer and HUD rank badge gleam.
   - XP drops render warm glowing `xp_shard.png` crystals with golden aura halos and magnetic pull trails.

---

## 3. Arabic Localization, Typography & Smart RTL (`src/data/strings.ts`, `index.html`, `src/style.css`)

- **Centralized Arabic Copy (`src/data/strings.ts`):** Evocative, concise Arabic naming for the game (**سِرب الأعماق**), all 8 relics, enemy titles, wave subtitles, HUD labels, Pause, and Game Over epitaphs.
- **Typography:** Loads Google Fonts variable subsets **Reem Kufi** & **Amiri** (carved stone titles/tablets) paired with **Cairo** (sharp mobile descriptions and `font-variant-numeric: tabular-nums` timers/counters).
- **Smart RTL without Inverting Controls:**
  - `html[lang="ar" dir="rtl"]` drives all menus, HUD reading flow (Carapace Masks top-right, Wave Crest top-center, Kills/Fullscreen/Mute/Pause top-left), and carved upgrade tablets.
  - `#controls-layer` is explicitly locked to `dir="ltr"` with the floating touch joystick strictly on the left 58% of the canvas and the circular sculpted Dash medallion (`اندفاع`) anchored bottom-right.

---

## 4. Sculpted UI & Carapace Health System (`src/ui/UIManager.ts`)

- **Carapace Health Masks:** Replaces HTML progress bars with sculpted bone vessel masks (`5` base masks at 100 HP, `+1` mask per *Carapace Surge* up to `10`). Each mask dynamically transitions `mask_full.png` → `mask_cracked.png` → `mask_broken.png` with CSS shatter shake on hit and warm golden-ivory gleam on heal.
- **Zero 1px CSS Boxes:** Upgrade tablets (`tablet_frame.png`), Pause/Game Over altars (`slab_panel.png`), HUD wave crest (`wave_crest.png` with integrated ember progress vein), CTA buttons (`btn_carved.png`), and Dash medallion (`dash_seal.png`) all render from real carved dark stone PNG assets.
- **Fullscreen Support:** Dedicated carved Fullscreen toggle button (`#btn-fullscreen` / `#btn-start-fullscreen`) for mobile & tablet landscape play.

---

## 5. Organic OGG Audio Engine & Cave Ambience (`public/assets/audio/`, `src/audio/AudioEngine.ts`)

- **Real Sample-Based Audio:** Zero procedural square/sawtooth oscillators or harsh woody clicks. All 20 `.ogg` assets are synthesized offline in Python with multi-layer acoustic shaping, Butterworth low-pass warmth (`< 2.4kHz`), and stereo subterranean stone **Convolution Reverb**.
- **Continuous Cave Soundscape:** `ambient_cave.ogg` (16s overlap-crossfaded seamless stereo cave wind, gentle D2/A2 cavern drone, and distant reverbed water droplets) starts softly on first interaction, ducks smoothly on Pause/Upgrade/Game Over, and obeys the Mute button.
- **Ear-Comfort Guardrails:** Per-category cooldowns (`xp: 95ms`, `shot: 95ms`, `hit: 75ms`, `death: 85ms`), global polyphony cap (`12`), subtle playback pitch variation, and warm octave-4 D-minor pentatonic XP harp chimes (`xp_chime_1/2/3.ogg`).

---

## 6. Wave Director & Pacing Rules (`src/data/waves.ts`, `src/systems/WaveSystem.ts`)

Unchanged from the proven v0.2 Pulse-and-Breathing Director:
- Choreographed tactical formations separated by `2.0–3.0s` breathers.
- `0.85s` telegraphed ground burrows before every emergence.
- Strict live + pending archetype caps per wave (`Wave 1` mites only -> `Wave 2` Horned Goliath -> `Wave 3` Venom Tick -> `Wave 4+` combined formations).
- Soft Boids separation physics + firm non-overlapping shell constraints.

---

## 7. Verification & Release History

- **v0.1:** Initial playable vertical slice, core 60Hz engine, 3 enemies, 8 upgrades, GitHub Pages pipeline.
- **v0.2:** Pulse-and-Breathing Wave Director, strict live archetype caps, 0.85s Telegraphed Burrows, Soft Boids separation.
- **v0.3 (Current):** Real Hand-Inked Visual Asset Pipeline (`public/assets/sprites/`, `public/assets/ui/`), Top-Down Armored Hunter (cloak + curved blade + slash smear), 4-frame insect walk cycles, Full Arabic RTL Localization (`src/data/strings.ts`, Reem Kufi + Cairo + Amiri), Sculpted Carapace Health Masks & Carved Stone Monolith UI, Fullscreen toggle, Combat Visual Cleanup (no range circle, ember fissures + sharp sparks, fast-fading decals), and Real OGG Audio Engine with Seamless Ambient Cave Loop. Verified via `npm run build` and Chrome DevTools at `915×412` with zero 404s and zero console errors.
- **v0.4 (Next):** Persistent LocalStorage Best Wave & Run History, Wave 5 Broodmother Boss encounter, and Capacitor Android wrapper + haptic feedback.
