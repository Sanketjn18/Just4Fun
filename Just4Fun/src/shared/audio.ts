// Procedural SFX manager using Web Audio API
import { settings } from './settings';

let ctx: AudioContext | null = null;
let crashBuffer: AudioBuffer | null = null;

function getCtx(): AudioContext {
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function loadCrashSound(): void {
  if (crashBuffer) return;
  fetch('/audio/crash.mp3')
    .then(r => r.arrayBuffer())
    .then(buf => getCtx().decodeAudioData(buf))
    .then(decoded => { crashBuffer = decoded; })
    .catch(() => {});
}

function masterGain(): GainNode {
  const ac = getCtx();
  const g = ac.createGain();
  g.gain.value = settings.effectiveSfxVolume;
  g.connect(ac.destination);
  return g;
}

// Generic tone
function playTone(
  freq: number,
  type: OscillatorType,
  duration: number,
  gainStart = 0.3,
  gainEnd = 0,
  detune = 0
): void {
  const ac = getCtx();
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  const master = masterGain();

  osc.type = type;
  osc.frequency.value = freq;
  osc.detune.value = detune;
  gain.gain.setValueAtTime(gainStart, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(Math.max(gainEnd, 0.001), ac.currentTime + duration);

  osc.connect(gain);
  gain.connect(master);
  osc.start(ac.currentTime);
  osc.stop(ac.currentTime + duration);
}

// Add filter to a node
function filtered(node: AudioNode, type: BiquadFilterType, freq: number): BiquadFilterNode {
  const ac = getCtx();
  const f = ac.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  node.connect(f);
  return f;
}

export const SFX = {
  // Stack Tower
  stackLand(): void {
    playTone(200, 'sine', 0.15, 0.4, 0.01);
    playTone(300, 'sine', 0.1, 0.2, 0.01, 10);
  },
  stackPerfect(): void {
    [523, 659, 784, 1047].forEach((f, i) => {
      setTimeout(() => playTone(f, 'sine', 0.2, 0.3, 0.01), i * 80);
    });
  },
  stackGameOver(): void {
    playTone(400, 'sawtooth', 0.4, 0.3, 0.01);
    setTimeout(() => playTone(300, 'sawtooth', 0.4, 0.3, 0.01), 150);
    setTimeout(() => playTone(200, 'sawtooth', 0.6, 0.3, 0.01), 300);
  },

  // Neon Drift
  driftBoost(): void {
    const ac = getCtx();
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    const master = masterGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(200, ac.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1200, ac.currentTime + 0.3);
    gain.gain.setValueAtTime(0.2, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.3);
    osc.connect(gain); gain.connect(master);
    osc.start(); osc.stop(ac.currentTime + 0.3);
  },
  driftCrash(): void {
    const ac = getCtx();
    if (crashBuffer) {
      const source = ac.createBufferSource();
      source.buffer = crashBuffer;
      const gain = ac.createGain();
      const master = masterGain();
      gain.gain.value = 0.8;
      source.connect(gain);
      gain.connect(master);
      source.start();
    } else {
      const buf = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ac.sampleRate * 0.1));
      const source = ac.createBufferSource();
      const gain = ac.createGain();
      const master = masterGain();
      source.buffer = buf;
      gain.gain.value = 0.5;
      source.connect(gain); gain.connect(master);
      source.start();
    }
  },
  driftCollect(): void {
    playTone(880, 'sine', 0.1, 0.3, 0.01);
    setTimeout(() => playTone(1320, 'sine', 0.1, 0.2, 0.01), 80);
  },

  // Hex Crush
  hexMatch(): void {
    [440, 550, 660].forEach((f, i) => {
      setTimeout(() => playTone(f, 'sine', 0.15, 0.25, 0.01), i * 50);
    });
  },
  hexCombo(): void {
    [523, 659, 784, 1047, 1319].forEach((f, i) => {
      setTimeout(() => playTone(f, 'sine', 0.2, 0.4, 0.01), i * 60);
    });
  },
  hexSwap(): void {
    playTone(600, 'sine', 0.05, 0.15, 0.01);
  },

  // Orbit Weaver
  orbitLock(): void {
    playTone(880, 'sine', 0.3, 0.3, 0.01);
    playTone(1100, 'sine', 0.2, 0.15, 0.01);
  },
  orbitRelease(): void {
    playTone(440, 'sine', 0.1, 0.2, 0.01);
  },
  orbitDie(): void {
    playTone(300, 'sawtooth', 1.0, 0.2, 0.01);
    setTimeout(() => playTone(200, 'sawtooth', 0.8, 0.2, 0.01), 200);
  },

  // Phantom Blade
  bladeSlash(): void {
    const ac = getCtx();
    const buf = ac.createBuffer(1, ac.sampleRate * 0.15, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const t = i / ac.sampleRate;
      data[i] = Math.sin(2000 * t * Math.exp(-t * 10)) * Math.exp(-t * 20) * 0.5;
    }
    const source = ac.createBufferSource();
    const gain = ac.createGain();
    const master = masterGain();
    source.buffer = buf;
    gain.gain.value = 0.6;
    source.connect(gain); gain.connect(master);
    source.start();
  },
  bladeKill(): void {
    playTone(120, 'sine', 0.3, 0.4, 0.01);
    setTimeout(() => playTone(80, 'sine', 0.4, 0.3, 0.01), 100);
  },
  bladeBossRoar(): void {
    [80, 100, 120].forEach((f, i) => {
      setTimeout(() => playTone(f, 'sawtooth', 0.8, 0.4, 0.01), i * 100);
    });
  },

  // Color Pulse
  pulseHit(color: number): void {
    const freqs: Record<number, number> = {
      0: 523, 1: 659, 2: 784, 3: 1047, 4: 1319, 5: 1568,
    };
    playTone(freqs[color % 6] ?? 523, 'sine', 0.2, 0.4, 0.01);
  },
  pulseMiss(): void {
    playTone(150, 'sawtooth', 0.3, 0.3, 0.01);
  },

  // Whispers
  whisperDoor(): void {
    playTone(150, 'sine', 0.5, 0.3, 0.01);
    playTone(120, 'sine', 0.5, 0.1, 0.01);
  },
  whisperPickup(): void {
    playTone(1200, 'sine', 0.2, 0.2, 0.01);
    setTimeout(() => playTone(1400, 'sine', 0.15, 0.15, 0.01), 100);
  },
  whisperHeartbeat(): void {
    playTone(60, 'sine', 0.15, 0.4, 0.1);
    setTimeout(() => playTone(55, 'sine', 0.1, 0.3, 0.1), 200);
  },

  // Dune Buggy
  buggyLand(): void {
    playTone(120, 'sine', 0.2, 0.4, 0.01);
    playTone(80, 'sine', 0.3, 0.2, 0.01);
  },
  buggyCoinCollect(): void {
    playTone(880, 'sine', 0.1, 0.3, 0.01);
    setTimeout(() => playTone(1320, 'sine', 0.1, 0.2, 0.01), 60);
  },
  buggyFuelCollect(): void {
    [400, 500, 600, 800].forEach((f, i) => {
      setTimeout(() => playTone(f, 'sine', 0.12, 0.25, 0.01), i * 50);
    });
  },
  buggyFlipBonus(): void {
    [523, 659, 784, 1047].forEach((f, i) => {
      setTimeout(() => playTone(f, 'sine', 0.15, 0.35, 0.01), i * 70);
    });
  },
  buggyCrash(): void {
    const ac = getCtx();
    const buf = ac.createBuffer(1, ac.sampleRate * 0.6, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ac.sampleRate * 0.12));
    const source = ac.createBufferSource();
    const gain = ac.createGain();
    const master = masterGain();
    source.buffer = buf;
    gain.gain.value = 0.5;
    source.connect(gain); gain.connect(master);
    source.start();
  },

  // Brick Breaker
  brickHit(): void {
    playTone(500, 'square', 0.05, 0.2, 0.01);
  },
  brickBreak(): void {
    playTone(600, 'square', 0.08, 0.3, 0.01);
    setTimeout(() => playTone(900, 'square', 0.05, 0.15, 0.01), 40);
  },
  paddleHit(): void {
    playTone(300, 'triangle', 0.08, 0.2, 0.01);
  },
  wallBounce(): void {
    playTone(200, 'sine', 0.03, 0.1, 0.01);
  },
  bbPowerUp(): void {
    [523, 659, 784].forEach((f, i) => {
      setTimeout(() => playTone(f, 'square', 0.1, 0.25, 0.01), i * 60);
    });
  },
  laserShoot(): void {
    playTone(1200, 'square', 0.06, 0.15, 0.01);
  },
  brickExplode(): void {
    const ac = getCtx();
    const buf = ac.createBuffer(1, ac.sampleRate * 0.3, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ac.sampleRate * 0.06));
    const source = ac.createBufferSource();
    const gain = ac.createGain();
    const master = masterGain();
    source.buffer = buf;
    gain.gain.value = 0.4;
    source.connect(gain); gain.connect(master);
    source.start();
  },
  levelClear(): void {
    [523, 587, 659, 784, 1047].forEach((f, i) => {
      setTimeout(() => playTone(f, 'square', 0.2, 0.3, 0.01), i * 100);
    });
  },
  ballLost(): void {
    [400, 300, 200].forEach((f, i) => {
      setTimeout(() => playTone(f, 'square', 0.2, 0.2, 0.01), i * 100);
    });
  },
  bbGameOver(): void {
    [300, 250, 200, 150, 100].forEach((f, i) => {
      setTimeout(() => playTone(f, 'sawtooth', 0.3, 0.25, 0.01), i * 120);
    });
  },

  // Memory Grid
  tileReveal(): void {
    playTone(600, 'square', 0.08, 0.15, 0.01);
  },
  tileSelect(): void {
    playTone(500, 'square', 0.05, 0.2, 0.01);
  },
  tileCorrect(): void {
    playTone(800, 'square', 0.1, 0.25, 0.01);
    setTimeout(() => playTone(1000, 'square', 0.08, 0.2, 0.01), 60);
  },
  tileWrong(): void {
    playTone(200, 'sawtooth', 0.3, 0.25, 0.01);
  },
  patternComplete(): void {
    [523, 659, 784, 1047].forEach((f, i) => {
      setTimeout(() => playTone(f, 'square', 0.15, 0.3, 0.01), i * 80);
    });
  },
  mgGameOver(): void {
    [400, 300, 200, 150].forEach((f, i) => {
      setTimeout(() => playTone(f, 'sawtooth', 0.3, 0.2, 0.01), i * 120);
    });
  },

  // Car Escape
  carStart(): void {
    const ac = getCtx();
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    const master = masterGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(80, ac.currentTime);
    osc.frequency.exponentialRampToValueAtTime(200, ac.currentTime + 0.15);
    osc.frequency.exponentialRampToValueAtTime(120, ac.currentTime + 0.3);
    gain.gain.setValueAtTime(0.15, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.3);
    osc.connect(gain); gain.connect(master);
    osc.start(); osc.stop(ac.currentTime + 0.3);
  },
  carHonk(): void {
    playTone(400, 'square', 0.12, 0.15, 0.01);
    setTimeout(() => playTone(500, 'square', 0.1, 0.12, 0.01), 80);
  },
  carExit(): void {
    [600, 700, 850, 1000].forEach((f, i) => {
      setTimeout(() => playTone(f, 'sine', 0.1, 0.2, 0.01), i * 50);
    });
  },
  carBlocked(): void {
    playTone(150, 'sawtooth', 0.15, 0.2, 0.01);
    playTone(120, 'sawtooth', 0.1, 0.15, 0.01);
  },
  ceLevelClear(): void {
    [523, 659, 784, 1047, 1319].forEach((f, i) => {
      setTimeout(() => playTone(f, 'square', 0.18, 0.3, 0.01), i * 90);
    });
  },
  ceCombo(): void {
    [700, 880, 1100].forEach((f, i) => {
      setTimeout(() => playTone(f, 'sine', 0.1, 0.25, 0.01), i * 40);
    });
  },
  ceGameOver(): void {
    [400, 320, 250, 180, 120].forEach((f, i) => {
      setTimeout(() => playTone(f, 'sawtooth', 0.25, 0.2, 0.01), i * 110);
    });
  },

  // UI
  uiClick(): void {
    playTone(800, 'sine', 0.05, 0.15, 0.01);
  },
  uiBack(): void {
    playTone(400, 'sine', 0.08, 0.1, 0.01);
  },
  achievementUnlocked(): void {
    [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => {
      setTimeout(() => playTone(f, 'sine', 0.15, 0.3, 0.01), i * 100);
    });
  },
};

// Resume audio context and preload crash sound on first interaction
document.addEventListener('click', () => { getCtx(); loadCrashSound(); }, { once: true });
document.addEventListener('touchstart', () => { getCtx(); loadCrashSound(); }, { once: true });
