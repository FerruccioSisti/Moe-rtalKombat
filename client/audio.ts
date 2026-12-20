// The one audio manager every scene uses.
// - Sounds come from assets/audio (served at /audio/...), listed in assets/audio/audio-manifest.json.
// - Everything is preloaded behind the loading screen; nothing plays until the first click / key press.
// - Buses: master -> music / sfx / ui. Volumes live in settings (saved in the browser).
// - Music: .ogg (gapless loop) with .mp3 fallback, 0.5s crossfade, ducking during the Moetality window.
// - Hits / whooshes / blocks get +-5% pitch variation; each sound has an overlap cap.
// - Voice hook: /audio/voice-index.json lists assets/audio/voice/<fighterId>/ files (if any).
import manifest from '../assets/audio/audio-manifest.json';
import { settings, onSettingsChange } from './settings';
import { ROSTER } from '../shared/fighters';

type Bus = 'sfx' | 'ui' | 'announcer';
interface PlayOpts { vol?: number; vary?: boolean; rate?: number; bus?: Bus; delay?: number }
interface ManifestEntry { file: string; fallback?: string; seconds: number; use: string }

export const SOUNDS = manifest.sounds as Record<string, ManifestEntry>;

/** Old effect names -> manifest ids (anything left over falls back to a tiny synth). */
const ALIAS: Record<string, string> = {
  hit: 'sfx/hit_light', hitBig: 'sfx/hit_heavy', kickHit: 'sfx/kick_hit', block: 'sfx/block', crit: 'sfx/hitspark_crit',
  whoosh: 'sfx/whoosh_light', whooshBig: 'sfx/whoosh_heavy', jump: 'sfx/jump', land: 'sfx/land', ko: 'sfx/ko',
  taunt: 'sfx/taunt', pop: 'sfx/hitspark_crit',
  select: 'ui/move', move: 'ui/move', confirm: 'ui/confirm', back: 'ui/back', random: 'ui/random', lockIn: 'ui/lock_in',
  fire: 'specials/fire_burst', ice: 'specials/ice_blast', zap: 'specials/chain_lightning', cash: 'specials/make_it_rain',
  hook: 'specials/spear_chain', laser: 'specials/eye_laser', slam: 'specials/ground_pound', counter: 'specials/counter_ding',
  roar: 'specials/rage_mode', teleport: 'specials/teleport', briefcase: 'specials/briefcase_blast', glint: 'specials/glasses_glint',
};

const VARY = /^(sfx\/(hit_|kick_hit|block|whoosh_))/;
const CAP: Record<string, number> = { 'sfx/hit_light': 4, 'sfx/hit_heavy': 3, 'sfx/kick_hit': 3, 'sfx/whoosh_light': 4, 'sfx/whoosh_heavy': 3, 'sfx/block': 3, 'ui/move': 2 };
const DEFAULT_CAP = 2;

class AudioManager {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicBus!: GainNode;
  private duckGain!: GainNode;
  private sfxBus!: GainNode;
  private uiBus!: GainNode;
  private buffers = new Map<string, AudioBuffer>();
  private active = new Map<string, { src: AudioBufferSourceNode; at: number }[]>();
  private noiseBuf: AudioBuffer | null = null;
  private music: { name: string; src: AudioBufferSourceNode; gain: GainNode } | null = null;
  private wantedMusic: 'menu' | 'fight' | null = null;
  private voiceIndex: Record<string, string[]> = {};
  private unlockFns: (() => void)[] = [];
  unlocked = false;
  loaded = false;

  constructor() {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AC) {
      this.ctx = new AC();
      const c = this.ctx;
      this.master = c.createGain();
      this.master.connect(c.destination);
      this.musicBus = c.createGain();
      this.duckGain = c.createGain();
      this.musicBus.connect(this.duckGain).connect(this.master);
      this.sfxBus = c.createGain();
      this.sfxBus.connect(this.master);
      this.uiBus = c.createGain();
      this.uiBus.connect(this.master);
      this.applyVolumes();
    }
    const unlock = () => this.unlock();
    window.addEventListener('pointerdown', unlock, { capture: true });
    window.addEventListener('keydown', unlock, { capture: true });
    onSettingsChange(() => this.applyVolumes());
  }

  /** First user gesture: start the audio context (browser autoplay rules). */
  unlock() {
    if (this.unlocked || !this.ctx) { if (!this.ctx) this.unlocked = true; return; }
    void this.ctx.resume().then(() => {
      if (this.unlocked) return;
      this.unlocked = true;
      if (this.wantedMusic) { const w = this.wantedMusic; this.wantedMusic = null; this.playMusic(w); }
      this.unlockFns.splice(0).forEach((f) => f());
    });
  }
  onUnlock(fn: () => void) { if (this.unlocked) fn(); else this.unlockFns.push(fn); }

  private applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(settings.muted ? 0 : settings.masterVol, t, 0.03);
    this.musicBus.gain.setTargetAtTime(settings.musicVol, t, 0.03);
    this.sfxBus.gain.setTargetAtTime(settings.sfxVol, t, 0.03);
    this.uiBus.gain.setTargetAtTime(settings.uiVol, t, 0.03);
  }

  // ------------------------------------------------------------ loading
  private async fetchBuffer(path: string): Promise<AudioBuffer | null> {
    if (!this.ctx) return null;
    try {
      const r = await fetch(path);
      if (!r.ok) return null;
      const data = await r.arrayBuffer();
      return await new Promise<AudioBuffer | null>((res) => {
        // callback form for older Safari
        this.ctx!.decodeAudioData(data, (b) => res(b), () => res(null));
      });
    } catch {
      return null;
    }
  }

  /** Preload every sound in the manifest (+ voice lines). onProgress gets 0..1. */
  async preload(onProgress: (p: number) => void) {
    const entries = Object.entries(SOUNDS);
    let done = 0;
    const canOgg = !!document.createElement('audio').canPlayType('audio/ogg; codecs="vorbis"');
    const jobs = entries.map(([id, e]) => async () => {
      let buf: AudioBuffer | null = null;
      const primaryIsOgg = e.file.endsWith('.ogg');
      if (!(primaryIsOgg && !canOgg)) buf = await this.fetchBuffer(`/audio/${e.file}`);
      if (!buf && e.fallback) buf = await this.fetchBuffer(`/audio/${e.fallback}`);
      if (buf) this.buffers.set(id, buf);
      else console.warn(`[audio] could not load ${id}`);
      onProgress(++done / (entries.length + 1));
    });
    // a few at a time
    const queue = [...jobs];
    await Promise.all(Array.from({ length: 6 }, async () => { while (queue.length) await queue.shift()!(); }));
    // optional voice lines
    try {
      const r = await fetch('/audio/voice-index.json');
      if (r.ok) this.voiceIndex = await r.json();
    } catch { this.voiceIndex = {}; }
    const voiceFiles = Object.entries(this.voiceIndex).flatMap(([fid, files]) => files.map((f) => `voice/${fid}/${f}`));
    await Promise.all(voiceFiles.map(async (f) => { const b = await this.fetchBuffer(`/audio/${f}`); if (b) this.buffers.set(f, b); }));
    onProgress(1);
    this.loaded = true;
  }

  has(id: string) { return this.buffers.has(ALIAS[id] ?? id); }

  // ------------------------------------------------------------ playback
  play(name: string, optsOrVol: PlayOpts | number = {}) {
    const opts: PlayOpts = typeof optsOrVol === 'number' ? { vol: optsOrVol } : optsOrVol;
    if (!this.ctx || !this.unlocked || settings.muted) return;
    const id = ALIAS[name] ?? name;
    const buf = this.buffers.get(id);
    if (!buf) { this.synth(name, opts.vol ?? 1); return; }
    const bus = opts.bus ?? (id.startsWith('ui/') ? 'ui' : 'sfx');
    const cap = CAP[id] ?? DEFAULT_CAP;
    const list = (this.active.get(id) ?? []).filter((a) => this.ctx!.currentTime - a.at < buf.duration + 0.05);
    while (list.length >= cap) { try { list.shift()!.src.stop(); } catch { /* already stopped */ } }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    let rate = opts.rate ?? 1;
    if (opts.vary ?? VARY.test(id)) rate *= 0.95 + Math.random() * 0.1;
    src.playbackRate.value = rate;
    const g = this.ctx.createGain();
    g.gain.value = opts.vol ?? 1;
    src.connect(g).connect(bus === 'ui' ? this.uiBus : this.sfxBus);
    const at = this.ctx.currentTime + (opts.delay ?? 0);
    src.start(at);
    list.push({ src, at });
    this.active.set(id, list);
  }

  ui(name: 'move' | 'confirm' | 'back' | 'random' | 'lock_in') { this.play(`ui/${name}`, { bus: 'ui' }); }

  announce(name: 'round' | 'fight' | 'finish' | 'moetality' | 'victory' | 'time_up' | 'perfect') {
    if (!settings.announcer) return;
    this.play(`announcer/${name}`);
  }

  /** Special / taunt / Moetality sound for a fighter (from its config). */
  fighterSound(fid: number, what: 'special' | 'taunt' | 'moetality') {
    const s = ROSTER[fid].sounds;
    if (what === 'special') this.play(s.special);
    else if (what === 'taunt') this.play(s.taunt ?? 'sfx/taunt');
    else if (s.moetality) this.play(s.moetality);
  }

  /** Voice-line hook: plays a random file from assets/audio/voice/<fighterId>/ if that folder exists. */
  voice(fid: number, delay = 0) {
    const id = ROSTER[fid]?.id;
    const files = id ? this.voiceIndex[id] : undefined;
    if (!files || !files.length) return;
    const f = files[Math.floor(Math.random() * files.length)];
    this.play(`voice/${id}/${f}`, { delay, vary: false });
  }

  // ------------------------------------------------------------ music
  playMusic(name: 'menu' | 'fight') {
    if (!this.ctx) return;
    if (!this.unlocked) { this.wantedMusic = name; return; }
    if (this.music?.name === name) return;
    const buf = this.buffers.get(`music/${name}_loop`);
    const c = this.ctx;
    const t = c.currentTime;
    const FADE = 0.5;
    if (this.music) {
      const old = this.music;
      old.gain.gain.cancelScheduledValues(t);
      old.gain.gain.setValueAtTime(old.gain.gain.value, t);
      old.gain.gain.linearRampToValueAtTime(0, t + FADE);
      old.src.stop(t + FADE + 0.05);
      this.music = null;
    }
    if (!buf) return;
    const src = c.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const gain = c.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(1, t + FADE);
    src.connect(gain).connect(this.musicBus);
    src.start(t);
    this.music = { name, src, gain };
  }

  stopMusic() {
    if (!this.ctx || !this.music) { this.wantedMusic = null; return; }
    const t = this.ctx.currentTime;
    this.music.gain.gain.setTargetAtTime(0, t, 0.15);
    this.music.src.stop(t + 0.6);
    this.music = null;
  }

  /** Duck the music to ~30% (Moetality window). */
  duck(on: boolean) {
    if (!this.ctx) return;
    this.duckGain.gain.setTargetAtTime(on ? 0.3 : 1, this.ctx.currentTime, 0.12);
  }

  // ------------------------------------------------------------ synth fallback
  /** Tiny synthesized placeholders for effects that have no file (and for missing files). */
  private synth(name: string, vol: number) {
    const c = this.ctx!;
    if (!this.noiseBuf) {
      this.noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const t = c.currentTime;
    const tone = (f: number, dur: number, type: OscillatorType, v: number, to?: number, dl = 0) => {
      const o = c.createOscillator(); const g = c.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t + dl);
      if (to) o.frequency.exponentialRampToValueAtTime(to, t + dl + dur);
      g.gain.setValueAtTime(0.0001, t + dl); g.gain.exponentialRampToValueAtTime(v * vol, t + dl + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dl + dur);
      o.connect(g).connect(this.sfxBus); o.start(t + dl); o.stop(t + dl + dur + 0.05);
    };
    const noise = (dur: number, v: number, type: BiquadFilterType, f: number, to?: number) => {
      const s = c.createBufferSource(); s.buffer = this.noiseBuf;
      const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t);
      if (to) fl.frequency.exponentialRampToValueAtTime(to, t + dur);
      const g = c.createGain(); g.gain.setValueAtTime(v * vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(fl).connect(g).connect(this.sfxBus); s.start(t); s.stop(t + dur + 0.05);
    };
    switch (name) {
      case 'boom': noise(0.7, 0.9, 'lowpass', 1200, 60); tone(70, 0.6, 'sine', 0.9, 25); break;
      case 'shatter': for (let i = 0; i < 8; i++) tone(2500 + Math.random() * 2500, 0.1, 'triangle', 0.08, undefined, i * 0.03); noise(0.4, 0.4, 'highpass', 3000); break;
      case 'ouch': tone(900, 0.4, 'sine', 0.25, 1800); break;
      default: noise(0.08, 0.3, 'lowpass', 2000, 400); break;
    }
  }
}

export const audio = new AudioManager();
