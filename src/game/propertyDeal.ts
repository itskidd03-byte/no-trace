// Property deals overlay (installed from main.ts): business premises can be leased or bought outright,
// and a leased premises can be bought out later. Homes and registrations can be paid from cash or from
// the bank account. A home offer and the estate map offer the same choices. Big files are not changed.
import type { Game } from './game';
import * as DATA from './data';
import * as CAR from './career';
import * as AM from './manhuntAi';
import { businessNameSuggestion } from './systems';
import { pushLog } from './state';

type Pay = 'cash' | 'bank';

const esc = (t: string): string => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
const money = (n: number): string => '$' + Math.round(Number(n) || 0).toLocaleString('en-US');
const money2 = (n: number): string => '$' + (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const isHome = (b: any): boolean => b.interior === 'house' || b.interior === 'apartment' || b.kind === 'house' || b.kind === 'apartment';

/** Sale price of a commercial lot: 48 weeks of its lease rent, rounded to the nearest $100. */
export function lotPrice(b: any): number {
  if (typeof b?.businessPrice === 'number' && b.businessPrice > 0) return Math.round(b.businessPrice);
  const rent = Number(b?.businessRent ?? 500);
  return Math.max(1000, Math.round(rent * 48 / 100) * 100);
}

/** True when the player holds the deed of this building. */
export function ownedBuilding(g: any, buildingId: string): any {
  return g.state.properties.find((p: any) => p.buildingId === buildingId && p.mode === 'owned');
}

function newProp(g: any, b: any, mode: 'owned' | 'rent', weeklyCost: number, purchasePrice: number): any {
  return {
    id: 'prop' + Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36),
    buildingId: b.id, name: b.name, mode, weeklyCost, purchasePrice,
    sinceDay: g.state.time.day, furniture: [], missedPayments: 0, safeLevel: 0,
  };
}

export function installPropertyDeal(game: Game): void {
  const g = game as any;
  if (!g || !g.ui || g.__propertyDealInstalled) return;
  g.__propertyDealInstalled = true;
  const ui = g.ui;

  const canPay = (pay: Pay, amount: number): boolean => {
    const p = g.state.player;
    if (amount <= 0) return true;
    return pay === 'bank' ? p.bank >= amount : p.cash >= amount;
  };
  const payFrom = (pay: Pay, amount: number): boolean => {
    const p = g.state.player;
    if (amount <= 0) return true;
    if (!canPay(pay, amount)) return false;
    if (pay === 'bank') p.bank -= amount; else p.cash -= amount;
    return true;
  };
  const payName = (pay: Pay): string => pay === 'bank' ? 'bank account' : 'cash';
  const hideSign = (buildingId: string): void => {
    const sign = g.cityWorld?.listingSigns?.[buildingId]; if (sign) sign.visible = false;
  };

  // ── Buy or rent a home (with cash or from the bank account) ─────────────
  const buyHome = (b: any, pay: Pay): { ok: boolean; msg: string } => {
    const s = g.state; const p = s.player;
    if (s.properties.some((x: any) => x.buildingId === b.id)) return { ok: false, msg: 'You already have the keys to this place.' };
    const price = Number(b.price ?? 0); if (price <= 0) return { ok: false, msg: 'This home is not for sale.' };
    if (!payFrom(pay, price)) return { ok: false, msg: `${b.name} costs ${money(price)}. Your ${payName(pay)} is ${money(pay === 'bank' ? p.bank : p.cash)}.` };
    s.properties.push(newProp(g, b, 'owned', 0, price));
    s.stats.propertiesBought++;
    AM.markProgress(s.expansion.adaptive, s.time.day, 'property');
    hideSign(b.id);
    try { g.syncHomeExteriors?.(); } catch { /* street look is optional */ }
    pushLog(s, `Bought ${b.name} for ${money(price)} from your ${payName(pay)}.`, 'money');
    g.saveAuto();
    return { ok: true, msg: `You own ${b.name}. The door is yours now.` };
  };

  const rentHome = (b: any, pay: Pay): { ok: boolean; msg: string } => {
    const s = g.state; const p = s.player;
    if (s.properties.some((x: any) => x.buildingId === b.id)) return { ok: false, msg: 'You already have the keys to this place.' };
    const rent = Number(b.rent ?? 0); if (rent <= 0) return { ok: false, msg: 'This home is not for rent.' };
    if (!payFrom(pay, rent)) return { ok: false, msg: `The first week costs ${money(rent)}. Your ${payName(pay)} is ${money(pay === 'bank' ? p.bank : p.cash)}.` };
    s.properties.push(newProp(g, b, 'rent', rent, Number(b.price ?? 0)));
    AM.markProgress(s.expansion.adaptive, s.time.day, 'property');
    hideSign(b.id);
    try { g.syncHomeExteriors?.(); } catch { /* street look is optional */ }
    pushLog(s, `Rented ${b.name} at ${money(rent)}/week, first week from your ${payName(pay)}.`, 'info');
    g.saveAuto();
    return { ok: true, msg: `You have the keys to ${b.name}.` };
  };

  // ── Buy out a leased building or a rented home ─────────────────────────
  const buyoutBuilding = (buildingId: string, pay: Pay): { ok: boolean; msg: string } => {
    const s = g.state; const p = s.player; const b = (DATA.BUILDING_BY_ID as any)[buildingId];
    if (!b) return { ok: false, msg: 'That building does not exist.' };
    if (ownedBuilding(g, buildingId)) return { ok: false, msg: 'You already own this building.' };
    const price = lotPrice(b);
    if (!payFrom(pay, price)) return { ok: false, msg: `Buying ${b.name} costs ${money(price)}. Your ${payName(pay)} is ${money(pay === 'bank' ? p.bank : p.cash)}.` };
    s.properties.push(newProp(g, b, 'owned', 0, price));
    s.stats.propertiesBought++;
    const biz = s.businesses.find((x: any) => x.buildingId === buildingId);
    if (biz) { biz.weeklyRent = 0; biz.ledger.unshift({ day: s.time.day, label: 'Bought the building — no more rent', amount: 0 }); }
    AM.markProgress(s.expansion.adaptive, s.time.day, 'property');
    hideSign(buildingId);
    try { g.syncHomeExteriors?.(); } catch { /* street look is optional */ }
    pushLog(s, `Bought ${b.name} for ${money(price)} from your ${payName(pay)}.${biz ? ' The business pays no weekly rent.' : ''}`, 'money');
    g.saveAuto();
    return { ok: true, msg: `You own ${b.name} now.${biz ? ' The business pays no weekly rent.' : ''}` };
  };

  const buyoutHome = (propId: string, pay: Pay): { ok: boolean; msg: string } => {
    const s = g.state; const prop = s.properties.find((x: any) => x.id === propId);
    if (!prop) return { ok: false, msg: 'That property is not yours.' };
    if (prop.mode === 'owned') return { ok: false, msg: 'You already own this home.' };
    const price = Number(prop.purchasePrice ?? 0);
    if (price <= 0) return { ok: false, msg: 'This home has no sale price.' };
    if (!payFrom(pay, price)) return { ok: false, msg: `${prop.name} costs ${money(price)}. Your ${payName(pay)} is ${money(pay === 'bank' ? g.state.player.bank : g.state.player.cash)}.` };
    prop.mode = 'owned'; prop.weeklyCost = 0; prop.missedPayments = 0;
    s.stats.propertiesBought++;
    pushLog(s, `Bought ${prop.name} for ${money(price)} from your ${payName(pay)}. No more rent.`, 'money');
    g.saveAuto();
    return { ok: true, msg: `You own ${prop.name} now. No more weekly rent.` };
  };

  // ── Register a business: lease or buy the premises, pay by cash or bank ──
  const foundBusiness = (buildingId: string, rawName: string, typeId: string, logo: string, opts: any = {}): { ok: boolean; msg: string } => {
    const s = g.state; const b = (DATA.BUILDING_BY_ID as any)[buildingId];
    if (!b || !b.businessLot) return { ok: false, msg: 'This is not a commercial unit.' };
    if (s.businesses.some((x: any) => x.buildingId === buildingId)) return { ok: false, msg: 'There is already a registered business at this address.' };
    const t = (DATA.BUSINESS_TYPES as any[]).find((x) => x.id === typeId); if (!t) return { ok: false, msg: 'That kind of business cannot be registered here.' };
    if (t.id === 'lawfirm' && !CAR.canOpenLawFirm(s.expansion.career)) return { ok: false, msg: 'The bar association will not register a law practice for you yet. Study law and reach the rank of Associate first.' };
    const name = rawName.trim().slice(0, 34); if (name.length < 2) return { ok: false, msg: 'Give the business a real name.' };
    const pay: Pay = opts?.pay === 'bank' ? 'bank' : 'cash';
    const alreadyOwned = !!ownedBuilding(g, buildingId);
    const buy = alreadyOwned || opts?.mode === 'buy';
    const premises = buy && !alreadyOwned ? lotPrice(b) : 0;
    const total = t.licenseFee + premises;
    if (!payFrom(pay, total)) return { ok: false, msg: `Registration needs ${money(total)} from your ${payName(pay)}.` };
    if (premises > 0) {
      s.properties.push(newProp(g, b, 'owned', 0, premises));
      s.stats.propertiesBought++;
      try { g.syncHomeExteriors?.(); } catch { /* street look is optional */ }
    }
    s.businessIds++;
    const rent = buy ? 0 : (b.businessRent ?? 200);
    const biz: any = {
      id: 'biz' + s.businessIds, name, type: t.id, buildingId, logo: typeof logo === 'string' && logo.startsWith('data:image/') ? logo.slice(0, 40000) : '',
      capital: 0, price: t.basePrice, inventory: Math.floor(t.maxInventory * 0.3), maxInventory: t.maxInventory, quality: 50, reputation: 30,
      equipmentLevel: 0, decorLevel: 0, employees: [], foundedDay: s.time.day, lastSettledDay: s.time.day - 1, totalRevenue: 0, totalExpenses: 0, ledger: [], weeklyRent: rent,
    };
    s.businesses.push(biz); s.stats.businessesFounded++;
    AM.markProgress(s.expansion.adaptive, s.time.day, 'business');
    hideSign(buildingId);
    const how = buy ? (premises > 0 ? `Bought the building for ${money(premises)}. ` : 'Building already owned. ') : `Leased at ${money(rent)}/week. `;
    pushLog(s, `Registered ${name} (${t.name}) at ${b.name}. ${how}License fee ${money(t.licenseFee)} paid from your ${payName(pay)}.`, 'good');
    g.saveAuto();
    return { ok: true, msg: `${name} is registered. Add capital, fill the stock, and hire staff from the terminal.` };
  };

  // ── Registration screen (own property shadows the base private method) ──
  const openRegistration = (buildingId: string): void => {
    const s = g.state; const p = s.player; const b = (DATA.BUILDING_BY_ID as any)[buildingId];
    if (!b || !b.businessLot) { ui.toast('There is no commercial terminal here.', 'info'); return; }
    const types = DATA.BUSINESS_TYPES as any[];
    const owned = !!ownedBuilding(g, buildingId);
    const price = lotPrice(b);
    const rent = Number(b.businessRent ?? 0);
    let selected = types[0];
    const selHtml = types.map((t) => `<option value="${esc(t.id)}">${esc(t.name)} — license ${money(t.licenseFee)}</option>`).join('');
    const modeField = owned ? '' : `<div class="field"><label for="reg-mode">Premises</label><select id="reg-mode"><option value="lease">Lease — ${money(rent)} per week</option><option value="buy">Buy outright — ${money(price)}</option></select></div>`;
    const body = `
      <div class="story-text"><p>This unit is empty. A commercial terminal can register a business here, hold its license, and keep its accounts. You can lease the premises or buy the building outright. The license fee is paid once. Stock, staff and equipment are yours to arrange.</p></div>
      <div class="form-grid">
        <div class="field"><label for="reg-type">Kind of business</label><select id="reg-type">${selHtml}</select></div>
        <div class="field"><label for="reg-name">Business name</label><input type="text" id="reg-name" maxlength="34" value="${esc(businessNameSuggestion(selected.id, s))}" /></div>
        ${modeField}
        <div class="field"><label for="reg-pay">Pay from</label><select id="reg-pay"><option value="cash">Cash (${money2(p.cash)})</option><option value="bank">Bank account (${money2(p.bank)})</option></select></div>
      </div>
      <div class="notice" id="reg-desc"></div>
      <div class="card"><h4>Logo</h4>${ui.logoEditorHtml(businessNameSuggestion(selected.id, s).slice(0, 2).toUpperCase())}</div>
      <div class="stat-grid">
        <div class="stat"><span class="sl">Cash</span><span class="sv sm">${money2(p.cash)}</span></div>
        <div class="stat"><span class="sl">Bank account</span><span class="sv sm">${money2(p.bank)}</span></div>
        <div class="stat"><span class="sl">License fee</span><span class="sv" id="reg-fee">${money(selected.licenseFee)}</span></div>
        <div class="stat"><span class="sl">Premises</span><span class="sv sm" id="reg-prem">${owned ? 'Owned — $0' : money(price)}</span></div>
        <div class="stat"><span class="sl">Total due now</span><span class="sv" id="reg-total">${money(selected.licenseFee)}</span></div>
        <div class="stat"><span class="sl">Weekly rent</span><span class="sv sm" id="reg-rent">${money(rent)} / week</span></div>
        <div class="stat"><span class="sl">Starter stock</span><span class="sv sm" id="reg-stock">30% included</span></div>
      </div>
      <div class="hint">If you buy the building, the business pays no weekly rent and the deed is yours. If you lease, the rent is taken from the business account each day with its other costs. The business starts with three tenths of its stock capacity included in the license.</div>
      <div class="btn-row end"><button class="btn" data-close>Not now</button><button class="btn primary" id="reg-submit">Register business</button></div>`;
    ui.modalShell('Management Terminal', 'Register a business', body, { xwide: true, desc: `${b.name} · available commercial unit` });
    const typeSel = ui.$('reg-type') as HTMLSelectElement; const nameInp = ui.$('reg-name') as HTMLInputElement;
    const modeSel = ui.$('reg-mode') as HTMLSelectElement | null; const paySel = ui.$('reg-pay') as HTMLSelectElement;
    const descEl = ui.$('reg-desc'); const feeEl = ui.$('reg-fee'); const premEl = ui.$('reg-prem'); const totalEl = ui.$('reg-total'); const rentEl = ui.$('reg-rent'); const submit = ui.$('reg-submit') as HTMLButtonElement;
    const totalDue = (): number => {
      const buy = owned || modeSel?.value === 'buy';
      return selected.licenseFee + (buy && !owned ? price : 0);
    };
    const sync = (): void => {
      selected = types.find((t) => t.id === typeSel.value) ?? types[0];
      descEl.innerHTML = `<strong>${esc(selected.name)}.</strong> ${esc(selected.description)} Needs about ${selected.staffNeeded} staff member${selected.staffNeeded === 1 ? '' : 's'}; typical price ${money(selected.basePrice)}; unit cost ${money2(selected.unitCost)}.`;
      feeEl.textContent = money(selected.licenseFee);
      const buy = owned || modeSel?.value === 'buy';
      premEl.textContent = owned ? 'Owned — $0' : buy ? `${money(price)} (buy)` : `Lease ${money(rent)}/wk`;
      totalEl.textContent = money(totalDue());
      rentEl.textContent = buy ? 'None' : `${money(rent)} / week`;
      const textInp = ui.$('logo-text') as HTMLInputElement | null;
      if (textInp && !textInp.dataset.touched) textInp.value = nameInp.value.trim().slice(0, 2).toUpperCase();
      submit.disabled = !canPay(paySel.value === 'bank' ? 'bank' : 'cash', totalDue());
    };
    typeSel.addEventListener('change', () => { nameInp.value = businessNameSuggestion(typeSel.value, s); sync(); const t = ui.$('logo-text') as HTMLInputElement; if (t) { delete t.dataset.touched; t.value = nameInp.value.slice(0, 2).toUpperCase(); t.dispatchEvent(new Event('input')); } });
    nameInp.addEventListener('input', () => { const t = ui.$('logo-text') as HTMLInputElement | null; if (t && !t.dataset.touched) { t.value = nameInp.value.trim().slice(0, 2).toUpperCase(); t.dispatchEvent(new Event('input')); } });
    modeSel?.addEventListener('change', sync); paySel.addEventListener('change', sync);
    const logoText = ui.$('logo-text') as HTMLInputElement; logoText.addEventListener('input', () => { logoText.dataset.touched = '1'; });
    ui.initLogoEditor();
    sync();
    submit.addEventListener('click', () => {
      const name = nameInp.value.trim();
      if (name.length < 2) { ui.toast('Give the business a real name.', 'bad'); return; }
      const res = g.foundBusiness(buildingId, name, selected.id, ui.logoDataUrl(), { mode: modeSel?.value === 'buy' ? 'buy' : 'lease', pay: paySel.value === 'bank' ? 'bank' : 'cash' });
      ui.toast(res.msg, res.ok ? 'good' : 'bad');
      if (res.ok) { ui.bizTab = 'overview'; ui.openBusinessComputer(buildingId); }
    });
  };

  // ── Premises card on the management terminal: buy out a lease ───────────
  const addPremisesCard = (buildingId: string): void => {
    const s = g.state; const p = s.player;
    const root = ui.modalRoot; if (!root) return;
    const body = root.querySelector('.modal .modal-body') as HTMLElement | null; if (!body || body.querySelector('.nt-premises')) return;
    const biz = s.businesses.find((x: any) => x.buildingId === buildingId); if (!biz) return;
    const b = (DATA.BUILDING_BY_ID as any)[buildingId]; if (!b) return;
    const owned = !!ownedBuilding(g, buildingId);
    const price = lotPrice(b);
    const card = document.createElement('div'); card.className = 'card nt-premises';
    card.innerHTML = `<h4>Premises · ${esc(b.name)}</h4>` +
      `<div class="kv"><span class="k">Status</span><span class="v">${owned ? 'Owned — no weekly rent' : `Leased — ${money(biz.weeklyRent)} per week`}</span></div>` +
      (owned ? '<div class="hint">The building is yours. The business pays no rent.</div>' :
        `<div class="hint">Buy the building and the business stops paying rent. Price ${money(price)}. Your cash: ${money2(p.cash)} · bank: ${money2(p.bank)}.</div>` +
        `<div class="btn-row" style="margin-top:8px"><button class="btn sm primary" data-nt-buyout="${esc(buildingId)}" data-nt-pay="cash" ${p.cash < price ? 'disabled' : ''}>Buy with cash ${money(price)}</button>` +
        `<button class="btn sm" data-nt-buyout="${esc(buildingId)}" data-nt-pay="bank" ${p.bank < price ? 'disabled' : ''}>Buy from bank ${money(price)}</button></div>`);
    const head = body.querySelector('.biz-head');
    if (head && head.nextSibling) body.insertBefore(card, head.nextSibling); else body.insertBefore(card, body.firstChild);
    card.querySelectorAll<HTMLElement>('[data-nt-buyout]').forEach((btn) => btn.addEventListener('click', () => {
      const pay: Pay = btn.dataset.ntPay === 'bank' ? 'bank' : 'cash';
      const res = buyoutBuilding(buildingId, pay);
      ui.toast(res.msg, res.ok ? 'good' : 'bad');
      if (res.ok) ui.openBusinessComputer(buildingId);
    }));
  };

  // ── Shadow the game methods ─────────────────────────────────────────────
  g.foundBusiness = foundBusiness;
  g.openPropertyOffer = (b: any): void => {
    const s = g.state; const p = s.player;
    const price = Number(b.price ?? 0); const rent = Number(b.rent ?? 0);
    const finish = (prop: any, logText: string, kind: string, toastText: string): void => {
      s.properties.push(prop);
      AM.markProgress(s.expansion.adaptive, s.time.day, 'property');
      hideSign(b.id);
      try { g.syncHomeExteriors?.(); } catch { /* street look is optional */ }
      pushLog(s, logText, kind as any);
      ui.toast(toastText, 'good');
      g.saveAuto();
      void g.enterInterior(b.id);
    };
    const choices: any[] = [];
    if (price > 0) {
      choices.push({ label: `Buy outright with cash — ${money(price)}`, desc: `Your cash: ${money2(p.cash)}. No weekly cost. The deed is yours.`, primary: p.cash >= price, disabled: p.cash < price,
        action: () => { ui.closeModal(); if (!payFrom('cash', price)) return; s.stats.propertiesBought++; finish(newProp(g, b, 'owned', 0, price), `Bought ${b.name} for ${money(price)} from your cash.`, 'money', `You own ${b.name}. The door is yours now.`); } });
      choices.push({ label: `Buy outright from bank — ${money(price)}`, desc: `Your bank account: ${money2(p.bank)}. No weekly cost. The deed is yours.`, disabled: p.bank < price,
        action: () => { ui.closeModal(); if (!payFrom('bank', price)) return; s.stats.propertiesBought++; finish(newProp(g, b, 'owned', 0, price), `Bought ${b.name} for ${money(price)} from your bank account.`, 'money', `You own ${b.name}. The door is yours now.`); } });
    }
    if (rent > 0) {
      choices.push({ label: `Rent — ${money(rent)} per week, first week from cash`, desc: `Your cash: ${money2(p.cash)}. Rent is collected every seven days from your bank, then cash.`, disabled: p.cash < rent,
        action: () => { ui.closeModal(); if (!payFrom('cash', rent)) return; finish(newProp(g, b, 'rent', rent, price), `Rented ${b.name} at ${money(rent)}/week, first week from cash.`, 'info', `You have the keys to ${b.name}.`); } });
      choices.push({ label: `Rent — ${money(rent)} per week, first week from bank`, desc: `Your bank account: ${money2(p.bank)}. Rent is collected every seven days from your bank, then cash.`, disabled: p.bank < rent,
        action: () => { ui.closeModal(); if (!payFrom('bank', rent)) return; finish(newProp(g, b, 'rent', rent, price), `Rented ${b.name} at ${money(rent)}/week, first week from your bank account.`, 'info', `You have the keys to ${b.name}.`); } });
    }
    choices.push({ label: 'Walk away', action: () => ui.closeModal() });
    ui.openChoiceModal({
      kicker: 'For sale' + (rent ? ' · for rent' : ''), title: b.name,
      html: `<p>${g.escapeHtml(b.description)}</p><p>${price ? `<strong>Sale price:</strong> ${money(price)}` : ''}${rent ? ` &nbsp;·&nbsp; <strong>Rent:</strong> ${money(rent)} per week` : ''}</p><p class="muted">${g.escapeHtml(b.district)}. A home is a door that locks, a bed you chose, and an address you can give people — or not give them. You can pay from cash or from your bank account.</p>`,
      choices, wide: true,
    });
  };

  // Registration screen for the terminal and the home computer.
  ui.openBusinessRegistration = openRegistration;
  const origBizOpen = ui.openBusinessComputer.bind(ui);
  ui.openBusinessComputer = (buildingId: string): any => {
    const out = origBizOpen(buildingId);
    try { addPremisesCard(buildingId); } catch (e) { console.warn('premises card', e); }
    return out;
  };

  // ── Estate map: show buy prices and buy-out buttons ─────────────────────
  const enhanceEstate = (): void => {
    const root = ui.modalRoot; if (!root) return;
    const card = root.querySelector('.estate-map') as HTMLElement | null; if (!card || card.dataset.ntDone) return;
    card.dataset.ntDone = '1';
    const s = g.state; const p = s.player;
    const BY = DATA.BUILDING_BY_ID as Record<string, any>;
    const list = Object.values(BY);
    const rows = Array.from(card.querySelectorAll('.kv')) as HTMLElement[];
    for (const row of rows) {
      const k = row.querySelector('.k'); const v = row.querySelector('.v'); if (!k || !v) continue;
      const kText = k.textContent ?? '';
      const b = list.find((x) => kText === x.name || kText.startsWith(x.name + ' '));
      if (!b || !b.businessLot) continue;
      const biz = s.businesses.find((x: any) => x.buildingId === b.id);
      const ownedProp = ownedBuilding(g, b.id);
      if (!biz) {
        const muted = v.querySelector('.muted');
        if (muted && !/Buy /.test(muted.textContent ?? '')) muted.textContent = `Buy ${money(lotPrice(b))} · ${muted.textContent}`;
      } else if (!ownedProp && !v.querySelector('[data-nt-bizman]')) {
        const price = lotPrice(b);
        const acts = document.createElement('span'); acts.style.cssText = 'display:inline-flex;gap:6px;flex-wrap:wrap;justify-content:flex-end';
        acts.innerHTML = `<button class="btn sm" data-nt-bizman="${esc(b.id)}">Manage</button>` +
          `<button class="btn sm primary" data-nt-buyout="${esc(b.id)}" data-nt-pay="cash" ${p.cash < price ? 'disabled' : ''}>Buy cash ${money(price)}</button>` +
          `<button class="btn sm" data-nt-buyout="${esc(b.id)}" data-nt-pay="bank" ${p.bank < price ? 'disabled' : ''}>Buy bank</button>`;
        v.appendChild(acts);
      }
    }
    for (const prop of s.properties) {
      if (prop.mode === 'owned' || Number(prop.purchasePrice ?? 0) <= 0) continue;
      const b = BY[prop.buildingId]; if (!b) continue;
      if (b.businessLot && s.businesses.some((x: any) => x.buildingId === b.id)) continue;
      const row = rows.find((r) => { const kk = r.querySelector('.k'); return !!kk && (kk.textContent ?? '').startsWith(prop.name) && !!r.querySelector('[data-estate-giveup],[data-estate-act]'); });
      if (!row) continue; const v = row.querySelector('.v'); if (!v || v.querySelector('[data-nt-buyprop]')) continue;
      const price = Number(prop.purchasePrice);
      const grp = document.createElement('span'); grp.style.cssText = 'display:inline-flex;gap:6px;flex-wrap:wrap;justify-content:flex-end';
      grp.innerHTML = `<button class="btn sm primary" data-nt-buyprop="${esc(prop.id)}" data-nt-pay="cash" ${p.cash < price ? 'disabled' : ''}>Buy home cash ${money(price)}</button>` +
        `<button class="btn sm" data-nt-buyprop="${esc(prop.id)}" data-nt-pay="bank" ${p.bank < price ? 'disabled' : ''}>Buy home bank</button>`;
      v.appendChild(grp);
    }
    card.addEventListener('click', (ev) => {
      const t = ev.target as HTMLElement | null; if (!t || !t.closest) return;
      const man = t.closest('[data-nt-bizman]') as HTMLElement | null;
      if (man) { const id = man.dataset.ntBizman ?? ''; ui.closeModal(); ui.openBusinessComputer(id); return; }
      const buy = t.closest('[data-nt-buyout]') as HTMLElement | null;
      if (buy) {
        const id = buy.dataset.ntBuyout ?? ''; const pay: Pay = buy.dataset.ntPay === 'bank' ? 'bank' : 'cash';
        ui.closeModal(); const res = buyoutBuilding(id, pay); ui.toast(res.msg, res.ok ? 'good' : 'bad'); ui.openMap(); return;
      }
      const bp = t.closest('[data-nt-buyprop]') as HTMLElement | null;
      if (bp) {
        const pid = bp.dataset.ntBuyprop ?? ''; const pay: Pay = bp.dataset.ntPay === 'bank' ? 'bank' : 'cash';
        ui.closeModal(); const res = buyoutHome(pid, pay); ui.toast(res.msg, res.ok ? 'good' : 'bad'); ui.openMap(); return;
      }
    });
  };

  const origOpenMap = ui.openMap.bind(ui);
  ui.openMap = (): void => { origOpenMap(); try { enhanceEstate(); } catch (e) { console.warn('estate enhance', e); } };

  g.__propertyDeal = {
    lotPrice, buyHome, rentHome, buyoutBuilding, buyoutHome, foundBusiness,
  };
}
