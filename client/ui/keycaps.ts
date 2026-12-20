import Phaser from 'phaser';
// Keyboard / mouse prompt components (HTML), styled after assets/button-icons-sheet.png.
// Every prompt reads the player's current bindings, so rebinding a key updates all prompts.
import { settings, type Action } from '../settings';

export type CapSize = 'md' | 'sm' | 'xs';

const ARROW: Record<string, string> = {
  ArrowLeft: 'M10 3 L5 8 L10 13',
  ArrowRight: 'M6 3 L11 8 L6 13',
  ArrowUp: 'M3 10 L8 5 L13 10',
  ArrowDown: 'M3 6 L8 11 L13 6',
};

const NAMES: Record<string, string> = {
  Space: 'SPACE', ShiftLeft: 'SHIFT', ShiftRight: 'R-SHIFT', ControlLeft: 'CTRL', ControlRight: 'R-CTRL',
  AltLeft: 'ALT', AltRight: 'ALT GR', Enter: 'ENTER', NumpadEnter: 'NUM ENT', Escape: 'ESC', Tab: 'TAB',
  Backspace: 'BKSP', CapsLock: 'CAPS', Insert: 'INS', Delete: 'DEL', Home: 'HOME', End: 'END',
  PageUp: 'PG UP', PageDown: 'PG DN', NumpadDecimal: 'NUM .', NumpadAdd: 'NUM +', NumpadSubtract: 'NUM -',
  NumpadMultiply: 'NUM *', NumpadDivide: 'NUM /', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[',
  BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/',
  IntlBackslash: '<', ContextMenu: 'MENU', MetaLeft: 'WIN', MetaRight: 'WIN',
};

/** Human label for a KeyboardEvent.code. */
export function keyLabel(code: string): string {
  if (NAMES[code]) return NAMES[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'NUM ' + code.slice(6);
  if (code === 'Mouse0') return 'LEFT CLICK';
  if (code === 'Mouse2') return 'RIGHT CLICK';
  if (code === 'Mouse1') return 'MIDDLE CLICK';
  return code.toUpperCase();
}

function arrowSvg(code: string, size: number) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 16 16" aria-hidden="true"><path d="${ARROW[code]}" fill="none" stroke="#f4ead8" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

/** Mouse outline with the pressed side filled orange (from the reference sheet). */
export function mouseIcon(button: 0 | 1 | 2, size: CapSize = 'md'): string {
  const h = size === 'md' ? 48 : size === 'sm' ? 38 : 28;
  const w = Math.round((h * 34) / 48);
  const fill =
    button === 0 ? '<path d="M17 2 A15 15 0 0 0 2 17 L2 20 L17 20 Z" fill="#ff7a2e"/>'
      : button === 2 ? '<path d="M17 2 A15 15 0 0 1 32 17 L32 20 L17 20 Z" fill="#ff7a2e"/>'
        : '<rect x="14" y="7" width="6" height="10" rx="3" fill="#ff7a2e"/>';
  const label = button === 0 ? 'Left mouse button' : button === 2 ? 'Right mouse button' : 'Middle mouse button';
  return `<svg class="mouse" width="${w}" height="${h}" viewBox="0 0 34 48" role="img" aria-label="${label}"><rect x="2" y="2" width="30" height="44" rx="15" fill="#151012" stroke="#9a7432" stroke-width="2"/>${fill}<line x1="17" y1="2" x2="17" y2="20" stroke="#9a7432" stroke-width="2"/><line x1="2" y1="20" x2="32" y2="20" stroke="#9a7432" stroke-width="2"/></svg>`;
}

/** One keycap (or mouse icon) as an HTML string. hot = orange border + glow (special / Moetality). */
export function cap(code: string, size: CapSize = 'md', hot = false): string {
  if (code.startsWith('Mouse')) return mouseIcon(Number(code.slice(5)) as 0 | 1 | 2, size);
  const cls = ['k'];
  if (size !== 'md') cls.push(size);
  if (hot) cls.push('hot');
  if (ARROW[code]) {
    const px = size === 'md' ? 18 : size === 'sm' ? 16 : 12;
    return `<span class="${cls.join(' ')}">${arrowSvg(code, px)}</span>`;
  }
  const label = keyLabel(code);
  if (label.length >= 5) cls.push('xwide');
  else if (label.length >= 3) cls.push('wide');
  return `<span class="${cls.join(' ')}">${escapeHtml(label)}</span>`;
}

/** A literal label in a keycap (e.g. ENTER) without a binding. */
export const capText = (text: string, size: CapSize = 'md', hot = false) =>
  `<span class="k${size !== 'md' ? ' ' + size : ''}${hot ? ' hot' : ''}${text.length >= 5 ? ' xwide' : text.length >= 3 ? ' wide' : ''}">${escapeHtml(text)}</span>`;

const OR = '<span class="or">or</span>';

/** Prompts for a player's binding of one action, e.g. [mouse] or [J]. */
export function bindingCaps(player: 'p1' | 'p2', action: Action, size: CapSize = 'md', opts: { allowMouse?: boolean; max?: number } = {}): string {
  const hot = action === 'special';
  let codes = settings.bindings[player][action];
  if (opts.allowMouse === false) codes = codes.filter((c) => !c.startsWith('Mouse'));
  if (opts.max) codes = codes.slice(0, opts.max);
  if (!codes.length) return '<span class="or">unbound</span>';
  return codes.map((c) => cap(c, size, hot)).join(OR);
}

/** "hold [S] + [E]" for the Moetality. */
export function moetalityCaps(player: 'p1' | 'p2', size: CapSize = 'md', allowMouse = true): string {
  const down = settings.bindings[player].down.filter((c) => allowMouse || !c.startsWith('Mouse'))[0] ?? 'KeyS';
  const sp = settings.bindings[player].special.filter((c) => allowMouse || !c.startsWith('Mouse'))[0] ?? 'KeyE';
  return `<span class="or">hold</span>${cap(down, size)}<span class="plus">+</span>${cap(sp, size, true)}`;
}

export function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

export function el(html: string, className = ''): HTMLDivElement {
  const d = document.createElement('div');
  if (className) d.className = className;
  d.innerHTML = html;
  return d;
}

/** Phaser forces `display:block` on a DOM game object's root node, which would break flex/grid
 *  roots (footer, overlays). Wrap them so the styled element keeps its own display. */
export function wrap(node: HTMLElement): HTMLDivElement {
  const w = document.createElement('div');
  w.appendChild(node);
  return w;
}

/** Add an HTML block to a scene, centred on (x, y). Wraps it (see wrap) and re-measures whenever
 *  its content changes size, so panels filled in later stay centred. */
export function addDom(scene: Phaser.Scene, x: number, y: number, node: HTMLElement): Phaser.GameObjects.DOMElement {
  const d = scene.add.dom(x, y, wrap(node));
  const ro = new ResizeObserver(() => d.active && d.updateSize());
  ro.observe(node);
  d.once('destroy', () => ro.disconnect());
  return d;
}

// ------------------------------------------------------------ composite blocks

/** Select-screen footer: [<][>] SELECT, [ENTER] CONFIRM, [ESC] BACK, [R] RANDOM MOE. */
export function selectFooter(handlers: { select?: () => void; confirm: () => void; back: () => void; random: () => void }): HTMLDivElement {
  const f = el(`
    <div class="row" data-a="select">${cap('ArrowLeft', 'sm')}${cap('ArrowRight', 'sm')}<span class="act">Select</span></div>
    <div class="row" data-a="confirm">${capText('ENTER', 'sm')}<span class="act">Confirm</span></div>
    <div class="row" data-a="back">${capText('ESC', 'sm')}<span class="act">Back</span></div>
    <div class="row" data-a="random">${capText('R', 'sm', true)}<span class="act">Random Moe</span></div>`, 'footer');
  f.querySelectorAll<HTMLElement>('[data-a]').forEach((n) => {
    n.addEventListener('click', (e) => {
      e.stopPropagation();
      const a = n.dataset.a as keyof typeof handlers;
      handlers[a]?.();
    });
  });
  return f;
}

/** In-fight controls cards (How to Play). */
export function controlsCards(player: 'p1' | 'p2' = 'p1'): string {
  const allowMouse = player === 'p1';
  const card = (title: string, body: string, cls = '') => `<div class="card ${cls}"><p class="act">${title}</p><div class="row">${body}</div></div>`;
  const b = (a: Action) => bindingCaps(player, a, 'md', { allowMouse });
  return [
    card('Move', `${b('left')}${b('right')}`),
    card('Jump', b('up')),
    card('Crouch', b('down')),
    card('Light attack', b('light')),
    card('Heavy attack', b('heavy')),
    card('Block', b('block')),
    card('Special move', b('special')),
    card('Taunt', b('taunt')),
    card('Moetality', moetalityCaps(player, 'md', allowMouse), 'moe'),
  ].join('');
}

/** Player 2 local block (arrows + numpad), like the bottom of the reference sheet. */
export function p2Card(): string {
  const b = settings.bindings.p2;
  const first = (a: Action) => b[a][0] ?? '';
  const col = (a: Action, label: string) => `<div class="p2-col">${cap(first(a), 'md', a === 'special')}<span class="or">${label}</span></div>`;
  return `<div class="card p2-card">
    <div style="display:flex;flex-direction:column;gap:8px"><p class="act" style="font-size:20px">Move / jump / crouch</p>
      <div class="row">${cap(first('left'))}${cap(first('up'))}${cap(first('down'))}${cap(first('right'))}</div></div>
    <div class="row" style="gap:22px">${col('light', 'Light')}${col('heavy', 'Heavy')}${col('block', 'Block')}${col('special', 'Special')}${col('taunt', 'Taunt')}</div>
    <div style="display:flex;flex-direction:column;gap:8px"><p class="act" style="font-size:20px;color:#ff7a2e">Moetality</p>
      <div class="row">${moetalityCaps('p2', 'md', false)}</div></div>
  </div>`;
}

/** Compact practice-mode overlay. */
export function practiceOverlay(): string {
  const row = (label: string, caps: string) => `<span class="act">${label}</span><div class="row" style="gap:5px">${caps}</div>`;
  const b = (a: Action) => bindingCaps('p1', a, 'xs');
  return `<div class="title"><span class="act">Practice controls</span><span class="row" style="gap:5px">${capText('H', 'xs')}<span class="or">hide</span></span></div>
    ${row('Move', `${b('left')}${b('right')}`)}
    ${row('Jump', b('up'))}
    ${row('Crouch', b('down'))}
    ${row('Light', b('light'))}
    ${row('Heavy', b('heavy'))}
    ${row('Block', b('block'))}
    ${row('Special', b('special'))}
    ${row('Taunt', b('taunt'))}
    <span class="act" style="color:#ff7a2e">Moetality</span><div class="row" style="gap:5px">${moetalityCaps('p1', 'xs')}</div>
    ${row('Pause', capText('ESC', 'xs'))}`;
}
