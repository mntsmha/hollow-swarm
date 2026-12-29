# HOLLOW SWARM — Game Design & Architecture Document

**Genre:** Landscape Action Wave Roguelike  
**Target Platforms:** Mobile Landscape (Capacitor -> Android / Google Play) & Web  
**Visual Pillar:** *Dark Chitin & Bioluminescent* — high-contrast ink silhouettes with glowing amber, violet, and toxic-green focal elements over textured subterranean stone so every threat stays legible on mobile screens.  
**Core Engine:** Vite + TypeScript + HTML5 Canvas 2D (fixed 60Hz simulation, zero external game engines, procedural Web Audio API).

---

## 1. Architectural Rules (For Daily Iteration)

Keep the codebase strictly **Data-Driven** and **Unidirectional** so daily additions (new enemies, weapons, upgrades, bosses, biomes) never create spaghetti dependencies:

```
src/core/types.ts  (pure types & math — imports nothing)
       ▲
src/data/*         (pure tuning tables — imports only types/config)
       ▲
src/entities/*     (stateful simulation actors — imports types & data)
       ▲
src/systems/*      (stateless/focused processors — combat, collision, waves, particles, render)
       ▲
src/core/Game.ts   (orchestrator — owns world state, transitions, audio & UI hooks)
```

### Folder Responsibilities

| Folder | Owns | Rule |
| :--- | :--- | :--- |
| `src/core/` | `GameLoop` (60Hz fixed step + hit-stop), `Camera` (zoom + trauma shake), `InputManager` (floating touch joystick + keyboard), `Game` (state machine), `types.ts` | Never hardcode enemy stats or upgrade formulas here. |
| `src/data/` | `config.ts`, `weapons.ts`, `enemies.ts`, `upgrades.ts`, `waves.ts` | **First place to edit** when balancing or adding new content. |
| `src/entities/` | `Player.ts`, `Enemy.ts`, `Projectile.ts`, `XpGem.ts` | Entities hold state and local kinematics; cross-entity interactions belong in `src/systems/`. |
| `src/systems/` | `CombatSystem.ts`, `CollisionSystem.ts`, `WaveSystem.ts`, `ParticleSystem.ts`, `RenderSystem.ts` | One responsibility per system. Keep allocations low to maintain locked 60 FPS on mobile. |
| `src/audio/` | `AudioEngine.ts` | Procedural Web Audio API SFX (zero asset load latency; respects mute toggle & mobile unlock). |
| `src/ui/` | `UIManager.ts` | Minimal DOM overlays (Start, HUD, 1-of-3 Upgrade Draft, Pause, Game Over) decoupled from simulation ticks. |

---

## 2. Core Gameplay Loop & Rules

1. **Instant Entry:** One tap (`ENTER THE SWARM` / `Space` / `Enter`) launches Wave 1 with zero friction.
2. **Controls:**
   - **Mobile Landscape:** Left half of screen = floating dynamic touch joystick (re-centers smoothly on reversal). Bottom-right = ergonomic `DASH` button with radial cooldown sweep.
   - **Desktop:** `WASD` / Arrow Keys to move, `Space` / `Shift` to Dash, `Esc` / `P` to Pause, `1`/`2`/`3` to pick upgrades.
3. **Player & Combat:**
   - Smooth acceleration/friction movement inside a bounded subterranean cavern (`1840 × 1160` world units).
   - **Dash:** High-speed burst with invulnerability frames (`0.27s` i-frames), ghostly afterimage trail, input buffering (`0.11s`), and an on-character mini cooldown arc.
   - **Auto-Aim Weapon (`Chitin Needle`):** Automatically tracks and fires at the nearest enemy inside weapon range, rendering a subtle range halo and directional target reticle.
4. **Enemy Archetypes (`src/data/enemies.ts`):**
   - **Skitter Mite (`swarmer`) — Amber Glow:** Fast pack rusher with sinusoidal weave and rapid 6-leg skitter.
   - **Horned Goliath (`charger`) — Violet Glow:** Heavy armored beetle that stops, projects a **crimson danger telegraph lane**, rockets across the lane at high speed, then briefly recovers.
   - **Venom Tick (`spitter`) — Toxic Green Glow:** Mid-range kiter that backs off if crowded, swells its venom sac to telegraph, and fires glowing acid globs.
5. **Wave Escalation & XP (`src/data/waves.ts`):**
   - Each wave runs **30 seconds**. Spawn rate, pack size, HP, and speed escalate cleanly across handcrafted Waves 1–5 and infinite scaling Waves 6+.
   - Slain enemies drop glowing bioluminescent XP gems (Cyan / Amber / Violet tiers) that magnetize toward the player.
   - Reaching an XP threshold levels up the hunter mid-wave (small heal + slight base damage boost + burst feedback).
   - Clearing a 30s wave triggers a celebratory **end-of-wave XP vacuum**, followed by the **1-of-3 Evolution Draft**.
6. **Day-1 Upgrades (`src/data/upgrades.ts`):**
   - `split_volley` — +1 projectile per burst in a tight fan.
   - `ember_wake` — Dashing leaves scorching amber flame patches.
   - `rapid_stinger` — +24% attack speed & +12% projectile speed.
   - `volatile_ichor` — Slain bugs detonate in a bioluminescent AoE shockwave.
   - `abyssal_pull` — +55% XP magnet range & +15% bonus XP.
   - `carapace_surge` — +25 Max HP (+25 instant heal), +14% move speed & faster dash cooldown.
   - `piercing_fang` — +1 projectile pierce & +12% base damage.
   - `orbital_wisps` — Summons orbiting lantern blades that slice nearby insects.

---

## 3. Game Feel & Visual Legibility Standards

- **60 FPS Budget:** Pre-bake static cavern floor texture onto an offscreen canvas once on boot; cap particle/decal/floating-number pools (`GAME_FEEL_CONFIG`); cap `devicePixelRatio` at `2`.
- **Feedback Stack:** Every hit combines white silhouette flash (`75ms`) + directional knockback + floating damage popup + chitin/ink burst particles + procedural pitch-jittered audio. Heavy hits / Charger kills / player damage add trauma screen shake and micro hit-stop (`18–55ms`).
- **Readability Rule:** Dark floor (`#11141a`), ink silhouettes (`#07080c`), bright rim strokes, and color-coded threat channels:
  - **Amber / Ivory** = Player & Swarmer
  - **Violet + Red Telegraph** = Charger
  - **Toxic Green** = Spitter & Acid Projectiles
  - **Cyan / Gold / Violet Shards** = XP Gems

---

## 4. Capacitor & Google Play Readiness Checklist

- `vite.config.ts` uses `base: './'` for local WebView asset loading (`dist/`).
- Viewport enforces `viewport-fit=cover`, `user-scalable=no`, `touch-action: none`, and CSS safe-area insets.
- Zero external runtime assets required for core audio/rendering (instant cold start on Android).
- Next steps to wrap with Capacitor when ready:
  1. `npm install @capacitor/core @capacitor/cli @capacitor/android`
  2. `npx cap init "Hollow Swarm" com.hollowswarm.game --web-dir dist`
  3. Lock `android:screenOrientation="sensorLandscape"` in `AndroidManifest.xml` + immersive fullscreen flags.

---

## 5. Daily Development Roadmap

- **Phase 1 (Current — Day 1 Vertical Slice):** Core 60Hz engine, landscape touch + keyboard controls, 3 distinct insect enemies, 30s wave loop, 8 impactful upgrades, procedural audio, dark chitin renderer.
- **Phase 2 (Meta & Retention):** LocalStorage high-score & best-wave tracking, Unlockable Starter Shells (classes with unique passives), Daily Seeded Challenge run.
- **Phase 3 (Bosses & Elite Modifiers):** Wave 5 / Wave 10 Cavern Broodmother Boss with multi-phase telegraphs, Elite glowing enemy variants dropping guaranteed upgrade chests.
- **Phase 4 (Weapons & Synergies):** Secondary weapon slots (Arc Spore, Chitin Boomerang, Acid Nova), Evolution synergies when pairing maxed upgrades (e.g. *Split Volley + Piercing Fang = Rail Stinger*).
- **Phase 5 (Biomes & Polish):** Unlockable cavern arenas (Fungal Deep, Obsidian Hive, Amber Crypt), haptic feedback via Capacitor Haptics plugin, Google Play Games achievements & leaderboards.
