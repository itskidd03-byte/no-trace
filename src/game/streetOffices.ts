// Office hiring for the street life overlay (streetLife.ts): each office floor that is a business lot
// has a hiring manager inside. Talk to them and take a 4-hour office job; the base shift counter then
// appears in the office.
import * as THREE from 'three';
import * as DATA from './data';
import { createHumanoid, type HumanoidRig } from './humanoid';
import { collides } from './worldkit';
import { pushLog } from './state';

/** Offices that hire, and the job each one offers. */
const OFFICE_JOBS: Record<string, { title: string; wage: number }> = {
  atrium_offices: { title: 'Office Assistant', wage: 88 },
  meridian_workspace: { title: 'Administrative Clerk', wage: 82 },
  crosstown_services: { title: 'Claims Clerk', wage: 76 },
  lumen_ent: { title: 'Box Office Assistant', wage: 74 },
  palmer_strip: { title: 'Receptionist', wage: 70 },
};
const DEFAULT_JOB = { title: 'Office Clerk', wage: 72 };

export function installOffices(g: any): { tickOffice: (dt: number) => void; get rig(): HumanoidRig | null } {
  let officeInterior: any = null; let officeRig: HumanoidRig | null = null; let officeRigBid = '';
  const tickOffice = (dt: number): void => {
    if (g.worldMode !== 'interior' || !g.interior) { officeInterior = null; return; }
    if (g.interior !== officeInterior) {
      officeInterior = g.interior; officeRig = null; officeRigBid = '';
      const rt = g.interior; const bid: string = rt.buildingId; const b = (DATA as any).BUILDING_BY_ID[bid];
      if (!b || !b.businessLot || b.kind !== 'office') return;
      if (g.state.jobs[bid]) return; // already hired here: the base work station is in the room
      const hw = rt.bounds.maxX, hd = rt.bounds.maxZ;
      // free spot for the manager near the meeting table area or along the room
      const spots: [number, number][] = [[-2.8, hd * 0.52], [-5.4, 2.9], [0.6, 0.2], [-2.8, 2.9], [2.6, 0.4]];
      let at: [number, number] | null = null;
      for (const [x, z] of spots) {
        if (x < -hw + 0.7 || x > hw - 0.7 || z < -hd + 0.7 || z > hd - 2.2) continue;
        if (collides(rt.colliders, x, z, 0.42, false)) continue;
        if (rt.interactables.some((it: any) => Math.hypot(it.pos.x - x, it.pos.z - z) < 1.2)) continue;
        at = [x, z]; break;
      }
      if (!at) return;
      const def = OFFICE_JOBS[bid] ?? DEFAULT_JOB;
      const look = (DATA as any).ap(1, 'bun', 0x3a251a, 'none', 'round', 0.42, 0.98, true, 'watch', false, false);
      const rig = createHumanoid(look, 'business', 300 + bid.length * 7);
      rig.group.position.set(at[0], 0, at[1]); rig.group.rotation.y = 0; rig.setPose('stand'); rt.root.add(rig.group);
      officeRig = rig; officeRigBid = bid;
      rt.interactables.push({
        id: 'office_hire', label: `Apply for a job — ${def.title} ($${def.wage}/hr)`, pos: new THREE.Vector3(at[0], 1.15, at[1]), radius: 2.4,
        action: () => {
          const s = g.state; const jd = OFFICE_JOBS[bid] ?? DEFAULT_JOB;
          if (s.jobs[bid]) { g.ui.toast('You already work at this office.', 'info'); return; }
          const html = `<p>The hiring manager at <strong>${b.name}</strong> looks you over and slides an application form across the table.</p>
            <p><strong>${jd.title}</strong> · $${jd.wage} an hour · 4-hour shifts.</p>
            <p class="muted">Once you are on the payroll, the shift counter appears in the office. Work shifts there to collect your pay and move up your business career.</p>`;
          g.ui.openChoiceModal({
            kicker: 'Office hiring', title: b.name, html,
            choices: [
              { label: `Take the job — ${jd.title} ($${jd.wage}/hr)`, primary: true, desc: 'Hired on the spot. Start when you like.', action: () => {
                s.jobs[bid] = { placeId: bid, title: jd.title, wage: jd.wage, shiftHours: 4, startedDay: s.time.day };
                pushLog(s, `Hired as ${jd.title} at ${b.name}: $${jd.wage}/hr.`, 'good');
                g.ui.toast(`You have a job: ${jd.title} at ${b.name}.`, 'good');
                g.ui.closeModal(); g.saveAuto();
                g.refreshInterior();
              } },
              { label: 'Not today', action: () => g.ui.closeModal() },
            ],
          });
        },
      });
    }
    if (officeRig && officeRigBid) { officeRig.setPose('stand'); officeRig.update(dt, 0); }
  };
  return { tickOffice, get rig() { return officeRig; } };
}
