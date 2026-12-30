// Hidden codes on the prison tablet and the home computer. The tablet already takes codes in its
// search bars (Commissary app and order window); this overlay adds the "wicked" code there and puts a
// code field at the top of the home design computer on the home computer. Installed from main.ts.
import type { Game } from './game';
import { applyWicked } from './cheatWicked';

export function installCheatCodes(game: Game): void {
  const g = game as any;
  if (!g || !g.ui || g.__cheatCodesInstalled) return;
  g.__cheatCodesInstalled = true;

  // Every text box on the tablet and the commissary window calls g.commissaryCode(text).
  const origCode: ((raw: string) => string | null) | null = typeof g.commissaryCode === 'function' ? g.commissaryCode.bind(g) : null;
  const runCode = (raw: string): string | null => {
    const code = String(raw ?? '').trim().toLowerCase();
    if (!code) return null;
    if (code === 'wicked') {
      const text = applyWicked(g);
      try { g.ui.toast(text, 'good'); } catch { /* toast is only feedback */ }
      // In prison the order window shows the result as its note; at home the computer box shows it.
      try { if (g.state.player.inPrison) g.openCommissary?.(text); } catch { /* ignore */ }
      try { g.saveAuto(); } catch { /* ignore */ }
      return text;
    }
    return origCode ? origCode(raw) : null;
  };
  g.commissaryCode = runCode;

  // Home computer: add an access-code field to the build-menu modal.
  const ui = g.ui;
  const origDesign: ((vm: any) => void) | null = typeof ui.openHomeDesign === 'function' ? ui.openHomeDesign.bind(ui) : null;
  if (origDesign) {
    ui.openHomeDesign = (vm: any): void => {
      origDesign(vm);
      window.setTimeout(() => addComputerBox(g), 0);
    };
  }

  // Debug handle for checks in the browser console.
  g.__cheatCodes = { run: runCode, wicked: () => applyWicked(g) };
}

/** Put a small access-code card at the top of the open home computer modal. */
function addComputerBox(g: any): void {
  const root = g.ui.modalRoot as HTMLElement | undefined; if (!root) return;
  if (root.querySelector('.cheat-box')) return;
  const body = root.querySelector('.modal .modal-body') as HTMLElement | null; if (!body) return;
  const box = document.createElement('div');
  box.className = 'card cheat-box';
  box.innerHTML = '<h4>Terminal access code</h4>'
    + '<div class="field"><label for="cheat-code">Code</label>'
    + '<input id="cheat-code" type="text" maxlength="24" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Enter an access code…" /></div>'
    + '<div class="hint cheat-note">Old terminal software. Some codes still work.</div>';
  const input = box.querySelector('input') as HTMLInputElement;
  const note = box.querySelector('.cheat-note') as HTMLElement;
  body.insertBefore(box, body.firstChild);
  let busy = false;
  const submit = (): void => {
    if (busy) return;
    const raw = input.value; if (!raw.trim()) return;
    let res: string | null = null;
    try { res = g.commissaryCode(raw); } catch (e) { res = 'The terminal rejects that code.'; console.warn('cheat code', e); }
    if (res === null) return; // not a code yet: let the player keep typing
    busy = true; input.value = ''; note.textContent = res; note.classList.add('good');
    window.setTimeout(() => { busy = false; }, 350);
  };
  input.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') { e.preventDefault(); submit(); }
  });
  input.addEventListener('input', submit);
  input.addEventListener('focus', () => { window.setTimeout(() => input.focus(), 0); });
}
