// Keyboard + mouse state, sampled into packed input bits once per sim tick.
import { IN, packInput } from '../shared/constants';
import type { Bindings, Action } from './settings';

const BIT: Record<Action, number> = {
  left: IN.LEFT, right: IN.RIGHT, up: IN.UP, down: IN.DOWN, light: IN.LIGHT,
  heavy: IN.HEAVY, block: IN.BLOCK, special: IN.SPECIAL, taunt: IN.TAUNT,
};

const GAME_KEYS = new Set([
  'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'Backspace',
  'Numpad0', 'Numpad1', 'Numpad2', 'Numpad3', 'NumpadDecimal', 'PageDown', 'PageUp', 'Home', 'End', 'Insert', 'Delete',
]);

type KeyListener = (code: string, e: KeyboardEvent | null) => void;

class InputManager {
  held = new Set<string>();
  private fresh = new Set<string>();
  private keyListeners: KeyListener[] = [];
  private capture: ((code: string | null) => void) | null = null;
  /** Disabled while an HTML text field / modal is open. */
  enabled = true;
  canvas: HTMLElement | null = null;

  constructor() {
    window.addEventListener('keydown', (e) => this.onDown(e));
    window.addEventListener('keyup', (e) => { this.held.delete(e.code); });
    window.addEventListener('blur', () => this.held.clear());
    window.addEventListener('mouseup', (e) => this.held.delete('Mouse' + e.button));
    window.addEventListener('contextmenu', (e) => {
      if (this.canvas && this.canvas.contains(e.target as Node)) e.preventDefault();
    });
  }

  attachCanvas(el: HTMLElement) {
    this.canvas = el;
    el.addEventListener('mousedown', (e) => {
      if (!this.enabled) return;
      const code = 'Mouse' + e.button;
      if (this.capture) { e.preventDefault(); const c = this.capture; this.capture = null; c(code); return; }
      if (!this.held.has(code)) this.fresh.add(code);
      this.held.add(code);
    });
  }

  private onDown(e: KeyboardEvent) {
    const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
    if (typing || !this.enabled) return;
    if (GAME_KEYS.has(e.code)) e.preventDefault();
    if (this.capture) {
      e.preventDefault();
      const c = this.capture;
      this.capture = null;
      c(e.code === 'Escape' ? null : e.code);
      return;
    }
    if (!e.repeat) {
      if (!this.held.has(e.code)) this.fresh.add(e.code);
      this.held.add(e.code);
    }
    for (const fn of [...this.keyListeners]) fn(e.code, e);
  }

  /** Menu key events (repeat included). Returns an unsubscribe function. */
  onKey(fn: KeyListener) {
    this.keyListeners.push(fn);
    return () => { this.keyListeners = this.keyListeners.filter((f) => f !== fn); };
  }

  /** Wait for the next key or mouse button (Escape cancels). Used by rebinding. */
  captureNext(): Promise<string | null> {
    return new Promise((res) => { this.capture = res; });
  }
  cancelCapture() { if (this.capture) { const c = this.capture; this.capture = null; c(null); } }
  get capturing() { return this.capture !== null; }

  /** Packed input for one player. Call endFrame() after sampling everyone for this tick. */
  sample(b: Bindings, allowMouse: boolean): number {
    let held = 0;
    let pressed = 0;
    for (const a in b) {
      const bit = BIT[a as Action];
      for (const code of b[a as Action]) {
        if (!allowMouse && code.startsWith('Mouse')) continue;
        if (this.held.has(code)) held |= bit;
        if (this.fresh.has(code)) pressed |= bit;
      }
    }
    return packInput(held, pressed);
  }

  endFrame() { this.fresh.clear(); }
  clear() { this.held.clear(); this.fresh.clear(); }
}

export const input = new InputManager();
