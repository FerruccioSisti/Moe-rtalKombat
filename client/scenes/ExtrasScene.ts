// EXTRAS: How to play, move list, W/L records, sound test, credits.
import Phaser from 'phaser';
import { ROSTER } from '../../shared/fighters';
import { goldImage } from '../render/art';
import { input } from '../input';
import { audio, SOUNDS } from '../audio';
import { controlsCards, p2Card, cap, capText, escapeHtml, el, addDom } from '../ui/keycaps';
import { accountModal } from '../ui/overlay';
import { account } from '../net';

type Tab = 'howto' | 'moves' | 'records' | 'sound' | 'credits';
const TABS: Tab[] = ['howto', 'moves', 'records', 'sound', 'credits'];
const LABEL: Record<Tab, string> = { howto: 'How to play', moves: 'Move list', records: 'Records', sound: 'Sound test', credits: 'Credits' };

interface SoundItem { id: string; label: string; detail: string; music?: 'menu' | 'fight' | 'stop' }

function soundItems(): SoundItem[] {
  const items: SoundItem[] = [];
  const byFighter = new Map<string, string[]>();
  ROSTER.forEach((f) => {
    for (const [k, v] of Object.entries(f.sounds)) if (v) byFighter.set(v, [...(byFighter.get(v) ?? []), `${f.name} (${k})`]);
  });
  for (const group of ['sfx', 'specials', 'ui', 'announcer']) {
    for (const [id, e] of Object.entries(SOUNDS)) {
      if (!id.startsWith(group + '/')) continue;
      const who = byFighter.get(id);
      items.push({ id, label: id, detail: who ? who.join(', ') : e.use });
    }
  }
  items.push({ id: 'music/menu_loop', label: 'music/menu_loop', detail: 'Title + character select (loops)', music: 'menu' });
  items.push({ id: 'music/fight_loop', label: 'music/fight_loop', detail: 'Fights (loops)', music: 'fight' });
  items.push({ id: 'stop', label: 'stop music', detail: 'Silence the music', music: 'stop' });
  return items;
}

/** CSS crop of a portrait out of character_select.png (1672 x 941). */
function portraitCss(i: number, h = 44) {
  const r = ROSTER[i].art.portrait;
  const s = h / r.h;
  return `width:${Math.round(r.w * s)}px;height:${h}px;flex:none;border:1px solid ${ROSTER[i].honorary ? '#f2c76a' : '#9a7432'};border-radius:4px;background:url(/assets/character_select.png) -${Math.round(r.x * s)}px -${Math.round(r.y * s)}px / ${Math.round(1672 * s)}px ${Math.round(941 * s)}px`;
}

export class ExtrasScene extends Phaser.Scene {
  tab: Tab = 'howto';
  sel = 0;
  box!: HTMLDivElement;
  sounds: SoundItem[] = [];
  private unsub: (() => void)[] = [];
  private recordsHtml = '';

  constructor() { super('Extras'); }

  create() {
    this.add.image(640, 360, 'bg').setAlpha(0.45);
    this.add.rectangle(640, 360, 1280, 720, 0x070506, 0.55);
    const t = goldImage(this, 640, 44, 'EXTRAS', 70);
    t.setScale(Math.min(1, 360 / t.width));
    this.sounds = soundItems();
    this.box = el('', 'panel scene-panel');
    addDom(this, 640, 90, this.box).setOrigin(0.5, 0);
    this.box.addEventListener('click', (e) => this.onClick(e));
    this.unsub.push(input.onKey((c) => this.onKey(c)));
    this.events.once('shutdown', () => this.unsub.forEach((u) => u()));
    this.sel = 0;
    this.render();
  }

  render() {
    const tabs = TABS.map((t) => `<button class="btn${t === this.tab ? ' hot' : ''}" data-tab="${t}">${LABEL[t]}</button>`).join('');
    let body = '';
    switch (this.tab) {
      case 'howto':
        body = `<div class="htp">
          <p class="sub-label">In-fight controls (Player 1 / online)</p>
          <div class="htp-grid">${controlsCards('p1')}</div>
          <p class="sub-label">Player 2 (local, same keyboard)</p>
          ${p2Card()}
          <p class="sub-label" style="font-weight:500">Best of 3 rounds, 99 seconds each. Light attacks chain into each other and into Heavy; Heavy + crouch is a knockdown sweep. Block takes a little chip damage. Win the final round, then hold Crouch and press Special during the finish window for a Moetality.</p>
        </div>`;
        break;
      case 'moves':
        body = `<div id="scroll" style="width:1100px;height:540px;overflow:auto;display:flex;flex-direction:column;gap:6px;padding-right:6px">${ROSTER.map((f, i) => `
          <div class="card" style="flex-direction:row;align-items:center;gap:14px;padding:8px 12px;${i === this.sel ? 'border-color:#ff7a2e' : ''}" data-i="${i}">
            <div style="${portraitCss(i)}"></div>
            <div style="width:230px"><p class="act" style="font-size:24px;color:#f4ead8">${escapeHtml(f.name)}</p><span class="or">${escapeHtml(f.title)}</span></div>
            <div style="flex:1"><p class="act" style="font-size:20px">${escapeHtml(f.special.name)} ${cap('KeyE', 'xs', true)}</p><span class="or">${escapeHtml(f.special.description)}</span></div>
            <div style="width:300px"><p class="act" style="font-size:20px;color:#ff7a2e">${escapeHtml(f.moetality.name)}</p><span class="or">${escapeHtml(f.moetality.line)}</span></div>
          </div>`).join('')}</div>`;
        break;
      case 'records':
        body = `<div style="width:760px;display:flex;flex-direction:column;gap:10px">${this.recordsHtml || '<p class="sub-label">Loading...</p>'}</div>`;
        if (!this.recordsHtml) void this.loadRecords();
        break;
      case 'sound':
        body = `<p class="sub-label">Click a sound or use ${cap('ArrowUp', 'xs')}${cap('ArrowDown', 'xs')} and ${capText('ENTER', 'xs')} to play it. ${audio.unlocked ? '' : '(Click anywhere first so the browser allows audio.)'}</p>
          <div id="scroll" style="width:900px;height:500px;overflow:auto;display:flex;flex-direction:column;gap:3px;padding-right:6px">${this.sounds.map((s, i) => `
            <div class="card" data-snd="${i}" style="flex-direction:row;gap:14px;padding:4px 12px;cursor:pointer;align-items:center;${i === this.sel ? 'border-color:#ff7a2e;background:#24110c' : ''}">
              <span class="act" style="font-size:21px;width:260px;color:#f4ead8">${escapeHtml(s.label)}</span><span class="or">${escapeHtml(s.detail)}</span>
            </div>`).join('')}</div>`;
        break;
      case 'credits':
        body = `<div class="card" style="width:760px;gap:10px;align-items:center;text-align:center">
          <img src="/assets/brand/moertal-emblem-256.png" style="width:110px" alt="">
          <p class="act" style="font-size:34px">MOERTAL KOMBAT</p>
          <span class="or" style="font-size:15px">A fighting game where every fighter is Moe. Made for friends, by friends.</span>
          <span class="or" style="font-size:15px">Starring: Moe (x21) and the Honourary Moe, Zein "Money Suit" Youssef.</span>
          <span class="or" style="font-size:15px">Art direction, portraits, emblem, button icons and sounds: the Moertal Kombat crew.</span>
          <span class="or" style="font-size:15px">Built with TypeScript, Phaser 3, Vite and Node. Font: Teko (SIL Open Font License).</span>
          <span class="or" style="font-size:15px">A parody. No actual Moes were harmed. Several were mildly inconvenienced.</span>
        </div>`;
        break;
    }
    this.box.innerHTML = `<div style="display:flex;flex-direction:column;gap:12px;align-items:center">
      <div class="row" style="gap:8px">${tabs}</div>
      ${body}
      <div class="row" style="gap:8px">${capText('TAB', 'xs')}<span class="or">next page</span>${capText('ESC', 'xs')}<span class="or">back</span></div>
    </div>`;
    const sc = this.box.querySelector<HTMLDivElement>('#scroll');
    const item = sc?.querySelector<HTMLElement>(`[data-i="${this.sel}"],[data-snd="${this.sel}"]`);
    if (sc && item) sc.scrollTop = Math.max(0, item.offsetTop - sc.offsetTop - 200);
  }

  async loadRecords() {
    if (!account.user) {
      this.recordsHtml = `<div class="card" style="align-items:center;gap:10px"><p class="act" style="color:#f4ead8">Sign in to track your record</p>
        <span class="or">Accounts are optional. When both players in an online match are signed in, the win goes on both records, head to head.</span>
        <div class="row"><button class="btn hot" data-login>Sign in</button><button class="btn" data-register>Create account</button></div></div>`;
      this.render();
      return;
    }
    try {
      const r = await account.records();
      const rows = r.opponents.length
        ? r.opponents.map((o) => `<tr><td><span class="act" style="color:#f4ead8">${escapeHtml(o.username)}</span></td><td><span class="act" style="color:#7adf7a">${o.wins}</span></td><td><span class="act" style="color:#ff6a5a">${o.losses}</span></td><td><span class="or">${new Date(o.last).toLocaleDateString()}</span></td></tr>`).join('')
        : '<tr><td colspan="4"><span class="or">No signed-in opponents yet. Play an online match against a friend who has an account.</span></td></tr>';
      this.recordsHtml = `<div class="card" style="flex-direction:row;justify-content:space-between;align-items:center"><p class="act" style="font-size:30px;color:#f4ead8">${escapeHtml(r.user.username)}</p>
          <span class="act" style="font-size:30px">${r.user.wins}W  ·  ${r.user.losses}L</span></div>
        <table class="opt-table" style="width:760px"><tr><th>Opponent</th><th>Wins</th><th>Losses</th><th>Last match</th></tr>${rows}</table>`;
    } catch (e) {
      this.recordsHtml = `<p class="sub-label">Could not load records: ${escapeHtml((e as Error).message)}</p>`;
    }
    if (this.tab === 'records') this.render();
  }

  playSound(i: number) {
    const s = this.sounds[i];
    if (!s) return;
    audio.unlock();
    if (s.music === 'stop') audio.stopMusic();
    else if (s.music) audio.playMusic(s.music);
    else audio.play(s.id);
  }

  onClick(e: MouseEvent) {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-tab],[data-snd],[data-i],[data-login],[data-register]');
    if (!t) return;
    if (t.dataset.tab) { this.tab = t.dataset.tab as Tab; this.sel = 0; audio.ui('move'); this.render(); }
    else if (t.dataset.snd !== undefined) { this.sel = Number(t.dataset.snd); this.playSound(this.sel); this.render(); }
    else if (t.dataset.i !== undefined) { this.sel = Number(t.dataset.i); this.render(); }
    else if (t.dataset.login !== undefined || t.dataset.register !== undefined) {
      void accountModal(t.dataset.login !== undefined ? 'login' : 'register').then(() => { this.recordsHtml = ''; this.render(); });
    }
  }

  onKey(code: string) {
    if (code === 'Escape') {
      audio.ui('back');
      if (this.tab === 'sound') audio.playMusic('menu');
      this.scene.start('Select', { mode: 'title' });
      return;
    }
    if (code === 'Tab' || code === 'ArrowRight' || code === 'ArrowLeft') {
      const d = code === 'ArrowLeft' ? -1 : 1;
      this.tab = TABS[(TABS.indexOf(this.tab) + d + TABS.length) % TABS.length];
      this.sel = 0;
      if (this.tab === 'records') this.recordsHtml = '';
      audio.ui('move');
      this.render();
      return;
    }
    const n = this.tab === 'moves' ? ROSTER.length : this.tab === 'sound' ? this.sounds.length : 0;
    if (!n) return;
    if (code === 'ArrowUp' || code === 'KeyW') { this.sel = (this.sel + n - 1) % n; audio.ui('move'); this.render(); }
    else if (code === 'ArrowDown' || code === 'KeyS') { this.sel = (this.sel + 1) % n; audio.ui('move'); this.render(); }
    else if ((code === 'Enter' || code === 'Space') && this.tab === 'sound') this.playSound(this.sel);
  }
}
