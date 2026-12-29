import * as THREE from 'three';
import type { Game } from './game';
import type { Appearance, GameSettings, GameState, SaveMeta } from './types';
import {
  BLOCK_X, BLOCK_Z, BUSINESS_TYPES, BUS_FARE, BUS_STOPS, CITY_BUILDINGS, BUILDING_BY_ID, CLOTHING_CATALOG, FURNITURE, HAIR_COLORS, ITEM_DEFS,
  OUTFIT_LABELS, PARKS, SKIN_TONES, VEHICLE_CATALOG,
} from './data';
import { DEFAULT_APPEARANCE, DEFAULT_SETTINGS } from './data';
import { formatTime, getCloudCode, periodOfDay, playerFullName, setCloudCode, SAVE_SLOTS } from './state';
import { bizType, businessNameSuggestion, creditLimit, furnitureById, generateCandidates, netWorth, projectBusiness } from './systems';
import { createHumanoidProcedural, type HumanoidRig } from './humanoid';
import { isCloudConfigured } from './cloud';
import { currentPhysicalOrientation, getOrientPref, lockOrientation, refreshOrientationPrompt, saveOrientPref, type OrientPref } from './orientation';
import { PRISON_SPOTS } from './data';
import { caseSummary } from './manhunt';
import { adaptiveSummary } from './manhuntAi';
import { netSummary } from './identityNet';
import { careerInfo, marketValue, propertyLevel, renovationCost, suggestedRent } from './career';
import { CREW_ENTERPRISE_TYPES, MAX_CREW_MEMBERS, MAX_ENTERPRISES, crewSummary } from './crew';
import { CAMERA_PRICES, GRADE_LABEL, MAX_OWNED_CAMERAS, STORAGE_DAYS, ownedSecurity } from './cameras';
import * as WP from './weapons';
import * as FU from './followups';
import * as HD from './homedesign';
import * as CM from './commissary';
import { bagWeight, carryCapacity } from './loot';

/** Short display name for a KeyboardEvent.code, used by the key binding boxes and hints. */
function keyName(code: string): string {
  if (!code) return '?';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code === 'Space') return 'Space';
  if (code.startsWith('Arrow')) return code.slice(5);
  return code.replace(/^(Left|Right)/, '');
}

export interface DialogueChoice {
  label: string;
  desc?: string;
  action: () => void | Promise<void>;
  danger?: boolean;
  primary?: boolean;
  disabled?: boolean;
}
export interface DialogueOpts {
  npcName: string; npcRole: string; tag: string; tagClass?: string; memory?: string; text: string; choices: DialogueChoice[];
}
export interface ChoiceModalOpts {
  kicker?: string; title: string; html?: string; html2?: string; choices: DialogueChoice[]; lockClose?: boolean; wide?: boolean; danger?: boolean;
}
export interface ShopItemVM {
  id: string; name: string; desc: string; meta?: string; price: number; priceLabel?: string; buyLabel?: string; disabled?: boolean; glyph?: string; badge?: string;
  /** Optional department header shown above the first item of a group. */
  group?: string;
}

/** View model for the home design computer: the build menu. */
export interface HomeDesignVM {
  kicker: string; title: string; moneyLabel: string;
  cat: HD.DesignCat; catName: string; catBlurb: string;
  cats: { id: HD.DesignCat; name: string; where: 'interior' | 'exterior'; picked: string; upgraded: boolean }[];
  styles: { index: number; name: string; desc: string; price: number; priceLabel: string; value: number; standing: number; current: boolean; disabled: boolean; swatch: string[]; extra: string }[];
  valueNow: number; worth: number; designValue: number; furnValue: number;
  standing: HD.StandingInfo;
  faces: { id: HD.PublicFace; name: string; desc: string; active: boolean }[];
  onCat: (cat: HD.DesignCat) => void;
  onApply: (index: number) => void;
  onFace: (face: HD.PublicFace) => void;
}
export interface ShopVM {
  kicker: string; title: string; desc?: string; moneyLabel?: string; items: ShopItemVM[]; onBuy: (id: string) => void; footnote?: string;
  /** Optional search bar under the header. A whole-word (case-insensitive) match is offered to onCode first; a string result means a code ran. */
  search?: { placeholder?: string; note?: string; onCode?: (text: string) => string | null };
}
export interface HudExtra {
  location: string; prompt: string | null; promptKey?: string; promptSub?: string; detection: number; wanted: boolean; fps: number;
  driving?: { name: string; speed: number; fuel: number; damage: number } | null;
  confinement?: string | null;
  weaponTag?: string | null;
  /** True when the current target is an NPC that can be searched (shows the touch Search button). */
  search?: boolean;
  /** Prison alarm tier shown as a tag. */
  alarm?: { tier: number; label: string } | null;
  /** True while a police patrol car is chasing the player. */
  chase?: boolean;
  /** Extra status tags for active cheat toggles (invisible, invincible, freedom gift). */
  cheatTags?: string[];
  /** Prison stealth: hiding, noise level and a guard uniform disguise. */
  stealth?: { hidden: boolean; noise: number; crouching: boolean; sprint: boolean; masked: boolean } | null;
}

/** Colours for the guard routes drawn on the prison map, in the same order as the guard list. */
const PATROL_COLORS = ['#ff8a7a', '#7fc9ff', '#ffd36e', '#9fe08a', '#d9a1ff', '#f5a3c7'];
export interface MapInfo { mode: string; x: number; z: number; yaw: number; camYaw: number; interiorBuildingId?: string; }

/** One row in the search / storage interface. */
export interface LootRowVM {
  uid: string; name: string; glyph: string; category: string; desc: string;
  qty: number; weight: number; value: number; cond?: number; meta: string; sel?: boolean;
  /** Bag rows only: a weapon or protection that can be equipped, or a consumable that can be used. */
  equip?: boolean; use?: boolean;
}
/** View model for the search and storage panel. All actions are callbacks the game supplies. */
export interface LootVM {
  kicker: string; title: string; desc: string;
  srcLabel: string; srcEmpty: string; src: LootRowVM[];
  bagLabel: string; bagEmpty: string; bag: LootRowVM[];
  inspectHtml: string;
  moneyLabel: string; weightLabel: string; weightPct: number;
  allowStore: boolean; hint: string;
  /** Touch device: rows are not draggable and tap targets are bigger. */
  touch?: boolean;
  onSelect: (uid: string, side: 'src' | 'bag') => void;
  onTake: (uid: string) => void;
  onStore: (uid: string) => void;
  onInspect: (uid: string) => void;
  onTakeAll: () => void;
  onClose: () => void;
  onEquip?: (uid: string) => void;
  onUse?: (uid: string) => void;
}

const ICONS = {
  bag: '<svg viewBox="0 0 24 24"><path d="M5 8h14l-1.2 12H6.2L5 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>',
  id: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="1"/><circle cx="8.5" cy="11" r="2"/><path d="M6 16c.6-1.6 1.6-2.4 2.5-2.4s1.9.8 2.5 2.4M14 10h4M14 13h4M14 16h2.5"/></svg>',
  fin: '<svg viewBox="0 0 24 24"><path d="M4 19V5M4 19h16"/><path d="m7 15 4-4 3 2 5-6"/><path d="M16 7h3v3"/></svg>',
  map: '<svg viewBox="0 0 24 24"><path d="m3 6 6-2 6 2 6-2v14l-6 2-6-2-6 2V6Z"/><path d="M9 4v14M15 6v14"/></svg>',
  menu: '<svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h10"/></svg>',
  eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.6"/></svg>',
};

function esc(s: string): string {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function money(n: number): string {
  return '$' + Math.round(n).toLocaleString('en-US');
}
function money2(n: number): string {
  return (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function clampNum(n: number, a: number, b: number): number { return Math.max(a, Math.min(b, n)); }

export class UI {
  game: Game;
  engine: Game['engine'];
  settings: GameSettings;
  root: HTMLElement;
  titleEl!: HTMLElement;
  hudEl!: HTMLElement;
  modalRoot!: HTMLElement;
  toastsEl!: HTMLElement;
  bannerEl!: HTMLElement;
  fadeEl!: HTMLElement;
  promptEl!: HTMLElement;
  lookHintEl!: HTMLElement;
  touchEl!: HTMLElement;
  private slotsMode: 'new' | 'load' | 'save' = 'load';
  private cloudCode = '';
  private cloudMetas: Record<string, SaveMeta> = {};
  private pendingSlot = 'auto';
  private financeTab: 'bank' | 'assets' | 'record' | 'journal' = 'bank';
  private bizTab: 'overview' | 'operations' | 'staff' | 'branding' | 'ledger' = 'overview';
  private creatorRig: HumanoidRig | null = null;
  private creatorRenderer: THREE.WebGLRenderer | null = null;
  private creatorRAF = 0;
  private creatorResize: (() => void) | null = null;
  private touchState = { forward: 0, strafe: 0 };
  private modalDismissible = true;
  private lookPointer: { id: number; x: number; y: number } | null = null;
  private joyPointer: number | null = null;

  constructor(game: Game) {
    this.game = game;
    this.engine = game.engine;
    this.settings = { ...DEFAULT_SETTINGS, ...game.settings };
    this.cloudCode = getCloudCode();
    this.root = document.getElementById('ui-root')!;
    this.buildSkeleton();
    this.buildTitle();
    this.buildHud();
    this.bindTouch();
    if (this.engine.isTouch) document.body.classList.add('touch');
    this.initOrientation();
  }

  // ── Portrait / landscape play choice ─────────────────────────────────
  private initOrientation(): void {
    refreshOrientationPrompt(getOrientPref());
    this.syncOrientControls();
    const relayout = () => { refreshOrientationPrompt(getOrientPref()); this.engine.resize(); };
    window.addEventListener('resize', relayout);
    window.addEventListener('orientationchange', () => window.setTimeout(relayout, 140));
    const sw = document.getElementById('rotate-switch');
    sw?.addEventListener('click', () => this.chooseOrientation(currentPhysicalOrientation(), false));
  }

  /** Save the portrait / landscape choice, ask the browser to lock it, and update the controls that show it. */
  private chooseOrientation(pref: OrientPref, lock = true): void {
    saveOrientPref(pref);
    refreshOrientationPrompt(pref);
    this.engine.resize();
    this.syncOrientControls();
    if (lock) lockOrientation(pref);
  }

  private syncOrientControls(): void {
    const pref = getOrientPref();
    this.titleEl?.querySelectorAll<HTMLButtonElement>('[data-orient]').forEach((b) => {
      const on = b.dataset.orient === pref; b.classList.toggle('sel', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const sel = document.getElementById('set-orient') as HTMLSelectElement | null;
    if (sel) sel.value = pref;
  }

  private $(id: string): HTMLElement { return document.getElementById(id)!; }

  // ── Skeleton & HUD ───────────────────────────────────────────────────
  private buildSkeleton(): void {
    this.root.innerHTML = `
      <div id="title-screen" class="hidden"></div>
      <div id="hud" class="hidden">
        <div id="hud-detection" class="hud-detection"><span class="eye">${ICONS.eye}</span><span class="dlabel" id="dlabel">SUSPICION</span><div class="dmeter"><i id="det-fill"></i></div></div>
        <div class="hud-top">
          <div class="hud-top-left">
            <div class="hud-location" id="hud-location">—</div>
            <div class="hud-sub"><span id="hud-day">DAY 1</span><span class="dot"></span><span id="hud-time">07:00</span><span class="dot"></span><span id="hud-weather">CLEAR</span></div>
          </div>
          <div class="hud-top-right">
            <div class="hud-cash-row"><span class="hud-cash-label">CASH</span><span class="hud-cash" id="hud-cash">$0</span></div>
            <div class="hud-bank" id="hud-bank">Bank $0</div>
            <div class="hud-tags" id="hud-tags"></div>
          </div>
        </div>
        <div class="hud-vitals" id="hud-vitals"></div>
        <div id="hud-vehicle" class="hud-vehicle hidden">
          <div class="vname" id="veh-name">Vehicle</div>
          <div class="speedo"><b id="veh-speed">0</b><span>MPH</span></div>
          <div class="vgauge">
            <div class="gl"><span>FUEL</span><span id="veh-fuel-v">100%</span></div><div class="gb"><i id="veh-fuel"></i></div>
            <div class="gl"><span>CONDITION</span><span id="veh-damage-v">100%</span></div><div class="gb"><i id="veh-damage" style="background:#da5a4d"></i></div>
          </div>
        </div>
        <div id="hud-confinement" class="confinement hidden"></div>
        <div id="hud-buttons" class="hud-buttons">
          <button class="hud-btn" data-ui="inventory" title="Inventory (I)">${ICONS.bag}<span class="lbl">Bag</span></button>
          <button class="hud-btn" data-ui="identity" title="Identity (J)">${ICONS.id}<span class="lbl">Identity</span></button>
          <button class="hud-btn" data-ui="finance" title="Finances & Records (K)">${ICONS.fin}<span class="lbl">Ledger</span></button>
          <button class="hud-btn" data-ui="map" title="Map (M)">${ICONS.map}<span class="lbl">Map</span></button>
          <button class="hud-btn" data-ui="pause" title="Menu (Esc)">${ICONS.menu}<span class="lbl">Menu</span></button>
        </div>
        <div id="prompt"><kbd id="prompt-key">E</kbd><span id="prompt-text"></span><span class="psub" id="prompt-sub"></span></div>
        <div id="fps" class="hidden">60 FPS</div>
        <div id="look-hint">Click the scene to look around</div>
      </div>
      <div id="touch-controls" class="touch-ui">
        <div class="touch-look" id="touch-look"></div>
        <div class="joystick-base" id="joystick"><div class="joystick-knob" id="joystick-knob"></div></div>
        <div class="touch-actions">
          <button class="touch-btn" id="tbtn-crouch">Crouch</button>
          <button class="touch-btn" id="tbtn-sprint">Run<small>hold</small></button>
          <button class="touch-btn" id="tbtn-exit" style="display:none">Exit<small>car</small></button>
          <button class="touch-btn" id="tbtn-attack">Strike<small>R</small></button>
          <button class="touch-btn" id="tbtn-block">Guard<small>hold</small></button>
          <button class="touch-btn" id="tbtn-dodge">Dodge<small>Space</small></button>
          <button class="touch-btn" id="tbtn-takedown">Takedown<small>T</small></button>
          <button class="touch-btn" id="tbtn-finish">Finish<small>X</small></button>
          <button class="touch-btn" id="tbtn-search" style="display:none">Search<small>body</small></button>
          <button class="touch-btn act" id="tbtn-act">E<small>use</small></button>
        </div>
      </div>
      <div id="modal-root"></div>
      <div id="toasts"></div>
      <div id="banner"><div class="b-kicker" id="b-kicker"></div><div class="b-title" id="b-title"></div><div class="b-sub" id="b-sub"></div></div>
      <div id="fade"></div>`;
    this.titleEl = this.$('title-screen'); this.hudEl = this.$('hud'); this.modalRoot = this.$('modal-root');
    this.toastsEl = this.$('toasts'); this.bannerEl = this.$('banner'); this.fadeEl = this.$('fade');
    this.promptEl = this.$('prompt'); this.lookHintEl = this.$('look-hint'); this.touchEl = this.$('touch-controls');
    this.hudEl.querySelectorAll<HTMLButtonElement>('.hud-btn').forEach((b) => {
      b.addEventListener('click', () => {
        if (this.isModalOpen()) return;
        const a = b.dataset.ui;
        if (a === 'inventory') this.openInventory();
        else if (a === 'identity') this.openIdentity();
        else if (a === 'finance') this.openFinances('bank');
        else if (a === 'map') this.openMap();
        else if (a === 'pause') this.openPause();
      });
    });
  }

  private buildTitle(): void {
    this.titleEl.innerHTML = `
      <div class="title-main">
        <div class="title-kicker kicker">Prison Escape · Open-World Life</div>
        <h1 class="title-logo">NO <span class="accent">TRACE</span></h1>
        <div class="title-tagline">A life built on a lie.</div>
        <p class="title-copy">You wake up in Blackridge Penitentiary with a life sentence. Nobody tells you how to get out. Get past the wall first — the city is waiting after that. Then the world is watching, and it remembers what you do.</p>
        <nav class="title-menu">
          <button class="tbtn primary" data-title="continue" id="title-continue">Continue <small>AUTO SAVE</small></button>
          <button class="tbtn" data-title="new">New Game <small>START OVER</small></button>
          <button class="tbtn" data-title="load">Load Game <small>SLOTS &amp; CLOUD</small></button>
          <button class="tbtn" data-title="daily">Daily Challenge <small>FIXED SEED · TODAY</small></button>
          <button class="tbtn" data-title="weekly">Weekly Challenge <small>FIXED SEED · THIS WEEK</small></button>
          <button class="tbtn" data-title="scores">Challenge Scores <small>LOCAL LEADERBOARD</small></button>
          <button class="tbtn" data-title="settings">Settings <small>GRAPHICS · CONTROLS</small></button>
        </nav>
        <div class="orient-pick" id="title-orient" role="group" aria-label="Play orientation">
          <span class="op-label">Play in</span>
          <button type="button" class="op-btn" data-orient="portrait" aria-pressed="false">Portrait</button>
          <button type="button" class="op-btn" data-orient="landscape" aria-pressed="false">Landscape</button>
        </div>
      </div>
      <div class="title-meta">
        <div class="title-badges"><span>Prison Survival</span><span>Identity</span><span>Business</span><span>Crime</span><span>Consequence</span></div>
        <div class="right">No objectives. No markers.<br>No one coming.<br><span class="title-version">Build 1.0 · Three.js</span></div>
      </div>`;
    this.titleEl.querySelectorAll<HTMLButtonElement>('[data-title]').forEach((b) => {
      b.addEventListener('click', () => {
        const a = b.dataset.title;
        if (a === 'continue') void this.game.continueAuto();
        else if (a === 'new') this.openSlots('new');
        else if (a === 'load') this.openSlots('load');
        else if (a === 'daily') { this.openCreator('auto', FU.dailySeed()); }
        else if (a === 'weekly') { this.openCreator('auto', FU.weeklySeed()); }
        else if (a === 'scores') this.openChallengeScores();
        else if (a === 'settings') this.openSettings();
      });
    });
    this.titleEl.querySelectorAll<HTMLButtonElement>('[data-orient]').forEach((b) => {
      b.addEventListener('click', () => this.chooseOrientation(b.dataset.orient === 'portrait' ? 'portrait' : 'landscape'));
    });
  }

  private buildHud(): void {
    const vitals: { id: string; label: string; color: string }[] = [
      { id: 'health', label: 'Health', color: '#d96a5c' },
      { id: 'stamina', label: 'Stamina', color: '#e0a84a' },
    ];
    this.$('hud-vitals').innerHTML = vitals.map((v) => `
      <div class="vital" id="vital-${v.id}">
        <div class="vrow"><span class="vname">${v.label}</span><span class="vval" id="vval-${v.id}">100</span></div>
        <div class="vbar"><i id="vbar-${v.id}" style="--vc:${v.color};background:${v.color}"></i></div>
      </div>`).join('');
  }

  showTitle(hasAuto: boolean): void {
    this.closeModal();
    this.stopCreatorPreview();
    this.hudEl.classList.add('hidden');
    this.touchEl.classList.remove('active');
    this.titleEl.classList.remove('hidden');
    const cont = this.$('title-continue') as HTMLButtonElement;
    cont.disabled = !hasAuto;
    cont.querySelector('small')!.textContent = hasAuto ? 'AUTO SAVE' : 'NO SAVE YET';
    requestAnimationFrame(() => this.titleEl.classList.add('ready'));
    this.lookHintEl.classList.remove('on');
  }

  hideTitle(): void {
    this.titleEl.classList.add('hidden');
    this.titleEl.classList.remove('ready');
  }

  setHudVisible(on: boolean): void {
    this.hudEl.classList.toggle('hidden', !on);
    if (!on) this.lookHintEl.classList.remove('on');
    this.syncTouch();
  }

  // Touch controls show only while playing (HUD visible) and no popup is open.
  private syncTouch(): void {
    const on = this.engine.isTouch && !this.hudEl.classList.contains('hidden') && !this.isModalOpen();
    this.touchEl.classList.toggle('active', on);
  }

  updateHUD(s: GameState, x: HudExtra): void {
    this.$('hud-location').textContent = x.location;
    this.$('hud-day').textContent = 'DAY ' + s.time.day;
    this.$('hud-time').textContent = formatTime(s.time.minutes);
    this.$('hud-weather').textContent = s.time.weather.toUpperCase();
    this.$('hud-cash').textContent = money(s.player.cash);
    this.$('hud-bank').textContent = `Bank ${money(s.player.bank)}${s.player.debt > 0 ? ' · Debt ' + money(s.player.debt) : ''}`;
    const tags: string[] = [];
    if (x.wanted || s.records.wanted) tags.push('<span class="tag red">Wanted</span>');
    if (s.player.inPrison) tags.push('<span class="tag">Life sentence</span>');
    if (s.player.outfit === 'prison' && s.player.escaped) tags.push('<span class="tag amber">Prison Jumpsuit</span>');
    if (x.weaponTag) tags.push(`<span class="tag amber">${esc(x.weaponTag)}</span>`);
    if (x.alarm && x.alarm.tier > 0) tags.push(`<span class="tag ${x.alarm.tier >= 2 ? 'red' : 'amber'} alarm-tag">Alarm: ${esc(x.alarm.label)}</span>`);
    if (x.chase) tags.push('<span class="tag red">Chased</span>');
    if (x.stealth) {
      if (x.stealth.hidden) tags.push('<span class="tag green">Hiding</span>');
      else if (x.stealth.sprint) tags.push('<span class="tag red">Loud</span>');
      else if (x.stealth.crouching) tags.push('<span class="tag green">Quiet</span>');
      if (x.stealth.masked) tags.push('<span class="tag amber">Guard uniform</span>');
    }
    for (const t of x.cheatTags ?? []) tags.push(`<span class="tag amber">${esc(t)}</span>`);
    const b = s.businesses[0];
    if (b) tags.push(`<span class="tag">${esc(b.name)}</span>`);
    this.$('hud-tags').innerHTML = tags.join('');

    const needs = s.player.needs;
    for (const k of ['health', 'stamina'] as const) {
      const wrap = this.$('vital-' + k);
      const val = needs[k];
      (this.$('vval-' + k)).textContent = Math.round(val) + '';
      (this.$('vbar-' + k)).style.width = clampNum(val, 0, 100) + '%';
      wrap.classList.toggle('low', val <= 20);
    }
    // detection meter
    const det = this.$('hud-detection');
    const showDet = x.detection > 0.04;
    det.classList.toggle('on', showDet);
    this.$('det-fill').style.width = Math.round(clampNum(x.detection, 0, 1) * 100) + '%';
    this.$('dlabel').textContent = x.detection > 0.65 ? 'ABOUT TO BE SEEN' : 'SOMEONE IS WATCHING';

    // vehicle hud
    const vh = this.$('hud-vehicle');
    if (x.driving) {
      vh.classList.remove('hidden');
      this.$('veh-name').textContent = x.driving.name;
      this.$('veh-speed').textContent = String(Math.round(x.driving.speed));
      this.$('veh-fuel').style.width = clampNum(x.driving.fuel, 0, 100) + '%';
      this.$('veh-damage').style.width = clampNum(100 - x.driving.damage, 0, 100) + '%';
      this.$('veh-fuel-v').textContent = Math.round(x.driving.fuel) + '%';
      this.$('veh-damage-v').textContent = Math.round(100 - x.driving.damage) + '%';
    } else vh.classList.add('hidden');

    const conf = this.$('hud-confinement');
    if (x.confinement) { conf.textContent = x.confinement; conf.classList.remove('hidden'); } else conf.classList.add('hidden');

    // prompt
    if (x.prompt) {
      this.$('prompt-key').textContent = x.promptKey ?? 'E';
      this.$('prompt-text').textContent = x.prompt;
      this.$('prompt-sub').textContent = x.promptSub ?? '';
      this.promptEl.classList.add('on');
    } else this.promptEl.classList.remove('on');
    const searchBtn = this.$('tbtn-search');
    if (searchBtn) searchBtn.style.display = x.search ? '' : 'none';

    const fpsEl = this.$('fps');
    fpsEl.classList.toggle('hidden', !this.settings.showFps);
    fpsEl.textContent = Math.round(x.fps) + ' FPS';

    const tExit = this.$('tbtn-exit');
    tExit.style.display = x.driving ? 'flex' : 'none';
    const lookOn = !this.isModalOpen() && !x.driving && !this.engine.pointerLocked && !this.engine.isTouch && !document.hidden;
    this.lookHintEl.classList.toggle('on', lookOn && !x.prompt);
  }

  // ── Toasts, banners, fade ────────────────────────────────────────────
  toast(text: string, kind: 'info' | 'good' | 'bad' | 'money' | 'crime' = 'info'): void {
    const t = document.createElement('div');
    t.className = 'toast ' + kind;
    t.textContent = text;
    this.toastsEl.appendChild(t);
    while (this.toastsEl.children.length > 4) this.toastsEl.firstElementChild?.remove();
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 320); }, 3600);
  }

  showBanner(kicker: string, title: string, sub = ''): void {
    this.$('b-kicker').textContent = kicker; this.$('b-title').textContent = title; this.$('b-sub').textContent = sub;
    this.bannerEl.classList.remove('on'); void this.bannerEl.offsetWidth; this.bannerEl.classList.add('on');
  }

  showFade(mid: () => void | Promise<void>): Promise<void> {
    return new Promise(async (resolve) => {
      this.fadeEl.classList.add('on');
      await new Promise((r) => setTimeout(r, 330));
      try { await mid(); } catch (e) { console.error(e); }
      await new Promise((r) => setTimeout(r, 260));
      this.fadeEl.classList.remove('on');
      resolve();
    });
  }

  /** Brief screen shake and coloured flash for alarms and catches. */
  screenPulse(kind: 'amber' | 'red' = 'amber'): void {
    const el = document.getElementById('app'); if (!el) return;
    const cls = kind === 'red' ? 'screen-flash-red' : 'screen-flash-amber';
    el.classList.remove(cls, 'screen-shake'); void (el as HTMLElement).offsetWidth;
    el.classList.add(cls, 'screen-shake');
    window.setTimeout(() => el.classList.remove(cls, 'screen-shake'), 650);
  }

  // ── Modal core ───────────────────────────────────────────────────────
  isModalOpen(): boolean { return this.modalRoot.children.length > 0; }

  closeTopModal(force = false): boolean {
    if (!this.isModalOpen()) return false;
    if (!this.modalDismissible && !force) return false;
    this.closeModal();
    return true;
  }

  closeModal(): void {
    if (this.modalRoot.children.length && this.creatorRenderer) this.stopCreatorPreview();
    this.modalRoot.innerHTML = '';
    this.modalDismissible = true;
    document.body.classList.remove('modal-open');
    this.engine.exitLock();
    this.lookHintEl.classList.remove('on');
    this.game.onModalClosed();
    this.syncTouch();
  }

  private setModal(html: string, opts: { dismissible?: boolean } = {}): HTMLElement {
    if (this.creatorRenderer && !html.includes('creator-canvas')) this.stopCreatorPreview();
    this.modalDismissible = opts.dismissible !== false;
    this.modalRoot.innerHTML = html;
    document.body.classList.add('modal-open');
    this.touchEl.classList.remove('active');
    const closeBtn = this.modalRoot.querySelector<HTMLButtonElement>('[data-close]');
    if (closeBtn) closeBtn.addEventListener('click', () => { if (this.modalDismissible) this.closeModal(); });
    const backdrop = this.modalRoot.querySelector<HTMLElement>('.modal-backdrop');
    if (backdrop) backdrop.addEventListener('mousedown', (e) => { if (e.target === backdrop && this.modalDismissible) this.closeModal(); });
    const firstInput = this.modalRoot.querySelector<HTMLInputElement>('input[type="text"], input[type="number"], textarea');
    if (firstInput) setTimeout(() => firstInput.focus(), 60);
    return this.modalRoot.firstElementChild as HTMLElement;
  }

  private modalShell(kicker: string, title: string, bodyHtml: string, opts: { wide?: boolean; xwide?: boolean; dismissible?: boolean; desc?: string; kickerClass?: string } = {}): HTMLElement {
    const cls = opts.xwide ? 'modal xwide' : opts.wide ? 'modal wide' : 'modal';
    const closeBtn = opts.dismissible === false ? '' : '<button class="modal-close" data-close aria-label="Close">×</button>';
    const html = `<div class="modal-backdrop"><div class="${cls}">
      <div class="modal-head"><div><div class="modal-kicker ${opts.kickerClass ?? ''}">${esc(kicker)}</div><h2 class="modal-title">${esc(title)}</h2>${opts.desc ? `<p class="modal-desc">${opts.desc}</p>` : ''}</div>${closeBtn}</div>
      <div class="modal-body">${bodyHtml}</div></div></div>`;
    return this.setModal(html, { dismissible: opts.dismissible });
  }

  private bindModal(selector: string, handler: (el: HTMLElement, e: Event) => void): void {
    this.modalRoot.querySelectorAll<HTMLElement>(selector).forEach((el) => el.addEventListener('click', (e) => handler(el, e)));
  }

  // ── Slots & cloud ────────────────────────────────────────────────────
  private slotMetaLine(m: SaveMeta | null): string {
    if (!m) return '<span class="slot-empty">Empty slot</span>';
    const when = new Date(m.savedAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    return `Day ${m.day} · ${esc(m.name)} · ${esc(m.identity)} · ${money(m.money)} · ${m.mode} · ${esc(when)}`;
  }

  openSlots(mode: 'new' | 'load' | 'save'): void {
    this.slotsMode = mode;
    this.cloudMetas = {};
    void this.renderSlots();
  }

  private async renderSlots(): Promise<void> {
    const mode = this.slotsMode;
    const title = mode === 'new' ? 'New Game' : mode === 'save' ? 'Save Game' : 'Load Game';
    const kicker = mode === 'new' ? 'Choose a file' : mode === 'save' ? 'Write your story' : 'Return to a life';
    const desc = mode === 'new'
      ? 'Pick a slot for the new record. Anything already in that slot will be overwritten when you begin.'
      : mode === 'save' ? 'Save locally, or push a copy to your cloud sync phrase.' : 'Load a local save or pull one synced to your phrase.';
    const metas = this.game.getLocalMetas();
    const configured = isCloudConfigured();
    const slotHtml = SAVE_SLOTS.map((slot) => {
      const m = metas[slot] ?? null;
      const acts: string[] = [];
      const label = slot === 'auto' ? 'Auto Save' : 'Slot ' + slot;
      if (mode === 'new') acts.push(`<button class="btn sm primary" data-slot-act="start" data-slot="${slot}">${m ? 'Overwrite & Begin' : 'Begin Here'}</button>`);
      if (mode === 'load' && m) acts.push(`<button class="btn sm primary" data-slot-act="load" data-slot="${slot}">Load</button>`);
      if (mode === 'save' && slot !== 'auto') acts.push(`<button class="btn sm primary" data-slot-act="save" data-slot="${slot}">Save Here</button>`);
      if (mode === 'save' && slot !== 'auto' && configured) acts.push(`<button class="btn sm" data-slot-act="push" data-slot="${slot}">Push to Cloud</button>`);
      if (mode === 'load' && configured) acts.push(`<button class="btn sm" data-slot-act="pull" data-slot="${slot}">Pull from Cloud</button>`);
      if (m && slot !== 'auto' && mode !== 'save') acts.push(`<button class="btn sm danger" data-slot-act="del" data-slot="${slot}">Delete</button>`);
      return `<div class="slot-row"><div class="slot-main"><div class="slot-name">${label}</div><div class="slot-meta">${this.slotMetaLine(m)}</div></div><div class="slot-actions">${acts.join('')}</div></div>`;
    }).join('');
    const cloudRows = SAVE_SLOTS.map((slot) => {
      const cm = this.cloudMetas[slot];
      if (!cm) return '';
      const pullBtn = mode === 'load' ? `<button class="btn sm" data-slot-act="pull" data-slot="${slot}">Pull &amp; Load</button>` : '';
      return `<div class="kv"><span class="k">${slot === 'auto' ? 'Auto Save' : 'Slot ' + slot} — ${this.slotMetaLine(cm)}</span><span class="v">${pullBtn}</span></div>`;
    }).filter(Boolean).join('');
    const cloudStatus = !configured
      ? `<div class="hint">Cloud sync is not configured in this build. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY as environment variables and run <span class="mono">supabase/schema.sql</span>. Local saves work without it.</div>`
      : (cloudRows ? `<div>${cloudRows}</div>` : `<div class="hint">Cloud sync is on. Enter your phrase and press Refresh to list saves stored under it.</div>`);
    const body = `
      <div class="shop-list">${slotHtml}</div>
      <div class="cloud-box">
        <div class="section-title">Cloud Sync ${configured ? '' : '· Offline'}</div>
        <div class="inline-row"><input type="text" id="cloud-code" placeholder="Sync phrase (kept on this device)" value="${esc(this.cloudCode)}" ${configured ? '' : 'disabled'} /><button class="btn sm" id="cloud-refresh" ${configured ? '' : 'disabled'}>Refresh</button></div>
        ${cloudStatus}
      </div>`;
    this.modalShell(kicker, title, body, { wide: true, desc });
    const codeInput = this.$('cloud-code') as HTMLInputElement | null;
    if (codeInput) codeInput.addEventListener('input', () => { this.cloudCode = codeInput.value.trim(); setCloudCode(this.cloudCode); });
    this.$('cloud-refresh')?.addEventListener('click', async (ev) => {
      const btn = ev.currentTarget as HTMLButtonElement; btn.disabled = true; btn.textContent = '…';
      try { this.cloudMetas = await this.game.listCloudMetas(this.cloudCode); await this.renderSlots(); }
      catch (e: any) { this.toast(e?.message || 'Cloud refresh failed.', 'bad'); btn.disabled = false; btn.textContent = 'Refresh'; }
    });
    this.bindModal('[data-slot-act]', async (el) => {
      const act = el.dataset.slotAct!; const slot = el.dataset.slot!;
      try {
        if (act === 'start') { this.pendingSlot = slot; this.closeModal(); this.openCreator(slot); }
        else if (act === 'del') { this.game.deleteLocalSlot(slot); await this.renderSlots(); this.toast('Slot cleared.'); }
        else if (act === 'save') { await this.game.saveToSlot(slot); await this.renderSlots(); this.toast('Saved to slot ' + slot + '.', 'good'); }
        else if (act === 'push') { await this.game.saveToSlot(slot, this.cloudCode); await this.renderSlots(); this.toast('Saved locally and pushed to cloud.', 'good'); }
        else if (act === 'load') { await this.game.loadFromSlot(slot); }
        else if (act === 'pull') { await this.game.loadFromSlot(slot, this.cloudCode); }
      } catch (e: any) { this.toast(e?.message || 'That did not work.', 'bad'); }
    });
  }

  // ── Pause & settings ─────────────────────────────────────────────────
  openPause(): void {
    const s = this.game.state;
    const alias = s.identity.active ? `${s.identity.firstName} ${s.identity.lastName}`.trim() : 'No new identity yet';
    const body = `<div class="pause-grid">
      <div class="pause-menu">
        <button class="btn primary" data-pause="resume">Resume <span>→</span></button>
        <button class="btn" data-pause="save">Save Game <span>Files</span></button>
        <button class="btn" data-pause="load">Load Game <span>Files</span></button>
        <button class="btn" data-pause="crew">Family &amp; Crew <span>Crew</span></button>
        <button class="btn" data-pause="career">Career &amp; Estate <span>Life</span></button>
        <button class="btn" data-pause="craft">Crafting &amp; Tools <span>B</span></button>
        <button class="btn" data-pause="case">Case Files <span>Manhunt</span></button>
        <button class="btn" data-pause="settings">Settings <span>Options</span></button>
        <button class="btn" data-pause="reload">Restart from Last Save <span>F9</span></button>
        <button class="btn ghost" data-pause="title">Return to Title <span>Auto-saves</span></button>
      </div>
      <div class="pause-summary">
        <div><div class="section-title">Intake Record</div><div style="font-family:var(--font-display);font-size:24px;letter-spacing:.06em;text-transform:uppercase">${esc(s.player.intakeFirst)} ${esc(s.player.intakeLast)}</div></div>
        <div><div class="section-title">Known As</div><div>${esc(alias)}</div></div>
        <div class="kv"><span class="k">Day</span><span class="v">${s.time.day} · ${formatTime(s.time.minutes)}</span></div>
        <div class="kv"><span class="k">Cash / Bank</span><span class="v">${money(s.player.cash)} / ${money(s.player.bank)}</span></div>
        <div class="kv"><span class="k">Properties</span><span class="v">${s.properties.length}</span></div>
        <div class="kv"><span class="k">Businesses</span><span class="v">${s.businesses.length}</span></div>
        <div class="kv"><span class="k">Vehicles</span><span class="v">${s.vehicles.length}</span></div>
        <div class="kv"><span class="k">Net Worth</span><span class="v amber">${money(netWorth(s))}</span></div>
      </div>
    </div>`;
    this.modalShell('Paused', 'Take a breath', body, { wide: true });
    this.bindModal('[data-pause]', (el) => {
      const a = el.dataset.pause;
      if (a === 'resume') this.closeModal();
      else if (a === 'save') this.openSlots('save');
      else if (a === 'load') this.openSlots('load');
      else if (a === 'crew') this.openCrewPanel();
      else if (a === 'career') this.openCareerPanel();
      else if (a === 'craft') this.game.openCraftingPanel();
      else if (a === 'case') this.openCaseFiles();
      else if (a === 'settings') this.openSettings();
      else if (a === 'reload') { this.closeModal(); void this.game.quickReload(); }
      else if (a === 'title') { this.closeModal(); void this.game.returnToTitle(); }
    });
  }

  // ── Expansion panels: case files, crew, career & estate ─────────────
  private openCaseFiles(): void {
    const s = this.game.state; const info = caseSummary(s.expansion.manhunt);
    const ad = adaptiveSummary(s.expansion.adaptive, s.expansion.manhunt, s.time.day);
    const intel = `<div class="card"><h4>What the investigation understands</h4>
      <div class="kv"><span class="k">Metro Police intelligence</span><span class="v">${ad.policeIntel} / 100 · ${esc(ad.policeTier)}</span></div>
      <div class="kv"><span class="k">FBI intelligence</span><span class="v">${ad.fbiIntel} / 100 · ${esc(ad.fbiTier)}</span></div>
      <div class="hint">Intelligence grows only from real exposure: crimes, sightings, witnesses and anything that ties the new name to the old one. A careful life keeps it low.</div></div>`;
    const inv = `<div class="card"><h4>Investigators on the case</h4>${ad.investigators.filter((i) => i.active).map((i) => `<div class="staff-row"><div class="staff-info"><div class="staff-name">${esc(i.name)} <span class="muted" style="font-weight:400">· ${esc(i.role)} · ${i.agency === 'fbi' ? 'FBI' : 'Metro Police'}</span></div><div class="staff-meta">${i.experience} yrs · ${esc(i.personality)} · ${esc(i.shift)} shift · skill ${Math.round(i.skill * 100)} · mistakes ${i.mistakes}${i.lastActionDay ? ` · last active day ${i.lastActionDay}` : ''}</div><div class="hint">${esc(i.lastAction)}</div></div></div>`).join('')}</div>`;
    const mem = `<div class="card"><h4>What they remember</h4>
      <div class="kv"><span class="k">Witness statements</span><span class="v">${ad.witnesses}</span></div>
      <div class="kv"><span class="k">Evidence records</span><span class="v">${ad.evidence}</span></div>
      <div class="kv"><span class="k">Known areas</span><span class="v">${ad.locations}</span></div>
      <div class="kv"><span class="k">Suspected associates</span><span class="v">${ad.associates}</span></div>
      <div class="kv"><span class="k">Behavioural patterns</span><span class="v">${ad.patterns}</span></div>
      <div class="kv"><span class="k">False leads closed</span><span class="v">${ad.disproven}</span></div>
      <div class="kv"><span class="k">Anonymous tips received</span><span class="v">${ad.tips}</span></div>
    </div>`;
    const recent = ad.events.length ? ad.events.map((e) => `<div class="hint">Day ${e.day} · ${esc(e.agency === 'fbi' ? 'FBI' : e.agency === 'police' ? 'Police' : 'Both')} — ${esc(e.text)}</div>`).join('') : '<div class="hint">No investigative activity logged yet.</div>';
    const ag = info.agencies.map((a) => `<div class="card"><h4>${esc(a.name)}${a.open ? '' : ' · no case'}</h4>${a.open ? `<div class="kv"><span class="k">Progress</span><span class="v">${Math.round(a.progress)}%</span></div><div class="kv"><span class="k">Pressure</span><span class="v">${Math.round(a.pressure)}%</span></div>${a.leads.slice(0, 4).map((l) => `<div class="hint">Day ${l.day} · ${esc(l.district)} · ${esc(l.kind)} — ${esc(l.text)}</div>`).join('')}` : '<div class="hint">Nothing on file with this agency.</div>'}</div>`).join('');
    const watch = info.watchList.length ? info.watchList.slice(0, 6).map((w) => `<div class="kv"><span class="k">${esc(w.district)}</span><span class="v">${w.level}% watch</span></div>`).join('') : '<div class="hint">No district is being watched more than any other.</div>';
    const shared = info.shared.length ? info.shared.slice(0, 6).map((t) => `<div class="hint">· ${esc(t)}</div>`).join('') : '<div class="hint">The agencies have not shared anything yet.</div>';
    const cams = s.expansion.cameras;
    const recentFootage = cams.footage.slice(0, 5).map((f) => `<div class="hint">Day ${f.day} · ${esc(f.label)} · ${esc(GRADE_LABEL[f.grade])} (${Math.round(f.quality * 100)}%) · ${f.agency === 'fbi' ? 'FBI' : f.agency === 'police' ? 'Police' : 'No agency'}${f.reviewed ? ' · reviewed by ' + esc(f.reviewedBy) : ' · not yet reviewed'}</div>`).join('');
    const camCard = `<div class="card"><h4>Security camera footage</h4>
      <div class="kv"><span class="k">Reports waiting on the clock</span><span class="v">${cams.pending.length}</span></div>
      <div class="kv"><span class="k">Recordings evaluated</span><span class="v">${cams.footage.length}</span></div>
      <div class="kv"><span class="k">Waiting for an investigator to review</span><span class="v">${cams.footage.filter((f) => !f.reviewed && f.grade !== 'unidentified').length}</span></div>
      ${recentFootage || '<div class="hint">No camera footage has been evaluated yet.</div>'}
      <div class="hint">A city camera keeps each recording for 30 in-game minutes before it reaches investigators. Footage shows a person, never an address.</div></div>`;
    const body = `<div class="stat-grid"><div class="stat"><span class="sl">Status</span><span class="sv sm">${esc(info.statusLabel)}</span></div><div class="stat"><span class="sl">Public wanted</span><span class="sv">${info.publicWanted}%</span></div><div class="stat"><span class="sl">Suspicion</span><span class="sv">${info.suspicion}%</span></div><div class="stat"><span class="sl">Link to new name</span><span class="sv">${info.identityLink}%</span></div></div>
      <div class="card"><h4>Districts under watch</h4>${watch}</div>${ag}<div class="card"><h4>Shared information</h4>${shared}</div>
      ${intel}${inv}${mem}${camCard}
      <div class="card"><h4>Recent investigative activity</h4>${recent}</div>
      <div class="hint">This is what the case files show. No agency knows where you are until a lead puts them close. Anonymous tips count: ${ad.tips}.</div>`;
    this.modalShell('What they know', 'Case Files', body, { wide: true });
  }

  private openCrewPanel(): void {
    const s = this.game.state; const cre = s.expansion.crew;
    if (!cre.founded) {
      const gated = s.player.inPrison ? `<div class="notice">Nobody takes orders from a cell. This opens up on the street.</div>` : '';
      const body = `<div class="story-text"><p>A crew is people who answer when you call. You give it a name, and they find you at the place you name.</p></div>${gated}
        <div class="form-grid"><div class="field"><label for="crew-name">Name of the crew</label><input type="text" id="crew-name" maxlength="28" value="The Quiet Hand" autocomplete="off" /></div></div>
        <div class="btn-row end"><button class="btn primary" data-crew-act="found" ${s.player.inPrison ? 'disabled' : ''}>Found the crew</button></div>`;
      this.modalShell('Family', 'No crew yet', body, { wide: true });
      this.bindModal('[data-crew-act="found"]', () => {
        const inp = this.modalRoot.querySelector<HTMLInputElement>('#crew-name');
        const res = this.game.crewAction('found', inp?.value ?? '');
        this.toast(res.msg, res.ok ? 'good' : 'bad');
        if (res.ok) this.openCrewPanel();
      });
      return;
    }
    const sum = crewSummary(cre); const cands = this.game.crewCandidates(s.time.day);
    const active = sum.members.filter((m) => m.status === 'active');
    const gone = sum.members.filter((m) => m.status !== 'active');
    const membersHtml = active.length ? active.map((m) => `<div class="staff-row"><div class="staff-info"><div class="staff-name">${esc(m.name)} <span class="muted" style="font-weight:400">· ${esc(m.roleName)}</span></div><div class="staff-meta">Loyalty ${m.loyalty} (${esc(m.loyaltyLabel)}) · skill ${Math.round(m.skill * 100)}</div></div><div class="staff-actions"><button class="btn sm" data-crew-role="${esc(m.id)}">Change role</button><button class="btn sm danger" data-crew-dismiss="${esc(m.id)}">Dismiss</button></div></div>`).join('') : '<div class="hint">You have no one yet. Three people are willing to listen below.</div>';
    const goneHtml = gone.length ? `<div class="hint">${gone.map((m) => esc(m.name) + ' — ' + esc(m.status)).join(' · ')}</div>` : '';
    const entActive = sum.enterprises.filter((e) => e.active);
    const entHtml = entActive.length ? entActive.map((e) => `<div class="kv"><span class="k">${esc(e.name)} · ${esc(e.district)}</span><span class="v">about $${e.income}/day · risk ${Math.round(e.risk * 100)}%</span></div>`).join('') : '<div class="hint">No operations running yet.</div>';
    const opts = CREW_ENTERPRISE_TYPES.map((o) => `<div class="staff-row"><div class="staff-info"><div class="staff-name">${esc(o.name)}</div><div class="staff-meta">${esc(o.desc)} · $${o.cost} to start · about $${o.income}/day · risk ${Math.round(o.risk * 100)}%</div></div><div class="staff-actions"><button class="btn sm primary" data-crew-ent="${esc(o.id)}" ${s.player.cash + s.player.bank < o.cost ? 'disabled' : ''}>Start</button></div></div>`).join('');
    const rec = cands.map((c) => `<div class="staff-row"><div class="staff-info"><div class="staff-name">${esc(c.name)}</div><div class="staff-meta">Skill ${Math.round(c.skill * 100)} · ambition ${c.ambition} · wants $${c.cost}</div></div><div class="staff-actions"><button class="btn sm primary" data-crew-rec="${esc(c.id)}" ${s.player.cash + s.player.bank < c.cost ? 'disabled' : ''}>Bring in</button></div></div>`).join('') || '<div class="hint">Nobody new is asking around today.</div>';
    const body = `<div class="stat-grid">
        <div class="stat"><span class="sl">Crew</span><span class="sv sm">${esc(sum.name)}</span></div>
        <div class="stat"><span class="sl">Meeting place</span><span class="sv sm">${esc(sum.hq)}</span></div>
        <div class="stat"><span class="sl">Members</span><span class="sv">${active.length} <span class="muted" style="font-size:13px">/ ${MAX_CREW_MEMBERS}</span></span></div>
        <div class="stat"><span class="sl">Daily takings / upkeep</span><span class="sv sm">${money(sum.income)} / ${money(sum.upkeep)}</span></div>
        <div class="stat"><span class="sl">Influence</span><span class="sv">${sum.influence}%</span></div>
        <div class="stat"><span class="sl">Respect</span><span class="sv">${sum.respect}%</span></div>
        <div class="stat"><span class="sl">Heat</span><span class="sv">${sum.heat}%</span></div>
      </div>
      <div class="card"><h4>Crew</h4>${membersHtml}${goneHtml}</div>
      <div class="card"><h4>People to bring in (${active.length}/${MAX_CREW_MEMBERS})</h4>${rec}</div>
      <div class="card"><h4>Operations (${entActive.length}/${MAX_ENTERPRISES})</h4>${entHtml}<div class="hint" style="margin-top:8px">Start one:</div>${opts}</div>
      <div class="hint">The crew works while you are elsewhere. Takings, losses, arrests, betrayals and walkouts settle each morning.</div>`;
    this.modalShell('Family', sum.name, body, { wide: true });
    const refresh = (res: { ok: boolean; msg: string }) => { this.toast(res.msg, res.ok ? 'good' : 'bad'); this.openCrewPanel(); };
    this.bindModal('[data-crew-role]', (el) => refresh(this.game.crewAction('role', el.dataset.crewRole ?? '')));
    this.bindModal('[data-crew-dismiss]', (el) => refresh(this.game.crewAction('dismiss', el.dataset.crewDismiss ?? '')));
    this.bindModal('[data-crew-rec]', (el) => refresh(this.game.crewAction('recruit', el.dataset.crewRec ?? '')));
    this.bindModal('[data-crew-ent]', (el) => refresh(this.game.crewAction('enterprise', el.dataset.crewEnt ?? '')));
  }

  private openCareerPanel(): void {
    const s = this.game.state; const info = careerInfo(s.expansion.career); const net = netSummary(s.expansion.identityNet);
    const tracks: { id: string; name: string }[] = [{ id: 'law', name: 'Law' }, { id: 'medicine', name: 'Medicine' }, { id: 'trades', name: 'Trades' }, { id: 'hospitality', name: 'Hospitality' }, { id: 'business', name: 'Business' }];
    const study = tracks.map((t) => `<button class="btn sm" data-career-study="${t.id}" ${s.player.inPrison || (info.track !== 'none' && info.track !== t.id) ? 'disabled' : ''}>${esc(t.name)} · $120</button>`).join('');
    const props = s.properties.filter((p) => p.mode === 'owned');
    const propHtml = props.length ? props.map((p) => {
      const lvl = propertyLevel(p); const t = p.tenant; const cost = renovationCost(lvl);
      return `<div class="staff-row"><div class="staff-info"><div class="staff-name">${esc(p.name)} <span class="muted" style="font-weight:400">· level ${lvl}/3</span></div><div class="staff-meta">Value $${marketValue(p, s.seed, s.time.day).toLocaleString('en-US')} · ${t ? `Rented to ${esc(t.name)} at $${t.rent}/week` : `Suggested rent $${suggestedRent(p, s.seed, s.time.day)}/week`}</div></div><div class="staff-actions">${lvl < 3 ? `<button class="btn sm" data-career-prop="renovate" data-prop="${esc(p.id)}" ${s.player.cash + s.player.bank < cost ? 'disabled' : ''}>Renovate $${cost}</button>` : ''}${t ? `<button class="btn sm" data-career-prop="endtenancy" data-prop="${esc(p.id)}">End lease</button>` : `<button class="btn sm" data-career-prop="rentout" data-prop="${esc(p.id)}">Rent out</button>`}<button class="btn sm danger" data-career-prop="sell" data-prop="${esc(p.id)}">Sell</button></div></div>`;
    }).join('') : '<div class="hint">You do not own property yet. Look for sale signs on houses and apartments around the city.</div>';
    const history = net.history.length ? net.history.slice(-5).map((t) => `<div class="hint">· ${esc(t)}</div>`).join('') : '<div class="hint">No papers bought yet. Some people in the city sell names, if you find them.</div>';
    const body = `<div class="stat-grid">
        <div class="stat"><span class="sl">Career</span><span class="sv sm">${esc(info.trackLabel)}</span></div>
        <div class="stat"><span class="sl">Position</span><span class="sv sm">${esc(info.title)}</span></div>
        <div class="stat"><span class="sl">Experience</span><span class="sv sm">${info.xp}${info.nextXp > 0 ? ' / ' + info.nextXp : ''}</span></div>
        <div class="stat"><span class="sl">Law firm licence</span><span class="sv sm">${info.track === 'law' && info.rank >= 3 ? 'Open' : 'Locked'}</span></div>
        <div class="stat"><span class="sl">Names found</span><span class="sv">${net.found} <span class="muted" style="font-size:13px">/ ${net.total}</span></span></div>
        <div class="stat"><span class="sl">Identity risk</span><span class="sv">${Math.round(net.risk * 100)}%${net.complete ? ' · complete' : ''}</span></div>
      </div>
      <div class="card"><h4>Evening classes — $120 and 90 minutes</h4><div class="btn-row">${study}</div><div class="hint" style="margin-top:8px">Work shifts raise your career too. The law track opens a law firm licence at Associate rank.</div></div>
      <div class="card"><h4>Papers</h4>${history}</div>
      <div class="card"><h4>Owned property</h4>${propHtml}<div class="hint" style="margin-top:8px">Rented homes pay into your bank each week while the tenant stays happy. Renovation raises value and rent.</div></div>`;
    this.modalShell('Your life', 'Career & Estate', body, { wide: true });
    this.bindModal('[data-career-study]', (el) => { const res = this.game.careerAction('study', el.dataset.careerStudy ?? ''); this.toast(res.msg, res.ok ? 'good' : 'bad'); this.openCareerPanel(); });
    this.bindModal('[data-career-prop]', (el) => { const res = this.game.careerAction(el.dataset.careerProp ?? '', el.dataset.prop ?? ''); this.toast(res.msg, res.ok ? 'good' : 'bad'); this.openCareerPanel(); });
  }

  /** Local leaderboard for Daily, Weekly and custom-seed challenge runs. */
  openChallengeScores(): void {
    const all = FU.loadChallengeScores();
    const rows = (list: FU.ChallengeScoreEntry[]): string => list.length
      ? list.slice(0, 10).map((e, i) => `<div class="ledger-row"><span><span class="day">#${i + 1}</span>${e.kind === 'daily' ? 'Daily' : e.kind === 'weekly' ? 'Weekly' : 'Custom'} ${esc(e.key)} · seed ${e.seed}</span><span class="amt">${e.score.toLocaleString('en-US')} pts · day ${e.day}${e.escaped ? ' · escaped' : ''}</span></div>`).join('')
      : '<div class="hint">No score yet. Start a Daily or Weekly Challenge, play, then escape or press Submit score in the Journal.</div>';
    const body = `<p class="muted">Challenge runs use one fixed seed. Your best score for each challenge is kept on this device. Score counts the escape, finished routes, days taken, money kept and crimes done.</p>
      <div class="card"><h4>Daily challenges</h4>${rows(all.filter((e) => e.kind === 'daily'))}</div>
      <div class="card"><h4>Weekly challenges</h4>${rows(all.filter((e) => e.kind === 'weekly'))}</div>
      ${all.some((e) => e.kind === 'seed') ? `<div class="card"><h4>Custom seeds</h4>${rows(all.filter((e) => e.kind === 'seed'))}</div>` : ''}`;
    this.modalShell('Challenge scores', 'Local leaderboard', body, { wide: true, desc: 'Best challenge runs kept on this device' });
  }

  /** Build menu on the home computer: nine categories, ten styles each, plus town standing and public face. */
  openHomeDesign(vm: HomeDesignVM): void {
    const s = vm.standing;
    const faces = vm.faces.map((f) => `<button class="choice-btn ${f.active ? 'primary-choice' : ''}" data-face="${f.id}"><span><span class="choice-label">${esc(f.name)}${f.active ? ' — current face' : ''}</span><br><span class="choice-desc">${esc(f.desc)}</span></span></button>`).join('');
    const standCard = `<div class="card"><h4>Town standing — ${esc(s.label)} (${s.score}/100)</h4>
      <div class="hint">Home ${s.homePart}/25 · Job ${s.jobPart}/20 · Style + furniture ${s.stylePart >= 0 ? '+' : ''}${s.stylePart} · Public face ${s.facePart >= 0 ? '+' : ''}${s.facePart}</div>
      <div class="kv"><span class="k">Address</span><span class="v">${esc(s.homeName)} · $${s.homeValue.toLocaleString('en-US')}${s.watched ? ' · open case or warrant on file' : ''}</span></div>
      <div class="kv"><span class="k">Job</span><span class="v">${esc(s.jobLabel)}</span></div>
      <div class="kv"><span class="k">Heat each day</span><span class="v">${esc(s.heatText)}</span></div>
      <div class="hint">A more expensive house and a better job make you more popular in town. Your public face decides if that helps your heat or feeds it:</div>
      <div style="display:flex;flex-direction:column;gap:6px">${faces}</div></div>`;
    const tabs = `<div class="tabs">${vm.cats.map((c) => `<button class="tab ${c.id === vm.cat ? 'active' : ''}" data-design-cat="${c.id}" title="${esc(c.picked)}">${esc(c.name)}${c.upgraded ? ' ✓' : ''}</button>`).join('')}</div>`;
    const rows = vm.styles.map((d) => {
      const sw = d.swatch.length ? d.swatch.map((col) => `<span style="display:inline-block;width:13px;height:13px;border-radius:2px;background:${col};border:1px solid rgba(255,255,255,0.2);margin-right:3px"></span>`).join('') : '<span style="opacity:0.35">—</span>';
      const meta = [d.price === 0 ? 'Free' : `Price $${d.price.toLocaleString('en-US')}`, d.value > 0 ? `home value +$${d.value.toLocaleString('en-US')}` : 'home value +$0', `standing ${d.standing > 0 ? '+' : ''}${d.standing}`, d.extra].filter(Boolean).join(' · ');
      return `<div class="shop-row">
        <div class="shop-glyph" style="white-space:nowrap;width:auto;min-width:56px">${sw}</div>
        <div class="shop-info"><div class="shop-name">${esc(d.name)}${d.current ? ' <span class="amber">· in place</span>' : ''}</div><div class="shop-desc">${esc(d.desc)}</div><div class="shop-meta">${esc(meta)}</div></div>
        <div class="shop-act"><div class="shop-price">${esc(d.priceLabel)}</div><button class="shop-buy" data-design-apply="${d.index}" ${d.disabled ? 'disabled' : ''}>${d.current ? 'In place' : 'Apply'}</button></div>
      </div>`;
    }).join('');
    const body = `${standCard}${tabs}
      <div class="hint"><strong>Home value on the market:</strong> $${vm.valueNow.toLocaleString('en-US')} (house worth $${vm.worth.toLocaleString('en-US')}, of which $${vm.designValue.toLocaleString('en-US')} is styles and $${vm.furnValue.toLocaleString('en-US')} is furniture). A style you apply stays until you pick another in the same category.</div>
      <div class="section-title">${esc(vm.catName)} — ${esc(vm.catBlurb)}</div>
      <div class="shop-list">${rows}</div>
      <div class="hint">Each choice changes the house for real: rooms change colour and fittings inside, outside walls and the roof change from the street, and a garage is built on the yard. Ten options in every category. Everything happens at once, so the change is visible the moment you close this screen.</div>`;
    this.modalShell(vm.kicker, vm.title, body, { xwide: true, desc: `${vm.moneyLabel} · Build menu` });
    this.bindModal('[data-design-cat]', (el) => vm.onCat(el.dataset.designCat as HD.DesignCat));
    this.bindModal('[data-design-apply]', (el) => vm.onApply(Number(el.dataset.designApply)));
    this.bindModal('[data-face]', (el) => vm.onFace(el.dataset.face as HD.PublicFace));
  }

  openSettings(): void {
    const st = this.settings;
    const body = `<div class="form-grid">
      <div class="field"><label for="set-quality">Graphics quality</label>
        <select id="set-quality">
          <option value="low" ${st.quality === 'low' ? 'selected' : ''}>Low — fastest, no shadows</option>
          <option value="medium" ${st.quality === 'medium' ? 'selected' : ''}>Medium — balanced</option>
          <option value="high" ${st.quality === 'high' ? 'selected' : ''}>High — full lighting</option>
        </select></div>
      <div class="field"><label>Memory</label>
        <div class="check-row"><label><input type="checkbox" id="set-lowmem" ${st.lowMemory ? 'checked' : ''} /> Low-memory mode (fewer lights and effects)</label></div></div>
      <div class="field span-2"><label for="set-sens">Look sensitivity <span class="amber" id="set-sens-v">${Number(st.sensitivity).toFixed(1)}</span></label>
        <input type="range" id="set-sens" min="0.3" max="2.5" step="0.1" value="${st.sensitivity}" /></div>
      <div class="field span-2"><label for="set-vol">Sound level <span class="amber" id="set-vol-v">${Math.round(st.volume * 100)}%</span></label>
        <input type="range" id="set-vol" min="0" max="1" step="0.05" value="${st.volume}" /></div>
      <div class="field span-2"><label>Display</label>
        <div class="check-row"><label><input type="checkbox" id="set-fps" ${st.showFps ? 'checked' : ''} /> Show frame rate counter</label></div></div>
      <div class="field touch-only"><label for="set-orient">Play orientation</label>
        <select id="set-orient">
          <option value="portrait">Portrait — hold the device upright</option>
          <option value="landscape">Landscape — hold the device sideways</option>
        </select></div>
      <div class="field"><label for="set-text">Text size</label>
        <select id="set-text">
          <option value="normal" ${(st.textSize ?? 'normal') === 'normal' ? 'selected' : ''}>Normal</option>
          <option value="large" ${st.textSize === 'large' ? 'selected' : ''}>Large</option>
          <option value="xlarge" ${st.textSize === 'xlarge' ? 'selected' : ''}>Extra large</option>
        </select></div>
      <div class="field"><label for="set-cb">Colour-blind palette</label>
        <select id="set-cb">
          <option value="off" ${(st.colorBlind ?? 'off') === 'off' ? 'selected' : ''}>Off</option>
          <option value="protanopia" ${st.colorBlind === 'protanopia' ? 'selected' : ''}>Protanopia (red weak)</option>
          <option value="deuteranopia" ${st.colorBlind === 'deuteranopia' ? 'selected' : ''}>Deuteranopia (green weak)</option>
          <option value="tritanopia" ${st.colorBlind === 'tritanopia' ? 'selected' : ''}>Tritanopia (blue weak)</option>
          <option value="highcontrast" ${st.colorBlind === 'highcontrast' ? 'selected' : ''}>High contrast</option>
        </select></div>
      <div class="field span-2"><label>Combat keys — click a box, then press the key you want</label>
        <div class="keybind-row">
          <label>Attack <input type="text" readonly data-keybind="keyAttack" value="${keyName(st.keyAttack)}" /></label>
          <label>Block <input type="text" readonly data-keybind="keyBlock" value="${keyName(st.keyBlock)}" /></label>
          <label>Dodge <input type="text" readonly data-keybind="keyDodge" value="${keyName(st.keyDodge)}" /></label>
          <label>Takedown <input type="text" readonly data-keybind="keyTakedown" value="${keyName(st.keyTakedown)}" /></label>
          <label>Finish <input type="text" readonly data-keybind="keyFinish" value="${keyName(st.keyFinish)}" /></label>
        </div></div>
    </div>
    <div class="hint">Desktop: WASD to move, mouse to look, Shift to sprint, C to crouch, E to interact, F to enter or leave vehicles, I / J / K / M for panels, Esc for menu. Fight: left click attacks (empty hands: jab → cross → hook → uppercut; Shift + attack for a hook; crouch + attack for a low sweep; hold the guard and attack for a shove), hold right click to guard (a guard raised just before a blow lands opens a counter), Space dodges, T grabs or takes down, X decides what happens to a downed or surrendering person. Touch: left stick to move, drag the right side to look; Strike, Guard, Dodge, Takedown and Finish sit by the action button.</div>
    <div class="btn-row end"><button class="btn" data-close>Cancel</button><button class="btn primary" id="set-save">Apply</button></div>`;
    this.modalShell('Settings', 'Options', body);
    const sens = this.$('set-sens') as HTMLInputElement; const vol = this.$('set-vol') as HTMLInputElement;
    sens.addEventListener('input', () => { this.$('set-sens-v').textContent = Number(sens.value).toFixed(1); });
    vol.addEventListener('input', () => { this.$('set-vol-v').textContent = Math.round(Number(vol.value) * 100) + '%'; });
    // Key binding boxes: click, then press the key to bind.
    const kb: Record<string, string> = { keyAttack: st.keyAttack, keyBlock: st.keyBlock, keyDodge: st.keyDodge, keyTakedown: st.keyTakedown, keyFinish: st.keyFinish };
    this.modalRoot.querySelectorAll<HTMLInputElement>('[data-keybind]').forEach((inp) => {
      inp.addEventListener('keydown', (e) => {
        e.preventDefault(); e.stopPropagation();
        if (e.code === 'Escape' || e.code === 'Tab' || e.code === 'Enter') { inp.blur(); return; }
        kb[inp.dataset.keybind ?? ''] = e.code; inp.value = keyName(e.code);
      });
    });
    this.$('set-save').addEventListener('click', () => {
      const next: GameSettings = {
        quality: (this.$('set-quality') as HTMLSelectElement).value as GameSettings['quality'],
        lowMemory: (this.$('set-lowmem') as HTMLInputElement).checked,
        sensitivity: Number(sens.value), volume: Number(vol.value), showFps: (this.$('set-fps') as HTMLInputElement).checked,
        textSize: (this.$('set-text') as HTMLSelectElement).value as GameSettings['textSize'],
        colorBlind: (this.$('set-cb') as HTMLSelectElement).value as GameSettings['colorBlind'],
        keyAttack: kb.keyAttack, keyBlock: kb.keyBlock, keyDodge: kb.keyDodge, keyTakedown: kb.keyTakedown, keyFinish: kb.keyFinish,
      };
      this.settings = next;
      this.game.applySettings(next);
      const orientSel = document.getElementById('set-orient') as HTMLSelectElement | null;
      const orient = orientSel ? (orientSel.value === 'portrait' ? 'portrait' : 'landscape') : null;
      this.closeModal();
      if (orient && orient !== getOrientPref()) this.chooseOrientation(orient as OrientPref, false);
      this.toast('Settings applied.', 'good');
    });
  }

  // ── Character creator ────────────────────────────────────────────────
  private creatorApp: Appearance = { ...DEFAULT_APPEARANCE };
  private pendingSeed: number | null = null;

  openCreator(slot = 'auto', seed: number | null = null): void {
    this.pendingSlot = slot;
    this.pendingSeed = seed;
    this.creatorApp = { ...DEFAULT_APPEARANCE };
    const app = this.creatorApp;
    const skinSw = SKIN_TONES.map((c, i) => `<button class="swatch ${i === app.skin ? 'sel' : ''}" data-swatch="skin" data-v="${i}" style="background:#${c.toString(16).padStart(6, '0')}" aria-label="Skin tone ${i + 1}"></button>`).join('');
    const hairSw = HAIR_COLORS.map((c, i) => `<button class="swatch ${i === app.hairColor ? 'sel' : ''}" data-swatch="hairColor" data-v="${i}" style="background:#${c.toString(16).padStart(6, '0')}" aria-label="Hair color ${i + 1}"></button>`).join('');
    const hairOpts = ['bald', 'buzz', 'short', 'long', 'bun', 'mohawk'].map((v) => `<option value="${v}" ${app.hairStyle === v ? 'selected' : ''}>${v[0].toUpperCase() + v.slice(1)}</option>`).join('');
    const facialOpts = ['none', 'stubble', 'mustache', 'goatee', 'beard'].map((v) => `<option value="${v}" ${app.facialHair === v ? 'selected' : ''}>${v === 'none' ? 'Clean shaven' : v[0].toUpperCase() + v.slice(1)}</option>`).join('');
    const faceOpts = ['round', 'square', 'long', 'angular'].map((v) => `<option value="${v}" ${app.faceShape === v ? 'selected' : ''}>${v[0].toUpperCase() + v.slice(1)}</option>`).join('');
    const accOpts = ['none', 'chain', 'watch'].map((v) => `<option value="${v}" ${app.accessory === v ? 'selected' : ''}>${v === 'none' ? 'None' : v[0].toUpperCase() + v.slice(1)}</option>`).join('');
    const body = `<div class="creator-grid">
      <div class="creator-preview"><canvas id="creator-canvas"></canvas><div class="cap">Live preview · rotates</div></div>
      <div class="creator-form">
        <div class="creator-section"><h4>Intake file</h4>
          <div class="hint">This is the name on the prison record you are arriving under. It is not a new identity. What you do with it inside is up to you.</div>
          <div class="form-grid">
            <div class="field"><label for="c-first">Intake first name</label><input type="text" id="c-first" maxlength="18" placeholder="—" autocomplete="off" /></div>
            <div class="field"><label for="c-last">Intake last name</label><input type="text" id="c-last" maxlength="22" placeholder="—" autocomplete="off" /></div>
          </div></div>
        <div class="creator-section"><h4>Face &amp; body</h4>
          <div class="form-grid">
            <div class="field"><label for="c-hair">Hair</label><select id="c-hair">${hairOpts}</select></div>
            <div class="field"><label for="c-face">Face shape</label><select id="c-face">${faceOpts}</select></div>
            <div class="field"><label for="c-facial">Facial hair</label><select id="c-facial">${facialOpts}</select></div>
            <div class="field"><label for="c-accessory">Accessory</label><select id="c-accessory">${accOpts}</select></div>
          </div>
          <div class="field"><label>Skin tone</label><div class="swatches">${skinSw}</div></div>
          <div class="field"><label>Hair color</label><div class="swatches">${hairSw}</div></div>
          <div class="field"><label>Build <span class="muted">— lean to heavy</span></label><div class="range-row"><input type="range" id="c-build" min="0" max="1" step="0.05" value="${app.build}" /><span class="rv" id="c-build-v">${Math.round(app.build * 100)}%</span></div></div>
          <div class="field"><label>Height <span class="muted">— shorter to taller</span></label><div class="range-row"><input type="range" id="c-height" min="0.9" max="1.1" step="0.01" value="${app.height}" /><span class="rv" id="c-height-v">${Math.round(app.height * 100)}%</span></div></div>
          <div class="check-row"><label><input type="checkbox" id="c-glasses" ${app.glasses ? 'checked' : ''} /> Glasses</label><label><input type="checkbox" id="c-tattoo" ${app.tattoo ? 'checked' : ''} /> Tattoos</label><label><input type="checkbox" id="c-scar" ${app.scar ? 'checked' : ''} /> Scar</label></div>
        </div>
        <div class="creator-foot"><span class="hint" id="c-hint">Enter the name on your intake file to begin.</span><button class="btn primary" id="c-start" disabled>Enter Blackridge</button></div>
      </div>
    </div>`;
    this.modalShell('Intake · ' + (slot === 'auto' ? 'Auto Save' : 'Slot ' + slot), 'Who is being booked in?', body, { xwide: true, desc: 'Life without parole. It starts the same way for everyone.' });
    const first = this.$('c-first') as HTMLInputElement; const last = this.$('c-last') as HTMLInputElement; const start = this.$('c-start') as HTMLButtonElement;
    const syncStart = () => { start.disabled = !(first.value.trim().length > 0 && last.value.trim().length > 0); };
    first.addEventListener('input', syncStart); last.addEventListener('input', syncStart);
    first.addEventListener('keydown', (e) => { if (e.key === 'Enter') last.focus(); });
    last.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !start.disabled) start.click(); });
    this.modalRoot.querySelectorAll<HTMLButtonElement>('[data-swatch]').forEach((b) => b.addEventListener('click', () => {
      const g = b.dataset.swatch as 'skin' | 'hairColor'; const v = Number(b.dataset.v);
      this.creatorApp[g] = v;
      this.modalRoot.querySelectorAll(`[data-swatch="${g}"]`).forEach((x) => x.classList.remove('sel'));
      b.classList.add('sel'); this.refreshCreatorRig();
    }));
    (this.$('c-hair') as HTMLSelectElement).addEventListener('change', (e) => { this.creatorApp.hairStyle = (e.target as HTMLSelectElement).value as Appearance['hairStyle']; this.refreshCreatorRig(); });
    (this.$('c-face') as HTMLSelectElement).addEventListener('change', (e) => { this.creatorApp.faceShape = (e.target as HTMLSelectElement).value as Appearance['faceShape']; this.refreshCreatorRig(); });
    (this.$('c-facial') as HTMLSelectElement).addEventListener('change', (e) => { this.creatorApp.facialHair = (e.target as HTMLSelectElement).value as Appearance['facialHair']; this.refreshCreatorRig(); });
    (this.$('c-accessory') as HTMLSelectElement).addEventListener('change', (e) => { this.creatorApp.accessory = (e.target as HTMLSelectElement).value as Appearance['accessory']; this.refreshCreatorRig(); });
    const build = this.$('c-build') as HTMLInputElement; const height = this.$('c-height') as HTMLInputElement;
    build.addEventListener('input', () => { this.creatorApp.build = Number(build.value); this.$('c-build-v').textContent = Math.round(Number(build.value) * 100) + '%'; this.refreshCreatorRig(); });
    height.addEventListener('input', () => { this.creatorApp.height = Number(height.value); this.$('c-height-v').textContent = Math.round(Number(height.value) * 100) + '%'; this.refreshCreatorRig(); });
    (this.$('c-glasses') as HTMLInputElement).addEventListener('change', (e) => { this.creatorApp.glasses = (e.target as HTMLInputElement).checked; this.refreshCreatorRig(); });
    (this.$('c-tattoo') as HTMLInputElement).addEventListener('change', (e) => { this.creatorApp.tattoo = (e.target as HTMLInputElement).checked; this.refreshCreatorRig(); });
    (this.$('c-scar') as HTMLInputElement).addEventListener('change', (e) => { this.creatorApp.scar = (e.target as HTMLInputElement).checked; this.refreshCreatorRig(); });
    start.addEventListener('click', () => {
      const f = first.value.trim(); const l = last.value.trim();
      if (!f || !l) return;
      const appCopy = { ...this.creatorApp }; const slotChoice = this.pendingSlot;
      this.closeModal();
      void this.game.startNewGame(appCopy, f, l, slotChoice, this.pendingSeed ?? undefined);
    });
    this.startCreatorPreview();
  }

  private startCreatorPreview(): void {
    const canvas = this.$('creator-canvas') as HTMLCanvasElement;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch { return; }
    this.creatorRenderer = renderer;
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 30);
    camera.position.set(0, 1.35, 4.1); camera.lookAt(0, 1.0, 0);
    scene.add(new THREE.HemisphereLight(0xfff0dd, 0x1c2330, 1.5));
    const key = new THREE.DirectionalLight(0xffe0b8, 2.4); key.position.set(2.4, 3.4, 3); scene.add(key);
    const rim = new THREE.DirectionalLight(0x7fa8ff, 1.2); rim.position.set(-2.6, 2.2, -2.4); scene.add(rim);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(0.75, 28), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = 0.002; scene.add(floor);
    const resize = () => { const w = canvas.clientWidth || 280; const h = canvas.clientHeight || 330; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
    this.creatorResize = resize; resize(); window.addEventListener('resize', resize);
    const rig = createHumanoidProcedural({ ...this.creatorApp }, 'casual', 11);
    this.creatorRig = rig; scene.add(rig.group);
    let last = performance.now(); let spin = 0.5;
    const loop = (now: number) => {
      if (!this.creatorRenderer) return;
      const dt = Math.min(0.05, (now - last) / 1000); last = now; spin += dt * 0.55;
      rig.group.rotation.y = spin;
      rig.update(dt, 0);
      renderer.render(scene, camera);
      this.creatorRAF = requestAnimationFrame(loop);
    };
    this.creatorRAF = requestAnimationFrame(loop);
  }

  private refreshCreatorRig(): void {
    if (!this.creatorRig) return;
    const parent = this.creatorRig.group.parent;
    if (parent) {
      const old = this.creatorRig;
      parent.remove(old.group);
      const n = createHumanoidProcedural({ ...this.creatorApp }, 'casual', 11); n.group.rotation.y = old.group.rotation.y; parent.add(n.group);
      old.dispose();
      this.creatorRig = n;
    }
  }

  private stopCreatorPreview(): void {
    if (this.creatorRAF) cancelAnimationFrame(this.creatorRAF);
    this.creatorRAF = 0;
    if (this.creatorResize) window.removeEventListener('resize', this.creatorResize);
    this.creatorResize = null;
    if (this.creatorRig) { this.creatorRig.group.removeFromParent(); this.creatorRig.dispose(); }
    this.creatorRig = null;
    if (this.creatorRenderer) { try { this.creatorRenderer.dispose(); } catch { /* ignore */ } }
    this.creatorRenderer = null;
  }

  // ── Generic choice / dialogue / consequence ─────────────────────────
  private activeChoices: DialogueChoice[] = [];

  private choicesHtml(choices: DialogueChoice[]): string {
    return `<div class="choice-list">${choices.map((c, i) => `
      <button class="choice-btn ${c.danger ? 'danger' : ''} ${c.primary ? 'primary-choice' : ''}" data-choice="${i}" ${c.disabled ? 'disabled' : ''}>
        <span class="choice-main"><span class="choice-label">${esc(c.label)}</span>${c.desc ? `<span class="choice-desc">${esc(c.desc)}</span>` : ''}</span>
        ${c.disabled ? '' : '<span class="choice-arrow">→</span>'}
      </button>`).join('')}</div>`;
  }

  private bindChoices(): void {
    this.bindModal('[data-choice]', (el) => {
      const i = Number(el.dataset.choice); const c = this.activeChoices[i];
      if (!c || c.disabled) return;
      void c.action();
    });
  }

  openChoiceModal(opts: ChoiceModalOpts): void {
    this.activeChoices = opts.choices;
    const html = `${opts.html ? `<div class="story-text">${opts.html}</div>` : ''}${this.choicesHtml(opts.choices)}${opts.html2 ? `<div class="story-text">${opts.html2}</div>` : ''}`;
    this.modalShell(opts.kicker ?? 'Decision', opts.title, html, {
      wide: opts.wide, dismissible: !opts.lockClose, kickerClass: opts.danger ? 'consequence-kicker' : '',
    });
    this.bindChoices();
  }

  openDialogue(opts: DialogueOpts): void {
    this.activeChoices = opts.choices;
    const initials = opts.npcName.split(/\s+/).map((p) => p[0] ?? '').slice(0, 2).join('').toUpperCase();
    const html = `
      <div class="npc-row"><div class="npc-avatar">${esc(initials)}</div><div><div class="npc-name">${esc(opts.npcName)}</div><div class="npc-role">${esc(opts.npcRole)}</div></div><span class="npc-tag ${opts.tagClass ?? ''}">${esc(opts.tag)}</span></div>
      ${opts.memory ? `<div class="npc-memory">${esc(opts.memory)}</div>` : ''}
      <div class="dialogue-text">${opts.text}</div>
      ${this.choicesHtml(opts.choices)}`;
    this.modalShell('Conversation', opts.npcName, html, { wide: opts.choices.length > 5 });
    // keep the avatar header as the visual title; the modal title stays for screen readers
    this.bindChoices();
  }

  openConsequence(opts: { kicker: string; title: string; html: string; choices?: DialogueChoice[]; wide?: boolean }): void {
    this.openChoiceModal({
      kicker: opts.kicker, title: opts.title, html: opts.html, wide: opts.wide, lockClose: true, danger: true,
      choices: opts.choices ?? [{ label: 'Continue', action: () => this.closeModal(), primary: true }],
    });
  }

  // ── Shop ─────────────────────────────────────────────────────────────
  openShop(vm: ShopVM): void {
    let lastGroup = '';
    const rows = vm.items.map((it) => {
      const head = it.group && it.group !== lastGroup ? `<div class="section-title" style="margin:10px 0 2px">${esc(it.group)}</div>` : '';
      lastGroup = it.group ?? lastGroup;
      return `${head}
      <div class="shop-row">
        <div class="shop-glyph">${esc(it.glyph ?? it.name[0] ?? '?')}</div>
        <div class="shop-info"><div class="shop-name">${esc(it.name)}${it.badge ? ` <span class="amber">· ${esc(it.badge)}</span>` : ''}</div><div class="shop-desc">${esc(it.desc)}</div>${it.meta ? `<div class="shop-meta">${esc(it.meta)}</div>` : ''}</div>
        <div class="shop-act"><div class="shop-price">${esc(it.priceLabel ?? money(it.price))}</div><button class="shop-buy" data-buy="${esc(it.id)}" ${it.disabled ? 'disabled' : ''}>${esc(it.buyLabel ?? 'Buy')}</button></div>
      </div>`;
    }).join('');
    const search = vm.search
      ? `<div class="shop-search"><input type="search" data-shop-search placeholder="${esc(vm.search.placeholder ?? 'Search goods')}" aria-label="${esc(vm.search.placeholder ?? 'Search goods')}" autocomplete="off" autocapitalize="off" spellcheck="false"><div class="shop-search-note" data-shop-note>${esc(vm.search.note ?? '')}</div></div>`
      : '';
    const body = `<div class="shop-head"><div class="section-title">${vm.moneyLabel ? 'Your funds' : ''}</div><div class="shop-money">${vm.moneyLabel ?? ''}</div></div>${search}
      <div class="shop-list">${rows || '<div class="empty-state">Nothing is offered here right now.</div>'}</div>
      ${vm.footnote ? `<div class="hint">${esc(vm.footnote)}</div>` : ''}`;
    this.modalShell(vm.kicker, vm.title, body, { wide: true, desc: vm.desc });
    this.bindModal('[data-buy]', (el) => { vm.onBuy(el.dataset.buy!); });
    if (vm.search) this.bindShopSearch(vm.search);
  }

  /** Search bar for a shop: filters the rows by text and passes exact words to the code hook. */
  private bindShopSearch(search: NonNullable<ShopVM['search']>): void {
    const input = this.modalRoot.querySelector<HTMLInputElement>('[data-shop-search]');
    const list = this.modalRoot.querySelector<HTMLElement>('.shop-list');
    if (!input || !list) return;
    const rows = Array.from(list.querySelectorAll<HTMLElement>('.shop-row'));
    const heads = Array.from(list.querySelectorAll<HTMLElement>('.section-title'));
    const empty = document.createElement('div'); empty.className = 'empty-state'; empty.style.display = 'none';
    list.appendChild(empty);
    const apply = (q: string): void => {
      const needle = q.trim().toLowerCase();
      for (const r of rows) r.style.display = !needle || (r.textContent ?? '').toLowerCase().includes(needle) ? '' : 'none';
      for (const h of heads) {
        let show = false; let el = h.nextElementSibling;
        while (el && !el.classList.contains('section-title')) {
          if (el.classList.contains('shop-row') && (el as HTMLElement).style.display !== 'none') { show = true; break; }
          el = el.nextElementSibling;
        }
        h.style.display = show ? '' : 'none';
      }
      const any = rows.some((r) => r.style.display !== 'none');
      empty.textContent = `No goods match "${q.trim()}".`;
      empty.style.display = needle && !any ? '' : 'none';
    };
    input.addEventListener('input', () => {
      const raw = input.value;
      if (search.onCode) {
        const res = search.onCode(raw);
        if (res !== null) { input.value = ''; apply(''); return; }
      }
      apply(raw);
    });
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') { input.value = ''; apply(''); }
    });
  }

  // ── Search & storage panel ───────────────────────────────────────────
  openLoot(vm: LootVM): void {
    const row = (r: LootRowVM, side: 'src' | 'bag'): string => `
      <div class="loot-row${r.sel ? ' sel' : ''}" draggable="${vm.touch ? 'false' : 'true'}" data-uid="${esc(r.uid)}" data-side="${side}" title="${esc(r.desc)}">
        <div class="loot-glyph">${esc(r.glyph)}</div>
        <div class="loot-info"><div class="loot-name">${esc(r.name)}${r.qty > 1 ? `<span class="qty">×${r.qty}</span>` : ''}</div><div class="loot-meta">${esc(r.meta)}</div></div>
        <div class="loot-cat">${esc(r.category)}</div>
      </div>`;
    const body = `
      <div class="loot-head">
        <div class="loot-stat"><span class="sl">Cash</span><span class="sv">${esc(vm.moneyLabel)}</span></div>
        <div class="loot-stat"><span class="sl">Carrying</span><span class="sv">${esc(vm.weightLabel)}</span></div>
      </div>
      <div class="loot-weight"><div class="loot-weight-bar" style="width:${Math.max(2, Math.min(100, Math.round(vm.weightPct * 100)))}%"></div></div>
      <div class="loot-grid">
        <div class="loot-panel" data-drop="src">
          <div class="loot-panel-title">${esc(vm.srcLabel)}</div>
          <div class="loot-list">${vm.src.map((r) => row(r, 'src')).join('') || `<div class="empty-state">${esc(vm.srcEmpty)}</div>`}</div>
        </div>
        <div class="loot-panel" data-drop="bag">
          <div class="loot-panel-title">${esc(vm.bagLabel)}</div>
          <div class="loot-list">${vm.bag.map((r) => row(r, 'bag')).join('') || `<div class="empty-state">${esc(vm.bagEmpty)}</div>`}</div>
        </div>
      </div>
      <div class="loot-inspect">${vm.inspectHtml}</div>
      <div class="loot-actions">
        <button class="btn sm primary" data-loot="take" ${vm.src.some((r) => r.sel) ? '' : 'disabled'}>Collect</button>
        <button class="btn sm" data-loot="takeall" ${vm.src.length ? '' : 'disabled'}>Collect all</button>
        ${vm.allowStore ? `<button class="btn sm" data-loot="store" ${vm.bag.some((r) => r.sel) ? '' : 'disabled'}>Store</button>` : ''}
        ${vm.bag.some((r) => r.sel && r.equip) ? '<button class="btn sm" data-loot="equip">Equip</button>' : ''}
        ${vm.bag.some((r) => r.sel && r.use) ? '<button class="btn sm" data-loot="use">Use</button>' : ''}
        <button class="btn sm" data-loot="inspect" ${vm.src.some((r) => r.sel) || vm.bag.some((r) => r.sel) ? '' : 'disabled'}>Inspect</button>
        <button class="btn sm" data-loot="close">Close</button>
      </div>
      <div class="hint">${esc(vm.hint)}</div>`;
    this.modalShell(vm.kicker, vm.title, body, { xwide: true, desc: vm.desc });
    this.modalRoot.querySelectorAll<HTMLElement>('.loot-row').forEach((el) => {
      const uid = el.dataset.uid ?? ''; const side = el.dataset.side === 'bag' ? 'bag' as const : 'src' as const;
      el.addEventListener('click', () => vm.onSelect(uid, side));
      el.addEventListener('dblclick', () => { if (side === 'src') vm.onTake(uid); else if (vm.allowStore) vm.onStore(uid); });
      el.addEventListener('dragstart', (e) => {
        e.dataTransfer?.setData('text/plain', side + '|' + uid);
        if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
        el.classList.add('dragging');
      });
      el.addEventListener('dragend', () => el.classList.remove('dragging'));
    });
    this.modalRoot.querySelectorAll<HTMLElement>('.loot-panel').forEach((panel) => {
      const target = panel.dataset.drop === 'bag' ? 'bag' : 'src';
      panel.addEventListener('dragover', (e) => { e.preventDefault(); panel.classList.add('over'); });
      panel.addEventListener('dragleave', () => panel.classList.remove('over'));
      panel.addEventListener('drop', (e) => {
        e.preventDefault(); panel.classList.remove('over');
        const raw = e.dataTransfer?.getData('text/plain') ?? ''; const cut = raw.indexOf('|'); if (cut < 0) return;
        const from = raw.slice(0, cut); const uid = raw.slice(cut + 1); if (!uid) return;
        if (from === 'src' && target === 'bag') vm.onTake(uid);
        else if (from === 'bag' && target === 'src' && vm.allowStore) vm.onStore(uid);
      });
    });
    this.bindModal('[data-loot]', (el) => {
      const a = el.dataset.loot;
      if (a === 'take') { const s = vm.src.find((r) => r.sel); if (s) vm.onTake(s.uid); }
      else if (a === 'takeall') vm.onTakeAll();
      else if (a === 'store') { const s = vm.bag.find((r) => r.sel); if (s) vm.onStore(s.uid); }
      else if (a === 'inspect') { const s = vm.src.find((r) => r.sel) ?? vm.bag.find((r) => r.sel); if (s) vm.onInspect(s.uid); }
      else if (a === 'equip') { const s = vm.bag.find((r) => r.sel && r.equip); if (s && vm.onEquip) vm.onEquip(s.uid); }
      else if (a === 'use') { const s = vm.bag.find((r) => r.sel && r.use); if (s && vm.onUse) vm.onUse(s.uid); }
      else if (a === 'close') vm.onClose();
    });
  }

  // ── Inventory ────────────────────────────────────────────────────────
  openInventory(): void {
    const s = this.game.state;
    const inv = s.player.inventory;
    const usable = (id: string, kind: string) => kind === 'food' || id === 'bandage' || id === 'painkillers' || CM.isUsable(id);
    const weaponRows = (() => {
      const rows: string[] = [];
      const p = s.player;
      for (const w of p.weapons) {
        const d = WP.WEAPON_DEFS[w.id]; if (!d) continue;
        const eq = p.equippedWeapon === w.id;
        const worn = w.durability <= 0;
        rows.push(`<div class="staff-row"><div class="staff-info"><div class="staff-name">${esc(d.name)} <span class="muted" style="font-weight:400">· ${esc(WP.weaponCategoryLabel(d.category))}${d.lethal ? ' · lethal' : ''}${eq ? ' · equipped' : ''}${worn ? ' · worn out' : ''}</span></div><div class="staff-meta">${esc(d.desc)} · durability ${w.durability}/${d.maxDurability}${d.ammoUse ? ` · ${d.ammoUse} round${d.ammoUse > 1 ? 's' : ''} per shot` : ''}</div></div><div class="staff-actions"><button class="btn sm ${eq ? '' : 'primary'}" data-equip="${eq ? '' : esc(w.id)}" ${worn && !eq ? 'disabled' : ''}>${eq ? 'Lower' : 'Equip'}</button></div></div>`);
      }
      if (p.armor) {
        const d = WP.WEAPON_DEFS[p.armor.id];
        if (d) rows.push(`<div class="staff-row"><div class="staff-info"><div class="staff-name">${esc(d.name)} <span class="muted" style="font-weight:400">· worn</span></div><div class="staff-meta">${esc(d.desc)} · takes ${Math.round((d.armor ?? 0) * 100)}% off a blow · ${p.armor.durability}/${d.maxDurability}</div></div></div>`);
      }
      return rows.join('');
    })();
    const cards = inv.map((it) => `
      <div class="inv-card">
        <div class="inv-icon">${esc(it.name[0] ?? '?')}</div>
        <div class="inv-main">
          <div class="inv-name">${esc(it.name)}${it.qty > 1 ? `<span class="qty">×${it.qty}</span>` : ''}</div>
          <div class="inv-desc">${esc(it.desc)}</div>
          <div class="inline-row" style="justify-content:space-between"><span class="inv-kind">${esc(it.kind)} · $${it.value}</span><span class="inline-row" style="gap:6px">${usable(it.id, it.kind) ? `<button class="btn sm" data-use="${esc(it.id)}">Use</button>` : ''}<button class="btn sm" data-drop="${esc(it.id)}">Drop</button></span></div>
        </div>
      </div>`).join('');
    const body = `
      <div class="stat-grid">
        <div class="stat"><span class="sl">Outfit</span><span class="sv sm">${esc(OUTFIT_LABELS[s.player.outfit])}</span></div>
                    <div class="stat"><span class="sl">Cash on hand</span><span class="sv">${money(s.player.cash)}</span></div>
        <div class="stat"><span class="sl">Rounds</span><span class="sv">${s.player.ammo}</span></div>
        <div class="stat"><span class="sl">Weight</span><span class="sv sm">${bagWeight(inv, s.player.weapons, s.player.armor, s.player.ammo).toFixed(1)} / ${carryCapacity(s.player.needs.fitness).toFixed(1)} kg</span></div>
      </div>
      <div class="section-title">Weapons and protection</div>
      ${weaponRows || '<div class="empty-state">Nothing in your hands. Strike with bare fists, or find something better.</div>'}
      <div class="hint">Equipped: <strong>${esc(WP.weaponDef(s.player.equippedWeapon).name)}</strong>. Attack with left click or <strong>${esc(keyName(this.settings.keyAttack))}</strong>, hold right click or <strong>${esc(keyName(this.settings.keyBlock))}</strong> to guard, dodge with <strong>${esc(keyName(this.settings.keyDodge))}</strong>, grab with <strong>${esc(keyName(this.settings.keyTakedown))}</strong>, finish with <strong>${esc(keyName(this.settings.keyFinish))}</strong>. Empty hands fight with a combo. Blunt weapons knock people out. Blades and firearms can kill. Weapons wear down with every hit. Guards search prisoners and take contraband weapons.</div>
      <div class="section-title">Bag</div>
      ${inv.length ? `<div class="inv-grid">${cards}</div>` : '<div class="empty-state">Your pockets are empty. Items you pick up, buy, or are given will sit here.</div>'}
      <div class="hint">Everything you carry can be seen if someone searches you. What you keep in your cell, your home, or your business is another matter.</div>`;
    this.modalShell('Inventory', 'What you carry', body, { wide: true });
    this.bindModal('[data-equip]', (el) => {
      const res = this.game.equipWeapon(el.dataset.equip ?? '');
      this.toast(res, 'info');
      this.openInventory();
    });
    this.bindModal('[data-use]', (el) => {
      const res = this.game.useItem(el.dataset.use!);
      if (res) this.toast(res, 'good');
      this.openInventory();
    });
    this.bindModal('[data-drop]', (el) => {
      const res = this.game.dropBagItem(el.dataset.drop ?? '');
      if (res) this.toast(res, 'info');
      this.openInventory();
    });
  }

  // ── Identity ─────────────────────────────────────────────────────────
  openIdentity(): void {
    const s = this.game.state; const id = s.identity;
    const claims = id.claimsHistory.slice(0, 5);
    const body = `
      <div class="story-text"><p>${id.active ? 'People only know what you have told them. A story can change, but every change leaves a seam.' : 'No one outside knows your name yet. You can decide who to be. Nothing is filed or checked automatically — a story only becomes real when you tell it to someone.'}</p></div>
      <div class="form-grid">
        <div class="field"><label for="id-first">First name</label><input type="text" id="id-first" maxlength="18" value="${esc(id.firstName)}" autocomplete="off" placeholder="—" /></div>
        <div class="field"><label for="id-last">Last name</label><input type="text" id="id-last" maxlength="22" value="${esc(id.lastName)}" autocomplete="off" placeholder="—" /></div>
        <div class="field"><label for="id-dob">Date of birth</label><input type="date" id="id-dob" value="${esc(id.dob)}" /></div>
        <div class="field"><label for="id-home">Hometown</label><input type="text" id="id-home" maxlength="40" value="${esc(id.hometown)}" placeholder="—" /></div>
        <div class="field span-2"><label for="id-job">Occupation you claim</label><input type="text" id="id-job" maxlength="40" value="${esc(id.occupation)}" placeholder="—" /></div>
        <div class="field span-2"><label for="id-backstory">Personal history</label><textarea id="id-backstory" maxlength="420" placeholder="Where you say you come from. What you say you did before.">${esc(id.backstory)}</textarea></div>
      </div>
      <div class="stat-grid">
        <div class="stat"><span class="sl">Story consistency</span><span class="sv">${Math.round(id.consistency)}%</span></div>
        <div class="stat"><span class="sl">Reputation</span><span class="sv">${Math.round(id.reputation)}</span></div>
        <div class="stat"><span class="sl">Notoriety</span><span class="sv">${Math.round(id.notoriety)}</span></div>
        <div class="stat"><span class="sl">Underworld regard</span><span class="sv">${Math.round(id.underworld)}</span></div>
      </div>
      ${claims.length ? `<div><div class="section-title">Things you changed your mind about</div>${claims.map((c) => `<div class="kv"><span class="k">${esc(c.field)} · day ${c.day}</span><span class="v">“${esc(c.oldValue)}” → “${esc(c.newValue)}”</span></div>`).join('')}</div>` : ''}
      ${(() => {
        const bag = FU.fakeIds(s);
        const rows = bag.length ? bag.map((b, i) => {
          const cur = s.identity.active && s.identity.firstName === b.fields.firstName && s.identity.lastName === b.fields.lastName;
          return `<div class="staff-row"><div class="staff-info"><div class="staff-name">${esc(b.name)} <span class="muted" style="font-weight:400">· from ${esc(b.maker)} · day ${b.day}${cur ? ' · in use' : ''}</span></div><div class="staff-meta">risk ${Math.round(b.risk * 100)}% · consistency ${b.consistency}% · ${esc(b.fields.occupation || 'no stated occupation')}</div></div><div class="staff-actions">${cur ? '' : `<button class="btn sm primary" data-id-use="${i}">Use these</button>`}<button class="btn sm danger" data-id-burn="${i}">Burn</button></div></div>`;
        }).join('') : '<div class="hint">You hold no papers bought from a maker. Anything you type below is only a story you tell.</div>';
        const makers = FU.makerTable(s.expansion.identityNet).map((m) => `<div class="kv"><span class="k">${esc(m.name)} · ${esc(m.role)}${m.found ? '' : ' · not found yet'}</span><span class="v">${m.found ? `${esc(m.pkgName)} · $${m.price.toLocaleString('en-US')} · risk ${Math.round(m.risk * 100)}% · consistency ${m.consistency}%` : '???'}</span></div>`).join('');
        return `<div class="card"><h4>Papers you hold</h4>${rows}</div><div class="card"><h4>Paper sellers in the city</h4>${makers}<div class="hint">Cheaper papers come apart more easily in a police check. Each seller stays in one spot per save.</div></div>`;
      })()}
      <div class="hint">A stranger believes what you tell them. Someone who knows you will notice when the story does not match. A police officer will compare it with records and with what witnesses say.</div>
      <div class="btn-row end"><button class="btn primary" id="id-save">${id.active ? 'Update your story' : 'Adopt this identity'}</button></div>`;
    this.modalShell('Identity', 'Who are you now?', body, { wide: true });
    this.$('id-save').addEventListener('click', () => {
      const first = (this.$('id-first') as HTMLInputElement).value.trim(); const last = (this.$('id-last') as HTMLInputElement).value.trim();
      if (!first || !last) { this.toast('A name needs at least a first and a last part.', 'bad'); return; }
      this.game.updateIdentity({
        firstName: first, lastName: last, dob: (this.$('id-dob') as HTMLInputElement).value,
        hometown: (this.$('id-home') as HTMLInputElement).value.trim(), occupation: (this.$('id-job') as HTMLInputElement).value.trim(),
        backstory: (this.$('id-backstory') as HTMLTextAreaElement).value.trim(),
      });
      this.closeModal();
      this.toast(id.active ? 'Your story is updated. Anyone who knew the old version may notice.' : 'You have a name to give people now.', 'good');
    });
    this.bindModal('[data-id-use]', (el) => { this.toast(this.game.switchIdentity(Number(el.dataset.idUse)), 'info'); this.openIdentity(); });
    this.bindModal('[data-id-burn]', (el) => { this.toast(this.game.burnIdentity(Number(el.dataset.idBurn)), 'crime'); this.openIdentity(); });
  }

  // ── Finances, assets, records, journal ───────────────────────────────
  openFinances(tab: 'bank' | 'assets' | 'record' | 'journal' = 'bank'): void {
    this.financeTab = tab;
    const s = this.game.state;
    const tabs = [['bank', 'Bank'], ['assets', 'Work & Assets'], ['record', 'Records'], ['journal', 'Journal']] as const;
    const tabHtml = `<div class="tabs">${tabs.map(([k, label]) => `<button class="tab ${tab === k ? 'active' : ''}" data-ftab="${k}">${label}</button>`).join('')}</div>`;
    let body = '';
    const fmt = (n: number) => n < 0 ? `<span class="bad">${money2(n)}</span>` : money2(n);
    if (tab === 'bank') {
      body = `
        <div class="stat-grid">
          <div class="stat"><span class="sl">Cash on hand</span><span class="sv">${money2(s.player.cash)}</span></div>
          <div class="stat"><span class="sl">Bank balance</span><span class="sv">${money2(s.player.bank)}</span></div>
          <div class="stat"><span class="sl">Debt owed</span><span class="sv">${s.player.debt > 0 ? fmt(-s.player.debt) : '$0.00'}</span></div>
          <div class="stat"><span class="sl">Credit score</span><span class="sv">${Math.round(s.player.credit)}</span></div>
          <div class="stat"><span class="sl">Credit limit</span><span class="sv">${money(creditLimit(s))}</span></div>
          <div class="stat"><span class="sl">Net worth</span><span class="sv">${money(netWorth(s))}</span></div>
        </div>
        <div class="card"><h4>Move money</h4>
          <div class="field"><label for="fin-amount">Amount</label><input type="number" id="fin-amount" min="1" step="1" value="100" /></div>
          <div class="quick-amounts"><button class="btn sm ghost" data-quick="50">$50</button><button class="btn sm ghost" data-quick="100">$100</button><button class="btn sm ghost" data-quick="500">$500</button><button class="btn sm ghost" data-quick="1000">$1,000</button></div>
          <div class="btn-row" style="margin-top:12px"><button class="btn sm primary" data-bank="deposit">Deposit cash</button><button class="btn sm" data-bank="withdraw">Withdraw</button><button class="btn sm" data-bank="loan">Take loan</button><button class="btn sm" data-bank="repay">Repay debt</button></div>
        </div>
        <div class="hint">Loans are limited by your credit score and existing debt. Debt is repaid from the bank account first, then from cash. Your credit changes as you borrow and repay.</div>`;
    } else if (tab === 'assets') {
      const jobs = Object.values(s.jobs);
      const jobHtml = jobs.length ? jobs.map((j) => {
        const b = BUILDING_BY_ID[j.placeId];
        return `<div class="kv"><span class="k">${esc(j.title)} · ${esc(b?.name ?? j.placeId)}</span><span class="v">${money(j.wage)}/hr · ${j.shiftHours}h shift · since day ${j.startedDay}</span></div>`;
      }).join('') : '<div class="hint">You are not on anyone\'s payroll. Some places hire people who walk in and ask.</div>';
      const propHtml = s.properties.length ? s.properties.map((p) => {
        const b = BUILDING_BY_ID[p.buildingId];
        return `<div class="staff-row"><div class="staff-info"><div class="staff-name">${esc(p.name)}</div><div class="staff-meta">${esc(b?.name ?? p.buildingId)} · ${p.mode === 'owned' ? 'Owned' : p.mode === 'lease' ? 'Business lease' : 'Rented'} · ${p.mode === 'owned' ? 'no weekly cost' : money(p.weeklyCost) + ' / week'}${p.furniture.length ? ' · ' + p.furniture.length + ' furniture pieces' : ''}${FU.safehouseTier(p) ? ' · safehouse tier ' + FU.safehouseTier(p) + '/3' : ''}</div></div>${p.mode === 'owned' ? '' : `<div class="staff-actions"><button class="btn sm danger" data-abandon="${esc(p.id)}">Give up</button></div>`}</div>`;
      }).join('') : '<div class="hint">You have no home yet. Landlords and sellers are out there in the city.</div>';
      const bizHtml = s.businesses.length ? s.businesses.map((b) => {
        const t = bizType(b); const proj = projectBusiness(s, b);
        return `<div class="staff-row"><div class="staff-info"><div class="staff-name">${esc(b.name)} <span class="muted" style="font-weight:400">· ${esc(t.name)}</span></div><div class="staff-meta">${esc(BUILDING_BY_ID[b.buildingId]?.name ?? b.buildingId)} · capital ${money(b.capital)} · stock ${Math.floor(b.inventory)}/${b.maxInventory} · projected net ${fmt(proj.net)}/day · ${b.employees.length} staff</div></div></div>`;
      }).join('') : '<div class="hint">You do not own a business. Commercial premises with a terminal can be registered from their management computer.</div>';
      const vehHtml = s.vehicles.length ? s.vehicles.map((v) => `<div class="kv"><span class="k">${esc(v.name)}</span><span class="v">fuel ${Math.round(v.fuel)}% · damage ${Math.round(v.damage)}% · insurance ${v.insuranceUntilDay > s.time.day ? 'until day ' + v.insuranceUntilDay : 'none'}</span></div>`).join('') : '<div class="hint">No vehicles registered to you.</div>';
      body = `
        <div class="card"><h4>Jobs</h4>${jobHtml}</div>
        <div class="card"><h4>Property</h4>${propHtml}</div>
        <div class="card"><h4>Businesses</h4>${bizHtml}</div>
        <div class="card"><h4>Vehicles</h4>${vehHtml}</div>`;
    } else if (tab === 'record') {
      const open = s.records.crimes.filter((c) => c.status === 'open');
      const id = s.identity;
      body = `
        <div class="stat-grid">
          <div class="stat"><span class="sl">Police heat</span><span class="sv">${Math.round(s.records.heat)}</span></div>
          <div class="stat"><span class="sl">Active investigation</span><span class="sv">${Math.round(s.records.investigation)}</span></div>
          <div class="stat"><span class="sl">Arrests / convictions</span><span class="sv">${s.records.arrests} / ${s.records.convictions}</span></div>
          <div class="stat"><span class="sl">Open cases</span><span class="sv">${open.length}</span></div>
        </div>
        <div><div class="section-title">Heat</div><div class="bar-line"><i style="width:${Math.max(0, Math.min(100, s.records.heat))}%;background:${s.records.heat > 55 ? '#da5a4d' : '#efb14a'}"></i></div></div>
        ${s.records.wanted ? '<div class="notice red">There is a warrant out for you. Officers who match you to it will act on it.</div>' : ''}
        <div class="card"><h4>Official record of ${esc(playerFullName(s))}</h4>
          <div class="kv"><span class="k">Known identity</span><span class="v">${id.active ? esc(id.firstName + ' ' + id.lastName) : '<span class="muted">None claimed</span>'}</span></div>
          <div class="kv"><span class="k">Intake record</span><span class="v">${esc(s.player.intakeFirst + ' ' + s.player.intakeLast)}</span></div>
          <div class="kv"><span class="k">Escaped</span><span class="v">${s.player.escaped ? 'Day ' + s.player.escapedDay : 'No'}</span></div>
          <div class="kv"><span class="k">Story consistency</span><span class="v">${Math.round(id.consistency)}%</span></div>
        </div>
        <div class="card"><h4>Cases</h4>${s.records.crimes.length ? s.records.crimes.slice(0, 12).map((c) => `
          <div class="ledger-row"><span><span class="day">DAY ${c.day}</span>${esc(c.label)} <span class="muted">· ${esc(c.district)}</span></span><span class="amt ${c.status === 'open' ? 'bad' : c.status === 'convicted' ? 'amber' : 'good'}">${c.status.toUpperCase()} · evidence ${Math.round(c.evidence * 100)}% · ${c.witnesses} witness${c.witnesses === 1 ? '' : 'es'}</span></div>`).join('') : '<div class="hint">Nothing on file.</div>'}</div>`;
    } else {
      const threads = FU.journalThreads(s);
      const recs = FU.loadEscapeRecords();
      const threadHtml = `<div class="card"><h4>Open threads</h4>${threads.map((t) => `<div class="kv"><span class="k">${t.done ? '✓' : '•'} ${esc(t.title)}</span><span class="v">${esc(t.text)}</span></div>`).join('')}</div>`;
      const recHtml = `<div class="card"><h4>Escape records (this device)</h4>${recs.length ? recs.slice(0, 8).map((r, i) => `<div class="ledger-row"><span><span class="day">#${i + 1}</span>${esc(r.label)} · day ${r.day}</span><span class="amt">${Math.floor(r.playSeconds / 60)}m ${r.playSeconds % 60}s${r.mastery.length ? ' · ' + esc(r.mastery.join(', ')) : ''}</span></div>`).join('') : '<div class="hint">No escape time recorded yet. Times and mastery goals for each route show here after an escape.</div>'}</div>`;
      const chSeed = Number(s.flags.challengeSeed || 0);
      const chInfo = chSeed ? FU.challengeRunInfo(chSeed) : null;
      const chBest = chInfo ? FU.loadChallengeScores().find((e) => e.kind === chInfo.kind && e.key === chInfo.key && e.seed === chSeed) : undefined;
      const chLabel = chInfo ? (chInfo.kind === 'daily' ? 'Daily' : chInfo.kind === 'weekly' ? 'Weekly' : 'Custom seed') : '';
      const challengeHtml = chSeed ? `<div class="card"><h4>Challenge run</h4><div class="kv"><span class="k">${chLabel} · fixed seed ${chSeed}${chInfo ? ` · ${esc(chInfo.key)}` : ''}</span><span class="v">Score ${FU.challengeScore(s).toLocaleString('en-US')} · day ${s.time.day}${s.player.escaped ? ' · escaped' : ''}</span></div>${chBest ? `<div class="kv"><span class="k">Your best on record</span><span class="v">${chBest.score.toLocaleString('en-US')} pts · day ${chBest.day}${chBest.escaped ? ' · escaped' : ''}</span></div>` : ''}<div class="btn-row" style="margin-top:8px"><button class="btn sm" data-challenge-submit="1">Submit score</button><button class="btn sm ghost" data-challenge-board="1">Leaderboard</button></div><div class="hint">Daily and Weekly Challenge runs use one fixed seed for that day or week. Score rewards a fast escape, finished routes, money kept and crimes done. The escape records a score on its own; the button records it early.</div></div>` : '';
      body = `${threadHtml}${challengeHtml}${recHtml}<div class="ledger">${s.log.length ? s.log.slice(0, 80).map((l) => `
        <div class="ledger-row"><span><span class="day">D${l.day} ${formatTime(l.minutes)}</span>${esc(l.text)}</span></div>`).join('') : '<div class="empty-state">Nothing has happened yet. It will.</div>'}</div>`;
    }
    this.modalShell('Ledger', tab === 'bank' ? 'Money' : tab === 'assets' ? 'Work & assets' : tab === 'record' ? 'Your record' : 'Journal', tabHtml + body, { wide: true });
    this.bindModal('[data-ftab]', (el) => { if (el.dataset.ftab !== this.financeTab) this.openFinances(el.dataset.ftab as any); });
    this.bindModal('[data-quick]', (el) => { const inp = this.$('fin-amount') as HTMLInputElement | null; if (inp) inp.value = el.dataset.quick!; });
    this.bindModal('[data-bank]', async (el) => {
      const amount = Math.floor(Number((this.$('fin-amount') as HTMLInputElement).value));
      if (!Number.isFinite(amount) || amount <= 0) { this.toast('Enter an amount above zero.', 'bad'); return; }
      try { const res = await this.game.bankAction(el.dataset.bank as any, amount); this.toast(res.msg, res.ok ? 'money' : 'bad'); this.openFinances('bank'); }
      catch (e: any) { this.toast(e?.message || 'The bank refused that.', 'bad'); }
    });
    this.bindModal('[data-abandon]', (el) => {
      const pid = el.dataset.abandon!;
      this.openChoiceModal({
        kicker: 'Property', title: 'Give it up?', wide: false,
        html: '<p>You will lose access to this property and anything you left inside. No money changes hands.</p>',
        choices: [
          { label: 'Walk away', danger: true, action: () => { const msg = this.game.abandonProperty(pid); this.toast(msg, 'info'); this.openFinances('assets'); } },
          { label: 'Keep it', action: () => this.openFinances('assets') },
        ],
      });
    });
    this.bindModal('[data-challenge-submit]', () => { const res = this.game.submitChallenge(); this.toast(res.msg, res.ok ? 'good' : 'bad'); this.openFinances('journal'); });
    this.bindModal('[data-challenge-board]', () => { this.openChallengeScores(); });
  }

  // ── Business computer ────────────────────────────────────────────────
  private initLogoEditor(): void {
    const canvas = document.getElementById('logo-canvas') as HTMLCanvasElement | null;
    if (!canvas) return;
    canvas.width = 256; canvas.height = 256;
    const ctx = canvas.getContext('2d'); if (!ctx) return;
    const bg = this.$('logo-bg') as HTMLInputElement; const fg = this.$('logo-fg') as HTMLInputElement;
    const shape = this.$('logo-shape') as HTMLSelectElement; const text = this.$('logo-text') as HTMLInputElement;
    const draw = () => {
      const w = canvas.width; const h = canvas.height;
      ctx.fillStyle = bg.value; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = fg.value; ctx.fillStyle = fg.value; ctx.lineWidth = 9; ctx.lineJoin = 'round';
      const cx = w / 2; const cy = h / 2;
      if (shape.value === 'circle') { ctx.beginPath(); ctx.arc(cx, cy, 92, 0, Math.PI * 2); ctx.stroke(); }
      else if (shape.value === 'diamond') { ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.PI / 4); ctx.strokeRect(-62, -62, 124, 124); ctx.restore(); }
      else if (shape.value === 'bars') { ctx.fillRect(38, h - 58, w - 76, 8); ctx.fillRect(38, h - 76, w - 120, 6); ctx.globalAlpha = 0.5; ctx.fillRect(38, h - 40, w - 110, 4); ctx.globalAlpha = 1; }
      const raw = text.value.trim().toUpperCase();
      if (raw) {
        const size = raw.length <= 1 ? 124 : raw.length === 2 ? 96 : 66;
        ctx.font = `600 ${size}px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(raw.slice(0, 3), cx, cy + (shape.value === 'bars' ? -12 : 4));
      }
      // thin corner accents
      ctx.globalAlpha = 0.55; ctx.strokeStyle = fg.value; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(16, 34); ctx.lineTo(16, 16); ctx.lineTo(34, 16); ctx.moveTo(w - 16, h - 34); ctx.lineTo(w - 16, h - 16); ctx.lineTo(w - 34, h - 16); ctx.stroke();
      ctx.globalAlpha = 1;
    };
    [bg, fg, shape, text].forEach((el) => { el.addEventListener('input', draw); el.addEventListener('change', draw); });
    draw();
  }

  private logoDataUrl(): string {
    const canvas = document.getElementById('logo-canvas') as HTMLCanvasElement | null;
    return canvas ? canvas.toDataURL('image/png') : '';
  }

  private logoEditorHtml(text: string, bg = '#12161c', fg = '#efb14a', shape = 'circle'): string {
    const shapeOpts = [['circle', 'Ring'], ['diamond', 'Diamond'], ['bars', 'Bars'], ['none', 'None']].map(([v, l]) => `<option value="${v}" ${shape === v ? 'selected' : ''}>${l}</option>`).join('');
    return `<div class="logo-editor">
      <canvas id="logo-canvas" width="256" height="256"></canvas>
      <div class="logo-controls">
        <div class="form-grid">
          <div class="field"><label for="logo-text">Mark (up to 3 letters)</label><input type="text" id="logo-text" maxlength="3" value="${esc(text)}" autocomplete="off" /></div>
          <div class="field"><label for="logo-shape">Frame</label><select id="logo-shape">${shapeOpts}</select></div>
          <div class="field"><label for="logo-bg">Background</label><input type="color" id="logo-bg" value="${bg}" /></div>
          <div class="field"><label for="logo-fg">Ink</label><input type="color" id="logo-fg" value="${fg}" /></div>
        </div>
        <div class="hint">The mark is painted on your storefront sign, your stationery, and your terminal. Change it whenever you like.</div>
      </div>
    </div>`;
  }

  openBusinessComputer(buildingId: string): void {
    const s = this.game.state;
    const b = BUILDING_BY_ID[buildingId];
    if (!b) { this.toast('This terminal is not connected to anything.', 'bad'); return; }
    const biz = s.businesses.find((x) => x.buildingId === buildingId);
    if (!biz) { this.openBusinessRegistration(buildingId); return; }
    this.bizTab = this.bizTab || 'overview';
    if (!this.bizTab) this.bizTab = 'overview';
    const tab = this.bizTab; const t = bizType(biz); const proj = projectBusiness(s, biz);
    const logoHtml = biz.logo && biz.logo.startsWith('data:') ? `<img src="${biz.logo}" alt="logo" />` : esc(biz.name[0] ?? t.icon);
    const tabs: [string, string][] = [['overview', 'Overview'], ['operations', 'Operations'], ['staff', 'Staff'], ['branding', 'Branding'], ['ledger', 'Ledger']];
    const fmt = (n: number) => n < 0 ? `<span class="bad">${money2(n)}</span>` : money2(n);
    let content = '';
    if (tab === 'overview') {
      content = `
        <div class="stat-grid">
          <div class="stat"><span class="sl">Business capital</span><span class="sv">${money2(biz.capital)}</span></div>
          <div class="stat"><span class="sl">Projected daily net</span><span class="sv">${fmt(proj.net)}</span></div>
          <div class="stat"><span class="sl">Inventory</span><span class="sv">${Math.floor(biz.inventory)} <span class="muted" style="font-size:13px">/ ${biz.maxInventory}</span></span></div>
          <div class="stat"><span class="sl">Unit price</span><span class="sv">${money(biz.price)}</span></div>
          <div class="stat"><span class="sl">Reputation</span><span class="sv">${Math.round(biz.reputation)}</span></div>
          <div class="stat"><span class="sl">Quality</span><span class="sv">${Math.round(biz.quality)}</span></div>
          <div class="stat"><span class="sl">Equipment / decor</span><span class="sv">${biz.equipmentLevel} / ${biz.decorLevel}</span></div>
          <div class="stat"><span class="sl">Staff / needed</span><span class="sv">${biz.employees.length} / ${t.staffNeeded}</span></div>
        </div>
        <div class="biz-grid">
          <div class="card"><h4>If the day ended like this</h4>
            <div class="kv"><span class="k">Expected customers</span><span class="v">${proj.demandUnits}</span></div>
            <div class="kv"><span class="k">Units you can sell</span><span class="v">${proj.soldUnits}${proj.stockout ? ' <span class="bad">(stock runs out)</span>' : ''}</span></div>
            <div class="kv"><span class="k">Revenue</span><span class="v">${money2(proj.revenue)}</span></div>
            <div class="kv"><span class="k">Wages</span><span class="v">-${money2(proj.wages)}</span></div>
            <div class="kv"><span class="k">Rent & utilities</span><span class="v">-${money2(proj.rent + proj.utilities)}</span></div>
            <div class="kv"><span class="k">Net</span><span class="v">${fmt(proj.net)}</span></div>
          </div>
          <div class="card"><h4>What the numbers say</h4>
            <p>${proj.staffFactor < 0.75 ? 'The floor is understaffed or the staff are unhappy. Service is slipping.' : 'Staffing looks adequate for the room.'}</p>
            <p>${proj.priceFactor < 0.6 ? 'Your price is pushing customers away.' : proj.priceFactor > 1.25 ? 'Customers see the price as a bargain — margins may be thin.' : 'Your price sits close to what the market expects.'}</p>
            <p>${proj.stockout ? 'You will run out of stock before the day is over. Restock from Operations.' : 'Stock covers expected demand.'}</p>
            <p>${biz.capital < 0 ? `The business account is overdrawn (losing day ${biz.lossDays ?? 0} of 3). If it stays below zero for three settled days the business closes. Move capital in from Operations.` : 'The business trades from its own account. Move money in and out from Operations.'}</p>
          </div>
        </div>
        <div class="hint">Days are settled when the date turns over, including days you spend elsewhere or asleep. Trading continues while you are away.</div>`;
    } else if (tab === 'operations') {
      const missing = Math.max(0, Math.floor(biz.maxInventory - biz.inventory));
      const restockCost = missing * t.unitCost;
      const equipCost = t.equipmentCost * (biz.equipmentLevel + 1);
      const decorCost = t.decorCost * (biz.decorLevel + 1);
      content = `
        <div class="biz-grid">
          <div class="card"><h4>Pricing</h4>
            <p>Market expectation is about ${money(t.basePrice)} per unit. Price sensitivity is ${t.elastic >= 1.3 ? 'high' : t.elastic <= 0.95 ? 'low' : 'moderate'}.</p>
            <div class="inline-row"><input type="number" id="biz-price" min="1" step="1" value="${biz.price}" style="width:110px" /><button class="btn sm primary" data-biz="price">Set price</button></div>
          </div>
          <div class="card"><h4>Stock</h4>
            <div class="kv"><span class="k">On hand</span><span class="v">${Math.floor(biz.inventory)} / ${biz.maxInventory}</span></div>
            <div class="kv"><span class="k">Unit cost</span><span class="v">${money2(t.unitCost)}</span></div>
            <div class="kv"><span class="k">Fill to full</span><span class="v">${money2(restockCost)}</span></div>
            <div class="btn-row" style="margin-top:10px"><button class="btn sm primary" data-biz="restock" ${missing <= 0 ? 'disabled' : ''}>${missing <= 0 ? 'Stock is full' : 'Buy ' + missing + ' units'}</button></div>
          </div>
          <div class="card"><h4>Business account</h4>
            <div class="kv"><span class="k">Capital</span><span class="v">${money2(biz.capital)}</span></div>
            <div class="kv"><span class="k">Your bank</span><span class="v">${money2(s.player.bank)}</span></div>
            <div class="field" style="margin-top:8px"><label for="biz-amount">Amount</label><input type="number" id="biz-amount" min="1" step="10" value="200" /></div>
            <div class="btn-row" style="margin-top:8px"><button class="btn sm" data-biz="deposit">Bank → Business</button><button class="btn sm" data-biz="withdraw">Business → Bank</button></div>
          </div>
          <div class="card"><h4>Equipment &amp; decor</h4>
            <div class="kv"><span class="k">Equipment level</span><span class="v">${biz.equipmentLevel}</span></div>
            <div class="kv"><span class="k">Next upgrade</span><span class="v">${money(equipCost)}</span></div>
            <div class="kv"><span class="k">Decor level</span><span class="v">${biz.decorLevel}</span></div>
            <div class="kv"><span class="k">Next upgrade</span><span class="v">${money(decorCost)}</span></div>
            <div class="btn-row" style="margin-top:10px"><button class="btn sm" data-biz="equip" ${biz.equipmentLevel >= 5 ? 'disabled' : ''}>Upgrade equipment</button><button class="btn sm" data-biz="decor" ${biz.decorLevel >= 5 ? 'disabled' : ''}>Upgrade decor</button></div>
          </div>
        </div>`;
    } else if (tab === 'staff') {
      const cands = generateCandidates(s, biz);
      content = `
        <div class="card"><h4>On the payroll — ${biz.employees.length} of 8</h4>
          ${biz.employees.length ? biz.employees.map((e) => `
            <div class="staff-row"><div class="staff-info"><div class="staff-name">${esc(e.name)}</div><div class="staff-meta">Skill ${Math.round(e.skill * 100)}% · reliability ${Math.round(e.reliability * 100)}% · ${esc(e.personality)} · mood ${Math.round(e.mood)}% · ${esc(e.shift)}</div></div>
            <div class="staff-actions"><input type="number" min="1" step="1" value="${e.wage}" data-wage-for="${esc(e.id)}" title="Daily wage" /><button class="btn sm" data-biz="wage" data-emp="${esc(e.id)}">Set wage</button><button class="btn sm danger" data-biz="fire" data-emp="${esc(e.id)}">Dismiss</button></div></div>`).join('') : '<div class="hint">No staff yet. A business with no staff runs at a fraction of its potential.</div>'}
          <div class="hint" style="margin-top:8px">Wages are paid from the business account for each trading day. Underpaying staff lowers their mood and output.</div>
        </div>
        <div class="card"><h4>People looking for work</h4>
          ${cands.map((c, i) => `
            <div class="staff-row"><div class="staff-info"><div class="staff-name">${esc(c.name)}</div><div class="staff-meta">Skill ${Math.round(c.skill * 100)}% · reliability ${Math.round(c.reliability * 100)}% · ${esc(c.personality)} · ${esc(c.shift)}</div></div>
            <div class="staff-actions"><span class="muted" style="font-size:12px">${money(c.wage)}/day</span><button class="btn sm primary" data-biz="hire" data-index="${i}" ${biz.employees.length >= 8 ? 'disabled' : ''}>Hire</button></div></div>`).join('')}
          <div class="hint" style="margin-top:8px">The market changes daily. New candidates appear each day.</div>
        </div>`;
    } else if (tab === 'branding') {
      content = `
        <div class="card"><h4>Name</h4>
          <div class="inline-row"><input type="text" id="biz-name" maxlength="34" value="${esc(biz.name)}" /><button class="btn sm primary" data-biz="rename">Rename</button></div>
          <div class="hint" style="margin-top:8px">The new name replaces the old one on the sign outside, although people who knew the old name may still use it.</div>
        </div>
        <div class="card"><h4>Logo</h4>
          ${this.logoEditorHtml(biz.name.slice(0, 2).toUpperCase(), '#12161c', '#efb14a', 'circle')}
          <div class="btn-row" style="margin-top:12px"><button class="btn sm primary" data-biz="logo">Save logo</button></div>
        </div>`;
    } else {
      const rows = biz.ledger.length ? biz.ledger.map((l) => `<div class="ledger-row"><span><span class="day">DAY ${l.day}</span>${esc(l.label)}</span><span class="amt ${l.amount < 0 ? 'bad' : l.amount > 0 ? 'good' : 'muted'}">${l.amount === 0 ? '—' : money2(l.amount)}</span></div>`).join('') : '<div class="empty-state">No trading days yet. The first settlement happens when the date changes.</div>';
      content = `<div class="stat-grid"><div class="stat"><span class="sl">Lifetime revenue</span><span class="sv">${money2(biz.totalRevenue)}</span></div><div class="stat"><span class="sl">Lifetime expenses</span><span class="sv">${money2(biz.totalExpenses)}</span></div></div><div class="card"><h4>Ledger — last 24 entries</h4><div class="ledger">${rows}</div></div>`;
    }
    const body = `
      <div class="biz-head"><div class="biz-logo">${logoHtml}</div><div><div class="biz-title">${esc(biz.name)}</div><div class="biz-sub">${esc(t.name)} · ${esc(b.name)} · founded day ${biz.foundedDay}</div></div><div class="biz-capital"><div class="k">Business capital</div><div class="v">${money2(biz.capital)}</div></div></div>
      <div class="tabs">${tabs.map(([k, l]) => `<button class="tab ${tab === k ? 'active' : ''}" data-biztab="${k}">${l}</button>`).join('')}</div>
      ${content}`;
    this.modalShell('Management Terminal', biz.name, body, { xwide: true, desc: `${t.name} · ${b.name}` });
    this.bindModal('[data-biztab]', (el) => { this.bizTab = el.dataset.biztab as any; this.openBusinessComputer(buildingId); });
    if (tab === 'branding') this.initLogoEditor();
    this.bindModal('[data-biz]', (el) => {
      const action = el.dataset.biz!; const payload: any = {};
      if (action === 'price') payload.price = Number((this.$('biz-price') as HTMLInputElement).value);
      else if (action === 'rename') payload.name = (this.$('biz-name') as HTMLInputElement).value.trim();
      else if (action === 'logo') payload.logo = this.logoDataUrl();
      else if (action === 'deposit' || action === 'withdraw') payload.amount = Math.floor(Number((this.$('biz-amount') as HTMLInputElement).value));
      else if (action === 'hire') payload.index = Number(el.dataset.index);
      else if (action === 'fire') payload.empId = el.dataset.emp;
      else if (action === 'wage') { const inp = this.modalRoot.querySelector<HTMLInputElement>(`[data-wage-for="${el.dataset.emp}"]`); payload.empId = el.dataset.emp; payload.wage = Number(inp?.value); }
      const res = this.game.bizAction(biz.id, action, payload);
      this.toast(res.msg, res.ok ? 'good' : 'bad');
      if (res.ok) this.openBusinessComputer(buildingId);
    });
  }

  private openBusinessRegistration(buildingId: string): void {
    const s = this.game.state; const b = BUILDING_BY_ID[buildingId];
    if (!b || !b.businessLot) { this.toast('There is no commercial terminal here.', 'info'); return; }
    const types = BUSINESS_TYPES;
    let selected = types[0];
    const selHtml = types.map((t) => `<option value="${t.id}">${esc(t.name)} — license ${money(t.licenseFee)}</option>`).join('');
    const body = `
      <div class="story-text"><p>This unit is empty. A commercial terminal can register a business here, hold its license, and keep its accounts. The license fee is paid once. Stock, staff, equipment and rent are yours to arrange.</p></div>
      <div class="form-grid">
        <div class="field"><label for="reg-type">Kind of business</label><select id="reg-type">${selHtml}</select></div>
        <div class="field"><label for="reg-name">Business name</label><input type="text" id="reg-name" maxlength="34" value="${esc(businessNameSuggestion(selected.id, s))}" /></div>
      </div>
      <div class="notice" id="reg-desc"></div>
      <div class="card"><h4>Logo</h4>${this.logoEditorHtml(businessNameSuggestion(selected.id, s).slice(0, 2).toUpperCase())}</div>
      <div class="stat-grid">
        <div class="stat"><span class="sl">Your cash</span><span class="sv">${money2(s.player.cash)}</span></div>
        <div class="stat"><span class="sl">License fee</span><span class="sv" id="reg-fee">${money(selected.licenseFee)}</span></div>
        <div class="stat"><span class="sl">Weekly rent</span><span class="sv sm">${money(b.businessRent ?? 0)} / week</span></div>
        <div class="stat"><span class="sl">Starter stock</span><span class="sv sm" id="reg-stock">30% included</span></div>
      </div>
      <div class="hint">The business starts with three tenths of its stock capacity included in the license. Everything after that is bought at unit cost from the terminal's Operations tab.</div>
      <div class="btn-row end"><button class="btn" data-close>Not now</button><button class="btn primary" id="reg-submit">Register business</button></div>`;
    this.modalShell('Management Terminal', 'Register a business', body, { xwide: true, desc: `${b.name} · available commercial unit` });
    const typeSel = this.$('reg-type') as HTMLSelectElement; const nameInp = this.$('reg-name') as HTMLInputElement;
    const descEl = this.$('reg-desc'); const feeEl = this.$('reg-fee'); const submit = this.$('reg-submit') as HTMLButtonElement;
    const sync = () => {
      selected = types.find((t) => t.id === typeSel.value) ?? types[0];
      descEl.innerHTML = `<strong>${esc(selected.name)}.</strong> ${esc(selected.description)} Needs about ${selected.staffNeeded} staff member${selected.staffNeeded === 1 ? '' : 's'}; typical price ${money(selected.basePrice)}; unit cost ${money2(selected.unitCost)}.`;
      feeEl.textContent = money(selected.licenseFee);
      const textInp = this.$('logo-text') as HTMLInputElement | null;
      if (textInp && !textInp.dataset.touched) textInp.value = nameInp.value.trim().slice(0, 2).toUpperCase();
      submit.disabled = s.player.cash < selected.licenseFee;
    };
    typeSel.addEventListener('change', () => { nameInp.value = businessNameSuggestion(typeSel.value, s); sync(); const t = this.$('logo-text') as HTMLInputElement; if (t) { delete t.dataset.touched; t.value = nameInp.value.slice(0, 2).toUpperCase(); t.dispatchEvent(new Event('input')); } });
    nameInp.addEventListener('input', () => { const t = this.$('logo-text') as HTMLInputElement | null; if (t && !t.dataset.touched) { t.value = nameInp.value.trim().slice(0, 2).toUpperCase(); t.dispatchEvent(new Event('input')); } });
    const logoText = this.$('logo-text') as HTMLInputElement; logoText.addEventListener('input', () => { logoText.dataset.touched = '1'; });
    this.initLogoEditor();
    sync();
    submit.addEventListener('click', () => {
      const name = nameInp.value.trim();
      if (name.length < 2) { this.toast('Give the business a real name.', 'bad'); return; }
      const res = this.game.foundBusiness(buildingId, name, selected.id, this.logoDataUrl());
      this.toast(res.msg, res.ok ? 'good' : 'bad');
      if (res.ok) { this.bizTab = 'overview'; this.openBusinessComputer(buildingId); }
    });
  }

  // ── Player security monitor: buy cameras, view recordings and live feeds ───
  openSecurityMonitor(ownerKey: string, feedCamId = ''): void {
    const s = this.game.state; const cam = s.expansion.cameras;
    const isBiz = ownerKey.startsWith('biz:');
    const owner = isBiz ? s.businesses.find((b) => 'biz:' + b.id === ownerKey) : s.properties.find((p) => 'prop:' + p.id === ownerKey);
    if (!owner) { this.toast('This security system is not connected to anything.', 'bad'); return; }
    const sec = ownedSecurity(cam, ownerKey);
    const kindName = (k: 'interior' | 'exterior') => k === 'interior' ? 'Interior' : 'Exterior';
    const camRows = sec.cameras.length ? sec.cameras.map((c, i) => `<div class="staff-row"><div class="staff-info"><div class="staff-name">${kindName(c.kind)} camera ${i + 1} <span class="muted" style="font-weight:400">· ${esc(c.status)}</span></div><div class="staff-meta">Installed day ${Math.floor(c.installedAbs / 1440)} · ${sec.recording && c.status === 'active' ? 'recording' : 'not recording'}</div></div><div class="staff-actions"><button class="btn sm" data-sec="toggle-cam" data-cam="${esc(c.id)}">${c.status === 'active' ? 'Switch off' : 'Switch on'}</button><button class="btn sm primary" data-sec-feed="${esc(c.id)}">Live view</button></div></div>`).join('') : '<div class="hint">No cameras installed yet. Buy a camera below and it goes in at once.</div>';
    const events = sec.events.length ? sec.events.slice(0, 10).map((e) => `<div class="ledger-row"><span><span class="day">DAY ${Math.floor(e.abs / 1440)}</span>${esc(e.text)}</span><span class="amt muted">${formatTime(e.abs % 1440)}</span></div>`).join('') : '<div class="hint">No recordings stored yet. The system logs activity each day while it is recording.</div>';
    const atIntMax = sec.cameras.filter((c) => c.kind === 'interior').length >= MAX_OWNED_CAMERAS.interior;
    const atExtMax = sec.cameras.filter((c) => c.kind === 'exterior').length >= MAX_OWNED_CAMERAS.exterior;
    const extended = sec.storageDays >= STORAGE_DAYS.extended;
    const body = `
      <div class="stat-grid">
        <div class="stat"><span class="sl">Cameras</span><span class="sv">${sec.cameras.filter((c) => c.status === 'active').length} / ${sec.cameras.length} active</span></div>
        <div class="stat"><span class="sl">Recording</span><span class="sv sm">${sec.recording ? 'On' : 'Off'}</span></div>
        <div class="stat"><span class="sl">Storage kept</span><span class="sv sm">${sec.storageDays} days</span></div>
        <div class="stat"><span class="sl">Stored events</span><span class="sv">${sec.events.length}</span></div>
      </div>
      ${feedCamId ? '<div class="card"><h4>Live view</h4><div id="sec-feed" class="hint">Connecting…</div></div>' : ''}
      <div class="card"><h4>Your cameras</h4>${camRows}</div>
      <div class="card"><h4>Buy and install</h4>
        <div class="btn-row"><button class="btn sm primary" data-sec="install-int" ${atIntMax ? 'disabled' : ''}>Interior camera — $${CAMERA_PRICES.interior}</button><button class="btn sm primary" data-sec="install-ext" ${atExtMax ? 'disabled' : ''}>Exterior camera — $${CAMERA_PRICES.exterior}</button></div>
        <div class="btn-row" style="margin-top:8px"><button class="btn sm" data-sec="toggle-rec">${sec.recording ? 'Stop recording' : 'Start recording'}</button><button class="btn sm" data-sec="storage" ${extended ? 'disabled' : ''}>${extended ? 'Storage: 30 days' : `Extend storage to 30 days — $${CAMERA_PRICES.storage}`}</button></div>
        <div class="hint" style="margin-top:8px">Cameras record only what happens at this address. The system keeps ${sec.storageDays} days of events. ${isBiz ? 'Staff check the monitor at opening when the system is running.' : 'The monitor is on the kitchen wall.'} Nothing here is shared with the police.</div>
      </div>
      <div class="card"><h4>Stored recordings</h4>${events}</div>`;
    this.modalShell('Security system', owner.name, body, { wide: true, desc: isBiz ? 'Business security console' : 'Home security monitor' });
    this.bindModal('[data-sec]', (el) => {
      const res = this.game.securityAction(ownerKey, el.dataset.sec ?? '', { cameraId: el.dataset.cam ?? '' });
      this.toast(res.msg, res.ok ? 'good' : 'bad');
      if (res.ok) this.openSecurityMonitor(ownerKey);
    });
    this.bindModal('[data-sec-feed]', (el) => { this.openSecurityMonitor(ownerKey, el.dataset.secFeed ?? ''); });
    if (feedCamId) {
      const res = this.game.captureLiveView(ownerKey, feedCamId);
      const box = this.$('sec-feed');
      if (box) {
        const stamp = `● LIVE · ${esc(res.label)} · DAY ${s.time.day} ${formatTime(s.time.minutes)}`;
        box.innerHTML = `<div style="position:relative;display:inline-block;max-width:100%">${res.url ? `<img alt="Live camera view" src="${res.url}" style="width:100%;max-width:420px;display:block;border:1px solid #2a3038;filter:contrast(1.05) saturate(.8)" />` : '<div style="width:420px;max-width:100%;height:236px;background:#0b0e12;border:1px solid #2a3038;display:flex;align-items:center;justify-content:center;color:#7c858f;font-size:12px">NO SIGNAL</div>'}<div style="position:absolute;top:6px;left:8px;font-size:11px;color:#e35b4f;letter-spacing:.08em;text-shadow:0 1px 2px #000">${stamp}</div></div>${res.note ? `<div class="hint" style="margin-top:6px">${esc(res.note)}</div>` : ''}`;
      }
    }
  }

  // ── Map ──────────────────────────────────────────────────────────────
  openMap(): void {
    const info = this.game.getMapInfo();
    const s = this.game.state;
    const inPrison = info.mode === 'prison' || info.mode === 'tunnel';
    const markers = this.game.mapMarkers();
    const owned = !inPrison && info.mode === 'city' ? s.properties : [];
    const fastHtml = owned.length ? `<div class="map-actions"><span class="hint" style="margin:0">Quick travel to your own places:</span>${owned.map((p) => `<button class="btn sm" data-fast="${esc(p.id)}">${esc(p.name)}</button>`).join('')}</div>` : '';
    const patrol = inPrison ? this.game.patrolTimetable() : [];
    const patrolHtml = inPrison ? `<div class="card map-patrol"><h4>Guard patrol timetable · day ${s.time.day} ${formatTime(s.time.minutes)}</h4>${patrol.map((g, i) => `<div class="kv"><span class="k"><i class="legend-dot" style="background:${PATROL_COLORS[i % PATROL_COLORS.length]};border-radius:50%"></i>${esc(g.name)} <span class="muted">· ${esc(g.role)}</span></span><span class="v">${g.onDuty ? `${esc(g.area)} · shift ${esc(g.shiftLabel)} · ends in ${g.untilChange} min` : `Off duty · next shift ${esc(g.shiftLabel)}`}</span></div>`).join('')}<div class="hint">Coloured lines on the map are the routes the guards walk. A white ring marks where an on-duty guard is headed next. Times use the game clock.</div></div>` : '';
    const html = `<div class="map-wrap"><canvas id="map-canvas" width="1000" height="800"></canvas></div>
      <div class="map-legend">
        <span><i class="legend-dot" style="background:#efb14a;border-radius:50%"></i>You</span>
        ${inPrison ? '<span><i class="legend-dot" style="background:#39424e"></i>Buildings</span><span><i class="legend-dot" style="background:#da5a4d"></i>Restricted</span><span><i class="legend-dot" style="background:#6d7480"></i>Points on the map</span><span><i class="legend-dot" style="background:#ff7b6e;border-radius:50%"></i>Guards (last seen)</span><span><i class="legend-dot" style="background:#7fc9ff"></i>Patrol routes</span>'
          : '<span><i class="legend-dot" style="background:#26303c;border:1px solid #5e7088"></i>Public buildings</span><span><i class="legend-dot" style="background:#2a2114;border:1px solid #efb14a"></i>Your property</span><span><i class="legend-dot" style="background:#13261c;border:1px solid #82b382"></i>Your business</span><span><i class="legend-dot" style="background:#1e3324"></i>Parks</span><span><i class="legend-dot" style="background:#5a6068"></i>Bus stops</span><span><i class="legend-dot" style="background:#12161c;border:1px dashed #3a4350"></i>Unvisited</span><span><i class="legend-dot" style="background:#6fd3e0"></i>Your marks</span>'}
      </div>
      ${fastHtml}
      ${patrolHtml}
      <div class="map-actions">
        <button class="btn sm" data-map-act="mark">Mark my spot</button>
        ${markers.length ? '<button class="btn sm" data-map-act="clear">Clear marks</button>' : ''}
        <span class="hint" style="margin:0">Click the map to add or remove a mark${markers.length ? ` (${markers.length} placed)` : ''}.</span>
      </div>
      <div class="hint" style="margin-top:10px">${inPrison ? 'Blackridge Penitentiary — a plain plan of the grounds. Guard dots show where officers were posted when the map opened.' : 'Alder City and the county line. Dark squares are streets you have not walked yet. Marks you place are saved with the game.'}</div>`;
    this.modalShell('Map', inPrison ? (info.mode === 'tunnel' ? 'Service Tunnel' : 'Blackridge Penitentiary') : 'Alder City', html, { wide: true });
    this.drawMap(info);
    const canvas = document.getElementById('map-canvas') as HTMLCanvasElement | null;
    if (canvas) {
      canvas.addEventListener('click', (e) => {
        const rect = canvas.getBoundingClientRect();
        const px = ((e.clientX - rect.left) / rect.width) * canvas.width;
        const py = ((e.clientY - rect.top) / rect.height) * canvas.height;
        let wx: number; let wz: number;
        if (inPrison) { wx = -64 + (px / canvas.width) * 134; wz = -58 + (py / canvas.height) * 116; }
        else {
          const minX = 100, maxX = 408, minZ = -176, maxZ = 178; const W = canvas.width, H = canvas.height;
          const sc = Math.min((W - 50) / (maxX - minX), (H - 50) / (maxZ - minZ));
          const ox = (W - (maxX - minX) * sc) / 2; const oy = (H - (maxZ - minZ) * sc) / 2;
          wx = minX + (px - ox) / sc; wz = minZ + (py - oy) / sc;
        }
        this.toast(this.game.toggleMapMarker(wx, wz), 'info');
        this.openMap();
      });
    }
    this.bindModal('[data-map-act]', (el) => {
      const a = el.dataset.mapAct;
      if (a === 'mark') { const info2 = this.game.getMapInfo(); this.toast(this.game.toggleMapMarker(info2.x, info2.z, 'My mark'), 'info'); this.openMap(); }
      else if (a === 'clear') { this.toast(this.game.clearMapMarkers(), 'info'); this.openMap(); }
    });
    this.bindModal('[data-fast]', (el) => {
      const msg = this.game.fastTravel(el.dataset.fast ?? '');
      this.toast(msg, msg.startsWith('You reach') ? 'good' : 'bad');
      if (msg.startsWith('You reach')) this.closeModal();
    });
  }

  private drawMap(info: MapInfo): void {
    const canvas = document.getElementById('map-canvas') as HTMLCanvasElement | null; if (!canvas) return;
    const ctx = canvas.getContext('2d'); if (!ctx) return;
    const W = canvas.width; const H = canvas.height; const s = this.game.state;
    ctx.clearRect(0, 0, W, H); ctx.fillStyle = '#090c10'; ctx.fillRect(0, 0, W, H);
    const inPrison = info.mode === 'prison' || info.mode === 'tunnel';
    if (inPrison) {
      const minX = -64, maxX = 70, minZ = -58, maxZ = 58;
      const X = (wx: number) => ((wx - minX) / (maxX - minX)) * W; const Y = (wz: number) => ((wz - minZ) / (maxZ - minZ)) * H;
      // faint ground grid
      ctx.strokeStyle = 'rgba(255,255,255,0.035)'; ctx.lineWidth = 1;
      for (let gx = -60; gx <= 70; gx += 10) { ctx.beginPath(); ctx.moveTo(X(gx), 0); ctx.lineTo(X(gx), H); ctx.stroke(); }
      for (let gz = -50; gz <= 50; gz += 10) { ctx.beginPath(); ctx.moveTo(0, Y(gz)); ctx.lineTo(W, Y(gz)); ctx.stroke(); }
      // perimeter
      ctx.strokeStyle = 'rgba(239,177,74,0.4)'; ctx.setLineDash([10, 6]); ctx.lineWidth = 2; ctx.strokeRect(X(-56), Y(-50), X(62) - X(-56), Y(50) - Y(-50)); ctx.setLineDash([]);
      const blocks: { x1: number; x2: number; z1: number; z2: number; label: string; color: string }[] = [
        { x1: -24, x2: 19, z1: -28, z2: -2, label: 'CELL BLOCK A', color: '#313b47' },
        { x1: 25, x2: 51, z1: -30, z2: -6, label: 'CAFETERIA', color: '#303a45' },
        { x1: 25, x2: 43, z1: -46, z2: -34, label: 'WORKSHOP', color: '#303a45' },
        { x1: 25, x2: 43, z1: 7, z2: 39, label: 'YARD', color: '#1c2a22' },
        { x1: 17, x2: 51, z1: -32, z2: -34, label: '', color: '#303a45' },
        { x1: 46, x2: 54, z1: -4.5, z2: 4.5, label: 'CHECKPOINT', color: '#3a2b2b' },
        { x1: -52, x2: -33, z1: 22, z2: 43, label: 'SOLITARY', color: '#3a2626' },
      ];
      for (const bl of blocks) {
        ctx.fillStyle = bl.color; ctx.fillRect(X(bl.x1), Y(bl.z1), X(bl.x2) - X(bl.x1), Y(bl.z2) - Y(bl.z1));
        ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1.5; ctx.strokeRect(X(bl.x1), Y(bl.z1), X(bl.x2) - X(bl.x1), Y(bl.z2) - Y(bl.z1));
        if (bl.label) { ctx.fillStyle = 'rgba(233,230,221,0.75)'; ctx.font = '600 15px Inter, Arial, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(bl.label, (X(bl.x1) + X(bl.x2)) / 2, (Y(bl.z1) + Y(bl.z2)) / 2 + 5); }
      }
      // yard legend note, spots as small dots
      const spotColors: Record<string, string> = { corridor: '#8b929c', cafeteria: '#a38f6a', yard: '#7fa58a', laundry: '#7d9bb3', workshop: '#b3906a', library: '#a690b8', gym: '#b38a8a', kitchen: '#b8a070' };
      for (const [key, arr] of Object.entries(PRISON_SPOTS)) {
        if (!arr || !arr.length) continue;
        let mx = 0, mz = 0; for (const p of arr) { mx += p[0]; mz += p[1]; } mx /= arr.length; mz /= arr.length;
        ctx.fillStyle = spotColors[key] ?? '#89919c'; ctx.beginPath(); ctx.arc(X(mx), Y(mz), 3.5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = 'rgba(160,160,152,0.8)'; ctx.font = '500 13px Inter, Arial, sans-serif'; ctx.textAlign = 'left';
      ctx.fillText('Loading dock & service gate →', X(38), Y(48));
      ctx.font = '500 12px Inter, Arial, sans-serif'; ctx.fillStyle = 'rgba(120,120,114,0.8)';
      ctx.fillText('North', 20, 30);
      if (info.mode === 'tunnel') { ctx.fillStyle = '#efb14a'; ctx.font = '600 14px Inter, Arial, sans-serif'; ctx.fillText('You are in the service tunnel', W - 260, 34); }
      // Guard patrol routes: a coloured line through every stop, dotted when the guard is off duty.
      this.game.patrolTimetable().forEach((row, i) => {
        if (row.route.length < 2) return;
        const col = PATROL_COLORS[i % PATROL_COLORS.length];
        ctx.strokeStyle = row.onDuty ? col : 'rgba(140,148,158,0.3)'; ctx.lineWidth = row.onDuty ? 2.4 : 1.4; ctx.setLineDash(row.onDuty ? [] : [5, 6]);
        ctx.beginPath(); row.route.forEach((w, j) => { if (j === 0) ctx.moveTo(X(w.x), Y(w.z)); else ctx.lineTo(X(w.x), Y(w.z)); }); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = row.onDuty ? col : 'rgba(140,148,158,0.45)';
        for (const w of row.route) { ctx.beginPath(); ctx.arc(X(w.x), Y(w.z), 2.6, 0, Math.PI * 2); ctx.fill(); }
        if (row.onDuty && row.nextStopIndex >= 0) {
          const w = row.route[row.nextStopIndex];
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(X(w.x), Y(w.z), 6.5, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = col; ctx.font = '700 11px Inter, Arial, sans-serif'; ctx.textAlign = 'center';
          ctx.fillText(row.name.replace(/^(Officer|Captain)\s+/, '').toUpperCase(), X(w.x), Y(w.z) - 11);
        }
      });
      for (const g of this.game.guardMapDots()) {
        ctx.fillStyle = '#ff7b6e'; ctx.beginPath(); ctx.arc(X(g.x), Y(g.z), 5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(20,8,8,0.9)'; ctx.lineWidth = 1.5; ctx.stroke();
      }
      for (const m of this.game.mapMarkers()) {
        const mx = X(m.x), my = Y(m.z);
        ctx.save(); ctx.translate(mx, my); ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#6fd3e0'; ctx.strokeStyle = '#06202a'; ctx.lineWidth = 1.5;
        ctx.fillRect(-6, -6, 12, 12); ctx.strokeRect(-6, -6, 12, 12); ctx.restore();
        ctx.fillStyle = '#bff1f7'; ctx.font = '600 10px Inter, Arial, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(m.label.toUpperCase(), mx, my - 12);
      }
      this.drawPlayerDot(ctx, X(info.x), Y(info.z), info.yaw, info.mode === 'tunnel');
    } else {
      const minX = 100, maxX = 408, minZ = -176, maxZ = 178;
      const sc = Math.min((W - 50) / (maxX - minX), (H - 50) / (maxZ - minZ));
      const ox = (W - (maxX - minX) * sc) / 2; const oy = (H - (maxZ - minZ) * sc) / 2;
      const X = (wx: number) => ox + (wx - minX) * sc; const Y = (wz: number) => oy + (wz - minZ) * sc;
      // countryside fill
      ctx.fillStyle = '#0c1210'; ctx.fillRect(X(100), Y(-176), (maxX - minX) * sc, (maxZ - minZ) * sc);
      // city ground
      ctx.fillStyle = '#11151a'; ctx.fillRect(X(118), Y(-158), (394 - 118) * sc, (158 + 158) * sc);
      // parks
      for (const p of PARKS) { ctx.fillStyle = 'rgba(38,74,52,0.75)'; ctx.fillRect(X(p.x - p.w / 2), Y(p.z - p.d / 2), p.w * sc, p.d * sc); }
      // road grid lines at block centers with roads between
      ctx.strokeStyle = '#262d36'; ctx.lineWidth = 5; ctx.lineCap = 'butt';
      const roadXs = [124, ...BLOCK_X.flatMap((b) => [b - 26, b + 26]), 380];
      const roadZs = [-156, ...BLOCK_Z.flatMap((b) => [b - 26, b + 26]), 156];
      for (const rx of roadXs) { ctx.beginPath(); ctx.moveTo(X(rx), Y(-158)); ctx.lineTo(X(rx), Y(158)); ctx.stroke(); }
      for (const rz of roadZs) { ctx.beginPath(); ctx.moveTo(X(118), Y(rz)); ctx.lineTo(X(394), Y(rz)); ctx.stroke(); }
      ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1; ctx.setLineDash([6, 10]);
      for (const rx of roadXs) { ctx.beginPath(); ctx.moveTo(X(rx), Y(-158)); ctx.lineTo(X(rx), Y(158)); ctx.stroke(); }
      for (const rz of roadZs) { ctx.beginPath(); ctx.moveTo(X(118), Y(rz)); ctx.lineTo(X(394), Y(rz)); ctx.stroke(); }
      ctx.setLineDash([]);
      // runway strip
      ctx.strokeStyle = '#3b424c'; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(X(362), Y(120)); ctx.lineTo(X(396), Y(150)); ctx.stroke();
      ctx.fillStyle = '#727a84'; ctx.font = '500 11px Inter, Arial, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('AIRFIELD', X(378), Y(118));
      // buildings
      const ownedProps = new Map(s.properties.map((p) => [p.buildingId, p]));
      const ownedBiz = new Map(s.businesses.map((b) => [b.buildingId, b]));
      const labels: { x: number; y: number; text: string; strong: boolean }[] = [];
      for (const b of CITY_BUILDINGS) {
        const x = X(b.x - b.w / 2), y = Y(b.z - b.d / 2), w = Math.max(5, b.w * sc), h = Math.max(5, b.d * sc);
        const prop = ownedProps.get(b.id); const biz = ownedBiz.get(b.id);
        if (biz) { ctx.fillStyle = '#12261b'; ctx.strokeStyle = '#82b382'; ctx.lineWidth = 2; }
        else if (prop) { ctx.fillStyle = '#2a2114'; ctx.strokeStyle = '#efb14a'; ctx.lineWidth = 2; }
        else if (b.enterable) { ctx.fillStyle = b.businessLot ? '#1b222b' : '#171d25'; ctx.strokeStyle = '#415066'; ctx.lineWidth = 1; }
        else { ctx.fillStyle = '#181f27'; ctx.strokeStyle = '#2a3441'; ctx.lineWidth = 1; }
        ctx.fillRect(x, y, w, h); ctx.strokeRect(x, y, w, h);
        if (biz || prop || b.enterable) labels.push({ x: x + w / 2, y: y + h / 2 + 4, text: (biz?.name ?? b.name).toUpperCase(), strong: !!(biz || prop) });
      }
      // bus stops
      for (const st of BUS_STOPS) { ctx.fillStyle = '#6d737b'; ctx.fillRect(X(st.x) - 4, Y(st.z) - 4, 8, 8); }
      // labels (draw after fills so nothing covers them)
      ctx.textAlign = 'center';
      for (const l of labels) {
        ctx.font = l.strong ? '700 11.5px Inter, Arial, sans-serif' : '500 9.5px Inter, Arial, sans-serif';
        const tw = ctx.measureText(l.text).width;
        if (l.strong) { ctx.fillStyle = 'rgba(6,8,11,0.82)'; ctx.fillRect(l.x - tw / 2 - 5, l.y - 11, tw + 10, 15); }
        ctx.fillStyle = l.strong ? '#f4d596' : 'rgba(196,200,206,0.8)'; ctx.fillText(l.text, l.x, l.y);
      }
      // compass
      ctx.fillStyle = '#8b9099'; ctx.font = '600 12px Inter, Arial, sans-serif'; ctx.textAlign = 'left'; ctx.fillText('N ↑', 16, 26);
      ctx.fillStyle = 'rgba(130,134,140,0.7)'; ctx.font = '500 11px Inter, Arial, sans-serif'; ctx.fillText('BLACKRIDGE PENITENTIARY  ←  west of the city', 16, H - 16);
      let px = info.x, pz = info.z; let yaw = info.yaw; let inside = false;
      // Fog of war: cells the player has not walked are drawn dark.
      const visited = (s.flags.visitedCity && typeof s.flags.visitedCity === 'object') ? s.flags.visitedCity as Record<string, number> : {};
      ctx.fillStyle = 'rgba(5, 7, 10, 0.86)';
      for (let cx = 0; cx < 12; cx++) for (let cz = 0; cz < 13; cz++) {
        if (visited[cx + ',' + cz]) continue;
        const wx0 = 118 + cx * 26, wz0 = -158 + cz * 26;
        ctx.fillRect(X(wx0), Y(wz0), 26 * sc + 1, 26 * sc + 1);
      }
      // Player marks.
      for (const m of this.game.mapMarkers()) {
        const mx = X(m.x), my = Y(m.z);
        ctx.save(); ctx.translate(mx, my); ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#6fd3e0'; ctx.strokeStyle = '#06202a'; ctx.lineWidth = 1.5;
        ctx.fillRect(-6, -6, 12, 12); ctx.strokeRect(-6, -6, 12, 12); ctx.restore();
        ctx.fillStyle = '#bff1f7'; ctx.font = '600 10px Inter, Arial, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(m.label.toUpperCase(), mx, my - 12);
      }
      if (info.mode === 'interior' && info.interiorBuildingId) { const b = BUILDING_BY_ID[info.interiorBuildingId]; if (b) { px = b.x; pz = b.z; inside = true; } }
      this.drawPlayerDot(ctx, X(px), Y(pz), yaw, inside);
    }
  }

  private drawPlayerDot(ctx: CanvasRenderingContext2D, x: number, y: number, yaw: number, inside: boolean): void {
    ctx.save(); ctx.translate(x, y);
    ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2); ctx.fillStyle = 'rgba(239,177,74,0.16)'; ctx.fill();
    ctx.rotate(yaw);
    ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(8, 8); ctx.lineTo(0, 4); ctx.lineTo(-8, 8); ctx.closePath();
    ctx.fillStyle = '#efb14a'; ctx.fill(); ctx.strokeStyle = '#1a1308'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.restore();
    if (inside) { ctx.fillStyle = '#efb14a'; ctx.font = '600 11px Inter, Arial, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('INSIDE', x, y - 20); }
  }

  // ── Transit ──────────────────────────────────────────────────────────
  openTransit(): void {
    const s = this.game.state;
    const cur = s.player.mode === 'city' ? { x: s.player.position.x, z: s.player.position.z } : s.player.returnPos;
    const stops = BUS_STOPS.map((st) => ({ ...st, dist: Math.hypot(st.x - cur.x, st.z - cur.z) })).sort((a, b) => a.dist - b.dist);
    const choices: DialogueChoice[] = stops.map((st) => {
      const mins = Math.max(5, Math.round(Math.hypot(st.x - cur.x, st.z - cur.z) / 16));
      return {
        label: `${st.name}${st.dist < 14 ? '  · you are here' : ''}`, desc: `$${BUS_FARE.toFixed(2)} · about ${mins} min · the bus runs day and night`,
        disabled: s.player.cash < BUS_FARE, action: () => { void this.game.travelTo(st.id); },
      };
    });
    const html = `<div class="story-text"><p>A tired city bus idles at the curb. The driver watches you in the mirror and waits for a fare.</p>${s.player.cash < BUS_FARE ? '<p class="bad">You do not have enough cash for a ticket.</p>' : ''}</div>`;
    this.openChoiceModal({ kicker: 'Public Transit', title: 'Where to?', html, choices, wide: true });
  }

  // ── Touch controls ───────────────────────────────────────────────────
  private bindTouch(): void {
    const look = this.$('touch-look');
    look.addEventListener('pointerdown', (e) => {
      if (this.isModalOpen() || this.lookPointer) return;
      this.lookPointer = { id: e.pointerId, x: e.clientX, y: e.clientY };
      try { look.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    });
    look.addEventListener('pointermove', (e) => {
      if (!this.lookPointer || this.lookPointer.id !== e.pointerId) return;
      const dx = e.clientX - this.lookPointer.x; const dy = e.clientY - this.lookPointer.y;
      this.lookPointer.x = e.clientX; this.lookPointer.y = e.clientY;
      this.engine.addLook(dx * 1.35, dy * 1.35);
    });
    const endLook = (e: PointerEvent) => { if (this.lookPointer?.id === e.pointerId) this.lookPointer = null; };
    look.addEventListener('pointerup', endLook); look.addEventListener('pointercancel', endLook);

    const base = this.$('joystick'); const knob = this.$('joystick-knob');
    const setJoy = (e: PointerEvent) => {
      const r = base.getBoundingClientRect(); const cx = r.left + r.width / 2; const cy = r.top + r.height / 2;
      const max = r.width * 0.34; let dx = e.clientX - cx; let dy = e.clientY - cy;
      const len = Math.hypot(dx, dy); if (len > max) { dx = (dx / len) * max; dy = (dy / len) * max; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.touchState.strafe = dx / max; this.touchState.forward = -dy / max;
      this.engine.touchMove.x = this.touchState.strafe; this.engine.touchMove.y = this.touchState.forward;
    };
    base.addEventListener('pointerdown', (e) => {
      if (this.isModalOpen()) return;
      this.joyPointer = e.pointerId; try { base.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      setJoy(e); e.preventDefault();
    });
    base.addEventListener('pointermove', (e) => { if (this.joyPointer === e.pointerId) { setJoy(e); e.preventDefault(); } });
    const endJoy = (e: PointerEvent) => {
      if (this.joyPointer !== e.pointerId) return;
      this.joyPointer = null; this.touchState.forward = 0; this.touchState.strafe = 0;
      this.engine.touchMove.x = 0; this.engine.touchMove.y = 0; knob.style.transform = 'translate(0px, 0px)';
    };
    base.addEventListener('pointerup', endJoy); base.addEventListener('pointercancel', endJoy);

    const sprint = this.$('tbtn-sprint');
    const setSprint = (on: boolean) => { this.engine.touchSprint = on; sprint.classList.toggle('held', on); };
    sprint.addEventListener('pointerdown', (e) => { e.preventDefault(); setSprint(true); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => sprint.addEventListener(ev, () => setSprint(false)));
    this.$('tbtn-act').addEventListener('click', () => { if (!this.isModalOpen()) void this.game.doInteract(); });
    this.$('tbtn-crouch').addEventListener('click', () => { if (!this.isModalOpen()) this.game.toggleCrouch(); });
    this.$('tbtn-exit').addEventListener('click', () => { if (!this.isModalOpen()) this.game.exitVehicle(); });
    this.$('tbtn-attack').addEventListener('click', () => { if (!this.isModalOpen()) this.game.playerAttack(); });
    this.$('tbtn-dodge').addEventListener('click', () => { if (!this.isModalOpen()) this.game.playerDodge(); });
    this.$('tbtn-takedown').addEventListener('click', () => { if (!this.isModalOpen()) this.game.playerTakedown(); });
    this.$('tbtn-finish').addEventListener('click', () => { if (!this.isModalOpen()) this.game.playerFinish(); });
    this.$('tbtn-search').addEventListener('click', () => { if (!this.isModalOpen()) this.game.searchCurrent(); });
    const blockBtn = this.$('tbtn-block');
    const setBlock = (on: boolean): void => { this.game.setTouchBlock(on); blockBtn.classList.toggle('held', on); };
    blockBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); setBlock(true); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => blockBtn.addEventListener(ev, () => setBlock(false)));
    window.addEventListener('blur', () => setSprint(false));
  }
}

// @@UI-END@@
