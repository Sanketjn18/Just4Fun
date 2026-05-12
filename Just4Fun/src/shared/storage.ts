// Persistent storage for high scores, settings, and progress

const PREFIX = 'j4f_';

export interface HighScore {
  score: number;
  playerName: string;
  date: string;
}

export interface GameProgress {
  gamesPlayed: number;
  highScore: number;
  unlockedSkins: string[];
  achievements: string[];
}

export const Storage = {
  get<T>(key: string, fallback: T): T {
    try {
      const item = localStorage.getItem(PREFIX + key);
      return item ? JSON.parse(item) : fallback;
    } catch {
      return fallback;
    }
  },

  set<T>(key: string, value: T): void {
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value));
    } catch {
      console.warn('Failed to save to localStorage');
    }
  },

  remove(key: string): void {
    localStorage.removeItem(PREFIX + key);
  },

  // High Scores
  getHighScore(gameId: string): number {
    return this.get<number>(`hs_${gameId}`, 0);
  },

  setHighScore(gameId: string, score: number): boolean {
    const current = this.getHighScore(gameId);
    if (score > current) {
      this.set(`hs_${gameId}`, score);
      return true;
    }
    return false;
  },

  // Game Progress
  getProgress(gameId: string): GameProgress {
    return this.get<GameProgress>(`progress_${gameId}`, {
      gamesPlayed: 0,
      highScore: 0,
      unlockedSkins: ['default'],
      achievements: [],
    });
  },

  updateProgress(gameId: string, updates: Partial<GameProgress>): void {
    const current = this.getProgress(gameId);
    this.set(`progress_${gameId}`, { ...current, ...updates });
  },

  incrementGamesPlayed(gameId: string): void {
    const p = this.getProgress(gameId);
    this.updateProgress(gameId, { gamesPlayed: p.gamesPlayed + 1 });
  },

  unlockSkin(gameId: string, skinId: string): void {
    const p = this.getProgress(gameId);
    if (!p.unlockedSkins.includes(skinId)) {
      this.updateProgress(gameId, { unlockedSkins: [...p.unlockedSkins, skinId] });
    }
  },

  unlockAchievement(achievementId: string): boolean {
    const all = this.get<string[]>('achievements', []);
    if (!all.includes(achievementId)) {
      this.set('achievements', [...all, achievementId]);
      return true;
    }
    return false;
  },

  getAchievements(): string[] {
    return this.get<string[]>('achievements', []);
  },

  hasAchievement(id: string): boolean {
    return this.getAchievements().includes(id);
  },
};
