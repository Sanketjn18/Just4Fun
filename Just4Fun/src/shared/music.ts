// Procedural music engine — per-game soundscapes via Web Audio API
import { settings } from './settings';

let ctx: AudioContext | null = null;
let masterGainNode: GainNode | null = null;

function getCtx(): AudioContext {
  if (!ctx) {
    ctx = new AudioContext();
    masterGainNode = ctx.createGain();
    masterGainNode.gain.value = settings.effectiveMusicVolume;
    masterGainNode.connect(ctx.destination);
    settings.onChange(() => {
      if (masterGainNode) masterGainNode.gain.value = settings.effectiveMusicVolume;
    });
  }
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => { /* blocked by browser until interaction */ });
  }
  return ctx;
}

function getMaster(): GainNode {
  getCtx();
  return masterGainNode!;
}

// Scale definitions
const SCALES = {
  minor: [0, 2, 3, 5, 7, 8, 10],
  major: [0, 2, 4, 5, 7, 9, 11],
  pentatonic: [0, 2, 4, 7, 9],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  japanese: [0, 2, 3, 7, 8],
};

function noteToFreq(note: number, octave = 4, rootFreq = 440): number {
  return rootFreq * Math.pow(2, (note + (octave - 4) * 12) / 12);
}

function randomNote(scale: number[], octave = 4, root = 9): number {
  const semitone = scale[Math.floor(Math.random() * scale.length)];
  return noteToFreq(semitone + root, octave);
}

interface Layer {
  gain: GainNode;
  stop: () => void;
}

class MusicTrack {
  private layers: Layer[] = [];
  private running = false;
  private tempoMs = 500;

  addLayer(layerFn: () => Layer): void {
    const l = layerFn();
    this.layers.push(l);
  }

  setTempo(bpm: number): void {
    this.tempoMs = (60 / bpm) * 1000;
  }

  setLayerVolume(index: number, volume: number, fadeDuration = 0.5): void {
    const l = this.layers[index];
    if (!l) return;
    const ac = getCtx();
    l.gain.gain.linearRampToValueAtTime(volume, ac.currentTime + fadeDuration);
  }

  stop(): void {
    this.running = false;
    this.layers.forEach(l => {
      try { l.stop(); } catch { /* ignore */ }
      try { l.gain.disconnect(); } catch { /* ignore */ }
    });
    this.layers = [];
  }
}

// Create a looping oscillator layer
function createOscLayer(
  type: OscillatorType,
  freqFn: () => number,
  volume: number,
  pattern: number[] // durations in beats
): Layer {
  const ac = getCtx();
  const gain = ac.createGain();
  gain.gain.value = volume;
  gain.connect(getMaster());

  let running = true;
  let patternIdx = 0;
  let scheduledTime = ac.currentTime + 0.05;

  const schedule = (): void => {
    if (!running) return;
    const osc = ac.createOscillator();
    const env = ac.createGain();
    osc.type = type;
    osc.frequency.value = freqFn();
    const dur = pattern[patternIdx % pattern.length] * 0.5;
    patternIdx++;

    env.gain.setValueAtTime(0, scheduledTime);
    env.gain.linearRampToValueAtTime(1, scheduledTime + 0.02);
    env.gain.linearRampToValueAtTime(0.7, scheduledTime + dur * 0.5);
    env.gain.linearRampToValueAtTime(0, scheduledTime + dur);

    osc.connect(env);
    env.connect(gain);
    osc.start(scheduledTime);
    osc.stop(scheduledTime + dur);

    scheduledTime += dur;
    setTimeout(schedule, Math.max(0, (scheduledTime - ac.currentTime - 0.1) * 1000));
  };

  schedule();
  return { gain, stop: () => { running = false; gain.disconnect(); } };
}

// White noise generator
function createNoiseLayer(volume: number, filterFreq: number, filterType: BiquadFilterType): Layer {
  const ac = getCtx();
  const bufferSize = ac.sampleRate * 2;
  const buffer = ac.createBuffer(1, bufferSize, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

  const gain = ac.createGain();
  gain.gain.value = volume;
  const filter = ac.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.value = filterFreq;
  gain.connect(filter);
  filter.connect(getMaster());

  let source: AudioBufferSourceNode | null = null;
  const play = (): void => {
    source = ac.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(gain);
    source.start();
  };
  play();

  return { gain, stop: () => { try { source?.stop(); } catch { /* ok */ } gain.disconnect(); } };
}

// Pulse / rhythmic click layer
function createPulseLayer(bpm: number, volume: number, freq: number): Layer {
  const ac = getCtx();
  const gain = ac.createGain();
  gain.gain.value = volume;
  gain.connect(getMaster());

  let running = true;
  const interval = (60 / bpm) * 1000;
  const beat = (): void => {
    if (!running) return;
    const osc = ac.createOscillator();
    const env = ac.createGain();
    osc.frequency.value = freq;
    osc.type = 'sine';
    env.gain.setValueAtTime(1, ac.currentTime);
    env.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.1);
    osc.connect(env); env.connect(gain);
    osc.start(); osc.stop(ac.currentTime + 0.1);
    setTimeout(beat, interval);
  };
  beat();

  return { gain, stop: () => { running = false; gain.disconnect(); } };
}

// Available music moods for selection
export const MUSIC_MOODS = [
  { id: 'default', name: 'Default', icon: '🎮' },
  { id: 'chill', name: 'Lo-fi Chill', icon: '☕' },
  { id: 'energetic', name: 'Energetic', icon: '⚡' },
  { id: 'epic', name: 'Epic', icon: '🎬' },
  { id: 'ambient', name: 'Ambient', icon: '🌊' },
  { id: 'retro', name: 'Retro 8-bit', icon: '👾' },
  { id: 'focus', name: 'Focus', icon: '🧘' },
  { id: 'synthwave', name: 'Synthwave', icon: '🌆' },
];

// Game-specific music factories
export const Music = {
  currentTrack: null as MusicTrack | null,

  stop(): void {
    this.currentTrack?.stop();
    this.currentTrack = null;
  },

  // Game 1: Neon Drift — driving synthwave
  neonDrift(speedFactor = 1.0): MusicTrack {
    this.stop();
    const track = new MusicTrack();
    const bpm = 120 * speedFactor;
    track.setTempo(bpm);

    // Bass line
    const bassNotes = [55, 55, 73, 82, 55, 55, 65, 73].map(n => n);
    let bassIdx = 0;
    track.addLayer(() => createOscLayer('sawtooth', () => {
      const f = bassNotes[bassIdx % bassNotes.length]; bassIdx++;
      return f;
    }, 0.08, [1, 1, 0.5, 0.5, 1, 1, 0.5, 0.5]));

    // Lead arpeggio
    const scale = SCALES.minor;
    track.addLayer(() => createOscLayer('square', () => randomNote(scale, 5, 9), 0.04, [0.25, 0.25, 0.25, 0.25]));

    // Hi-hat noise
    track.addLayer(() => createNoiseLayer(0.02, 8000, 'highpass'));

    this.currentTrack = track;
    return track;
  },

  // Game 2: Hex Crush — ethereal ambient
  hexCrush(): MusicTrack {
    this.stop();
    const track = new MusicTrack();

    // Bell tones
    const scale = SCALES.pentatonic;
    track.addLayer(() => createOscLayer('sine', () => randomNote(scale, 5, 0), 0.05, [2, 1.5, 1, 2.5]));
    track.addLayer(() => createOscLayer('sine', () => randomNote(scale, 4, 0), 0.04, [3, 2, 2, 3]));

    // Pad drone
    track.addLayer(() => createNoiseLayer(0.015, 400, 'lowpass'));

    this.currentTrack = track;
    return track;
  },

  // Game 3: Whispers — dark ambient drone
  whispers(): MusicTrack {
    this.stop();
    const track = new MusicTrack();

    // Deep sub rumble
    track.addLayer(() => createNoiseLayer(0.03, 80, 'lowpass'));
    track.addLayer(() => createOscLayer('sine', () => 55 + Math.random() * 5, 0.06, [4, 3, 4, 5]));

    // Dissonant stabs
    const scale = SCALES.chromatic;
    track.addLayer(() => createOscLayer('sawtooth', () => randomNote(scale, 3, 0), 0.015, [6, 4, 8, 5]));

    this.currentTrack = track;
    return track;
  },

  // Game 4: Orbit Weaver — cosmic ambient
  orbitWeaver(): MusicTrack {
    this.stop();
    const track = new MusicTrack();

    const scale = SCALES.lydian;
    track.addLayer(() => createOscLayer('sine', () => randomNote(scale, 4, 0), 0.05, [4, 3, 2, 4]));
    track.addLayer(() => createOscLayer('sine', () => randomNote(scale, 3, 0), 0.04, [6, 4, 5, 3]));
    track.addLayer(() => createNoiseLayer(0.01, 200, 'lowpass'));

    this.currentTrack = track;
    return track;
  },

  // Dune Buggy — upbeat surf-rock / adventure
  duneBuggy(): MusicTrack {
    this.stop();
    const track = new MusicTrack();
    track.setTempo(120);

    // Driving bass — A2-D2-E2-D2 riff
    const bassNotes = [110, 73.4, 82.4, 73.4, 110, 73.4, 98, 82.4];
    let bassIdx = 0;
    track.addLayer(() => createOscLayer('sawtooth', () => {
      const f = bassNotes[bassIdx % bassNotes.length]; bassIdx++;
      return f;
    }, 0.06, [1, 0.5, 0.5, 1]));

    // Surf guitar-like lead
    const scale = SCALES.pentatonic;
    track.addLayer(() => createOscLayer('square', () => randomNote(scale, 5, 9), 0.035, [0.5, 0.5, 1, 0.5, 0.5]));

    // Rhythm arp
    track.addLayer(() => createOscLayer('triangle', () => randomNote(scale, 4, 9), 0.025, [0.25, 0.25, 0.5, 0.25]));

    // Kick drum
    track.addLayer(() => createPulseLayer(120, 0.05, 55));

    // Hi-hat
    track.addLayer(() => createNoiseLayer(0.018, 8000, 'highpass'));

    this.currentTrack = track;
    return track;
  },

  // Game 5: Stack Tower — lo-fi chill
  stackTower(): MusicTrack {
    this.stop();
    const track = new MusicTrack();
    track.setTempo(85);

    const scale = SCALES.major;
    // Piano-like chords
    track.addLayer(() => createOscLayer('sine', () => randomNote(scale, 4, 0), 0.05, [1, 1, 0.5, 0.5, 1]));
    track.addLayer(() => createOscLayer('triangle', () => randomNote(scale, 3, 0), 0.04, [2, 1.5, 2]));
    // Soft kick
    track.addLayer(() => createPulseLayer(85, 0.03, 80));

    this.currentTrack = track;
    return track;
  },

  // Game 6: Phantom Blade — taiko drums
  phantomBlade(): MusicTrack {
    this.stop();
    const track = new MusicTrack();

    const scale = SCALES.japanese;
    // Taiko hits
    track.addLayer(() => createPulseLayer(120, 0.08, 60));
    track.addLayer(() => createPulseLayer(60, 0.06, 40));
    // Flute-like melody
    track.addLayer(() => createOscLayer('sine', () => randomNote(scale, 6, 0), 0.04, [1, 0.5, 0.5, 2, 1]));

    this.currentTrack = track;
    return track;
  },

  // Game 7: Color Pulse — EDM electronica
  colorPulse(comboLevel = 0): MusicTrack {
    this.stop();
    const track = new MusicTrack();
    track.setTempo(140);

    // Beat
    track.addLayer(() => createPulseLayer(140, 0.08, 60));
    // Bass
    const scale = SCALES.minor;
    track.addLayer(() => createOscLayer('sawtooth', () => randomNote(scale, 2, 9), 0.05, [0.5, 0.5, 0.5, 0.5]));

    // Add layers for higher combos
    if (comboLevel > 2) {
      track.addLayer(() => createOscLayer('square', () => randomNote(scale, 4, 9), 0.03, [0.25, 0.25, 0.25, 0.25]));
    }
    if (comboLevel > 5) {
      track.addLayer(() => createOscLayer('sine', () => randomNote(scale, 5, 9), 0.04, [0.5, 0.25, 0.25]));
    }

    this.currentTrack = track;
    return track;
  },

  // Hub ambient
  hub(): MusicTrack {
    this.stop();
    const track = new MusicTrack();
    const scale = SCALES.major;
    track.addLayer(() => createOscLayer('sine', () => randomNote(scale, 4, 0), 0.03, [4, 3, 4, 5]));
    track.addLayer(() => createNoiseLayer(0.008, 300, 'lowpass'));
    this.currentTrack = track;
    return track;
  },

  // ─── Universal mood tracks ────────────────────────

  moodChill(): MusicTrack {
    this.stop();
    const track = new MusicTrack();
    track.setTempo(80);
    const scale = SCALES.pentatonic;
    // Warm piano-like chords
    track.addLayer(() => createOscLayer('sine', () => randomNote(scale, 4, 0), 0.05, [2, 1.5, 1, 2, 1.5]));
    track.addLayer(() => createOscLayer('triangle', () => randomNote(scale, 3, 0), 0.035, [3, 2, 2.5, 3]));
    // Soft bass
    track.addLayer(() => createOscLayer('sine', () => randomNote(scale, 2, 0), 0.04, [2, 2, 1.5, 2.5]));
    // Gentle kick
    track.addLayer(() => createPulseLayer(80, 0.025, 60));
    // Vinyl noise
    track.addLayer(() => createNoiseLayer(0.01, 600, 'lowpass'));
    this.currentTrack = track;
    return track;
  },

  moodEnergetic(): MusicTrack {
    this.stop();
    const track = new MusicTrack();
    track.setTempo(132);
    const scale = SCALES.minor;
    // Driving bass
    const bassNotes = [55, 55, 73, 82, 55, 65, 73, 55];
    let bIdx = 0;
    track.addLayer(() => createOscLayer('sawtooth', () => {
      const f = bassNotes[bIdx % bassNotes.length]; bIdx++;
      return f;
    }, 0.07, [0.5, 0.5, 1, 0.5, 0.5]));
    // Lead synth
    track.addLayer(() => createOscLayer('square', () => randomNote(scale, 5, 9), 0.04, [0.25, 0.25, 0.5, 0.25, 0.25]));
    // Arp
    track.addLayer(() => createOscLayer('sawtooth', () => randomNote(scale, 4, 9), 0.025, [0.25, 0.25, 0.25, 0.25]));
    // Kick
    track.addLayer(() => createPulseLayer(132, 0.06, 55));
    // Hi-hat
    track.addLayer(() => createNoiseLayer(0.02, 9000, 'highpass'));
    this.currentTrack = track;
    return track;
  },

  moodEpic(): MusicTrack {
    this.stop();
    const track = new MusicTrack();
    track.setTempo(100);
    const scale = SCALES.lydian;
    // Grand pad
    track.addLayer(() => createOscLayer('sine', () => randomNote(scale, 3, 0), 0.06, [4, 3, 4, 3]));
    track.addLayer(() => createOscLayer('sine', () => randomNote(scale, 4, 0), 0.05, [3, 4, 3, 4]));
    // Brass-like stabs
    track.addLayer(() => createOscLayer('sawtooth', () => randomNote(scale, 4, 0), 0.03, [2, 1.5, 2, 2.5]));
    // Timpani pulse
    track.addLayer(() => createPulseLayer(50, 0.07, 45));
    track.addLayer(() => createPulseLayer(100, 0.03, 65));
    // Sub bass swell
    track.addLayer(() => createOscLayer('sine', () => 40 + Math.random() * 10, 0.05, [8, 6, 8]));
    this.currentTrack = track;
    return track;
  },

  moodAmbient(): MusicTrack {
    this.stop();
    const track = new MusicTrack();
    const scale = SCALES.pentatonic;
    // Sparse bell tones
    track.addLayer(() => createOscLayer('sine', () => randomNote(scale, 5, 0), 0.04, [4, 3, 5, 4, 6]));
    track.addLayer(() => createOscLayer('sine', () => randomNote(scale, 4, 0), 0.03, [6, 5, 4, 7]));
    // Soft pad
    track.addLayer(() => createNoiseLayer(0.012, 300, 'lowpass'));
    // Deep drone
    track.addLayer(() => createOscLayer('sine', () => 55 + Math.random() * 5, 0.04, [8, 6, 10]));
    this.currentTrack = track;
    return track;
  },

  moodRetro(): MusicTrack {
    this.stop();
    const track = new MusicTrack();
    track.setTempo(115);
    const scale = SCALES.major;
    // 8-bit melody
    track.addLayer(() => createOscLayer('square', () => randomNote(scale, 5, 0), 0.04, [0.5, 0.5, 1, 0.5, 0.5, 1]));
    // 8-bit bass
    track.addLayer(() => createOscLayer('square', () => randomNote(scale, 3, 0), 0.05, [1, 1, 0.5, 0.5, 1]));
    // Triangle arp
    track.addLayer(() => createOscLayer('triangle', () => randomNote(scale, 4, 0), 0.03, [0.25, 0.25, 0.25, 0.25]));
    // Noise drums
    track.addLayer(() => createPulseLayer(115, 0.04, 80));
    track.addLayer(() => createNoiseLayer(0.015, 7000, 'highpass'));
    this.currentTrack = track;
    return track;
  },

  moodFocus(): MusicTrack {
    this.stop();
    const track = new MusicTrack();
    track.setTempo(65);
    const scale = SCALES.major;
    // Minimal piano
    track.addLayer(() => createOscLayer('sine', () => randomNote(scale, 4, 0), 0.04, [3, 2.5, 2, 3.5]));
    // Very soft pad
    track.addLayer(() => createNoiseLayer(0.006, 250, 'lowpass'));
    // Gentle sub
    track.addLayer(() => createOscLayer('sine', () => randomNote(scale, 3, 0), 0.025, [4, 3, 5]));
    this.currentTrack = track;
    return track;
  },

  memoryGrid(): MusicTrack {
    this.stop();
    const track = new MusicTrack();
    track.setTempo(75);
    const scale = SCALES.pentatonic;
    // Sparse contemplative melody
    track.addLayer(() => createOscLayer('square', () => randomNote(scale, 5, 0), 0.025, [3, 2, 4, 3, 5]));
    // Soft triangle pad
    track.addLayer(() => createOscLayer('triangle', () => randomNote(scale, 4, 0), 0.03, [4, 3, 5, 4]));
    // Deep sub tone
    track.addLayer(() => createOscLayer('sine', () => randomNote(scale, 3, 0), 0.04, [6, 5, 8]));
    // Gentle hi-hat
    track.addLayer(() => createNoiseLayer(0.008, 6000, 'highpass'));
    this.currentTrack = track;
    return track;
  },

  brickBreaker(): MusicTrack {
    this.stop();
    const track = new MusicTrack();
    track.setTempo(130);
    const scale = SCALES.major;
    // Bouncy 8-bit melody
    track.addLayer(() => createOscLayer('square', () => randomNote(scale, 5, 0), 0.035, [0.5, 0.5, 1, 0.5, 0.25, 0.25]));
    // 8-bit bass
    track.addLayer(() => createOscLayer('square', () => randomNote(scale, 3, 0), 0.05, [1, 0.5, 0.5, 1]));
    // Triangle arp
    track.addLayer(() => createOscLayer('triangle', () => randomNote(scale, 4, 0), 0.025, [0.25, 0.25, 0.25, 0.25]));
    // Kick
    track.addLayer(() => createPulseLayer(130, 0.04, 80));
    // Hi-hat
    track.addLayer(() => createNoiseLayer(0.012, 8000, 'highpass'));
    this.currentTrack = track;
    return track;
  },

  moodSynthwave(): MusicTrack {
    this.stop();
    const track = new MusicTrack();
    track.setTempo(171);

    // Driving sawtooth bass — A2-E2-F2-D2 pattern
    const bassNotes = [110, 82.4, 87.3, 73.4, 110, 82.4, 87.3, 73.4];
    let bassIdx = 0;
    track.addLayer(() => createOscLayer('sawtooth', () => {
      const f = bassNotes[bassIdx % bassNotes.length]; bassIdx++;
      return f;
    }, 0.07, [1, 1, 1, 1]));

    // Bright 16th-note arp — Am pentatonic in octaves 4-5
    const arpNotes = [440, 523, 587, 659, 880, 659, 587, 523];
    let arpIdx = 0;
    track.addLayer(() => createOscLayer('square', () => {
      const f = arpNotes[arpIdx % arpNotes.length]; arpIdx++;
      return f;
    }, 0.03, [0.25, 0.25, 0.25, 0.25]));

    // Soaring sine lead — slower melody
    const scale = SCALES.minor;
    track.addLayer(() => createOscLayer('sine', () => randomNote(scale, 5, 9), 0.045, [2, 1, 1, 2, 2]));

    // Punchy kick at 171 BPM
    track.addLayer(() => createPulseLayer(171, 0.07, 50));

    // Hi-hat — 8th notes
    track.addLayer(() => createNoiseLayer(0.02, 9000, 'highpass'));

    // Snare on beats 2 & 4 (half-tempo)
    track.addLayer(() => createPulseLayer(85.5, 0.04, 180));

    this.currentTrack = track;
    return track;
  },

  carEscape(): MusicTrack {
    this.stop();
    const track = new MusicTrack();
    track.setTempo(140);
    const scale = SCALES.major;
    // Funky bass line
    const bassNotes = [130.8, 130.8, 164.8, 174.6, 130.8, 146.8, 164.8, 130.8];
    let bassIdx = 0;
    track.addLayer(() => createOscLayer('square', () => {
      const f = bassNotes[bassIdx % bassNotes.length]; bassIdx++;
      return f;
    }, 0.06, [0.5, 0.5, 1, 0.5, 0.5]));
    // Bright melody
    track.addLayer(() => createOscLayer('square', () => randomNote(scale, 5, 0), 0.03, [0.5, 0.25, 0.25, 0.5, 0.5]));
    // Bouncy arp
    track.addLayer(() => createOscLayer('triangle', () => randomNote(scale, 4, 0), 0.025, [0.25, 0.25, 0.25, 0.25]));
    // Kick
    track.addLayer(() => createPulseLayer(140, 0.05, 70));
    // Hi-hat
    track.addLayer(() => createNoiseLayer(0.015, 8000, 'highpass'));
    this.currentTrack = track;
    return track;
  },

  playMood(moodId: string, gameId?: string): MusicTrack {
    switch (moodId) {
      case 'chill': return this.moodChill();
      case 'energetic': return this.moodEnergetic();
      case 'epic': return this.moodEpic();
      case 'ambient': return this.moodAmbient();
      case 'retro': return this.moodRetro();
      case 'focus': return this.moodFocus();
      case 'synthwave': return this.moodSynthwave();
      case 'default':
      default:
        // Fall back to game-specific default track
        switch (gameId) {
          case 'neon-drift': return this.neonDrift();
          case 'stack-tower': return this.stackTower();
          case 'dune-buggy': return this.duneBuggy();
          case 'brick-breaker': return this.brickBreaker();
          case 'memory-grid': return this.memoryGrid();
          case 'car-escape': return this.carEscape();
          default: return this.hub();
        }
    }
  },
};

// Resume context on user interaction
document.addEventListener('click', () => getCtx(), { once: true });
document.addEventListener('touchstart', () => getCtx(), { once: true });
