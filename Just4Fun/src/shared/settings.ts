// Global settings manager — centralized state, persisted to localStorage
import { Storage } from './storage';

export interface Settings {
  // Audio
  masterVolume: number;   // 0-1
  musicVolume: number;    // 0-1
  sfxVolume: number;      // 0-1
  muted: boolean;

  // Visual
  particleQuality: 'low' | 'medium' | 'high';
  screenShake: boolean;
  showFPS: boolean;
  bloomIntensity: 'low' | 'medium' | 'high';
  shadowQuality: 'off' | 'low' | 'medium' | 'high';
  postProcessing: boolean;

  // Accessibility
  colorBlindMode: 'none' | 'protanopia' | 'deuteranopia' | 'tritanopia';
  reducedMotion: boolean;
  fontSize: 'small' | 'medium' | 'large';
  highContrast: boolean;

  // Gameplay
  difficulty: 'easy' | 'normal' | 'hard';
  controlScheme: 'keyboard' | 'mouse' | 'touch' | 'auto';
  showTutorial: boolean;

  // Personalization
  playerName: string;
  hubTheme: 'starfield' | 'matrix' | 'gradient';
  gameSkins: Record<string, string>; // gameId -> skinId
  gameMusicMood: Record<string, string>; // gameId -> moodId
}

const DEFAULTS: Settings = {
  masterVolume: 0.8,
  musicVolume: 0.6,
  sfxVolume: 0.8,
  muted: false,

  particleQuality: 'high',
  screenShake: true,
  showFPS: false,
  bloomIntensity: 'medium',
  shadowQuality: 'medium',
  postProcessing: true,

  colorBlindMode: 'none',
  reducedMotion: false,
  fontSize: 'medium',
  highContrast: false,

  difficulty: 'normal',
  controlScheme: 'auto',
  showTutorial: true,

  playerName: 'Player',
  hubTheme: 'starfield',
  gameSkins: {
    'neon-drift': 'cyberpunk',
    'stack-tower': 'pastel',
    'dune-buggy': 'desert',
    'brick-breaker': 'classic',
    'memory-grid': 'classic',
    'car-escape': 'funky',
  },
  gameMusicMood: {},
};

type SettingsListener = (settings: Settings) => void;

class SettingsManager {
  private _settings: Settings;
  private _listeners: SettingsListener[] = [];

  constructor() {
    const saved = Storage.get<Partial<Settings>>('settings', {});
    this._settings = { ...DEFAULTS, ...saved };
    this._settings.gameSkins = { ...DEFAULTS.gameSkins, ...(saved.gameSkins || {}) };
    this._settings.gameMusicMood = { ...DEFAULTS.gameMusicMood, ...(saved.gameMusicMood || {}) };
  }

  get<K extends keyof Settings>(key: K): Settings[K] {
    return this._settings[key];
  }

  set<K extends keyof Settings>(key: K, value: Settings[K]): void {
    this._settings[key] = value;
    this._save();
    this._notify();
  }

  update(partial: Partial<Settings>): void {
    Object.assign(this._settings, partial);
    this._save();
    this._notify();
  }

  reset(): void {
    this._settings = { ...DEFAULTS };
    this._save();
    this._notify();
  }

  getAll(): Settings {
    return { ...this._settings };
  }

  // Computed helpers
  get effectiveMusicVolume(): number {
    return this._settings.muted ? 0 : this._settings.masterVolume * this._settings.musicVolume;
  }

  get effectiveSfxVolume(): number {
    return this._settings.muted ? 0 : this._settings.masterVolume * this._settings.sfxVolume;
  }

  get particleMultiplier(): number {
    return { low: 0.25, medium: 0.6, high: 1.0 }[this._settings.particleQuality];
  }

  get bloomStrength(): number {
    return { low: 0.15, medium: 0.35, high: 0.6 }[this._settings.bloomIntensity];
  }

  onChange(listener: SettingsListener): () => void {
    this._listeners.push(listener);
    return () => { this._listeners = this._listeners.filter(l => l !== listener); };
  }

  private _save(): void {
    Storage.set('settings', this._settings);
  }

  private _notify(): void {
    this._listeners.forEach(l => l(this._settings));
  }
}

export const settings = new SettingsManager();
