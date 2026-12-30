// Eastgate work (installed by eastServices.ts): a staff desk in the Eastgate Workshop and the Eastgate Depot.
// Use the desk to take a 4-hour shift. The base game adds the shift counter once you are on the staff.
import * as THREE from 'three';
import * as DATA from './data';
import { addCollider, boxMesh, std } from './worldkit';
import { pushLog } from './state';

export const EAST_WORK: Record<string, { title: string; wage: number }> = {
  eastgate_workshop: { title: 'Workshop Hand', wage: 80 },
  eastgate_depot: { title: 'Warehouse Operative', wage: 86 },
};

export function installEastWork(g: any): void {
  if (!g || !g.engine || g.__eastWorkInstalled) return; g.__eastWorkInstalled = true;
  const addDesk = (rt: any, bid: string): void => {
    if (g.state.jobs[bid] || g.state.businesses.some((b: any) => b.buildingId === bid)) return;
    if (rt.interactables.some((it: any) => it.id === 'east_staff_desk')) return;
    const bld = (DATA.BUILDING_BY_ID as any)[bid]; if (!bld) return;
    const hw = rt.bounds.maxX, hd = rt.bounds.maxZ; let at: [number, number] | null = null;
    for (const [x, z] of [[-3.2, hd * 0.45], [-5.2, 2.6], [0.6, 0.2], [-2.8, 2.6], [2.6, 0.4]] as [number, number][]) {
      if (x < -hw + 1.0 || x > hw - 1.0 || z < -hd + 1.0 || z > hd - 2.4) continue;
      if (rt.interactables.some((it: any) => it.pos && Math.hypot(it.pos.x - x, it.pos.z - z) < 1.4)) continue;
      at = [x, z]; break;
    }
    if (!at) return;
    const jd = EAST_WORK[bid]; const [x, z] = at;
    const wood = std(0x6b5138, 0.85); const steel = std(0x3a3f45, 0.55, 0.45);
    const desk = new THREE.Group(); desk.name = 'nt:staffDesk'; desk.position.set(x, 0, z); rt.root.add(desk);
    desk.add(boxMesh(1.7, 0.08, 0.75, 0, 0.86, 0, wood)); desk.add(boxMesh(1.5, 0.82, 0.1, 0, 0.43, 0.3, steel));
    desk.add(boxMesh(0.34, 0.04, 0.26, 0.45, 0.92, 0.02, std(0xe8e2d4, 0.7), false)); desk.add(boxMesh(0.06, 0.16, 0.06, 0.54, 1.0, 0.16, std(0x2c3238, 0.6), false));
    addCollider(rt.colliders, x - 0.9, x + 0.9, z - 0.42, z + 0.38, { cam: false });
    rt.interactables.push({
      id: 'east_staff_desk', label: 'Staff desk: ' + jd.title + ', $' + jd.wage + ' an hour', pos: new THREE.Vector3(x, 1.1, z + 0.9), radius: 2.4,
      action: () => {
        const s = g.state;
        const html = '<p>A staff notice on the desk at <strong>' + bld.name + '</strong> lists one open post.</p><p><strong>' + jd.title + '</strong>: $' + jd.wage + ' an hour, 4-hour shifts.</p>' +
          '<p class="muted">After you sign, the shift counter appears in the building. Work shifts there to get your pay.</p>';
        g.ui.openChoiceModal({ kicker: 'Staff desk', title: bld.name, html, choices: [
          { label: 'Sign up: ' + jd.title, primary: true, desc: 'Start when you like.', action: () => {
            if (s.jobs[bid]) { g.ui.toast('You already work here.', 'info'); return; }
            s.jobs[bid] = { placeId: bid, title: jd.title, wage: jd.wage, shiftHours: 4, startedDay: s.time.day };
            pushLog(s, 'Started as ' + jd.title + ' at ' + bld.name + ': $' + jd.wage + '/hr.', 'good');
            g.ui.toast('You work at ' + bld.name + ' now: ' + jd.title + '.', 'good');
            g.ui.closeModal(); try { g.saveAuto(); } catch { /* ignore */ } g.refreshInterior();
          } },
          { label: 'Not today', action: () => g.ui.closeModal() },
        ] });
      },
    });
  };
  let lastRt: any = null; let placed: any = null;
  const tick = (): void => {
    const rt = g.worldMode === 'interior' ? g.interior : null;
    if (rt === lastRt) return; lastRt = rt; placed = null; if (!rt) return;
    try { if (rt.buildingId && EAST_WORK[rt.buildingId]) { addDesk(rt, rt.buildingId); const it = rt.interactables.find((x: any) => x.id === 'east_staff_desk'); if (it) placed = { buildingId: rt.buildingId, pos: it.pos }; } } catch (e) { console.warn('east work', e); }
  };
  const origUpdate = g.update.bind(g);
  g.update = (dt: number): void => { origUpdate(dt); tick(); };
  g.__eastWork = { work: EAST_WORK, get desk() { return placed; } };
}
