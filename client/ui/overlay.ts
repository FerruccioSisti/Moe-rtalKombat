// HTML overlays that live outside the canvas: text prompts, mute button, toasts.
import { input } from '../input';
import { settings, saveSettings, onSettingsChange } from '../settings';
import { escapeHtml } from './keycaps';

export function promptText(opts: { title: string; text?: string; value?: string; placeholder?: string; ok?: string; maxLength?: number }): Promise<string | null> {
  return new Promise((resolve) => {
    input.enabled = false;
    input.clear();
    const back = document.createElement('div');
    back.className = 'modal-back';
    back.innerHTML = `<form class="modal">
      <h2>${escapeHtml(opts.title)}</h2>
      ${opts.text ? `<p>${escapeHtml(opts.text)}</p>` : ''}
      <input type="text" maxlength="${opts.maxLength ?? 16}" placeholder="${escapeHtml(opts.placeholder ?? '')}" value="${escapeHtml(opts.value ?? '')}" autocomplete="off" spellcheck="false" />
      <div class="actions"><button type="button" class="btn" data-x>Cancel</button><button type="submit" class="btn hot">${escapeHtml(opts.ok ?? 'OK')}</button></div>
    </form>`;
    document.body.appendChild(back);
    const field = back.querySelector('input')!;
    setTimeout(() => { field.focus(); field.select(); }, 30);
    const done = (v: string | null) => {
      back.remove();
      input.enabled = true;
      input.clear();
      resolve(v);
    };
    back.querySelector('form')!.addEventListener('submit', (e) => { e.preventDefault(); const v = field.value.trim(); if (v) done(v); });
    back.querySelector('[data-x]')!.addEventListener('click', () => done(null));
    field.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); done(null); } });
  });
}

/** Ask for a display name (remembered in the browser). */
export async function askName(): Promise<string | null> {
  const name = await promptText({
    title: 'Your display name', text: 'No account needed. Friends will see this name in the room.',
    value: settings.name, placeholder: 'e.g. Moe Fan #1', ok: 'Let\'s go', maxLength: 16,
  });
  if (name) { settings.name = name.slice(0, 16); saveSettings(); }
  return name;
}

/** Sign in / create account dialog. Resolves true when signed in. */
export function accountModal(startMode: 'login' | 'register' = 'login'): Promise<boolean> {
  // Imported lazily to avoid a cycle (net.ts -> overlay.ts).
  return import('../net').then(({ account }) => new Promise<boolean>((resolve) => {
    input.enabled = false;
    input.clear();
    let mode = startMode;
    const back = document.createElement('div');
    back.className = 'modal-back';
    const render = () => {
      back.innerHTML = `<form class="modal">
        <h2>${mode === 'login' ? 'Sign in' : 'Create account'}</h2>
        <p>${mode === 'login' ? 'Sign in to keep your win/loss record against friends.' : 'Just a username and password. No email needed. Your W/L record is tracked against every opponent who is also signed in.'}</p>
        <input name="u" type="text" maxlength="16" placeholder="Username" autocomplete="username" spellcheck="false" />
        <input name="p" type="password" placeholder="Password (6+ characters)" autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}" />
        <p class="err" style="color:#ff7a2e;min-height:18px"></p>
        <div class="actions" style="justify-content:space-between">
          <button type="button" class="btn" data-swap>${mode === 'login' ? 'Create account instead' : 'I have an account'}</button>
          <span style="display:flex;gap:10px"><button type="button" class="btn" data-x>Cancel</button><button type="submit" class="btn hot">${mode === 'login' ? 'Sign in' : 'Create'}</button></span>
        </div>
      </form>`;
      const form = back.querySelector('form')!;
      const u = form.querySelector<HTMLInputElement>('[name=u]')!;
      const p = form.querySelector<HTMLInputElement>('[name=p]')!;
      const err = form.querySelector<HTMLParagraphElement>('.err')!;
      setTimeout(() => u.focus(), 30);
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        err.textContent = '';
        try {
          if (mode === 'login') await account.login(u.value.trim(), p.value);
          else await account.register(u.value.trim(), p.value);
          close(true);
        } catch (x) {
          err.textContent = (x as Error).message;
        }
      });
      form.querySelector('[data-x]')!.addEventListener('click', () => close(false));
      form.querySelector('[data-swap]')!.addEventListener('click', () => { mode = mode === 'login' ? 'register' : 'login'; render(); });
      form.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); close(false); } });
    };
    const close = (ok: boolean) => {
      back.remove();
      input.enabled = true;
      input.clear();
      if (ok && account.user) { settings.name = account.user.username; saveSettings(); }
      resolve(ok);
    };
    render();
    document.body.appendChild(back);
  }));
}

let toastEl: HTMLDivElement | null = null;
let toastTimer = 0;
export function toast(msg: string, ms = 2200) {
  if (!toastEl) {
    toastEl = document.createElement('div');
    toastEl.className = 'toast';
    document.body.appendChild(toastEl);
  }
  toastEl.textContent = msg;
  toastEl.style.opacity = '1';
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { if (toastEl) toastEl.style.opacity = '0'; }, ms);
}

const SPEAKER_ON = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#f4ead8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z" fill="#f4ead8"/><path d="M16 9a4 4 0 0 1 0 6"/><path d="M18.5 6.5a8 8 0 0 1 0 11"/></svg>';
const SPEAKER_OFF = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#ff7a2e" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z" fill="#ff7a2e"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';

export function createMuteButton() {
  const b = document.createElement('button');
  b.id = 'mute-btn';
  b.title = 'Mute / unmute (M)';
  const render = () => { b.innerHTML = settings.muted ? SPEAKER_OFF : SPEAKER_ON; };
  render();
  b.addEventListener('click', (e) => { e.stopPropagation(); settings.muted = !settings.muted; saveSettings(); b.blur(); });
  onSettingsChange(render);
  input.onKey((code) => { if (code === 'KeyM' && !input.capturing) { settings.muted = !settings.muted; saveSettings(); } });
  document.body.appendChild(b);
}

export function copyText(text: string): Promise<boolean> {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text).then(() => true, () => fallbackCopy(text));
  return Promise.resolve(fallbackCopy(text));
}
function fallbackCopy(text: string) {
  const ta = document.createElement('textarea');
  ta.value = text;
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  ta.remove();
  return ok;
}
