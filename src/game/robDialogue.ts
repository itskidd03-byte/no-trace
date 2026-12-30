// Robbery in conversations (installed once from main.ts, after robbery.ts and bankRob.ts).
//  - Adds a "Rob <name>" choice to every person you talk to.
//  - The bank teller gets "Rob the bank" from bankRob.ts.
//  - Street NPCs already have "Threaten them for money": that choice becomes the rob choice.
// The police stop on the street gets no rob choice.
import type { Game } from './game';

export function installRobDialogue(game: Game): void {
  const g = game as any;
  if (!g || !g.engine) return;
  if (g.__robDialogueInstalled) return;
  g.__robDialogueInstalled = true;
  const C = g.__robbery; if (!C) return;

  const ui = g.ui;
  const origOpenDialogue = ui.openDialogue.bind(ui);
  ui.openDialogue = (opts: any): void => {
    try {
      if (opts && Array.isArray(opts.choices)) {
        const name = String(opts.npcName ?? ''); const role = String(opts.npcRole ?? '');
        const isStop = /police/i.test(role);
        if (!isStop) {
          const ex = opts.choices.find((c: any) => /threaten them for money/i.test(String(c?.label ?? '')));
          if (ex) {
            ex.label = 'Rob them — threaten them for money';
            ex.danger = true;
            ex.desc = 'Rob them at close range. They do not forget your face, and neither do the people around them.';
          } else {
            const special = g.__bankRob?.option?.(name, role) ?? null;
            opts.choices.push(special ?? {
              label: `Rob ${name}`,
              desc: `Take ${name}'s money by force${role ? ' (' + role + ')' : ''}. A weapon makes this go better.`,
              danger: true,
              action: () => C.robNpc(name, role),
            });
          }
        }
      }
    } catch (e) { console.warn('rob dialogue', e); }
    origOpenDialogue(opts);
  };

  g.__robTalk = { origOpenDialogue };
}
