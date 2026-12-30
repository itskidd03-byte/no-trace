// Identity and poster notes for new-person IDs (personSystem.ts).
// Adds a "Person records" card to the Identity screen and a note to the wanted poster when the
// player is living as a new person (WICKED or The Long Life).
const esc = (t: string): string => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function installPersonUi(game: any): void {
  const g = game as any;
  if (!g || !g.ui || g.__personUiInstalled) return;
  g.__personUiInstalled = true;
  const ui = g.ui;
  const origIdentity = ui.openIdentity.bind(ui);
  ui.openIdentity = (): void => { origIdentity(); try { identityCard(g); } catch { /* the card is only extra detail */ } };
  const origPoster = typeof g.openPoster === 'function' ? g.openPoster.bind(g) : null;
  if (origPoster) g.openPoster = (siteId: string): void => { origPoster(siteId); try { posterNote(g); } catch { /* the note is only extra detail */ } };
}

function identityCard(g: any): void {
  const ps = g.state.flags?.persons; if (!ps?.people) return;
  const body = g.ui.modalRoot?.querySelector('.modal .modal-body'); if (!body || body.querySelector('.person-card')) return;
  const cur = ps.people[ps.cur]; if (!cur) return;
  const rows = (Object.values(ps.people) as any[]).map((p) => {
    const r = p.record || {};
    const open = (r.crimes || []).filter((c: any) => c.status === 'open').length;
    return `<div class="staff-row"><div class="staff-info"><div class="staff-name">${esc(p.name)} ${p.id === ps.cur ? '<span class="muted" style="font-weight:400">· in use</span>' : ''}</div>`
      + `<div class="staff-meta">${p.kind === 'full' ? 'new person (new face)' : 'original record'} · heat ${Math.round(r.heat || 0)}% · open cases ${open}${r.wanted ? ' · wanted' : ''}${p.linked?.length ? ' · prints linked: ' + esc(p.linked.join(', ')) : ''}</div></div></div>`;
  }).join('');
  const p0 = ps.people.p0;
  const div = document.createElement('div'); div.className = 'card person-card';
  div.innerHTML = `<h4>Person records</h4>${rows}`
    + `<div class="kv"><span class="k">Fingerprints on file</span><span class="v">${ps.prints?.onFile ? `yes · day ${ps.prints.day}` : 'no'}</span></div>`
    + `<div class="hint">${cur.kind === 'full' ? `The wanted posters show ${esc(p0?.name ?? 'the old record')}. Your face does not match them. New crimes add heat to ${esc(cur.name)} only.` : `Posters and records belong to ${esc(p0?.name ?? 'this record')}.`} Only fingerprints taken at an arrest or at booking can join two records. Prints link: ${cur.linked?.length ? esc(cur.linked.join(', ')) : 'none yet'}.</div>`;
  body.insertBefore(div, body.firstChild);
}

function posterNote(g: any): void {
  const ps = g.state.flags?.persons; if (!ps?.people) return;
  const cur = ps.people[ps.cur]; const p0 = ps.people.p0;
  if (!cur || cur.kind !== 'full') return;
  const body = g.ui.modalRoot?.querySelector('.modal .modal-body'); if (!body || body.querySelector('.person-card')) return;
  const div = document.createElement('div'); div.className = 'card person-card';
  div.innerHTML = `<p>This sheet is for the old record: <strong>${esc(p0?.name ?? 'the intake name')}</strong>. You are living as <strong>${esc(cur.name)}</strong> now, with a different face. The photograph does not match you, and nobody who sees it will connect it to you.</p><p class="muted">Only fingerprints taken when you are arrested or booked can join ${esc(cur.name)} to this paper.</p>`;
  body.appendChild(div);
}
