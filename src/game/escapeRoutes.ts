import type { EscapeExpansionState, EscapeRouteProgress, StepVariantState } from './types';
import type { ToolSkill } from './escapeTools';

// ── Twelve discoverable escape routes ────────────────────────────────────
// Each route has 6–7 sequential steps. Every step has a primary variant ('a') and an alternate
// bypass ('b'). A failed attempt permanently reinforces the variant the player was working on;
// when both variants of a step are sealed, the route ends there for good.
// All content is fictional game fiction: doors, props and social puzzles inside a game world.

export interface EscapeStepDef {
  id: string;
  route: string;
  step: number;
  variant: 'a' | 'b';
  anchor: string;
  label: string;
  observe: string;
  text: string;
  risk: number;
  /** A tool skill the bag must cover. Any tool with the skill works; the player is never told which one. */
  needSkill?: ToolSkill;
  needTrust?: { npc: string; trust: number };
  hours?: [number, number];
  final?: boolean;
  /** Item put into the bag when the step succeeds. */
  gives?: string;
}

export interface EscapeRouteDef {
  id: string;
  archetype: string;
  exit: string;
  steps: EscapeStepDef[];
}

type StepExtra = { needSkill?: ToolSkill; needTrust?: { npc: string; trust: number }; hours?: [number, number]; final?: boolean; gives?: string };
type StepInput = [anchor: string, label: string, observe: string, text: string, risk: number, extra?: StepExtra];

function step(routeId: string, n: number, v: 'a' | 'b', inp: StepInput): EscapeStepDef {
  const [anchor, label, observe, text, risk, extra] = inp;
  const def: EscapeStepDef = { id: `${routeId}:${n}:${v}`, route: routeId, step: n, variant: v, anchor, label, observe, text, risk };
  if (extra) {
    if (extra.needSkill) def.needSkill = extra.needSkill;
    if (extra.needTrust) def.needTrust = extra.needTrust;
    if (extra.hours) def.hours = extra.hours;
    if (extra.final) def.final = true;
    if (extra.gives) def.gives = extra.gives;
  }
  return def;
}

function route(id: string, archetype: string, exit: string, pairs: [StepInput, StepInput][]): EscapeRouteDef {
  const steps: EscapeStepDef[] = [];
  pairs.forEach(([a, b], i) => { steps.push(step(id, i, 'a', a), step(id, i, 'b', b)); });
  return { id, archetype, exit, steps };
}

export const ROUTES: EscapeRouteDef[] = [
  // ── 1. Underground Escape ─────────────────────────────────────────────
  // Tools here: break through plates and brick, turn bolts and collars, pry grates, pick padlocks, dig out rubble, light.
  route('underground', 'Underground Escape', 'the old service drains under the block', [
    [
      ['bunk', 'Loose plate under the bunk', 'The plate is fixed solid to the floor.', 'You force a hard edge under the plate and crack the floor seam. A shallow shaft of old brick shows beneath.', 0.08, { needSkill: 'break' }],
      ['cell_toilet', 'Pipe collar behind the toilet', 'The collar does not move.', 'The pipe collar turns loose under your grip. Behind it the wall is hollow and damp.', 0.08, { needSkill: 'turn' }],
    ],
    [
      ['laundry_cart', 'Grate under the laundry cart', 'The cart is too heavy to shift alone right now.', 'You lever the cart clear. A small drain grate sits flush with the floor.', 0.1, { needSkill: 'pry' }],
      ['shower', 'Corner drain in the shower', 'The drain cover is bolted down.', 'With the bolts undone, the corner drain cover lifts out with a wet crack. Below it is a brick shaft.', 0.12, { needSkill: 'turn' }],
    ],
    [
      ['breaker', 'Fuse box in the dark corridor', 'The corridor is too dark to read the old labels.', 'By torchlight the old fuse labels show a line that runs below the block.', 0.14, { needSkill: 'light', hours: [0, 300] }],
      ['workbench', 'Pipe joint behind the bench', 'The joint will not turn by hand.', 'You put a bar across the joint and crack it open. The pipe beyond is wide enough to crawl.', 0.15, { needSkill: 'turn' }],
    ],
    [
      ['yard_detail', 'Drain hatch by the yard wall', 'The hatch has a small, stubborn padlock.', 'The padlock clicks open. The drain hatch swings back on a yard of cold black pipe.', 0.2, { needSkill: 'pick' }],
      ['bleachers', 'Trapdoor under the bleachers', 'The trapdoor is padlocked shut.', 'The lock gives. A trapdoor opens under the bleachers onto a brick stair.', 0.2, { needSkill: 'pick' }],
    ],
    [
      ['laundry_truck', 'Grating beside the loading dock', 'The grating is seized in its frame.', 'You lever the old grating free of its frame. A low brick passage runs under the dock.', 0.26, { needSkill: 'pry' }],
      ['service_gate', 'Gap beneath the service gate', 'The gap is choked with rubble.', 'You dig the rubble out and clear the gap. A narrow crawlspace runs under the service gate.', 0.26, { needSkill: 'dig' }],
    ],
    [
      ['yard_weights', 'Weight plate over the culvert', 'The plate will not shift without a lever.', 'A bar heaves the weight plate up. The culvert below runs under the outer wall.', 0.34, { needSkill: 'pry' }],
      ['punching_bag', 'Sandbag stand over the second grate', 'The stand is bolted to the floor.', 'You undo the floor bolts and the stand tips aside. A second grate sits under it, breathing cold air.', 0.34, { needSkill: 'turn' }],
    ],
    [
      ['hatch', 'Last grate into the old tunnel', 'The grate is jammed and the air is still.', 'The last grate drops away with a heave. The tunnel opens ahead, dark and quiet.', 0.42, { needSkill: 'pry', final: true }],
      ['hatch', 'Broken wall beside the tunnel hatch', 'The wall is solid here.', 'You break the old wall open with short, hard blows. The old tunnel opens beyond it.', 0.42, { needSkill: 'break', final: true }],
    ],
  ]),

  // ── 2. Security Disguise ──────────────────────────────────────────────
  // Tools here: cut ties, reach into piles, pick locks, fish a lanyard out.
  route('disguise', 'Security Disguise', 'the front checkpoint in an officer uniform', [
    [
      ['laundry_table', 'Spare uniform bundle', 'The linen stack is tied tight.', 'You cut the ties on the linen stack. A spare officer coat sits folded at the bottom.', 0.08, { needSkill: 'cut' }],
      ['laundry_cart', 'Canvas bag under the linen', 'The bag sits deep under the pile and out of reach.', 'You hook the canvas bag out from under the linen. A rolled guard shirt and a pair of dark trousers are tucked in it.', 0.08, { needSkill: 'reach' }],
    ],
    [
      ['uniform_rack', 'Pressed officer coat', 'The rack is chained shut.', 'The chain drops away from the rack. A pressed officer coat hangs at the back, still in its paper wrap.', 0.1, { needSkill: 'pick' }],
      ['shower', 'Bundle left on the shower bench', 'The bench locker is held shut with zip ties.', 'You cut the ties off the bench locker. A dry bundle sits inside: shirt, trousers and a belt.', 0.12, { needSkill: 'cut' }],
    ],
    [
      ['duty_roster', 'Shift roster on the clipboard', 'You do not know the roster well enough to use it.', 'Boone explains the shift handover and where the roster is kept.', 0.14, { needTrust: { npc: 'guard_boone', trust: 25 } }],
      ['warden_desk', 'Posting sheet on the desk', 'The sheet means nothing to you yet.', 'Reyes tells you which posting sheet is checked and when it changes.', 0.14, { needTrust: { npc: 'guard_reyes', trust: 25 } }],
    ],
    [
      ['case_files', 'Staff card in an old file', 'The old file cabinet is locked.', 'The cabinet lock gives. A staff pass falls out of an old file, photograph worn but readable.', 0.18, { needSkill: 'pick' }],
      ['bookshelf', 'Lanyard between the shelves', 'The shelf is packed with paperbacks.', 'You fish a staff lanyard out from behind the books with a bent wire, card still attached.', 0.18, { needSkill: 'reach' }],
    ],
    [
      ['front_gate', 'Day-shift walk-through', 'The checkpoint is too busy to risk it now.', 'You walk through the checkpoint at the edge of the day shift. Nobody turns.', 0.32, { hours: [480, 1080] }],
      ['front_gate', 'Guard change at the main gate', 'The gate is quiet. This is the wrong hour.', 'You fall in with the changing shift at the main gate and keep your face calm.', 0.3, { hours: [360, 480] }],
    ],
    [
      ['front_gate', 'Walk out with the shift', 'The lane is blocked by two officers.', 'You pass the final door with the shift and do not look back.', 0.4, { final: true }],
      ['front_gate', 'Follow the patrol out', 'The patrol is not leaving yet.', 'You follow a patrol through the outer door and step into the yard air alone.', 0.4, { final: true }],
    ],
  ]),

  // ── 3. Prison Transport ───────────────────────────────────────────────
  // Tools here: pick a cab lock, reach for a bag, cut straps, ropes and chains, pick a hamper padlock.
  route('transport', 'Prison Transport', 'a laundry truck leaving the dock', [
    [
      ['laundry_truck', 'Manifest on the cab door', 'The cab door is locked.', 'The cab door lock gives. The manifest lists which truck leaves last and which dock it loads from.', 0.08, { needSkill: 'pick' }],
      ['duty_roster', 'Dock delivery schedule', 'The board has been wiped clean.', 'The delivery board shows the laundry run leaves after the evening count.', 0.08],
    ],
    [
      ['laundry_cart', 'Extra canvas bag', 'The cart is empty.', 'You hook a spare canvas bag out from under a pile of towels.', 0.1, { needSkill: 'reach' }],
      ['rack_wrench', 'Luggage trolley by the dock', 'The trolley is chained to the wall.', 'You cut the trolley chain. A loose luggage trolley waits by the rack, one wheel still turning.', 0.1, { needSkill: 'cut' }],
    ],
    [
      ['workbench', 'Stencil kit on the bench', 'The stencils are locked in the drawer.', 'Gus shows you how the dock stencils its sacks and which mark the driver trusts.', 0.13, { needTrust: { npc: 'gus', trust: 30 } }],
      ['laundry_truck', 'Driver note on the seat', 'The cab is locked.', 'Eli says the driver keeps a note of empty sack counts on the seat.', 0.13, { needTrust: { npc: 'eli', trust: 25 } }],
    ],
    [
      ['laundry_truck', 'Loose canvas strap on the tailgate', 'The strap holds a sealed load.', 'You cut the loose strap free. It will not be missed until the next load.', 0.18, { needSkill: 'cut' }],
      ['laundry_cart', 'Torn lining in the old cart', 'The lining is stitched shut.', 'You cut the torn lining away. A folded canvas sling was hidden behind it.', 0.18, { needSkill: 'cut' }],
    ],
    [
      ['yard_detail', 'Stack of empty totes by the dock', 'The totes are roped together.', 'You cut the rope and drag one empty tote behind the dock wall.', 0.24, { needSkill: 'cut', hours: [600, 780] }],
      ['bleachers', 'Rolling hamper left out', 'The hamper is padlocked shut.', 'The padlock pops. You roll the empty hamper from the bleachers to the edge of the yard.', 0.24, { needSkill: 'pick', hours: [900, 1020] }],
    ],
    [
      ['laundry_truck', 'Space behind the second row of bags', 'The truck bed is full and strapped down.', 'You cut the cargo tie and pull the tarp over you between the second row of bags and the cab.', 0.3, { needSkill: 'cut' }],
      ['laundry_truck', 'Under the folded tarp on the flatbed', 'The cab door is opening.', 'You roll under the folded tarp as the engine turns over.', 0.3],
    ],
    [
      ['laundry_truck', 'Truck pulls away from the dock', 'The dock is still busy.', 'The truck rolls out of the dock with you hidden in the load.', 0.4, { final: true }],
      ['service_gate', 'Truck idles at the service gate', 'No truck is waiting.', 'The laundry truck pauses at the service gate, and the gate opens for it.', 0.4, { final: true }],
    ],
  ]),

  // ── 4. Maintenance Route ──────────────────────────────────────────────
  // Tools here: light, pick, cut, turn bolts.
  route('maintenance', 'Maintenance Route', 'the service gate while the gate motor runs', [
    [
      ['breaker', 'Schedule card on the breaker box', 'The card is faded and lost in shadow.', 'By torchlight the card lists when the gate motor runs and who signs for it.', 0.08, { needSkill: 'light' }],
      ['workbench', 'Maintenance clipboard', 'The clipboard holds only blank work orders.', 'One work order mentions the worn track on the service gate.', 0.08],
    ],
    [
      ['breaker', 'Secondary fuse box', 'The box is too dark to read.', 'By torchlight the spare fuse is easy to find in the box.', 0.12, { needSkill: 'light' }],
      ['workbench', 'Tool drawer with a sticky catch', 'The drawer is locked.', 'The catch clicks open, and a worn set of gate keys sits inside.', 0.12, { needSkill: 'pick' }],
    ],
    [
      ['breaker', 'Live breaker panel', 'You do not understand the wiring yet.', 'Viktor walks you through which breaker feeds the gate motor.', 0.14, { needTrust: { npc: 'viktor', trust: 25 } }],
      ['workbench', 'Day sheet for the maintenance crew', 'The sheet is a list of names and numbers.', 'Theo shows you which day the crew works the gate track.', 0.14, { needTrust: { npc: 'theo', trust: 25 } }],
    ],
    [
      ['service_gate', 'Gate track rusted in place', 'The track will not move by hand.', 'You cut the rusted track pin free. The gate now slides a narrow gap.', 0.2, { needSkill: 'cut' }],
      ['yard_detail', 'Loose panel on the yard wall', 'The panel is bolted on all sides.', 'The panel bolts come loose, and it lifts away from the wall.', 0.2, { needSkill: 'turn' }],
    ],
    [
      ['service_gate', 'Blind spot by the gate camera', 'The camera is looking this way.', 'The camera turns away for long enough. You wait in the dead angle.', 0.3],
      ['yard_detail', 'Shadow of the loading bay', 'The bay is lit by the tower light.', 'You press into the dark side of the loading bay, out of the tower light.', 0.3],
    ],
    [
      ['service_gate', 'Squeeze through the service gate', 'The gate is chained.', 'The gate slides just wide enough. You are through and walking on gravel.', 0.4, { final: true }],
      ['service_gate', 'Slip out while the gate motor runs', 'The gate motor is silent.', 'While the motor hums, you slip along the gate and out of the yard.', 0.4, { final: true }],
    ],
  ]),

  // ── 5. Medical Transfer ───────────────────────────────────────────────
  // Tools here: turn the hot valve, light, pick a filing drawer.
  route('medical', 'Medical Transfer', 'the medical transfer van', [
    [
      ['medical_cot', 'Ward intake sheet', 'The sheet is a list of blank times.', 'The intake sheet shows which mornings the transfer van comes.', 0.08],
      ['medicine_cabinet', 'Open chart on the counter', 'The chart belongs to someone else.', 'An open chart lists a pending off-site scan for a patient in the next bed.', 0.08],
    ],
    [
      ['medical_cot', 'Stretcher behind the curtain', 'A nurse is in the ward.', 'Elena pulls the curtain and shows you the empty stretcher kept at the back.', 0.12, { needTrust: { npc: 'elena', trust: 25 } }],
      ['medicine_cabinet', 'Spare sling in the cabinet', 'The cabinet is locked.', 'Bea leaves a spare sling and a fever patch at the back of the cabinet.', 0.12, { needTrust: { npc: 'bea', trust: 25 } }],
    ],
    [
      ['shower', 'Hot water valve for a fever sweat', 'The water runs cold.', 'You open the hot valve and run the taps until the stall is thick with steam and you are flushed.', 0.14, { needSkill: 'turn' }],
      ['bunk', 'Wet cloth and cold compress', 'You feel fine.', 'You lie down with a cold cloth and let the shivering look real.', 0.14],
    ],
    [
      ['medical_cot', 'Transfer list on the cot', 'The list is too faint to read from here.', 'By torchlight the transfer list shows your name added to the morning run.', 0.18, { needSkill: 'light' }],
      ['case_files', 'Escort order in the files', 'The filing drawer is locked.', 'The drawer pops open. An escort order for the transfer van sits on top.', 0.18, { needSkill: 'pick' }],
    ],
    [
      ['medical_cot', 'Wheel the stretcher to the loading bay', 'The loading bay is busy with deliveries.', 'You wheel the empty stretcher to the loading bay under a sheet.', 0.26, { hours: [540, 1020] }],
      ['medical_cot', 'Follow the empty gurney out', 'The ward doors are closed for shift change.', 'You follow the empty gurney through the doors as the shift changes.', 0.26, { hours: [540, 1020] }],
    ],
    [
      ['medical_cot', 'Ambulance doors close', 'The van is not here.', 'The ambulance doors close. The transfer run is on the road.', 0.4, { final: true }],
      ['front_gate', 'Transfer van clears the gate', 'No van is waiting at the gate.', 'The transfer van slows at the checkpoint, then clears the gate.', 0.4, { final: true }],
    ],
  ]),

  // ── 6. Administrative Deception ───────────────────────────────────────
  // Tools here: pick, light, write, cut a chain.
  route('admin', 'Administrative Deception', 'the front door on forged release papers', [
    [
      ['case_files', 'Old release folder', 'The release cabinet is locked.', 'The cabinet lock gives. An old release folder still holds a blank form with the right stamp.', 0.08, { needSkill: 'pick' }],
      ['solitary_cot', 'Scratched lines in the paint', 'The paint is new and clean.', 'Lines scratched into the paint repeat a date and a transfer clerk extension.', 0.08],
    ],
    [
      ['visitor_phone', 'Clerk direct line on the wall', 'The line is busy.', 'Omar tells you which extension the release clerk answers without questions.', 0.11, { needTrust: { npc: 'omar', trust: 25 } }],
      ['sorting_cart', 'Stamped envelopes', 'The envelopes are all addressed to the yard office.', 'June shows you the return address the release office uses on stamped mail.', 0.11, { needTrust: { npc: 'june', trust: 25 } }],
    ],
    [
      ['warden_desk', 'Signature stamp in the drawer', 'The drawer is locked.', 'The drawer pops open. A signature stamp and an ink pad sit in the tray.', 0.16, { needSkill: 'pick' }],
      ['case_files', 'Sealed transfer folder', 'The filing room is too dark to search.', 'By torchlight you find a sealed transfer folder with the warden mark.', 0.16, { needSkill: 'light' }],
    ],
    [
      ['case_files', 'Release packet filled in and sealed', 'The office is busy and the typewriter is in use.', 'You fill in the release packet in a steady hand, stamp it and seal it.', 0.22, { needSkill: 'write', hours: [480, 1020] }],
      ['warden_desk', 'Work order left for signature', 'The desk is watched.', 'You fill in a work order and leave it for signature at the top of the stack.', 0.22, { needSkill: 'write', hours: [480, 1020] }],
    ],
    [
      ['front_gate', 'Checkpoint clipboard', 'The guard is checking every clipboard.', 'The guard glances at your clipboard, nods, and waves you through.', 0.3],
      ['front_gate', 'Side door for deliveries', 'The side door is chained.', 'You cut the chain loop on the side door and step through.', 0.3, { needSkill: 'cut' }],
    ],
    [
      ['front_gate', 'Hand over the papers and walk', 'The gate lane is closed.', 'You hand the papers to the gate officer and walk out through the front door.', 0.4, { final: true }],
      ['front_gate', 'Walk out with the morning delivery', 'No delivery is at the gate.', 'You walk out beside the morning delivery while the officer signs for it.', 0.4, { final: true }],
    ],
  ]),

  // ── 7. Rooftop Escape ─────────────────────────────────────────────────
  // Tools here: break concrete and plaster, turn brackets and clamps, cut strips to length (gives a sheet rope), rope to climb.
  route('rooftop', 'Rooftop Escape', 'the roof and the outer wall', [
    [
      ['bunk', 'Cracked ceiling panel above the bunk', 'The ceiling is solid concrete.', 'You drive a hard point into the ceiling seam and a panel above the bunk rocks under your palm.', 0.08, { needSkill: 'break' }],
      ['bookshelf', 'Damp stain on the library wall', 'The wall is dry and solid.', 'You pick at the plaster behind the lowest shelf with a hard edge. It is damp and gives a little.', 0.08, { needSkill: 'break' }],
    ],
    [
      ['workbench', 'Loose ladder treads on the bench', 'The ladder is bolted to the wall.', 'The bracket bolts come out. The ladder lifts free of the wall.', 0.12, { needSkill: 'turn' }],
      ['bleachers', 'Old scaffold pole behind the bleachers', 'The pole is jammed under the frame.', 'The clamp nuts come loose and the pole slides free. It reaches the upper stairwell.', 0.12, { needSkill: 'turn' }],
    ],
    [
      ['laundry_table', 'Torn sheet on the table', 'The sheets are all clean and whole.', 'Lena leaves a torn sheet on the table and looks the other way.', 0.13, { needTrust: { npc: 'lena', trust: 25 } }],
      ['laundry_cart', 'Bag of worn linen', 'The bag is full of bleached rags.', 'Priya tucks a bag of worn linen under the cart for you.', 0.13, { needTrust: { npc: 'priya', trust: 25 } }],
    ],
    [
      ['workbench', 'Torn strips on the bench', 'The strips will not hold a knot.', 'You cut the strips into even lengths, knot them hard and braid a strong line that holds your weight.', 0.18, { needSkill: 'cut', gives: 'sheet_rope' }],
      ['laundry_cart', 'Loose strips in the cart', 'The strips come apart in your hands.', 'You cut the loose strips down and braid them into a line that holds your weight.', 0.18, { needSkill: 'cut', gives: 'sheet_rope' }],
    ],
    [
      ['bleachers', 'Stairwell door on the upper landing', 'The landing is full of people.', 'The stairwell door is unlatched. The stairs climb toward the roofline.', 0.26, { hours: [1050, 1260] }],
      ['yard_detail', 'Service ladder on the yard wall', 'The ladder is in plain view of the tower.', 'In the dusk the ladder is in shadow. The rungs lead up to the roof.', 0.26, { hours: [1050, 1260] }],
    ],
    [
      ['bleachers', 'Across the roof to the outer wall', 'The roof door is locked.', 'You hook the knotted line over the ridge, cross the roof low and fast, and the outer wall is right there.', 0.4, { needSkill: 'rope', final: true }],
      ['yard_weights', 'Drop from the wall onto the sand', 'The wall is too high from here.', 'You anchor the line and drop from the outer wall onto soft sand, then keep moving.', 0.4, { needSkill: 'rope', final: true }],
    ],
  ]),

  // ── 8. Perimeter Breach ───────────────────────────────────────────────
  // Tools here: cut wire and clips, dig out a post, pry pallets, turn bolts, rope over the fence.
  route('perimeter', 'Perimeter Breach', 'the fence at its dark corner', [
    [
      ['yard_detail', 'Frayed wire at the fence corner', 'The wire is tight and whole.', 'You nick through the frayed strands at the base of the corner post. The wire is nearly through.', 0.08, { needSkill: 'cut' }],
      ['yard_weights', 'Loose post at the weight pit', 'The post is set in concrete.', 'You dig around the footing and the post shifts in it. The fence beyond it sags a little.', 0.08, { needSkill: 'dig' }],
    ],
    [
      ['yard_detail', 'Patrol gap at the fence corner', 'A guard is always in sight of the corner.', 'Kofi tells you when the corner patrol goes quiet, and for how long.', 0.11, { needTrust: { npc: 'kofi', trust: 25 } }],
      ['bleachers', 'Concrete block under the bench', 'The block is too heavy to lift alone.', 'Ray shows you where the yard crew keeps the blocks and when nobody counts them.', 0.11, { needTrust: { npc: 'ray', trust: 25 } }],
    ],
    [
      ['workbench', 'Bent fence clip on the bench', 'The clip is thick steel.', 'Steel jaws bite through the bent clip, and it drops into your palm.', 0.15, { needSkill: 'cut' }],
      ['yard_detail', 'Rusted tie wire along the base', 'The wire is rusted into one piece.', 'Three clean bites snip the rusted tie wire apart.', 0.15, { needSkill: 'cut' }],
    ],
    [
      ['yard_detail', 'Stack of pallets by the corner post', 'The pallets are nailed together.', 'You lever the nailed pallets apart, and the boards stack into a step.', 0.2, { needSkill: 'pry' }],
      ['bleachers', 'Old tyre and plank', 'The plank is bolted to the frame.', 'The bolts come loose and the plank slides free. It will bridge the wire at the base.', 0.2, { needSkill: 'turn' }],
    ],
    [
      ['yard_detail', 'Wait for the tower light to pass', 'The tower light is sweeping this way.', 'The tower light sweeps past. You count its turn and move on the dark beat.', 0.34],
      ['yard_weights', 'Cover under the weight rack', 'The rack offers no cover.', 'You fold yourself under the weight rack as the beam crosses the pit.', 0.34],
    ],
    [
      ['yard_detail', 'Over the fence at the dark corner', 'The corner is lit.', 'You hook the knotted line over the top rail, climb at the dark corner and drop into the weeds outside.', 0.4, { needSkill: 'rope', final: true }],
      ['yard_weights', 'Through the gap behind the pit', 'The gap is fenced.', 'You bend the wire back at the gap behind the pit and slide through.', 0.4, { needSkill: 'pry', final: true }],
    ],
  ]),

  // ── 9. Prisoner Alliance ──────────────────────────────────────────────
  // The crew carries the route. The last step still needs rope or a blade.
  route('alliance', 'Prisoner Alliance', 'the yard wall in the confusion of a staged dispute', [
    [
      ['basketball', 'Offer of a game at the hoop', 'Nobody here wants a partner.', 'Gus takes you into a game at the hoop and decides you are all right.', 0.06, { needTrust: { npc: 'gus', trust: 20 } }],
      ['bleachers', 'Quiet word on the bleachers', 'The bleachers are empty.', 'Mo shares a bench and a long silence, and then a plan.', 0.06, { needTrust: { npc: 'mo', trust: 20 } }],
    ],
    [
      ['punching_bag', 'A favour for the gym crew', 'The gym crew ignores you.', 'Viktor lets you hold the bag for his rounds. He owes you one now.', 0.1, { needTrust: { npc: 'viktor', trust: 25 } }],
      ['weight_bench', 'Spot a lift for the heavy set', 'The lifters wave you off.', 'Kofi trusts you to spot a heavy bench, and he says he will remember it.', 0.1, { needTrust: { npc: 'kofi', trust: 25 } }],
    ],
    [
      ['serving', 'Extra tray saved for a friend', 'The serving line has nothing spare.', 'Samir nods as you slide a tray across. The crew will eat tonight.', 0.12, { needTrust: { npc: 'samir', trust: 25 } }],
      ['prep_counter', 'A word in the kitchen queue', 'The kitchen is too busy to talk.', 'Theo listens over the prep counter and agrees to keep the kitchen door open.', 0.12, { needTrust: { npc: 'theo', trust: 25 } }],
    ],
    [
      ['laundry_table', 'Bundle of spare clothes from the crew', 'There is nothing folded for you.', 'Elena leaves a bundle of dark clothes on the table for the night of the plan.', 0.16, { needTrust: { npc: 'elena', trust: 30 } }],
      ['sorting_cart', 'A note tucked in a book', 'The cart holds only returned books.', 'June tucks a note between the covers: the crew is ready when you say.', 0.16, { needTrust: { npc: 'june', trust: 30 } }],
    ],
    [
      ['yard_detail', 'Crew starts a loud argument', 'Nobody is paying attention to the yard corner.', 'At your signal, Gus and two others start a shouting match by the fence.', 0.3, { needTrust: { npc: 'gus', trust: 40 } }],
      ['basketball', 'Distraction game runs long', 'The hoop game has already finished.', 'Mo keeps the game running past the bell, and the guards watch the ball.', 0.3, { needTrust: { npc: 'mo', trust: 40 } }],
    ],
    [
      ['yard_detail', 'Walk out in the confusion', 'The yard is calm and watched.', 'In the noise you hook the line over the wall, climb behind the scramble of guards and drop on the far side.', 0.4, { needSkill: 'rope', final: true }],
      ['service_gate', 'Slip away while the guards argue', 'The gate is quiet and shut.', 'While the guards argue across the yard, you cut the chain loop at the gate and slip out.', 0.4, { needSkill: 'cut', final: true }],
    ],
  ]),

  // ── 10. External Accomplice ───────────────────────────────────────────
  // Tools here: light, pick, reach, cut (one step gives wire cutters), rope.
  route('accomplice', 'External Accomplice', 'a car waiting beyond the wall at night', [
    [
      ['visitor_phone', 'Number under the phone cradle', 'The cradle is clean.', 'By torchlight a number scratched under the cradle shows. It does not look like a prison extension.', 0.07, { needSkill: 'light' }],
      ['case_files', 'Old visit log', 'The visit archive is locked.', 'The archive drawer gives. An old visit log has a name and a car plate noted in the margin.', 0.07, { needSkill: 'pick' }],
    ],
    [
      ['visitor_phone', 'Outside line that still connects', 'The line is dead.', 'Marco knows which outside line still takes a call and when the guard looks away.', 0.1, { needTrust: { npc: 'marco', trust: 20 } }],
      ['laundry_table', 'Letter passed with the linen', 'The linen is clean and new.', 'Eli slides a letter into the folded linen. A reply comes back the same way.', 0.1, { needTrust: { npc: 'eli', trust: 20 } }],
    ],
    [
      ['front_gate', 'Visitor pass left at the desk', 'The desk is busy with a new visitor.', 'You hook the visitor pass off the desk while the guard is turned away. The name on it is not yours.', 0.18, { needSkill: 'reach' }],
      ['yard_detail', 'Delivery van parked by the fence', 'The van is watched by the gate guard.', 'A delivery van is parked close to the fence, engine running.', 0.18],
    ],
    [
      ['laundry_truck', 'Drop point under the loading dock', 'The ledge under the dock is empty.', 'By torchlight you find a small packet taped under the loading dock ledge.', 0.18, { needSkill: 'light' }],
      ['bleachers', 'Packet hidden under the bench', 'The bench frame is bare.', 'By torchlight a packet is wedged in the bench frame, wrapped in tape.', 0.18, { needSkill: 'light' }],
    ],
    [
      ['workbench', 'Bolt cutters wrapped in cloth', 'The cloth holds only rags.', 'You cut the cloth open. Inside is a pair of bolt cutters, freshly oiled.', 0.2, { needSkill: 'cut', gives: 'cutters' }],
      ['rack_cutters', 'Loose chain link on the rack', 'The rack is tidy and complete.', 'A few quick bites of the blade free a loose chain link by the rack.', 0.2, { needSkill: 'cut' }],
    ],
    [
      ['service_gate', 'Headlights flash twice at the gate', 'The road beyond the gate is dark.', 'Two quick flashes of headlights blink beyond the fence. The car is there.', 0.32, { hours: [0, 240] }],
      ['yard_detail', 'Engine idles beyond the wall', 'The night is silent.', 'An engine idles low on the far side of the wall, out of sight.', 0.32, { hours: [0, 240] }],
    ],
    [
      ['service_gate', 'Car pulls away from the fence', 'The gate is still locked.', 'You cut the chain at the gate and the car pulls away from the fence into the dark.', 0.42, { needSkill: 'cut', final: true }],
      ['yard_detail', 'Over the wall into the waiting car', 'The wall is too exposed.', 'You drop the line over the wall, climb over into the dark and into the waiting car, and it is gone.', 0.42, { needSkill: 'rope', final: true }],
    ],
  ]),

  // ── 11. Facility Emergency ────────────────────────────────────────────
  // Tools here: light, reach, screw panels, pick a padlock, rope over the wall.
  route('emergency', 'Facility Emergency', 'the evacuation after a staged blackout', [
    [
      ['breaker', 'Emergency breaker label', 'The label has worn to nothing.', 'By torchlight the worn label is still readable: it names the yard lighting circuit.', 0.08, { needSkill: 'light' }],
      ['workbench', 'Wiring diagram under the bench', 'The paper is blank on the visible side.', 'You hook the paper out from under the bench. The diagram shows which circuit feeds the yard and which feeds the alarm.', 0.08, { needSkill: 'reach' }],
    ],
    [
      ['breaker', 'Schedule taped to the box', 'The tape is old and lifts in your hand.', 'Gus tells you when the yard crew checks the panel and when the box is left alone.', 0.11, { needTrust: { npc: 'gus', trust: 25 } }],
      ['laundry_cart', 'Tarp and old cleaning cart', 'The cart belongs to the cleaning crew.', 'Bea lets you borrow the tarp and the old cleaning cart for the night.', 0.11, { needTrust: { npc: 'bea', trust: 25 } }],
    ],
    [
      ['breaker', 'Spare fuse in the panel', 'The panel is screwed shut.', 'You take the panel screws out and a spare fuse drops out of its clip.', 0.15, { needSkill: 'screw' }],
      ['workbench', 'Heavy smudge pot on the bench', 'The pot is padlocked to the bench.', 'The lock pops, and the smudge pot is yours to carry.', 0.15, { needSkill: 'pick' }],
    ],
    [
      ['yard_detail', 'Old smoke flare in the yard kit', 'The kit is locked and dark.', 'By torchlight you find a smoke flare at the back of the yard kit.', 0.18, { needSkill: 'light' }],
      ['bleachers', 'Fire blanket and old paint tins', 'The tins are empty and dry.', 'By torchlight the tins still hold old paint and a rag. They will burn slow.', 0.18, { needSkill: 'light' }],
    ],
    [
      ['breaker', 'Trip the yard lighting circuit', 'The panel is calm and the lights are steady.', 'You take the panel cover off and drop the breaker. The yard lights die and the emergency beacons start.', 0.32, { needSkill: 'screw' }],
      ['yard_detail', 'Smoke in the corner shed', 'The shed is quiet.', 'A spark from your hand and the smoke pot catches. Grey smoke rolls out of the corner shed.', 0.34, { needSkill: 'light' }],
    ],
    [
      ['front_gate', 'Walk out in the evacuation', 'The gate is locked and calm.', 'In the rush of the evacuation you walk out through the open front gate.', 0.42, { final: true }],
      ['yard_detail', 'Over the wall in the dark', 'The wall is guarded.', 'In the dark and noise, you throw the line over the wall and climb out at the edge of the yard.', 0.42, { needSkill: 'rope', final: true }],
    ],
  ]),

  // ── 12. Hidden Infrastructure ─────────────────────────────────────────
  // Tools here: break walls, pry tiles and plates, turn bolts, light, screw, pick.
  route('infrastructure', 'Hidden Infrastructure', 'old utility corridors behind the walls', [
    [
      ['bookshelf', 'Hollow sound behind the shelves', 'The shelves are packed solid.', 'The wall behind the shelves gives a hollow knock under a hard rap.', 0.07, { needSkill: 'break' }],
      ['breaker', 'Old service tag on the panel', 'The tag is painted over.', 'You scrape the paint from the tag with a hard edge. An old service tag shows a corridor that is crossed out.', 0.07, { needSkill: 'pry' }],
    ],
    [
      ['sorting_cart', 'Loose panel behind the library cart', 'The panel is bolted at the corners.', 'The corner bolts come out and the panel swings back.', 0.12, { needSkill: 'turn' }],
      ['shower', 'Cracked tile behind the hot pipe', 'The tile is firmly set.', 'You lever the cracked tile away. A dark gap opens behind it.', 0.12, { needSkill: 'pry' }],
    ],
    [
      ['shower', 'Damp draught from the wall void', 'You cannot see into the gap.', 'By torchlight the void shows a brick run with a trickle of water along it.', 0.14, { needSkill: 'light' }],
      ['bookshelf', 'Dust falling from a hidden seam', 'The seam is lost in shadow.', 'By torchlight the seam opens into a crawlspace between two wall skins.', 0.14, { needSkill: 'light' }],
    ],
    [
      ['workbench', 'Wide opening behind the bench', 'The back plate is fixed tight.', 'You lever the back plate open; it swings on silent hinges.', 0.18, { needSkill: 'pry' }],
      ['bleachers', 'Door behind the bleacher frames', 'The door is screwed shut.', 'The screws come out. The old door swings freely.', 0.18, { needSkill: 'screw' }],
    ],
    [
      ['warden_desk', 'Junction box under the admin stair', 'The junction box is humming and locked.', 'The junction box lock pops and you kill the circuit. The service doorway beyond it is open.', 0.34, { needSkill: 'pick' }],
      ['case_files', 'Cable run through the archive wall', 'The archive wall is solid.', 'You break through the thin plaster along the cable run and find a narrow old doorway.', 0.34, { needSkill: 'break' }],
    ],
    [
      ['front_gate', 'Service door behind the noticeboard', 'The door has no handle.', 'The lock gives and the old service door behind the noticeboard swings free.', 0.24, { needSkill: 'pick' }],
      ['service_gate', 'Ladder down to the road culvert', 'The hatch is padlocked.', 'The hatch lock opens. A ladder drops to the road culvert below.', 0.24, { needSkill: 'pick' }],
    ],
    [
      ['front_gate', 'Step out beyond the perimeter wall', 'The exit is blocked.', 'You step out of the old service door beyond the perimeter wall, unseen.', 0.42, { final: true }],
      ['service_gate', 'Follow the culvert under the road', 'The culvert is gated.', 'You follow the culvert under the road and climb out in the trees beyond.', 0.42, { final: true }],
    ],
  ]),
];

export const ROUTE_BY_ID: Record<string, EscapeRouteDef> = Object.fromEntries(ROUTES.map((r) => [r.id, r]));
export const STEP_BY_ID: Record<string, EscapeStepDef> = {};
for (const r of ROUTES) for (const s of r.steps) STEP_BY_ID[s.id] = s;

// ── Progress helpers ───────────────────────────────────────────────────
export function createRouteProgress(routeId: string): EscapeRouteProgress {
  const def = ROUTE_BY_ID[routeId];
  const count = def ? new Set(def.steps.map((s) => s.step)).size : 0;
  const steps: { a: StepVariantState; b: StepVariantState }[] = [];
  for (let i = 0; i < count; i++) steps.push({ a: { done: false, reinforced: false }, b: { done: false, reinforced: false } });
  return { id: routeId, steps, dead: false, completed: false, attempts: 0, security: 0, touched: false, lastFailStep: -1 };
}

export function initEscapeExpansion(): EscapeExpansionState {
  const routes: Record<string, EscapeRouteProgress> = {};
  for (const r of ROUTES) routes[r.id] = createRouteProgress(r.id);
  return { routes, lastAttempt: null, failures: 0 };
}

/** The step and variant the player can work on next, or null when the route is finished or sealed. */
export function currentStep(esc: EscapeExpansionState, routeId: string): { step: number; variant: 'a' | 'b' } | null {
  const prog = esc.routes[routeId];
  if (!prog || prog.completed || prog.dead) return null;
  for (let i = 0; i < prog.steps.length; i++) {
    const st = prog.steps[i];
    if (st.a.done || st.b.done) continue;
    if (!st.a.reinforced) return { step: i, variant: 'a' };
    if (!st.b.reinforced) return { step: i, variant: 'b' };
    return null;
  }
  return null;
}

export interface StepCheck { abs: number; hasSkill: (skill: ToolSkill) => boolean; trust: (npcId: string) => number; }
export type StepOutcome = 'done' | 'final' | 'needs_item' | 'needs_trust' | 'wrong_time' | 'not_next' | 'blocked' | 'completed' | 'dead' | 'unknown';

/** Try to work a step interaction. Successful steps advance the route; everything else is a neutral observation. */
export function tryStep(esc: EscapeExpansionState, stepId: string, check: StepCheck): { outcome: StepOutcome; def?: EscapeStepDef; message: string } {
  const def = STEP_BY_ID[stepId];
  if (!def) return { outcome: 'unknown', message: '' };
  let prog = esc.routes[def.route];
  if (!prog) { prog = createRouteProgress(def.route); esc.routes[def.route] = prog; }
  if (prog.completed) return { outcome: 'completed', def, message: '' };
  if (prog.dead) return { outcome: 'dead', def, message: '' };
  const cur = currentStep(esc, def.route);
  if (!cur) return { outcome: prog.dead ? 'dead' : 'completed', def, message: '' };

  if (cur.step === def.step && cur.variant === def.variant) {
    const mins = ((check.abs % 1440) + 1440) % 1440;
    if (def.needSkill && !check.hasSkill(def.needSkill)) return { outcome: 'needs_item', def, message: def.observe };
    if (def.needTrust && check.trust(def.needTrust.npc) < def.needTrust.trust) return { outcome: 'needs_trust', def, message: def.observe };
    if (def.hours && (mins < def.hours[0] || mins >= def.hours[1])) return { outcome: 'wrong_time', def, message: def.observe };
    prog.steps[cur.step][cur.variant].done = true;
    prog.touched = true;
    esc.lastAttempt = { route: def.route, step: cur.step, variant: cur.variant, abs: check.abs };
    return { outcome: def.final ? 'final' : 'done', def, message: def.text };
  }

  // Not the current step: a sealed variant stays blocked, anything else is just an observation.
  esc.lastAttempt = { route: def.route, step: cur.step, variant: cur.variant, abs: check.abs };
  const blocked = prog.steps[def.step]?.[def.variant]?.reinforced === true;
  return { outcome: blocked ? 'blocked' : 'not_next', def, message: def.observe };
}

export type FailResult = { route: string; step: number; variant: 'a' | 'b'; hasAlternate: boolean; dead: boolean; text: string };

/**
 * A capture during (or just after) work on a route permanently seals the variant being worked on.
 * When no alternate is left at that step, the route is dead for this save.
 */
export function failEscapeAttempt(esc: EscapeExpansionState, abs: number, windowMin = 25): FailResult | null {
  const last = esc.lastAttempt;
  if (!last || abs - last.abs > windowMin) return null;
  const prog = esc.routes[last.route];
  if (!prog || prog.completed || prog.dead) { esc.lastAttempt = null; return null; }
  const cur = currentStep(esc, last.route);
  if (!cur) { esc.lastAttempt = null; return null; }
  const st = prog.steps[cur.step];
  if (st[cur.variant].reinforced) { esc.lastAttempt = null; return null; }
  st[cur.variant].reinforced = true;
  prog.attempts++;
  prog.security++;
  prog.touched = true;
  prog.lastFailStep = cur.step;
  esc.failures++;
  esc.lastAttempt = null;
  const other = cur.variant === 'a' ? 'b' : 'a';
  const hasAlternate = !st[other].done && !st[other].reinforced;
  if (!hasAlternate) prog.dead = true;
  const text = hasAlternate
    ? 'The way is sealed for good. You will have to find another opening.'
    : 'They have closed the last way through. That path ends here for good.';
  return { route: last.route, step: cur.step, variant: cur.variant, hasAlternate, dead: prog.dead, text };
}

/** True when the world prompt for this step should be live: it is the current step and its variant is not sealed. */
export function isStepActive(esc: EscapeExpansionState, stepId: string): boolean {
  const def = STEP_BY_ID[stepId];
  if (!def) return false;
  const prog = esc.routes[def.route];
  if (!prog || prog.completed || prog.dead) return false;
  if (prog.steps[def.step]?.[def.variant]?.reinforced) return false;
  const cur = currentStep(esc, def.route);
  return !!cur && cur.step === def.step && cur.variant === def.variant;
}

export function escapeViaRoute(esc: EscapeExpansionState, routeId: string): void {
  const prog = esc.routes[routeId];
  if (prog) prog.completed = true;
  esc.lastAttempt = null;
}

export function routeStatus(esc: EscapeExpansionState, routeId: string): { step: number; total: number; security: number; dead: boolean; completed: boolean } {
  const def = ROUTE_BY_ID[routeId];
  const total = def ? new Set(def.steps.map((s) => s.step)).size : 0;
  const prog = esc.routes[routeId];
  if (!prog) return { step: 0, total, security: 0, dead: false, completed: false };
  let done = 0;
  for (const st of prog.steps) if (st.a.done || st.b.done) done++;
  return { step: done, total, security: prog.security, dead: prog.dead, completed: prog.completed };
}

export function completedRouteCount(esc: EscapeExpansionState): number {
  let n = 0;
  for (const id of Object.keys(esc.routes)) if (esc.routes[id].completed) n++;
  return n;
}
