/**
 * Blackridge Penitentiary commissary: the order window in the block.
 *
 * Goods are paid from the player's prison account (cash).
 *  - Use goods (snacks, drinks, care) go in the bag and are used from it. Their needs change is in `effect`,
 *    and `line` is the message shown when they are used.
 *  - Keep goods (clothing, bedding, mail, radio and games) stay in the cell. Each one adds cell comfort,
 *    which eases stress a little every day (see comfortOf, comfortRelief and Game.onNewDay).
 *
 * This file has no runtime imports, so data.ts can build ITEM_DEFS entries from COMMISSARY.
 */
import type { PlayerNeeds } from './types';

export type CommissaryDept = 'snacks' | 'drinks' | 'care' | 'clothes' | 'mail' | 'leisure';

export type NeedsDelta = Partial<PlayerNeeds>;

export interface CommissaryItem {
  id: string;
  name: string;
  desc: string;
  dept: CommissaryDept;
  /** Price in dollars, paid from the prison account. */
  price: number;
  /** True for goods that stay in your cell. */
  keep?: boolean;
  /** Cell comfort points for keep goods. */
  comfort?: number;
  /** Needs change for use goods. */
  effect?: NeedsDelta;
  /** Message shown when a use good is used from the bag. */
  line?: string;
}

export const COMMISSARY_DEPTS: { id: CommissaryDept; name: string }[] = [
  { id: 'snacks', name: 'Snacks & food' },
  { id: 'drinks', name: 'Coffee & drinks' },
  { id: 'care', name: 'Hygiene & care' },
  { id: 'clothes', name: 'Clothing & bedding' },
  { id: 'mail', name: 'Mail & stationery' },
  { id: 'leisure', name: 'Radio, TV & games' },
];

export const COMMISSARY: CommissaryItem[] = [
  // ── Snacks & food ───────────────────────────────────────────────────────
  { id: 'ramen', name: 'Instant Ramen', desc: 'A brick of noodles and a salty flavour packet.', dept: 'snacks', price: 2, effect: { hunger: 34, thirst: -3, stress: -1 }, line: 'You soak the noodles in hot tap water from a paper cup. Salty, warm and filling.' },
  { id: 'chips', name: 'Bag of Chips', desc: 'Crisps in a loud foil bag. Mostly air, entirely worth it in here.', dept: 'snacks', price: 2, effect: { hunger: 12, thirst: -3, stress: -2 }, line: 'You crunch through the whole bag. It was mostly air, but it helps.' },
  { id: 'honey_bun', name: 'Honey Bun', desc: 'A sticky, sweet pastry from the vending shelf. A commissary favourite.', dept: 'snacks', price: 3, effect: { hunger: 26, stress: -2 }, line: 'The honey bun is sticky and sweet. For a minute the block is somewhere else.' },
  { id: 'peanut_butter', name: 'Jar of Peanut Butter', desc: 'A whole jar of peanut butter. A folded lid will do for a spoon.', dept: 'snacks', price: 5, effect: { hunger: 36, thirst: -2, health: 1 }, line: 'You eat peanut butter by the spoonful. Dense, filling and full of protein.' },
  { id: 'crackers', name: 'Sleeve of Crackers', desc: 'Plain salt crackers, dry and filling.', dept: 'snacks', price: 2, effect: { hunger: 16 }, line: 'Dry salt crackers. Plain, but they fill a corner of your stomach.' },
  { id: 'tuna_pouch', name: 'Tuna Pouch', desc: 'A foil pouch of tuna. The protein keeps you going.', dept: 'snacks', price: 4, effect: { hunger: 28, health: 2 }, line: 'You tear open the pouch and eat the tuna straight from the foil.' },
  { id: 'soup_cup', name: 'Cup of Soup', desc: 'Add hot water to the cup and stir. Warm, salty and better than it sounds.', dept: 'snacks', price: 3, effect: { hunger: 24, thirst: 10, stress: -1 }, line: 'Hot water, a paper cup and a minute of stirring. The soup is better than it has any right to be.' },
  { id: 'cookies', name: 'Pack of Cookies', desc: 'Cream-filled cookies in a bright packet.', dept: 'snacks', price: 3, effect: { hunger: 16, stress: -3 }, line: 'You eat the cookies slowly, one at a time.' },
  { id: 'oatmeal', name: 'Instant Oatmeal', desc: 'A paper sachet of oats. Hot water turns it into breakfast.', dept: 'snacks', price: 2, effect: { hunger: 22, sleep: 3 }, line: 'Oats soft in hot water. They sit warm in your stomach and help you sleep.' },
  { id: 'chocolate_bar', name: 'Chocolate Bar', desc: 'A thick milk chocolate bar. A small, sweet thing to look forward to.', dept: 'snacks', price: 3, effect: { hunger: 10, stress: -4, sleep: 2 }, line: 'You let the chocolate melt slowly. A small, sweet thing to look forward to.' },

  // ── Coffee & drinks ─────────────────────────────────────────────────────
  { id: 'coffee', name: 'Coffee', desc: 'A jar of instant coffee. Hot, bitter and worth every cent in here.', dept: 'drinks', price: 5, effect: { sleep: 18, stress: -4, thirst: -3 }, line: 'The coffee is bitter and hot. Your eyes open a little wider.' },
  { id: 'water_bottle', name: 'Water Bottle', desc: 'Clean water. Restores thirst.', dept: 'drinks', price: 3, effect: { thirst: 30 }, line: 'You drink the whole bottle.' },
  { id: 'tea_bags', name: 'Box of Tea Bags', desc: 'Twenty tea bags in a paper box. Hot water and a few minutes.', dept: 'drinks', price: 4, effect: { thirst: 16, sleep: 5, stress: -3 }, line: 'A tea bag in a cup of hot tap water. You let it steep until the colour is dark.' },
  { id: 'coffee_creamer', name: 'Coffee Creamer', desc: 'A tub of powdered creamer. Coffee tastes a lot less like coffee with it.', dept: 'drinks', price: 4, effect: { thirst: 12, sleep: 8, stress: -2 }, line: 'You stir the creamer into hot water. Sweet, warm and almost like a café.' },
  { id: 'hot_cocoa', name: 'Hot Cocoa Mix', desc: 'Cocoa powder and sugar in a sachet. Comfort in a cup.', dept: 'drinks', price: 4, effect: { thirst: 16, hunger: 8, stress: -4, sleep: 3 }, line: 'Hot cocoa from a sachet, thick with sugar. Comfort in a paper cup.' },
  { id: 'soda', name: 'Can of Cola', desc: 'A can of cola. It is always warm in here.', dept: 'drinks', price: 3, effect: { thirst: 24, hunger: 3, sleep: 4 }, line: 'The cola is warm and very sweet. You drink it in a few long swallows.' },
  { id: 'energy_drink', name: 'Energy Drink', desc: 'Caffeine, taurine and sugar in a tall can.', dept: 'drinks', price: 5, effect: { thirst: 12, sleep: 26, stamina: 20, stress: -1 }, line: 'The energy drink is cold and chemical. Your pulse picks up and the tiredness lifts.' },
  { id: 'sports_drink', name: 'Sports Drink', desc: 'A bright orange sports drink. Salt, sugar and water.', dept: 'drinks', price: 4, effect: { thirst: 30, stamina: 22 }, line: 'Salt, sugar and water in a bright orange bottle. Your body thanks you.' },
  { id: 'drink_mix', name: 'Powdered Drink Mix', desc: 'A box of fruit-punch powder. Mix with cold water in a bag.', dept: 'drinks', price: 3, effect: { thirst: 26, hunger: 3 }, line: 'You shake the fruit-punch powder into a bag of water. It is bright red and sweet, and it tastes like childhood.' },
  { id: 'juice', name: 'Juice Box', desc: 'A small carton of apple juice with a straw taped to the back.', dept: 'drinks', price: 2, effect: { thirst: 20, health: 2 }, line: 'You pinch the straw in and drink the apple juice in one go.' },

  // ── Hygiene & care ──────────────────────────────────────────────────────
  { id: 'soap', name: 'Bar of Soap', desc: 'A plain bar of commissary soap, still in its paper wrap.', dept: 'care', price: 3, effect: { hygiene: 16, stress: -1 }, line: 'You work up a lather at the cell sink with the commissary soap. It is more than the block\'s grey issue.' },
  { id: 'shampoo', name: 'Shampoo', desc: 'A small bottle of shampoo. The shower heads run cold, but it still lathers.', dept: 'care', price: 5, effect: { hygiene: 14, stress: -2 }, line: 'You wash the block out of your hair under the cold shower head. It lathers better than you expected.' },
  { id: 'toothbrush_kit', name: 'Toothbrush & Toothpaste', desc: 'A toothbrush in a clear case and a small tube of paste.', dept: 'care', price: 5, effect: { hygiene: 12, stress: -1 }, line: 'You brush your teeth properly for the first time in a long while.' },
  { id: 'deodorant', name: 'Deodorant', desc: 'A stick of deodorant. In a crowded block it is close to a luxury.', dept: 'care', price: 5, effect: { hygiene: 10, stress: -2 }, line: 'You swipe on the deodorant. In a crowded block, that is close to a luxury.' },
  { id: 'body_wash', name: 'Body Wash', desc: 'A bottle of body wash. It smells like something outside these walls.', dept: 'care', price: 6, effect: { hygiene: 16, stress: -3 }, line: 'You wash with the body wash and the shower smells like something outside these walls.' },
  { id: 'lotion', name: 'Body Lotion', desc: 'A bottle of lotion for dry skin and dry days.', dept: 'care', price: 5, effect: { hygiene: 8, stress: -3 }, line: 'You work the lotion into dry hands and elbows. Small care, but it helps.' },
  { id: 'razor', name: 'Disposable Razor', desc: 'A single-blade razor in a sealed pack. Shave at the sink and bin the blade.', dept: 'care', price: 4, effect: { hygiene: 10, stress: -1 }, line: 'You shave at the sink, careful with the blade, and wrap it before you bin it.' },
  { id: 'tissues', name: 'Pocket Tissues', desc: 'A pack of pocket tissues.', dept: 'care', price: 2, effect: { hygiene: 6, stress: -1 }, line: 'You wipe the dust and grime off your face with the tissues.' },
  { id: 'wipes', name: 'Wet Wipes', desc: 'A pack of wet wipes. The closest thing to a shower on a lockdown day.', dept: 'care', price: 3, effect: { hygiene: 12, stress: -1 }, line: 'A few wet wipes go a long way when the showers are locked down.' },
  { id: 'detergent', name: 'Laundry Soap', desc: 'A bar of laundry soap for the cell sink.', dept: 'care', price: 4, effect: { hygiene: 10, stress: -1 }, line: 'You hand-wash your socks and shirt in the cell sink. They dry on the bars overnight.' },

  // ── Clothing & bedding (kept in the cell) ───────────────────────────────
  { id: 'tee', name: 'White T-Shirt', desc: 'A plain white T-shirt in a clear plastic bag.', dept: 'clothes', price: 8, keep: true, comfort: 2 },
  { id: 'socks', name: 'White Socks (3 pairs)', desc: 'Three pairs of white tube socks.', dept: 'clothes', price: 7, keep: true, comfort: 2 },
  { id: 'boxers', name: 'Boxer Shorts (2 pairs)', desc: 'Two pairs of boxer shorts.', dept: 'clothes', price: 10, keep: true, comfort: 2 },
  { id: 'thermal', name: 'Thermal Long Johns', desc: 'A set of thermal long johns. The block runs cold at night.', dept: 'clothes', price: 14, keep: true, comfort: 2 },
  { id: 'hoodie', name: 'Grey Sweatshirt', desc: 'A grey sweatshirt with no strings in the hood.', dept: 'clothes', price: 16, keep: true, comfort: 3 },
  { id: 'sweatpants', name: 'Sweatpants', desc: 'Grey sweatpants with a drawstring.', dept: 'clothes', price: 14, keep: true, comfort: 2 },
  { id: 'slides', name: 'Shower Slides', desc: 'A pair of plastic slides for the shower floor.', dept: 'clothes', price: 9, keep: true, comfort: 1 },
  { id: 'towel', name: 'Bath Towel', desc: 'A thin white towel, softer than the one issued at intake.', dept: 'clothes', price: 8, keep: true, comfort: 2 },
  { id: 'blanket', name: 'Extra Blanket', desc: 'A second wool blend blanket for the bunk. The night air does not get through it.', dept: 'clothes', price: 13, keep: true, comfort: 3 },
  { id: 'pillow', name: 'Pillow', desc: 'A pillow of your own, with a case. Your neck stops complaining.', dept: 'clothes', price: 12, keep: true, comfort: 3 },

  // ── Mail & stationery (kept in the cell) ────────────────────────────────
  { id: 'writing_paper', name: 'Writing Paper', desc: 'A pad of lined paper for letters home.', dept: 'mail', price: 3, keep: true, comfort: 1 },
  { id: 'envelopes', name: 'Envelopes', desc: 'A pack of envelopes with the prison\'s return address stamped on.', dept: 'mail', price: 2, keep: true, comfort: 1 },
  { id: 'stamps', name: 'Postage Stamps', desc: 'A book of stamps. Outgoing mail leaves the block each morning at count.', dept: 'mail', price: 4, keep: true, comfort: 1 },
  { id: 'pen', name: 'Ballpoint Pen', desc: 'A blue ballpoint pen with a clear barrel.', dept: 'mail', price: 2, keep: true, comfort: 1 },
  { id: 'pencils', name: 'Pencils', desc: 'Two pencils and a small sharpener. No eraser.', dept: 'mail', price: 2, keep: true, comfort: 1 },
  { id: 'notebook', name: 'Notebook', desc: 'A lined notebook for lists, letters or a diary nobody else gets to read.', dept: 'mail', price: 3, keep: true, comfort: 1 },
  { id: 'crossword', name: 'Crossword Puzzle Book', desc: 'A book of crossword puzzles. Hours go by faster with a pencil in your hand.', dept: 'mail', price: 4, keep: true, comfort: 2 },
  { id: 'calendar', name: 'Wall Calendar', desc: 'A small calendar for the cell wall. You cross the days off one at a time.', dept: 'mail', price: 3, keep: true, comfort: 1 },
  { id: 'cards', name: 'Greeting Cards', desc: 'Two blank greeting cards for birthdays and the like.', dept: 'mail', price: 3, keep: true, comfort: 1 },
  { id: 'folder', name: 'Photo Folder', desc: 'A folding folder with pockets for photos and letters.', dept: 'mail', price: 3, keep: true, comfort: 1 },

  // ── Radio, TV & games (kept in the cell) ────────────────────────────────
  { id: 'radio', name: 'AM/FM Radio', desc: 'A small transistor radio in a clear plastic case. You listen with one earbud after lockup.', dept: 'leisure', price: 28, keep: true, comfort: 4 },
  { id: 'headphones', name: 'Headphones', desc: 'Foam headphones for the radio. The tier stays out of your head for a while.', dept: 'leisure', price: 14, keep: true, comfort: 2 },
  { id: 'tv', name: '13-inch TV', desc: 'A small television in a clear, bolted case. The only one on the tier, if you buy it.', dept: 'leisure', price: 85, keep: true, comfort: 8 },
  { id: 'batteries', name: 'AA Batteries', desc: 'A pack of AA batteries. The radio eats them fast.', dept: 'leisure', price: 5, keep: true, comfort: 1 },
  { id: 'alarm_clock', name: 'Alarm Clock', desc: 'A battery alarm clock. Count gets called with or without it.', dept: 'leisure', price: 12, keep: true, comfort: 2 },
  { id: 'playing_cards', name: 'Playing Cards', desc: 'A worn deck of cards. The block\'s favourite way to pass a lockdown.', dept: 'leisure', price: 5, keep: true, comfort: 2 },
  { id: 'dominoes', name: 'Dominoes', desc: 'A tin of dominoes. The slam of them echoes down the tier.', dept: 'leisure', price: 8, keep: true, comfort: 2 },
  { id: 'chess', name: 'Chess Set', desc: 'A folding chess set with green and cream plastic pieces.', dept: 'leisure', price: 12, keep: true, comfort: 3 },
  { id: 'paperback', name: 'Paperback Western', desc: 'A dog-eared paperback western. A good book makes the night shorter.', dept: 'leisure', price: 5, keep: true, comfort: 2 },
  { id: 'sudoku', name: 'Sudoku Book', desc: 'A book of number puzzles, easy and hard.', dept: 'leisure', price: 4, keep: true, comfort: 2 },
];

export const COMMISSARY_BY_ID: Record<string, CommissaryItem> = Object.fromEntries(COMMISSARY.map((c) => [c.id, c]));

/** The window is staffed from 07:00 to 20:30. */
export const COMMISSARY_OPEN_FROM = 7 * 60;
export const COMMISSARY_OPEN_TO = 20 * 60 + 30;

export function commissaryOpen(minutes: number): boolean {
  return minutes >= COMMISSARY_OPEN_FROM && minutes <= COMMISSARY_OPEN_TO;
}

/** Total comfort of the goods kept in a cell. */
export function comfortOf(goods: string[] | undefined): number {
  let n = 0;
  for (const id of goods ?? []) n += COMMISSARY_BY_ID[id]?.comfort ?? 0;
  return n;
}

/** Daily stress relief from the comfort goods in a cell. Caps at 8 a day. */
export function comfortRelief(comfort: number): number {
  return Math.round(Math.min(8, comfort * 0.4) * 10) / 10;
}

/** True for goods that go in the bag and can be used from it. */
export function isUsable(id: string): boolean {
  const c = COMMISSARY_BY_ID[id];
  return !!c && !c.keep && !!c.effect;
}

/** True for goods that stay in the cell. */
export function isKeepGood(id: string): boolean {
  return !!COMMISSARY_BY_ID[id]?.keep;
}

/** What a use good does, written for the shop row: "Hunger +34 · Thirst -3". */
export function effectText(e: NeedsDelta | undefined): string {
  if (!e) return '';
  const labels: [keyof NeedsDelta, string][] = [
    ['hunger', 'Hunger'], ['thirst', 'Thirst'], ['sleep', 'Energy'], ['hygiene', 'Hygiene'], ['stress', 'Stress'], ['health', 'Health'], ['stamina', 'Stamina'],
  ];
  return labels.filter(([k]) => typeof e[k] === 'number' && e[k] !== 0).map(([k, name]) => `${name} ${e[k]! > 0 ? '+' : '-'}${Math.abs(e[k]!)}`).join(' · ');
}
