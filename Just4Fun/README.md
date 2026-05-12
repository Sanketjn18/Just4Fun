# Just4Fun Arcade 🎮

A premium web-based **3D game arcade** with 7 fully-featured games powered by Three.js. Each game has its own unique visual theme, procedural music, 3D environments with real lighting and shadows, and post-processing effects.

## Games

| # | Game | Type | Theme |
|---|------|------|-------|
| 1 | **Neon Drift** | 3D Infinite Runner | Cyberpunk / Synthwave |
| 2 | **Hex Crush** | 3D Match-3 Puzzle | Mystical Crystal Cave |
| 3 | **Whispers in the Dark** | First-Person Horror Adventure | Gothic Victorian |
| 4 | **Orbit Weaver** | 3D Gravity Skill | Deep Space / Cosmic |
| 5 | **Stack Tower** | 3D Precision Stacker | Minimalist Pastel |
| 6 | **Phantom Blade** | 3D Arcade Slash | Japanese Ink Wash |
| 7 | **Color Pulse** | 3D Rhythm Reflex | Neon Audiovisual |

## Tech Stack

- **Three.js** — WebGL 3D rendering
- **Cannon-es** — 3D physics
- **TypeScript** — Strict type safety
- **Vite** — Fast build tool with HMR
- **Web Audio API** — Procedural music + SFX (zero audio files!)

## Features

- ✨ Full 3D environments with PBR materials, shadows, and post-processing
- 🎵 Procedural music synthesized in real-time (no audio files)
- 🎮 Settings panel with 25+ options (audio, visual, accessibility, gameplay, personalization)
- 🏆 Achievement system with unlockable game skins
- 📱 Mobile-friendly (touch input supported)
- 💾 Local high scores and progress saved automatically

## Getting Started

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Build for production
npm run build
```

Open [http://localhost:5173](http://localhost:5173) to launch the Game Hub.

## Controls

### General
- **⚙️ gear icon** (top-right) — Settings
- **M** — Toggle mute

### Stack Tower
- Click / Tap / Space — Drop block

### Neon Drift
- A/D or ←/→ — Change lanes

### Color Pulse
- Click the matching color zone when a ring reaches you

### Phantom Blade
- Click and drag (swipe) to slash enemies in the correct direction

### Whispers in the Dark
- **WASD** — Move
- **Mouse** — Look around (click canvas to lock pointer)
- **E** — Interact with objects
- **I** — Open inventory
- **Esc** — Unlock pointer

### Orbit Weaver
- Click / Tap — Release orbit, fly to next planet

## Settings

Access the full settings panel from the hub or any game's pause menu:

- **Audio**: Master, Music, SFX volume sliders
- **Visual**: Particle quality, bloom intensity, shadow quality, screen shake, post-processing toggle, FPS counter
- **Accessibility**: Color-blind modes, reduced motion, font size, high contrast
- **Gameplay**: Difficulty (Easy/Normal/Hard), control scheme, tutorial toggle
- **Personalization**: Player name, hub theme, unlockable game skins

## Achievements

Earn achievements by completing challenges in each game. Achievements unlock alternate visual skins per game and new hub themes.

| Achievement | Condition | Unlocks |
|-------------|-----------|---------|
| Sky High | Score 100 in Stack Tower | Monochrome skin |
| Perfection | 5 perfect stacks in a row | Sunset skin |
| Neon Rider | Travel 1km in Neon Drift | Retro 80s skin |
| Orbital Chain | Chain 10 orbits | Solar System skin |
| Cosmic Voyager | Chain 20 orbits | Abstract Geometry skin |
| Crystal Shatter | 5x combo in Hex Crush | Underwater skin |
| Blade Master | Survive 10 waves | Neon Samurai skin |
| Rhythm Machine | 10x combo in Color Pulse | Pastel Pop skin |
| Survivor | Escape the mansion | Hospital skin |
| Arcade Champion | Play all 7 games | Matrix Rain hub theme |
