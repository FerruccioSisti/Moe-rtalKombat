// OPTIONS: key rebinding (with keycap prompts), audio volumes, game settings. Saved in the browser.
import Phaser from 'phaser';
import { goldImage } from '../render/art';
import { input } from '../input';
import { audio } from '../audio';
import { settings, saveSettings, resetBindings, rebind, ACTIONS, ACTION_LABEL, type Action } from '../settings';
import { bindingCaps, cap, capText, escapeHtml, el, addDom } from '../ui/keycaps';
import { toast, accountModal } from '../ui/overlay';
import { account } from '../net';

type Tab = 'controls' | 'audio' | 'game';
const TABS: Tab[] = ['controls', 'audio', 'game'];
const TAB_LABEL: Record<Tab, string> = { controls: 'Controls', audio: 'Audio', game: 'Game' };

interface Row { label: string; value: () => string; left?: () => void; right?: () => void; enter?: () => void }

export class OptionsScene extends Phaser.Scene {
  tab: Tab = 'controls';
  row = 0;
  col = 0;
  box!: HTMLDivElement;
  waiting = false;
  private unsub: (() => void)[] = [];

  constructor() { super('Options'); }

  create() {
    this.add.image(640, 360, 'bg').setAlpha(0.45);
    this.add.rectangle(640, 360, 1280, 720, 0x070506, 0.55);
    const t = goldImage(this, 640, 48, 'OPTIONS', 76);
    t.setScale(Math.min(1, 400 / t.width));
    this.box = el('', 'panel scene-panel');
    addDom(this, 640, 96, this.box).setOrigin(0.5, 0);
    this.box.addEventListener('click', (e) => this.onClick(e));
    this.box.addEventListener('input', (e) => this.onSlider(e));
    this.unsub.push(input.onKey((c) => this.onKey(c)));
    this.events.once('shutdown', () => { this.unsub.forEach((u) => u()); input.cancelCapture(); });
    this.row = 0;
    this.col = 0;
    this.render();
  }

  // ------------------------------------------------------------ rows
  audioRows(): Row[] {
    const vol = (key: 'masterVol' | 'musicVol' | 'sfxVol' | 'uiVol', label: string, sample: () => void): Row => ({
      label,
      value: () => `<input type="range" min="0" max="100" step="5" value="${Math.round(settings[key] * 100)}" data-vol="${key}" style="width:320px;accent-color:#ff7a2e"> <span class="opt-val">${Math.round(settings[key] * 100)}%</span>`,
      left: () => { settings[key] = Math.max(0, Math.round((settings[key] - 0.05) * 100) / 100); saveSettings(); sample(); },
      right: () => { settings[key] = Math.min(1, Math.round((settings[key] + 0.05) * 100) / 100); saveSettings(); sample(); },
    });
    const toggle = (key: 'muted' | 'announcer', label: string, on: string, off: string): Row => ({
      label,
      value: () => `<span class="opt-val">${settings[key] ? on : off}</span>`,
      enter: () => { settings[key] = !settings[key]; saveSettings(); },
      left: () => { settings[key] = !settings[key]; saveSettings(); },
      right: () => { settings[key] = !settings[key]; saveSettings(); },
    });
    return [
      vol('masterVol', 'Master volume', () => audio.ui('move')),
      vol('musicVol', 'Music volume', () => undefined),
      vol('sfxVol', 'Sound effects', () => audio.play('sfx/hit_light')),
      vol('uiVol', 'Menu sounds', () => audio.ui('move')),
      toggle('announcer', 'Announcer', 'ON', 'OFF'),
      toggle('muted', 'Mute everything (M)', 'MUTED', 'SOUND ON'),
    ];
  }

  gameRows(): Row[] {
    const lv = ['EASY', 'NORMAL', 'HARD'];
    return [
      {
        label: 'Practice CPU difficulty', value: () => `<span class="opt-val">‹ ${lv[settings.cpuLevel]} ›</span>`,
        left: () => { settings.cpuLevel = ((settings.cpuLevel + 2) % 3) as 0 | 1 | 2; saveSettings(); },
        right: () => { settings.cpuLevel = ((settings.cpuLevel + 1) % 3) as 0 | 1 | 2; saveSettings(); },
      },
      {
        label: 'Practice controls overlay', value: () => `<span class="opt-val">${settings.showPracticeHelp ? 'SHOWN' : 'HIDDEN'}</span>`,
        enter: () => { settings.showPracticeHelp = !settings.showPracticeHelp; saveSettings(); },
      },
      {
        label: 'Display name (guests)', value: () => `<span class="opt-val">${escapeHtml(settings.name || '(asked when you go online)')}</span>`,
      },
      {
        label: 'Account', value: () => account.user
          ? `<span class="opt-val">${escapeHtml(account.user.username)} · ${account.user.wins}W ${account.user.losses}L</span> <span class="or">Enter to sign out</span>`
          : `<span class="opt-val">Guest</span> <span class="or">Enter to sign in or create an account</span>`,
        enter: () => {
          if (account.user) { void account.logout().then(() => { toast('Signed out'); this.render(); }); }
          else void accountModal('login').then(() => this.render());
        },
      },
    ];
  }

  // ------------------------------------------------------------ rendering
  render() {
    const tabs = TABS.map((t) => `<button class="btn${t === this.tab ? ' hot' : ''}" data-tab="${t}">${TAB_LABEL[t]}</button>`).join('');
    let body = '';
    if (this.tab === 'controls') {
      const rows = ACTIONS.map((a, i) => {
        const cell = (p: 'p1' | 'p2', c: number) => {
          const sel = this.row === i && this.col === c;
          const wait = sel && this.waiting;
          return `<div class="cell${sel ? ' sel' : ''}${wait ? ' wait' : ''}" data-r="${i}" data-c="${c}">${wait ? `${capText('?', 'sm', true)}<span class="or">press a key${p === 'p1' ? ' or mouse button' : ''} (Esc cancels)</span>` : bindingCaps(p, a, 'sm')}</div>`;
        };
        return `<tr class="${this.row === i ? 'sel' : ''}"><td><span class="act">${ACTION_LABEL[a]}</span></td><td>${cell('p1', 0)}</td><td>${cell('p2', 1)}</td></tr>`;
      }).join('');
      const resetSel = this.row === ACTIONS.length;
      body = `<table class="opt-table">
          <tr><th style="width:200px">Action</th><th>Player 1 / online</th><th>Player 2 (local)</th></tr>
          ${rows}
          <tr class="${resetSel ? 'sel' : ''}"><td colspan="3"><div class="cell${resetSel ? ' sel' : ''}" data-reset style="justify-content:center"><span class="act">Reset controls to defaults</span></div></td></tr>
        </table>
        <p class="sub-label" style="margin-top:6px">Moetality is always: hold Crouch, then press Special. Prompts everywhere update when you rebind.</p>`;
    } else {
      const rows = this.tab === 'audio' ? this.audioRows() : this.gameRows();
      body = `<table class="opt-table">${rows.map((r, i) => `<tr class="${this.row === i ? 'sel' : ''}" data-row="${i}"><td style="width:300px"><span class="act">${r.label}</span></td><td><div class="cell${this.row === i ? ' sel' : ''}">${r.value()}</div></td></tr>`).join('')}</table>`;
    }
    this.box.innerHTML = `<div style="display:flex;flex-direction:column;gap:12px;align-items:center">
      <div class="row" style="gap:10px">${tabs}</div>
      ${body}
      <div class="row" style="gap:8px">${cap('ArrowUp', 'xs')}${cap('ArrowDown', 'xs')}<span class="or">choose</span>${cap('ArrowLeft', 'xs')}${cap('ArrowRight', 'xs')}<span class="or">change</span>${capText('TAB', 'xs')}<span class="or">next tab</span>${capText('ENTER', 'xs')}<span class="or">select</span>${capText('ESC', 'xs')}<span class="or">back</span></div>
    </div>`;
    this.box.querySelector<HTMLElement>("tr.sel")?.scrollIntoView({ block: "nearest" });
  }

  rowCount() {
    if (this.tab === 'controls') return ACTIONS.length + 1;
    return (this.tab === 'audio' ? this.audioRows() : this.gameRows()).length;
  }

  // ------------------------------------------------------------ input
  onClick(e: MouseEvent) {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-tab],[data-r],[data-reset],[data-row]');
    if (!t || this.waiting) return;
    if (t.dataset.tab) { this.tab = t.dataset.tab as Tab; this.row = 0; audio.ui('move'); this.render(); return; }
    if (t.dataset.reset !== undefined) { this.row = ACTIONS.length; this.activate(); return; }
    if (t.dataset.r !== undefined) { this.row = Number(t.dataset.r); this.col = Number(t.dataset.c); this.activate(); return; }
    if (t.dataset.row !== undefined && (e.target as HTMLElement).tagName !== 'INPUT') { this.row = Number(t.dataset.row); this.activate(); }
  }

  onSlider(e: Event) {
    const t = e.target as HTMLInputElement;
    const key = t.dataset.vol as 'masterVol' | 'musicVol' | 'sfxVol' | 'uiVol' | undefined;
    if (!key) return;
    settings[key] = Number(t.value) / 100;
    saveSettings();
    const label = t.nextElementSibling;
    if (label) label.textContent = `${t.value}%`;
  }

  onKey(code: string) {
    if (this.waiting) return;
    const n = this.rowCount();
    if (code === 'Escape') { audio.ui('back'); this.scene.start('Select', { mode: 'title' }); return; }
    if (code === 'Tab') { this.tab = TABS[(TABS.indexOf(this.tab) + 1) % TABS.length]; this.row = 0; audio.ui('move'); this.render(); return; }
    if (code === 'ArrowUp' || code === 'KeyW') { this.row = (this.row + n - 1) % n; audio.ui('move'); this.render(); return; }
    if (code === 'ArrowDown' || code === 'KeyS') { this.row = (this.row + 1) % n; audio.ui('move'); this.render(); return; }
    const left = code === 'ArrowLeft' || code === 'KeyA', right = code === 'ArrowRight' || code === 'KeyD';
    if (left || right) {
      if (this.tab === 'controls') { this.col = this.col ? 0 : 1; audio.ui('move'); }
      else {
        const r = (this.tab === 'audio' ? this.audioRows() : this.gameRows())[this.row];
        (left ? r.left : r.right)?.();
      }
      this.render();
      return;
    }
    if (code === 'Enter' || code === 'Space' || code === 'NumpadEnter') this.activate();
  }

  activate() {
    audio.ui('confirm');
    if (this.tab === 'controls') {
      if (this.row === ACTIONS.length) { resetBindings(); toast('Controls reset to defaults'); this.render(); return; }
      const action: Action = ACTIONS[this.row];
      const player = this.col === 0 ? 'p1' : 'p2';
      this.waiting = true;
      this.render();
      void input.captureNext().then((code) => {
        this.waiting = false;
        if (code && player === 'p2' && code.startsWith('Mouse')) toast('Player 2 can only use keys (the mouse belongs to Player 1).');
        else if (code) { rebind(player, action, code); audio.ui('lock_in'); }
        this.render();
      });
      return;
    }
    const r = (this.tab === 'audio' ? this.audioRows() : this.gameRows())[this.row];
    r.enter?.();
    this.render();
  }
}
