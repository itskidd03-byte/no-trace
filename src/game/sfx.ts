// ── Small synthesized sound layer ─────────────────────────────────────────
// Realistic sound files are not shipped with the game, so these short cues are generated with WebAudio.
// Everything is wrapped so a missing or blocked audio device never breaks play.

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let volume = 0.7;
let alarmNodes: { osc: OscillatorNode; lfo: OscillatorNode; gain: GainNode } | null = null;

export function setSfxVolume(v: number): void {
  volume = Math.max(0, Math.min(1, v));
  if (master && ctx) master.gain.setTargetAtTime(volume * 0.6, ctx.currentTime, 0.05);
}

function ac(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!ctx) {
      const Ctor = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!Ctor) return null;
      const made: AudioContext = new Ctor();
      const g = made.createGain();
      g.gain.value = volume * 0.6;
      g.connect(made.destination);
      ctx = made; master = g;
    }
    const live: AudioContext = ctx;
    if (live.state === 'suspended') void live.resume();
    return live;
  } catch { return null; }
}

function noiseBurst(dur: number, freq: number, q: number, gain: number, type: BiquadFilterType = 'bandpass', delay = 0): void {
  const c = ac(); if (!c || !master) return;
  try {
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.6);
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.value = gain;
    src.connect(f); f.connect(g); g.connect(master);
    src.start(c.currentTime + delay);
  } catch { /* ignore */ }
}

function tone(freq: number, dur: number, gain: number, type: OscillatorType = 'sine', slideTo = 0, delay = 0): void {
  const c = ac(); if (!c || !master) return;
  try {
    const o = c.createOscillator(); o.type = type; o.frequency.value = freq;
    const g = c.createGain();
    const t0 = c.currentTime + delay;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.03);
  } catch { /* ignore */ }
}

export function sfxHit(): void { noiseBurst(0.12, 260, 0.9, 0.7, 'lowpass'); tone(90, 0.12, 0.35, 'sine', 50); }
export function sfxStagger(): void { noiseBurst(0.16, 180, 0.8, 0.55, 'lowpass'); }
export function sfxDodge(): void { noiseBurst(0.18, 900, 0.6, 0.18, 'highpass'); }
export function sfxGunshot(): void {
  noiseBurst(0.28, 900, 0.5, 1.0, 'bandpass');
  noiseBurst(0.5, 220, 0.7, 0.6, 'lowpass', 0.02);
  tone(120, 0.22, 0.5, 'square', 40);
}
export function sfxStun(): void { noiseBurst(0.22, 2600, 1.4, 0.5, 'bandpass'); tone(1800, 0.18, 0.2, 'sawtooth', 600); }
export function sfxBlip(): void { tone(660, 0.05, 0.07, 'square'); }
export function sfxRadio(): void {
  noiseBurst(0.08, 1500, 0.8, 0.25, 'bandpass');
  tone(880, 0.07, 0.08, 'square', 0, 0.06);
  tone(660, 0.07, 0.08, 'square', 0, 0.16);
  tone(760, 0.1, 0.07, 'square', 0, 0.27);
}
export function sfxCrowd(intensity = 0.5): void {
  noiseBurst(0.9, 420, 0.6, 0.28 * Math.min(1.4, intensity), 'bandpass');
  noiseBurst(0.6, 1100, 0.7, 0.14 * Math.min(1.4, intensity), 'bandpass', 0.15);
}
export function sfxDoor(): void { noiseBurst(0.14, 140, 0.8, 0.5, 'lowpass'); tone(70, 0.14, 0.25, 'sine', 45); }
export function sfxPoster(): void { noiseBurst(0.2, 2400, 0.5, 0.12, 'highpass'); }
export function sfxConfirm(): void { tone(520, 0.07, 0.12, 'sine'); tone(780, 0.1, 0.12, 'sine', 0, 0.08); }

// ── Footsteps, siren and zone music ─────────────────────────────────────
export function sfxFootstep(surface: 'concrete' | 'gravel' = 'concrete', level = 0.6): void {
  if (surface === 'gravel') { noiseBurst(0.07, 1400, 0.7, 0.1 * level, 'bandpass'); noiseBurst(0.05, 320, 0.8, 0.07 * level, 'lowpass', 0.01); }
  else { noiseBurst(0.06, 420, 0.9, 0.1 * level, 'lowpass'); tone(85, 0.05, 0.04 * level, 'sine', 60); }
}

export function sfxSiren(): void {
  const c = ac(); if (!c || !master) return;
  try {
    const o = c.createOscillator(); o.type = 'sawtooth';
    const g = c.createGain(); g.gain.value = 0.0001;
    const t0 = c.currentTime;
    o.frequency.setValueAtTime(520, t0); o.frequency.linearRampToValueAtTime(760, t0 + 0.45); o.frequency.linearRampToValueAtTime(520, t0 + 0.9);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.09, t0 + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.1);
    o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + 1.2);
  } catch { /* ignore */ }
}

let musicNodes: { stop: () => void } | null = null;
let musicZone = '';

/** Switch the quiet background bed. Each zone gets its own pair of slow, low tones. */
export function setMusic(zone: string): void {
  if (zone === musicZone) return;
  musicZone = zone;
  if (musicNodes) { try { musicNodes.stop(); } catch { /* ignore */ } musicNodes = null; }
  const c = ac(); if (!c || !master || !zone) return;
  try {
    const table: Record<string, [number, number]> = {
      prison: [55, 82.4], tunnel: [41.2, 61.7], city: [65.4, 98], interior: [73.4, 110], drive: [49, 73.4], title: [43.6, 65.4],
    };
    const [f1, f2] = table[zone] ?? table.city;
    const g = c.createGain(); g.gain.value = 0.0001;
    g.gain.setTargetAtTime(0.028, c.currentTime, 1.2);
    g.connect(master);
    const o1 = c.createOscillator(); o1.type = 'sine'; o1.frequency.value = f1;
    const o2 = c.createOscillator(); o2.type = 'triangle'; o2.frequency.value = f2;
    const lfo = c.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 0.07;
    const lg = c.createGain(); lg.gain.value = 4; lfo.connect(lg); lg.connect(o2.frequency);
    o1.connect(g); o2.connect(g); o1.start(); o2.start(); lfo.start();
    musicNodes = { stop: () => { try { g.gain.setTargetAtTime(0.0001, c.currentTime, 0.3); o1.stop(c.currentTime + 1.2); o2.stop(c.currentTime + 1.2); lfo.stop(c.currentTime + 1.2); } catch { /* ignore */ } } };
  } catch { /* ignore */ }
}

/** Start or stop the repeating prison alarm loop. */
export function sfxAlarm(on: boolean): void {
  const c = ac(); if (!c || !master) return;
  try {
    if (on && !alarmNodes) {
      const osc = c.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = 440;
      const lfo = c.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 0.65;
      const lfoGain = c.createGain(); lfoGain.gain.value = 170;
      lfo.connect(lfoGain); lfoGain.connect(osc.frequency);
      const gain = c.createGain(); gain.gain.value = 0.075;
      osc.connect(gain); gain.connect(master);
      osc.start(); lfo.start();
      alarmNodes = { osc, lfo, gain };
    } else if (!on && alarmNodes) {
      const a = alarmNodes; alarmNodes = null;
      try { a.gain.gain.setTargetAtTime(0.0001, c.currentTime, 0.05); a.osc.stop(c.currentTime + 0.3); a.lfo.stop(c.currentTime + 0.3); } catch { /* ignore */ }
    }
  } catch { /* ignore */ }
}
