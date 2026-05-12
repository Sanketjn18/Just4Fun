// Settings panel UI — per-game, HTML/CSS overlay on Three.js canvas
import { settings, Settings } from './settings';
import { SKINS, HUB_THEMES } from './unlockables';
import { MUSIC_MOODS, Music } from './music';
import { Storage } from './storage';
import { SFX } from './audio';

export type SettingsSection = 'audio' | 'visual' | 'accessibility' | 'gameplay' | 'personalization';

export interface GameSettingsOpts {
  gearButton?: boolean;
  sections?: SettingsSection[];
}

export function createSettingsUI(
  gameId?: string,
  opts?: GameSettingsOpts,
): { open: () => void; close: () => void; toggle: () => void } {
  const showGear = opts?.gearButton !== false;
  const sections = opts?.sections ?? ['audio', 'visual', 'accessibility', 'gameplay', 'personalization'];

  const backdrop = document.createElement('div');
  backdrop.style.cssText = `
    position:fixed;inset:0;z-index:100;
    background:rgba(0,0,0,0.5);backdrop-filter:blur(4px);
    display:none;opacity:0;transition:opacity 0.3s ease;
  `;

  const panel = document.createElement('div');
  panel.style.cssText = `
    position:fixed;top:0;right:0;bottom:0;width:min(420px,100vw);
    z-index:101;background:linear-gradient(135deg,#0d1117 0%,#161b22 100%);
    border-left:1px solid rgba(255,255,255,0.1);
    overflow-y:auto;padding:24px;
    transform:translateX(100%);transition:transform 0.4s cubic-bezier(0.34,1.56,0.64,1);
    font-family:'Segoe UI',sans-serif;color:#e6edf3;
    scrollbar-width:thin;scrollbar-color:rgba(255,255,255,0.2) transparent;
  `;

  let isOpen = false;

  const open = (): void => {
    isOpen = true;
    backdrop.style.display = 'block';
    requestAnimationFrame(() => {
      backdrop.style.opacity = '1';
      panel.style.transform = 'translateX(0)';
    });
  };
  const close = (): void => {
    isOpen = false;
    backdrop.style.opacity = '0';
    panel.style.transform = 'translateX(100%)';
    setTimeout(() => { backdrop.style.display = 'none'; }, 400);
  };
  const toggle = (): void => isOpen ? close() : open();

  backdrop.addEventListener('click', close);

  // ─── Build panel ─────────────────────────────────────
  panel.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:24px">
      <h2 style="margin:0;font-size:20px;font-weight:700;background:linear-gradient(135deg,#58a6ff,#bc8cff);-webkit-background-clip:text;-webkit-text-fill-color:transparent">Settings</h2>
      <button id="settings-close" style="background:none;border:1px solid rgba(255,255,255,0.15);color:#e6edf3;width:32px;height:32px;border-radius:8px;cursor:pointer;font-size:16px">✕</button>
    </div>
    <div id="settings-sections"></div>
    <button id="settings-reset" style="width:100%;margin-top:24px;padding:12px;background:rgba(255,50,50,0.1);border:1px solid rgba(255,50,50,0.3);color:#ff6b6b;border-radius:8px;cursor:pointer;font-size:14px;transition:all 0.2s">
      Reset to Defaults
    </button>
  `;

  const sectionsEl = panel.querySelector('#settings-sections')!;

  // ─── Helper builders ─────────────────────────────────

  const sec = (title: string, content: string): string => `
    <details open style="margin-bottom:16px">
      <summary style="cursor:pointer;padding:10px 14px;background:rgba(255,255,255,0.05);border-radius:8px;font-weight:600;font-size:13px;list-style:none;display:flex;justify-content:space-between;align-items:center;user-select:none">
        ${title} <span style="opacity:0.5;font-size:11px">▼</span>
      </summary>
      <div style="padding:12px 4px 4px">${content}</div>
    </details>
  `;

  const slider = (label: string, key: keyof Settings, min = 0, max = 1, step = 0.01): string => {
    const val = settings.get(key) as number;
    return `
      <label style="display:block;margin-bottom:14px">
        <div style="display:flex;justify-content:space-between;margin-bottom:6px;font-size:13px;opacity:0.8">
          <span>${label}</span><span id="val-${key}">${Math.round(val * 100)}%</span>
        </div>
        <input type="range" data-key="${key}" min="${min}" max="${max}" step="${step}" value="${val}"
          style="width:100%;accent-color:#58a6ff;cursor:pointer">
      </label>
    `;
  };

  const toggle3 = (label: string, key: keyof Settings): string => {
    const val = settings.get(key) as boolean;
    return `
      <label style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;cursor:pointer">
        <span style="font-size:13px;opacity:0.8">${label}</span>
        <input type="checkbox" data-key="${key}" ${val ? 'checked' : ''}
          style="width:40px;height:22px;appearance:none;background:${val ? '#58a6ff' : 'rgba(255,255,255,0.15)'};border-radius:11px;cursor:pointer;transition:background 0.2s;position:relative">
      </label>
    `;
  };

  const select = (label: string, key: keyof Settings, options: { value: string; label: string }[]): string => {
    const val = settings.get(key) as string;
    const selectOpts = options.map(o => `<option value="${o.value}" ${val === o.value ? 'selected' : ''}>${o.label}</option>`).join('');
    return `
      <label style="display:block;margin-bottom:14px">
        <div style="font-size:13px;opacity:0.8;margin-bottom:6px">${label}</div>
        <select data-key="${key}" style="width:100%;padding:8px 12px;background:#1c2128;border:1px solid rgba(255,255,255,0.15);color:#e6edf3;border-radius:6px;font-size:13px;cursor:pointer">
          ${selectOpts}
        </select>
      </label>
    `;
  };

  const textInput = (label: string, key: keyof Settings): string => {
    const val = settings.get(key) as string;
    return `
      <label style="display:block;margin-bottom:14px">
        <div style="font-size:13px;opacity:0.8;margin-bottom:6px">${label}</div>
        <input type="text" data-key="${key}" value="${val}" maxlength="20"
          style="width:100%;box-sizing:border-box;padding:8px 12px;background:#1c2128;border:1px solid rgba(255,255,255,0.15);color:#e6edf3;border-radius:6px;font-size:13px">
      </label>
    `;
  };

  // ─── Music mood picker ───────────────────────────────

  function buildMusicMoodPicker(): string {
    if (!gameId) return '';
    const currentMood = settings.get('gameMusicMood')[gameId] || 'default';
    const btns = MUSIC_MOODS.map(m => {
      const active = currentMood === m.id;
      return `
        <button data-mood="${m.id}" style="
          padding:7px 12px;border-radius:8px;font-size:12px;cursor:pointer;
          border:1px solid ${active ? '#58a6ff' : 'rgba(255,255,255,0.12)'};
          background:${active ? 'rgba(88,166,255,0.2)' : 'rgba(255,255,255,0.04)'};
          color:${active ? '#58a6ff' : '#e6edf3'};transition:all 0.2s;
          display:inline-flex;align-items:center;gap:4px;
        ">${m.icon} ${m.name}</button>
      `;
    }).join('');
    return `
      <div style="margin-bottom:14px">
        <div style="font-size:13px;opacity:0.8;margin-bottom:8px">Music Mood</div>
        <div id="mood-picker" style="display:flex;flex-wrap:wrap;gap:6px">${btns}</div>
      </div>
    `;
  }

  // ─── Skins picker ────────────────────────────────────

  function buildSkinsSection(): string {
    if (!gameId) return '';
    const gameSkins = SKINS[gameId] || [];
    if (!gameSkins.length) return '';
    const unlockedSkins = Storage.getProgress(gameId).unlockedSkins;
    const currentSkin = settings.get('gameSkins')[gameId] ?? 'default';

    const skinBtns = gameSkins.map(skin => {
      const unlocked = unlockedSkins.includes(skin.id);
      const active = currentSkin === skin.id;
      return `
        <button data-skin="${skin.id}" data-game="${gameId}" style="
          padding:8px 14px;border-radius:6px;font-size:12px;cursor:${unlocked ? 'pointer' : 'default'};
          border:1px solid ${active ? '#58a6ff' : 'rgba(255,255,255,0.15)'};
          background:${active ? 'rgba(88,166,255,0.2)' : 'rgba(255,255,255,0.05)'};
          color:${unlocked ? '#e6edf3' : '#6e7681'};transition:all 0.2s;position:relative;
        ">${skin.name}${!unlocked ? ' 🔒' : ''}</button>
      `;
    }).join('');

    return `
      <div style="margin-bottom:14px">
        <div style="font-size:13px;opacity:0.8;margin-bottom:8px">Game Skin</div>
        <div style="display:flex;flex-wrap:wrap;gap:8px">${skinBtns}</div>
      </div>
    `;
  }

  // ─── Assemble sections ───────────────────────────────

  let html = '';

  if (sections.includes('audio')) {
    html += sec('🔊 Audio',
      slider('Master Volume', 'masterVolume') +
      slider('Music Volume', 'musicVolume') +
      slider('SFX Volume', 'sfxVolume') +
      toggle3('Mute All', 'muted') +
      buildMusicMoodPicker()
    );
  }

  if (sections.includes('visual')) {
    html += sec('🎨 Visual',
      select('Particle Quality', 'particleQuality', [
        { value: 'low', label: 'Low (25%)' }, { value: 'medium', label: 'Medium (60%)' }, { value: 'high', label: 'High (100%)' }
      ]) +
      select('Bloom Intensity', 'bloomIntensity', [
        { value: 'low', label: 'Low' }, { value: 'medium', label: 'Medium' }, { value: 'high', label: 'High' }
      ]) +
      toggle3('Screen Shake', 'screenShake') +
      toggle3('Post Processing', 'postProcessing') +
      toggle3('Show FPS', 'showFPS')
    );
  }

  if (sections.includes('accessibility')) {
    html += sec('♿ Accessibility',
      select('Color Blind Mode', 'colorBlindMode', [
        { value: 'none', label: 'None' }, { value: 'protanopia', label: 'Protanopia (Red-Green)' },
        { value: 'deuteranopia', label: 'Deuteranopia (Green-Red)' }, { value: 'tritanopia', label: 'Tritanopia (Blue-Yellow)' }
      ]) +
      select('Font Size', 'fontSize', [
        { value: 'small', label: 'Small' }, { value: 'medium', label: 'Medium' }, { value: 'large', label: 'Large' }
      ]) +
      toggle3('Reduced Motion', 'reducedMotion') +
      toggle3('High Contrast', 'highContrast')
    );
  }

  if (sections.includes('gameplay')) {
    html += sec('🎮 Gameplay',
      select('Difficulty', 'difficulty', [
        { value: 'easy', label: 'Easy' }, { value: 'normal', label: 'Normal' }, { value: 'hard', label: 'Hard' }
      ]) +
      toggle3('Show Tutorial', 'showTutorial')
    );
  }

  if (sections.includes('personalization')) {
    html += sec('🎭 Personalization',
      textInput('Player Name', 'playerName') +
      (!gameId ? select('Hub Theme', 'hubTheme', [
        { value: 'starfield', label: 'Starfield' }, { value: 'matrix', label: 'Matrix Rain' }, { value: 'gradient', label: 'Gradient Wave' }
      ]) : '') +
      buildSkinsSection()
    );
  }

  sectionsEl.innerHTML = html;

  // ─── Wire event handlers ─────────────────────────────

  panel.querySelectorAll('input[type="range"]').forEach(el => {
    el.addEventListener('input', (e) => {
      const input = e.target as HTMLInputElement;
      const key = input.dataset['key'] as keyof Settings;
      const val = parseFloat(input.value);
      settings.set(key, val as Settings[typeof key]);
      const display = panel.querySelector(`#val-${key}`);
      if (display) display.textContent = Math.round(val * 100) + '%';
    });
  });

  panel.querySelectorAll('input[type="checkbox"]').forEach(el => {
    el.addEventListener('change', (e) => {
      const input = e.target as HTMLInputElement;
      const key = input.dataset['key'] as keyof Settings;
      settings.set(key, input.checked as Settings[typeof key]);
      input.style.background = input.checked ? '#58a6ff' : 'rgba(255,255,255,0.15)';
      try { SFX.uiClick(); } catch { /* ok */ }
    });
  });

  panel.querySelectorAll('select').forEach(el => {
    el.addEventListener('change', (e) => {
      const sel = e.target as HTMLSelectElement;
      const key = sel.dataset['key'] as keyof Settings;
      settings.set(key, sel.value as Settings[typeof key]);
      try { SFX.uiClick(); } catch { /* ok */ }
    });
  });

  panel.querySelectorAll('input[type="text"]').forEach(el => {
    el.addEventListener('change', (e) => {
      const input = e.target as HTMLInputElement;
      const key = input.dataset['key'] as keyof Settings;
      settings.set(key, input.value as Settings[typeof key]);
    });
  });

  // Music mood buttons — use event delegation on the picker container
  const moodPicker = panel.querySelector('#mood-picker');
  if (moodPicker && gameId) {
    const gid = gameId;
    moodPicker.addEventListener('click', (e) => {
      e.stopPropagation();
      const target = (e.target as HTMLElement).closest('button[data-mood]') as HTMLElement | null;
      if (!target) return;

      const moodId = target.dataset['mood']!;
      const moods = { ...settings.get('gameMusicMood'), [gid]: moodId };
      settings.set('gameMusicMood', moods);

      // Play the selected mood immediately
      try { Music.playMood(moodId, gid); } catch { /* ok */ }

      // Update button visuals
      moodPicker.querySelectorAll('button[data-mood]').forEach(b => {
        const el = b as HTMLElement;
        const isActive = el.dataset['mood'] === moodId;
        el.style.borderColor = isActive ? '#58a6ff' : 'rgba(255,255,255,0.12)';
        el.style.background = isActive ? 'rgba(88,166,255,0.2)' : 'rgba(255,255,255,0.04)';
        el.style.color = isActive ? '#58a6ff' : '#e6edf3';
      });

      try { SFX.uiClick(); } catch { /* ok */ }
    });
  }

  // Reset
  panel.querySelector('#settings-reset')?.addEventListener('click', () => {
    settings.reset();
    close();
    setTimeout(open, 100);
    try { SFX.uiBack(); } catch { /* ok */ }
  });

  panel.querySelector('#settings-close')?.addEventListener('click', () => {
    close();
    try { SFX.uiBack(); } catch { /* ok */ }
  });

  document.body.appendChild(backdrop);
  document.body.appendChild(panel);

  if (showGear) {
    const gearBtn = document.createElement('button');
    gearBtn.innerHTML = '⚙️';
    gearBtn.title = 'Settings';
    gearBtn.style.cssText = `
      position:fixed;top:16px;right:16px;z-index:50;
      width:44px;height:44px;border-radius:12px;
      background:rgba(0,0,0,0.6);backdrop-filter:blur(8px);
      border:1px solid rgba(255,255,255,0.15);cursor:pointer;
      font-size:20px;transition:transform 0.3s,background 0.2s;
    `;
    gearBtn.addEventListener('click', () => { toggle(); try { SFX.uiClick(); } catch { /* ok */ } });
    gearBtn.addEventListener('mouseenter', () => { gearBtn.style.transform = 'rotate(90deg) scale(1.1)'; });
    gearBtn.addEventListener('mouseleave', () => { gearBtn.style.transform = ''; });
    document.body.appendChild(gearBtn);
  }

  return { open, close, toggle };
}

// Achievement toast notification
export function showAchievementToast(title: string, description: string, icon: string): void {
  const toast = document.createElement('div');
  toast.style.cssText = `
    position:fixed;bottom:24px;left:50%;transform:translateX(-50%) translateY(80px);
    z-index:200;background:linear-gradient(135deg,#1c2128,#0d1117);
    border:1px solid rgba(88,166,255,0.4);border-radius:12px;
    padding:14px 20px;display:flex;align-items:center;gap:14px;
    min-width:300px;box-shadow:0 8px 32px rgba(0,0,0,0.5);
    transition:transform 0.5s cubic-bezier(0.34,1.56,0.64,1);
    font-family:'Segoe UI',sans-serif;color:#e6edf3;
  `;
  toast.innerHTML = `
    <span style="font-size:28px">${icon}</span>
    <div>
      <div style="font-size:11px;opacity:0.6;margin-bottom:2px;text-transform:uppercase;letter-spacing:1px">Achievement Unlocked!</div>
      <div style="font-weight:700;font-size:15px;color:#58a6ff">${title}</div>
      <div style="font-size:12px;opacity:0.7">${description}</div>
    </div>
  `;
  document.body.appendChild(toast);
  requestAnimationFrame(() => {
    toast.style.transform = 'translateX(-50%) translateY(0)';
  });
  setTimeout(() => {
    toast.style.transform = 'translateX(-50%) translateY(80px)';
    setTimeout(() => toast.remove(), 600);
  }, 4000);
}

// FPS counter
export function createFPSCounter(): { update: (fps: number) => void } {
  const el = document.createElement('div');
  el.style.cssText = `
    position:fixed;top:8px;left:8px;z-index:50;
    font-family:monospace;font-size:12px;color:#58a6ff;
    background:rgba(0,0,0,0.5);padding:2px 6px;border-radius:4px;
    pointer-events:none;display:none;
  `;
  document.body.appendChild(el);

  settings.onChange(s => {
    el.style.display = s.showFPS ? 'block' : 'none';
  });
  el.style.display = settings.get('showFPS') ? 'block' : 'none';

  return {
    update(fps: number): void {
      el.textContent = `${fps} FPS`;
    },
  };
}

// HUD score display
export function createHUD(gameId: string): {
  setScore: (n: number) => void;
  setLives: (n: number) => void;
  showMessage: (msg: string, duration?: number) => void;
  remove: () => void;
} {
  const hud = document.createElement('div');
  hud.style.cssText = `
    position:fixed;inset:0;z-index:10;pointer-events:none;
    font-family:'Segoe UI',sans-serif;
  `;

  const scoreEl = document.createElement('div');
  scoreEl.style.cssText = `
    position:absolute;top:20px;left:50%;transform:translateX(-50%);
    font-size:28px;font-weight:700;color:#fff;
    text-shadow:0 0 20px rgba(88,166,255,0.8);
    letter-spacing:2px;
  `;
  scoreEl.textContent = '0';

  const livesEl = document.createElement('div');
  livesEl.style.cssText = `
    position:absolute;top:20px;left:20px;
    font-size:20px;color:#ff6b6b;
  `;

  const msgEl = document.createElement('div');
  msgEl.style.cssText = `
    position:absolute;top:60px;left:50%;transform:translateX(-50%);
    font-size:22px;font-weight:800;color:#fff;
    text-shadow:0 0 20px rgba(88,166,255,0.8);
    opacity:0;transition:opacity 0.3s ease;
    pointer-events:none;text-align:center;
    background:rgba(0,0,0,0.35);padding:6px 18px;border-radius:8px;
    backdrop-filter:blur(4px);
  `;

  hud.appendChild(scoreEl);
  hud.appendChild(livesEl);
  hud.appendChild(msgEl);
  document.body.appendChild(hud);

  let msgTimeout: number;

  return {
    setScore(n: number): void {
      scoreEl.textContent = n.toLocaleString();
    },
    setLives(n: number): void {
      livesEl.textContent = '❤️'.repeat(Math.max(0, n));
    },
    showMessage(msg: string, duration = 2000): void {
      clearTimeout(msgTimeout);
      msgEl.textContent = msg;
      msgEl.style.opacity = '1';
      msgTimeout = window.setTimeout(() => { msgEl.style.opacity = '0'; }, duration);
    },
    remove(): void {
      hud.remove();
    },
  };
}
