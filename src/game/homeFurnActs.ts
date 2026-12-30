// Home furniture actions: what each catalogue piece does when the player uses it.
// Used by the home life overlay (homeLife.ts). Installed once after boot (main.ts).

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
// Pieces the base room builder never draws as loose furniture (the bed frame is part of the bed).
export const BASE_SKIP = new Set(['bedframe', 'desk', 'dining']);

export interface ActDef { verb: string; mins: number; note: string; once?: string; fx: (n: any) => void; }
const N = (o: Record<string, number>): (n: any) => void => (n) => { for (const k of Object.keys(o)) n[k] = clamp(n[k] + o[k], 0, 100); };

const SIT = N({ stamina: 6, stress: -3 });
const REST = N({ stress: -4 });

/** What each catalogue piece does when used. */
export const ACTS: Record<string, ActDef> = {
  sofa: { verb: 'Sit and rest', mins: 12, note: 'You sink into the cushions and let your shoulders drop.', fx: SIT },
  armchair: { verb: 'Sit and rest', mins: 12, note: 'You sit back in the chair. The room goes quiet.', fx: SIT },
  reading_chair: { verb: 'Sit and read', mins: 15, note: 'You curl up in the green chair for a while.', fx: N({ stamina: 6, stress: -4 }) },
  guest_armchair: { verb: 'Sit and rest', mins: 12, note: 'The leather creaks as you sit.', fx: SIT },
  bench: { verb: 'Sit and rest', mins: 10, note: 'You sit on the padded bench and stretch your legs.', fx: SIT },
  spa_bench: { verb: 'Sit and rest', mins: 10, note: 'The cedar bench is warm from the steam.', fx: SIT },
  pouf: { verb: 'Sit and rest', mins: 8, note: 'You perch on the pouf for a minute.', fx: SIT },
  office_chair: { verb: 'Sit and rest', mins: 10, note: 'You spin once in the office chair, then sit still.', fx: SIT },
  chairs_pair: { verb: 'Sit and rest', mins: 10, note: 'You pull out a dining chair and sit.', fx: SIT },
  bar_stools: { verb: 'Sit and rest', mins: 10, note: 'You take a stool at the counter.', fx: SIT },
  bath_stool: { verb: 'Sit and rest', mins: 8, note: 'You sit on the little white stool.', fx: SIT },
  tv: { verb: 'Watch TV', mins: 30, note: 'You watch something loud and forgettable for half an hour.', fx: N({ stress: -6 }) },
  coffee_station: { verb: 'Make coffee', mins: 6, note: 'The coffee is hot and bitter. It helps.', once: 'furnCoffeeDay', fx: N({ stamina: 12, thirst: 10, stress: -2 }) },
  kitchen_island: { verb: 'Make a snack', mins: 8, note: 'You put together a plate on the butcher block.', once: 'furnFoodDay', fx: N({ hunger: 18, stress: -2 }) },
  pantry: { verb: 'Eat something', mins: 8, note: 'You find something edible in the pantry cupboard.', once: 'furnFoodDay', fx: N({ hunger: 16, stress: -1 }) },
  dining: { verb: 'Have a meal', mins: 15, note: 'You sit down at the round table and eat properly.', once: 'furnFoodDay', fx: N({ hunger: 22, thirst: 8, stress: -3 }) },
  china_cabinet: { verb: 'Look through the cabinet', mins: 4, note: 'Good plates, mostly for show.', fx: N({ stress: -1 }) },
  wine_rack: { verb: 'Pick a bottle', mins: 4, note: 'You look over the labels and leave them be.', fx: N({ stress: -1 }) },
  kitchen_cart: { verb: 'Look through the cart', mins: 3, note: 'Bottles, a corkscrew and a clean cloth.', fx: N({ stress: -1 }) },
  vanity: { verb: 'Wash up', mins: 8, note: 'You wash your face and hands at the basin.', fx: N({ hygiene: 10, stress: -2 }) },
  towel_rail: { verb: 'Dry off', mins: 3, note: 'A warm towel from the rail.', fx: N({ hygiene: 4, stress: -1 }) },
  hamper: { verb: 'Sort the laundry', mins: 4, note: 'You sort what is in the basket.', fx: N({ stress: -1 }) },
  bath_mat: { verb: 'Straighten the mat', mins: 2, note: 'The mat goes back square by the shower.', fx: REST },
  bath_rug: { verb: 'Straighten the rug', mins: 2, note: 'You smooth the blue rug flat.', fx: REST },
  area_rug: { verb: 'Straighten the rug', mins: 2, note: 'You pull the wool rug straight.', fx: REST },
  bed_rug: { verb: 'Straighten the rug', mins: 2, note: 'You straighten the rug beside the bed.', fx: REST },
  office_rug: { verb: 'Straighten the rug', mins: 2, note: 'You kick the rug flat under the desk.', fx: REST },
  tall_mirror: { verb: 'Check your look', mins: 2, note: 'You check your look in the tall mirror.', fx: N({ stress: -2 }) },
  dressing_table: { verb: 'Check your look', mins: 4, note: 'You tidy your hair at the dressing table.', fx: N({ stress: -2, hygiene: 3 }) },
  nightstand: { verb: 'Look in the drawer', mins: 3, note: 'A book, a pen and a dead battery.', fx: REST },
  dresser: { verb: 'Look through the drawers', mins: 5, note: 'Clean clothes, folded and put away.', fx: REST },
  wardrobe: { verb: 'Look through the wardrobe', mins: 5, note: 'You hang your coat up and close the door.', fx: N({ stress: -2 }) },
  desk: { verb: 'Sit at the desk', mins: 10, note: 'You sit at the writing desk and put your thoughts in order.', fx: N({ stress: -3 }) },
  filing_cabinet: { verb: 'Look through the files', mins: 5, note: 'Old papers in three locked drawers. Nothing with your name on it.', fx: REST },
  bookshelf: { verb: 'Browse the shelf', mins: 8, note: 'You flip through a couple of secondhand books.', fx: N({ stress: -3 }) },
  legal_bookcase: { verb: 'Browse the law books', mins: 10, note: 'You read a page of case law and close it again.', fx: N({ stress: -2 }) },
  framed_print: { verb: 'Look at the print', mins: 2, note: 'A print in a plain frame. It suits the wall.', fx: REST },
  certificates: { verb: 'Look at the certificates', mins: 2, note: 'Two framed papers in brass frames.', fx: REST },
  globe: { verb: 'Spin the globe', mins: 3, note: 'The globe turns under your hand and stops on open water.', fx: REST },
  printer_stand: { verb: 'Check the printer', mins: 3, note: 'The tray is empty. It always is.', fx: REST },
  plant: { verb: 'Water the plant', mins: 3, note: 'You give the leaves a drink.', fx: N({ stress: -2 }) },
  fern: { verb: 'Water the fern', mins: 3, note: 'The fern likes the steam. You water it anyway.', fx: N({ stress: -2 }) },
  herb_planter: { verb: 'Pick some herbs', mins: 3, note: 'The herbs smell of summer on the windowsill.', fx: N({ stress: -2 }) },
};
export const LAMPS = new Set(['floor_lamp', 'bedside_lamp', 'bankers_lamp']);
