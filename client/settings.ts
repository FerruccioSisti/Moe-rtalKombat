// Player settings, saved in the browser (localStorage).
import { DEFAULT_P1, ROSTER } from '../shared/fighters';
import type { CpuLevel } from '../shared/sim/cpu';

export type Action = 'left' | 'right' | 'up' | 'down' | 'light' | 'heavy' | 'block' | 'special' | 'taunt';
export const ACTIONS: Action[] = ['left', 'right', 'up', 'down', 'light', 'heavy', 'block', 'special', 'taunt'];
export const ACTION_LABEL: Record<Action, string> = {
  left: 'Move left', right: 'Move right', up: 'Jump', down: 'Crouch',
  light: 'Light attack', heavy: 'Heavy attack', block: 'Block', special: 'Special move', taunt: 'Taunt',
};
export type Bindings = Record<Action, string[]>;

/** Codes are KeyboardEvent.code values, plus Mouse0 (left) / Mouse2 (right) / Mouse1 (middle). */
export const DEFAULT_BINDINGS: { p1: Bindings; p2: Bindings } = {
  p1: {
    left: ['KeyA'], right: ['KeyD'], up: ['KeyW', 'Space'], down: ['KeyS'],
    light: ['Mouse0', 'KeyJ'], heavy: ['Mouse2', 'KeyK'], block: ['ShiftLeft', 'KeyL'],
    special: ['KeyE'], taunt: ['KeyQ'],
  },
  p2: {
    left: ['ArrowLeft'], right: ['ArrowRight'], up: ['ArrowUp'], down: ['ArrowDown'],
    // Numpad, with the Insert/Delete cluster as a fallback for keyboards without one.
    light: ['Numpad1', 'Delete'], heavy: ['Numpad2', 'End'], block: ['Numpad3', 'PageDown'],
    special: ['Numpad0', 'Insert'], taunt: ['NumpadDecimal', 'Home'],
  },
};

export interface Settings {
  bindings: { p1: Bindings; p2: Bindings };
  masterVol: number; // 0..1
  musicVol: number;  // 0..1
  sfxVol: number;    // 0..1
  uiVol: number;     // 0..1 (menu sounds)
  muted: boolean;
  announcer: boolean; // announcer clips on/off
  cpuLevel: CpuLevel;
  name: string;
  main: number;      // preferred fighter (CHARACTER SELECT on the title screen)
  showPracticeHelp: boolean;
}

const KEY = 'moertal-kombat.settings.v1';
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

function load(): Settings {
  const d: Settings = {
    bindings: clone(DEFAULT_BINDINGS), masterVol: 1, musicVol: 0.35, sfxVol: 0.8, uiVol: 0.5, muted: false, announcer: true, cpuLevel: 1,
    name: '', main: DEFAULT_P1, showPracticeHelp: true,
  };
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return d;
    const s = JSON.parse(raw);
    const merged: Settings = { ...d, ...s, bindings: { p1: { ...d.bindings.p1, ...s.bindings?.p1 }, p2: { ...d.bindings.p2, ...s.bindings?.p2 } } };
    if (!(merged.main >= 0 && merged.main < ROSTER.length)) merged.main = DEFAULT_P1;
    return merged;
  } catch {
    return d;
  }
}

export const settings: Settings = load();
const listeners = new Set<() => void>();

export function saveSettings() {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* private mode */ }
  listeners.forEach((fn) => fn());
}
export function onSettingsChange(fn: () => void) { listeners.add(fn); return () => listeners.delete(fn); }

export function resetBindings() {
  settings.bindings = clone(DEFAULT_BINDINGS);
  saveSettings();
}

/** Bind `code` as the primary key for an action. The key is removed from that player's other actions. */
export function rebind(player: 'p1' | 'p2', action: Action, code: string) {
  const b = settings.bindings[player];
  for (const a of ACTIONS) b[a] = b[a].filter((c) => c !== code);
  const list = b[action];
  const isMouse = (c: string) => c.startsWith('Mouse');
  if (isMouse(code)) {
    b[action] = [code, ...list.filter((c) => !isMouse(c))];
  } else {
    // Replace the first keyboard key, keep mouse buttons and alternates.
    const idx = list.findIndex((c) => !isMouse(c));
    if (idx >= 0) list[idx] = code; else list.push(code);
    b[action] = list;
  }
  saveSettings();
}
