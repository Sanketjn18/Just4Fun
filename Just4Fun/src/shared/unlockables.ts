// Achievement and unlock system
import { Storage } from './storage';
import { SFX } from './audio';

export interface Achievement {
  id: string;
  title: string;
  description: string;
  icon: string;
  unlockedAt?: string;
}

export const ACHIEVEMENTS: Achievement[] = [
  // Stack Tower
  { id: 'stack_100', title: 'Sky High', description: 'Score 100 in Stack Tower', icon: '🏗️' },
  { id: 'stack_perfect5', title: 'Perfection', description: 'Land 5 perfect stacks in a row', icon: '⭐' },
  // Neon Drift
  { id: 'drift_km1', title: 'Neon Rider', description: 'Travel 1km in Neon Drift', icon: '🏍️' },
  { id: 'drift_powerup10', title: 'Power Hungry', description: 'Collect 10 power-ups', icon: '⚡' },
  // Dune Buggy
  { id: 'buggy_500m', title: 'Dune Rider', description: 'Travel 500m in Dune Buggy', icon: '🏎️' },
  { id: 'buggy_2000m', title: 'Road Warrior', description: 'Travel 2000m in Dune Buggy', icon: '🏜️' },
  { id: 'buggy_flip3', title: 'Acrobat', description: 'Land 3 flips in a single run', icon: '🤸' },
  { id: 'buggy_coins100', title: 'Coin Hoarder', description: 'Collect 100 coins in a single run', icon: '🪙' },
  // Brick Breaker
  { id: 'bb_clear5', title: 'Brick Buster', description: 'Clear 5 campaign levels in Brick Breaker', icon: '🧱' },
  { id: 'bb_clear25', title: 'Demolition Expert', description: 'Clear all 25 campaign levels', icon: '💥' },
  { id: 'bb_endless5k', title: 'Endless Runner', description: 'Score 5000 in Endless mode', icon: '♾️' },
  { id: 'bb_powerup20', title: 'Power Player', description: 'Collect 20 power-ups in one game', icon: '⚡' },
  // Memory Grid
  { id: 'mg_round10', title: 'Sharp Mind', description: 'Reach round 10 in Classic mode', icon: '🧠' },
  { id: 'mg_round25', title: 'Photographic Memory', description: 'Reach round 25 in Classic', icon: '📸' },
  { id: 'mg_timed30', title: 'Speed Demon', description: 'Score 30+ in Timed mode', icon: '⏱️' },
  { id: 'mg_allmod', title: 'Challenge Accepted', description: 'Clear a round with all modifiers on', icon: '🏅' },
  // Car Escape
  { id: 'ce_clear10', title: 'Traffic Controller', description: 'Clear 10 campaign levels in Car Escape', icon: '🚗' },
  { id: 'ce_clear30', title: 'Parking Master', description: 'Clear all 30 campaign levels', icon: '🅿️' },
  { id: 'ce_endless100', title: 'Escape Artist', description: 'Clear 100 cars in Endless mode', icon: '🏃' },
  { id: 'ce_combo5', title: 'Quick Fingers', description: 'Get a 5x combo streak', icon: '⚡' },
  // Completionist
  { id: 'all_games', title: 'Arcade Champion', description: 'Play all six games at least once', icon: '🏆' },
];

// Skin definitions per game
export const SKINS: Record<string, { id: string; name: string; unlockAchievement?: string }[]> = {
  'neon-drift': [
    { id: 'cyberpunk', name: 'Cyberpunk' },
    { id: 'retro80s', name: 'Retro 80s', unlockAchievement: 'drift_km1' },
    { id: 'vaporwave', name: 'Vaporwave', unlockAchievement: 'drift_powerup10' },
  ],
  'stack-tower': [
    { id: 'pastel', name: 'Pastel' },
    { id: 'monochrome', name: 'Monochrome', unlockAchievement: 'stack_100' },
    { id: 'sunset', name: 'Sunset', unlockAchievement: 'stack_perfect5' },
  ],
  'dune-buggy': [
    { id: 'desert', name: 'Desert' },
    { id: 'offroad', name: 'Off-Road', unlockAchievement: 'buggy_500m' },
    { id: 'volcanic', name: 'Volcanic', unlockAchievement: 'buggy_2000m' },
  ],
  'brick-breaker': [
    { id: 'classic', name: 'Classic' },
    { id: 'neon', name: 'Neon Glow', unlockAchievement: 'bb_clear5' },
    { id: 'blaze', name: 'Blaze', unlockAchievement: 'bb_clear25' },
  ],
  'memory-grid': [
    { id: 'classic', name: 'Classic' },
    { id: 'neon', name: 'Neon', unlockAchievement: 'mg_round10' },
    { id: 'matrix', name: 'Matrix', unlockAchievement: 'mg_round25' },
  ],
  'car-escape': [
    { id: 'funky', name: 'Funky' },
    { id: 'sunset', name: 'Sunset', unlockAchievement: 'ce_clear10' },
    { id: 'neon', name: 'Neon Night', unlockAchievement: 'ce_clear30' },
  ],
};

export const HUB_THEMES = [
  { id: 'starfield', name: 'Starfield' },
  { id: 'matrix', name: 'Matrix Rain', unlockAchievement: 'all_games' },
  { id: 'gradient', name: 'Gradient Wave', unlockAchievement: 'all_games' },
];

type AchievementListener = (achievement: Achievement) => void;
const listeners: AchievementListener[] = [];

export function onAchievementUnlocked(fn: AchievementListener): void {
  listeners.push(fn);
}

export function unlock(achievementId: string): void {
  const isNew = Storage.unlockAchievement(achievementId);
  if (isNew) {
    const ach = ACHIEVEMENTS.find(a => a.id === achievementId);
    if (ach) {
      SFX.achievementUnlocked();
      listeners.forEach(l => l(ach));
      // Auto-unlock related skins
      Object.entries(SKINS).forEach(([gameId, skins]) => {
        skins.forEach(skin => {
          if (skin.unlockAchievement === achievementId) {
            Storage.unlockSkin(gameId, skin.id);
          }
        });
      });
    }
  }
}

export function checkAchievement(id: string, condition: boolean): void {
  if (condition && !Storage.hasAchievement(id)) {
    unlock(id);
  }
}

export function getAchievementProgress(): Achievement[] {
  const unlocked = Storage.getAchievements();
  return ACHIEVEMENTS.map(a => ({
    ...a,
    unlockedAt: unlocked.includes(a.id) ? new Date().toLocaleDateString() : undefined,
  }));
}
