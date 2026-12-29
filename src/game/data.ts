import type {
  Appearance, BusinessTypeDef, BuildingDef, FurnitureDef, FurnitureRoom, GameSettings, InventoryItem, NPCDef, OutfitId, Personality, VehicleDef, VehicleKind,
} from './types';
import * as CM from './commissary';
import * as ET from './escapeTools';

export const GAME_VERSION = 3;
export const DAY_START = 360; // 06:00
export const LOCKDOWN_MIN = 1290; // 21:30
export const RELEASE_MIN = 360;

export const DEFAULT_SETTINGS: GameSettings = {
  quality: 'high', lowMemory: false, sensitivity: 1, volume: 0.6, showFps: false,
  textSize: 'normal', colorBlind: 'off',
  keyAttack: 'KeyR', keyBlock: 'KeyG', keyDodge: 'Space', keyTakedown: 'KeyT', keyFinish: 'KeyX',
};

export const DEFAULT_APPEARANCE: Appearance = {
  skin: 2, hairStyle: 'short', hairColor: 0x2b1d16, facialHair: 'none', faceShape: 'angular',
  build: 0.5, height: 1, glasses: false, accessory: 'none', tattoo: false, scar: false,
};

export const SKIN_TONES = [0xf2d0b3, 0xe0b48d, 0xc68e63, 0x9c6a44, 0x72482f, 0x4e3020];
export const HAIR_COLORS = [0x161616, 0x2b1d16, 0x513423, 0x8a5a33, 0xc69c5e, 0x9b3a2a, 0xcfcfcf, 0x52204f];
export const OUTFIT_LABELS: Record<OutfitId, string> = {
  prison: 'Prison Jumpsuit', guard: 'Guard Uniform', casual: 'Casual Wear', street: 'Street Wear',
  business: 'Business Suit', workwear: 'Workwear', luxury: 'Luxury Attire', coat: 'Long Coat',
};

export const OUTFIT_COLORS: Record<OutfitId, { top: number; bottom: number; accent: number; shoe: number }> = {
  prison: { top: 0xe06a1d, bottom: 0xd9611a, accent: 0xf2c14e, shoe: 0x1c1c1c },
  guard: { top: 0x1d2c44, bottom: 0x141d2c, accent: 0xd7b25a, shoe: 0x0e0e0e },
  casual: { top: 0x48657a, bottom: 0x2f3d51, accent: 0xd8d5ca, shoe: 0xd9d6cf },
  street: { top: 0x2d2b2f, bottom: 0x3e4b58, accent: 0xc4472f, shoe: 0xe6e3dc },
  business: { top: 0x222733, bottom: 0x1e222d, accent: 0x8b1f2a, shoe: 0x14110e },
  workwear: { top: 0xb4562a, bottom: 0x3c4a57, accent: 0xe3d45a, shoe: 0x5c4029 },
  luxury: { top: 0x16161a, bottom: 0x16161a, accent: 0xc7a252, shoe: 0x0e0b08 },
  coat: { top: 0x4a3b2c, bottom: 0x2a3038, accent: 0xd4c5a9, shoe: 0x1f1915 },
};

export const ITEM_DEFS: Record<string, Omit<InventoryItem, 'qty'>> = {
  energy_bar: { id: 'energy_bar', name: 'Energy Bar', desc: 'A dense ration bar. Restores some hunger.', kind: 'food', value: 8 },
  water_bottle: { id: 'water_bottle', name: 'Water Bottle', desc: 'Clean water. Restores thirst.', kind: 'food', value: 5 },
  sandwich: { id: 'sandwich', name: 'Sandwich', desc: 'A plain sandwich wrapped in paper.', kind: 'food', value: 10 },
  coffee: { id: 'coffee', name: 'Coffee', desc: 'Hot, bitter coffee. Restores energy.', kind: 'food', value: 7 },
  cigarettes: { id: 'cigarettes', name: 'Cigarettes', desc: 'A pack of cigarettes. Common contraband and trade goods.', kind: 'contraband', value: 25 },
  phone: { id: 'phone', name: 'Burner Phone', desc: 'A cheap prepaid phone with no registered owner.', kind: 'contraband', value: 120 },
  lockpick: { id: 'lockpick', name: 'Lockpick Set', desc: 'A slim folding set of picks in a cloth roll.', kind: 'tool', value: 90 },
  wrench: { id: 'wrench', name: 'Heavy Wrench', desc: 'A solid steel wrench. Heavy enough for stubborn bolts.', kind: 'tool', value: 95 },
  cutters: { id: 'cutters', name: 'Wire Cutters', desc: 'Hardened cutters with rubber grips.', kind: 'tool', value: 110 },
  bandage: { id: 'bandage', name: 'Bandage Roll', desc: 'Clean gauze for minor injuries.', kind: 'misc', value: 20 },
  painkillers: { id: 'painkillers', name: 'Painkillers', desc: 'Take the edge off pain and stress.', kind: 'misc', value: 25 },
  flashlight: { id: 'flashlight', name: 'Pocket Flashlight', desc: 'A small flashlight with a cracked lens.', kind: 'tool', value: 30 },
  tool_kit: { id: 'tool_kit', name: 'Mechanic Tool Kit', desc: 'A roll of spanners and screwdrivers.', kind: 'tool', value: 150 },
  stolen_watch: { id: 'stolen_watch', name: 'Wristwatch', desc: 'A good watch with the serial number filed off. A fence will pay for it.', kind: 'contraband', value: 60 },
  stolen_camera: { id: 'stolen_camera', name: 'Boxed Camera', desc: 'A camera still in its shrink wrap, price tag picked off. Stolen stock.', kind: 'contraband', value: 130 },
  stolen_jewelry: { id: 'stolen_jewelry', name: 'Jewellery Case', desc: 'A small case of gold chains from a shop window. Hot on the street.', kind: 'contraband', value: 190 },
  // ── Loot items carried by NPCs and stored in containers ───────────────
  wallet: { id: 'wallet', name: 'Folding Wallet', desc: 'A worn folding wallet. The cards are gone, but the leather is good.', kind: 'misc', value: 14, weight: 0.1, glyph: '👛' },
  coins: { id: 'coins', name: 'Loose Change', desc: 'A handful of small coins, warm from a pocket.', kind: 'misc', value: 4, weight: 0.02, glyph: '🪙' },
  gift_card: { id: 'gift_card', name: 'Gift Card', desc: 'A store gift card with a few dollars left on it.', kind: 'misc', value: 22, weight: 0.01, glyph: '🎁' },
  keys_house: { id: 'keys_house', name: 'House Keys', desc: 'A ring of door keys on a bent clip.', kind: 'tool', value: 6, weight: 0.07, glyph: '🔑' },
  keys_car: { id: 'keys_car', name: 'Car Keys', desc: 'A car key with a worn fob.', kind: 'tool', value: 28, weight: 0.09, glyph: '🔑' },
  keycard: { id: 'keycard', name: 'Work Keycard', desc: 'A plastic keycard with a faded staff photo.', kind: 'tool', value: 36, weight: 0.02, glyph: '🪪' },
  smartphone: { id: 'smartphone', name: 'Smartphone', desc: 'A locked smartphone in a scuffed case. It is worth money to the right buyer.', kind: 'contraband', value: 175, weight: 0.18, glyph: '📱' },
  laptop: { id: 'laptop', name: 'Laptop', desc: 'A closed laptop in a soft sleeve. Heavier than it looks.', kind: 'contraband', value: 360, weight: 1.5, glyph: '💻' },
  watch_steel: { id: 'watch_steel', name: 'Steel Watch', desc: 'A plain steel watch that still keeps good time.', kind: 'misc', value: 55, weight: 0.09, glyph: '⌚' },
  watch_gold: { id: 'watch_gold', name: 'Gold Watch', desc: 'A gold-cased watch with a scratched engraving on the back.', kind: 'contraband', value: 165, weight: 0.11, glyph: '⌚' },
  jewelry_ring: { id: 'jewelry_ring', name: 'Gold Ring', desc: 'A heavy gold ring, still warm from a finger.', kind: 'contraband', value: 130, weight: 0.02, glyph: '💍' },
  sunglasses: { id: 'sunglasses', name: 'Sunglasses', desc: 'Dark glasses in a narrow case.', kind: 'misc', value: 42, weight: 0.08, glyph: '🕶' },
  jacket: { id: 'jacket', name: 'Folded Jacket', desc: 'A folded jacket, too worn to sell for much.', kind: 'clothing', value: 22, weight: 0.9, glyph: '🧥' },
  work_shirt: { id: 'work_shirt', name: 'Work Shirt', desc: 'A plain work shirt with a name tag stitched inside.', kind: 'clothing', value: 10, weight: 0.35, glyph: '👕' },
  canvas_bag: { id: 'canvas_bag', name: 'Canvas Bag', desc: 'A canvas shoulder bag with a broken zip pull.', kind: 'misc', value: 24, weight: 0.5, glyph: '🎒' },
  business_docs: { id: 'business_docs', name: 'Business Documents', desc: 'A folder of invoices and signed delivery notes.', kind: 'misc', value: 30, weight: 0.2, glyph: '📁' },
  id_card: { id: 'id_card', name: 'ID Card', desc: 'A staff or resident ID card in a clear sleeve.', kind: 'misc', value: 16, weight: 0.01, glyph: '🪪' },
  letter: { id: 'letter', name: 'Personal Letter', desc: 'A handwritten letter, folded many times.', kind: 'misc', value: 4, weight: 0.01, glyph: '✉' },
  photo: { id: 'photo', name: 'Photograph', desc: 'A small creased photograph of people at a table.', kind: 'misc', value: 5, weight: 0.01, glyph: '🖼' },
  notebook: { id: 'notebook', name: 'Pocket Notebook', desc: 'A notebook full of tight handwriting and crossed-out lines.', kind: 'misc', value: 8, weight: 0.2, glyph: '📓' },
  novel: { id: 'novel', name: 'Paperback Novel', desc: 'A paperback with a cracked spine and a folded corner.', kind: 'misc', value: 6, weight: 0.28, glyph: '📕' },
  lucky_coin: { id: 'lucky_coin', name: 'Old Coin', desc: 'An old coin worn smooth. Somebody kept it for luck.', kind: 'misc', value: 38, weight: 0.02, glyph: '🪙' },
  rare_stamp: { id: 'rare_stamp', name: 'Rare Stamp', desc: 'A mint stamp in a paper sleeve. A collector would pay well.', kind: 'misc', value: 72, weight: 0.01, glyph: '📜' },
  casino_chip: { id: 'casino_chip', name: 'Casino Chip', desc: 'A heavy clay chip from a card room across the county line.', kind: 'misc', value: 48, weight: 0.02, glyph: '🎰' },
  medal: { id: 'medal', name: 'Service Medal', desc: 'A tarnished service medal on a faded ribbon.', kind: 'misc', value: 80, weight: 0.1, glyph: '🎖' },
  ticket_stub: { id: 'ticket_stub', name: 'Ticket Stub', desc: 'A torn ticket stub from a show long past.', kind: 'misc', value: 7, weight: 0.01, glyph: '🎫' },
  lighter: { id: 'lighter', name: 'Lighter', desc: 'A scratched steel lighter with half its fuel left.', kind: 'tool', value: 6, weight: 0.04, glyph: '🔥' },
  cuffs: { id: 'cuffs', name: 'Steel Cuffs', desc: 'A pair of steel cuffs on a short chain. Officers carry these.', kind: 'tool', value: 65, weight: 0.35, glyph: '⛓' },
  stethoscope: { id: 'stethoscope', name: 'Stethoscope', desc: 'A stethoscope with a cracked earpiece. It still works.', kind: 'tool', value: 90, weight: 0.3, glyph: '🩺' },
  first_aid: { id: 'first_aid', name: 'First Aid Pouch', desc: 'A small zip pouch of gauze, tape and antiseptic.', kind: 'misc', value: 42, weight: 0.35, glyph: '🩹' },
  apple: { id: 'apple', name: 'Apple', desc: 'A slightly bruised apple. Restores some hunger.', kind: 'food', value: 3, weight: 0.15, glyph: '🍎' },
  chocolate_bar: { id: 'chocolate_bar', name: 'Chocolate Bar', desc: 'A half-melted chocolate bar. Restores some hunger.', kind: 'food', value: 6, weight: 0.1, glyph: '🍫' },
  ration_pack: { id: 'ration_pack', name: 'Ration Pack', desc: 'A sealed ration pack. Plain, filling and slow to spoil.', kind: 'food', value: 12, weight: 0.4, glyph: '🥫' },
};

// Commissary goods you carry and use from the bag (snacks, drinks, hygiene).
// They are defined once in commissary.ts so the shop, the bag and the use effects always agree.
for (const c of CM.COMMISSARY) {
  if (c.keep || ITEM_DEFS[c.id]) continue;
  ITEM_DEFS[c.id] = {
    id: c.id, name: c.name, desc: c.desc,
    kind: c.dept === 'snacks' || c.dept === 'drinks' ? 'food' : 'misc',
    value: Math.max(1, Math.round(c.price * 0.5)), weight: 0.2,
  };
}

// Escape tools (spoon, chisel, hacksaw, rope and so on). The skills they cover live in escapeTools.ts.
for (const t of ET.TOOL_ITEMS) {
  if (ITEM_DEFS[t.id]) continue;
  ITEM_DEFS[t.id] = { id: t.id, name: t.name, desc: t.desc, kind: 'tool', value: t.value, weight: t.weight, glyph: t.glyph };
}

export const BUSINESS_TYPES: BusinessTypeDef[] = [
  { id: 'restaurant', name: 'Restaurant', description: 'A seated kitchen. Food costs, staffing, and reputation drive everything.', basePrice: 22, unitCost: 7, baseDemand: 34, staffNeeded: 2, maxInventory: 220, licenseFee: 180, equipmentCost: 450, decorCost: 300, elastic: 0.9, service: false, icon: 'R' },
  { id: 'garage', name: 'Automotive Garage', description: 'Repairs and service. Fewer customers, higher tickets.', basePrice: 95, unitCost: 32, baseDemand: 9, staffNeeded: 2, maxInventory: 90, licenseFee: 260, equipmentCost: 700, decorCost: 180, elastic: 1.2, service: true, icon: 'G' },
  { id: 'clothing', name: 'Clothing Store', description: 'Retail apparel with sharp margins and seasonal swings.', basePrice: 38, unitCost: 15, baseDemand: 24, staffNeeded: 1, maxInventory: 180, licenseFee: 150, equipmentCost: 300, decorCost: 350, elastic: 1.4, service: false, icon: 'C' },
  { id: 'construction', name: 'Construction Company', description: 'Contract work awarded by reputation. Lean inventory, steady demand.', basePrice: 160, unitCost: 55, baseDemand: 5, staffNeeded: 3, maxInventory: 60, licenseFee: 300, equipmentCost: 900, decorCost: 80, elastic: 1.1, service: true, icon: 'B' },
  { id: 'factory', name: 'Factory', description: 'Production lines with high volume and heavy overhead.', basePrice: 30, unitCost: 13, baseDemand: 42, staffNeeded: 4, maxInventory: 420, licenseFee: 420, equipmentCost: 1100, decorCost: 100, elastic: 1.3, service: false, icon: 'F' },
  { id: 'nightclub', name: 'Nightclub', description: 'Late-night trade. Big takings when the room and the name are right.', basePrice: 28, unitCost: 8, baseDemand: 46, staffNeeded: 3, maxInventory: 260, licenseFee: 380, equipmentCost: 750, decorCost: 650, elastic: 0.8, service: false, icon: 'N' },
  { id: 'retail', name: 'Retail Store', description: 'General goods. Reliable, competitive, and price-sensitive.', basePrice: 26, unitCost: 11, baseDemand: 38, staffNeeded: 1, maxInventory: 300, licenseFee: 120, equipmentCost: 280, decorCost: 220, elastic: 1.5, service: false, icon: 'S' },
  { id: 'entertainment', name: 'Entertainment Company', description: 'Events, music, and promotion. Small team, big swings.', basePrice: 70, unitCost: 20, baseDemand: 14, staffNeeded: 2, maxInventory: 100, licenseFee: 320, equipmentCost: 600, decorCost: 320, elastic: 1.2, service: true, icon: 'E' },
  { id: 'tech', name: 'Technology Business', description: 'Software and services. Low inventory, skilled staff, strong name value.', basePrice: 120, unitCost: 28, baseDemand: 10, staffNeeded: 2, maxInventory: 80, licenseFee: 450, equipmentCost: 850, decorCost: 200, elastic: 0.9, service: true, icon: 'T' },
  { id: 'warehouse', name: 'Warehouse', description: 'Storage and logistics. Thin margins, high volume, lots of space.', basePrice: 46, unitCost: 27, baseDemand: 28, staffNeeded: 2, maxInventory: 500, licenseFee: 200, equipmentCost: 520, decorCost: 50, elastic: 1.2, service: false, icon: 'W' },
  { id: 'service', name: 'Service Company', description: 'Cleaning, repairs, and odd jobs. Flexible and easy to run.', basePrice: 55, unitCost: 16, baseDemand: 18, staffNeeded: 1, maxInventory: 120, licenseFee: 140, equipmentCost: 320, decorCost: 90, elastic: 1.1, service: true, icon: 'V' },
  { id: 'lawfirm', name: 'Law Firm', description: 'Legal counsel, filings and court work. Needs an admitted solicitor to register the practice.', basePrice: 420, unitCost: 40, baseDemand: 8, staffNeeded: 3, maxInventory: 60, licenseFee: 900, equipmentCost: 1400, decorCost: 600, elastic: 0.7, service: true, icon: 'L' },
];

// The Hearth & Home furniture store: five departments, ten pieces each.
// Each piece is delivered into the player's home and drawn there in full 3D.
export const FURNITURE_ROOMS: { id: FurnitureRoom; name: string }[] = [
  { id: 'living', name: 'Living room' },
  { id: 'bedroom', name: 'Bedroom' },
  { id: 'kitchen', name: 'Kitchen & dining' },
  { id: 'bathroom', name: 'Bathroom' },
  { id: 'office', name: 'Office' },
];

export const FURNITURE: FurnitureDef[] = [
  // ── Living room ───────────────────────────────────────────────────────
  { id: 'sofa', name: 'Slate Sofa', price: 260, desc: 'A deep three-seat sofa in grey fabric.', slot: 'living', room: 'living', model: 'sofa', a: 0x555d63, b: 0x646d74, c: 0x2a2d31, w: 2.2, d: 0.95, value: 200, standing: 1 },
  { id: 'armchair', name: 'Leather Armchair', price: 190, desc: 'Worn brown leather with brass studs.', slot: 'living', room: 'living', model: 'armchair', a: 0x6f4631, b: 0x7d523a, c: 0x3a2d22, w: 0.95, d: 0.95, value: 150, standing: 1 },
  { id: 'coffee_table', name: 'Walnut Coffee Table', price: 180, desc: 'A low table in dark walnut with a shelf below.', slot: 'living', room: 'living', model: 'table_low', a: 0x5a3d2b, b: 0x3a281c, c: 0x8a6a48, w: 1.1, d: 0.6, value: 140, standing: 1 },
  { id: 'tv', name: 'Flat Screen & Stand', price: 420, desc: 'A wide television on a low walnut stand.', slot: 'media', room: 'living', model: 'tv', a: 0x3a2c22, b: 0x2a2d31, c: 0x2f6a8a, w: 2.0, d: 0.5, value: 320, standing: 1 },
  { id: 'floor_lamp', name: 'Brass Floor Lamp', price: 130, desc: 'A tall brass lamp with a warm shade.', slot: 'living', room: 'living', model: 'lamp', a: 0xb8923f, b: 0x3a2d22, c: 0xffe0b0, w: 0.5, d: 0.5, value: 100, standing: 1 },
  { id: 'bookshelf', name: 'Filled Bookshelf', price: 180, desc: 'A tall shelf of secondhand books.', slot: 'decor', room: 'living', model: 'bookshelf', a: 0x6e5a46, b: 0x7a352c, c: 0x2f4d6b, w: 1.2, d: 0.42, value: 140, standing: 2 },
  { id: 'plant', name: 'Tall Potted Palm', price: 70, desc: 'A little green in a dim room.', slot: 'decor', room: 'living', model: 'plant', a: 0x4f7a4c, b: 0x8a6a55, c: 0x3f5a3c, w: 0.7, d: 0.7, value: 50, standing: 1 },
  { id: 'area_rug', name: 'Wool Area Rug', price: 150, desc: 'A thick rug that softens a hard floor.', slot: 'decor', room: 'living', model: 'rug', a: 0x756a61, b: 0x8a7d70, c: 0x5a5048, w: 2.6, d: 1.9, value: 120, standing: 1, flat: true },
  { id: 'framed_print', name: 'Framed Print', price: 160, desc: 'A framed print for a bare wall.', slot: 'decor', room: 'living', model: 'art', a: 0x3a2c22, b: 0xd8c9a8, c: 0x7a352c, w: 1.2, d: 0.1, value: 130, standing: 2, wall: true },
  { id: 'pouf', name: 'Velvet Pouf', price: 90, desc: 'A soft footstool in plum velvet.', slot: 'living', room: 'living', model: 'pouf', a: 0x7a4a52, b: 0x9a6a5a, c: 0x4a2a30, w: 0.6, d: 0.6, value: 70, standing: 1 },
  // ── Bedroom ───────────────────────────────────────────────────────────
  { id: 'bedframe', name: 'Oak Bed Frame', price: 360, desc: 'A solid oak frame around your bed. It raises the look of the bedroom.', slot: 'sleep', room: 'bedroom', value: 280, standing: 1 },
  { id: 'nightstand', name: 'Oak Nightstand', price: 120, desc: 'A small drawer table beside the bed.', slot: 'sleep', room: 'bedroom', model: 'side_table', a: 0x8a6a48, b: 0x5a3d2b, c: 0xb8923f, w: 0.55, d: 0.5, value: 90, standing: 1 },
  { id: 'dresser', name: 'Six-Drawer Dresser', price: 280, desc: 'A broad chest of drawers in warm oak.', slot: 'sleep', room: 'bedroom', model: 'dresser', a: 0x8a6a48, b: 0x7a5a3a, c: 0xb8923f, w: 1.3, d: 0.5, value: 220, standing: 1 },
  { id: 'bedside_lamp', name: 'Bedside Lamp', price: 60, desc: 'A small lamp with a soft warm shade.', slot: 'sleep', room: 'bedroom', model: 'lamp_small', a: 0x7a5a3a, b: 0xffdca8, c: 0x000000, w: 0.4, d: 0.4, value: 45, standing: 0 },
  { id: 'tall_mirror', name: 'Full-Length Mirror', price: 150, desc: 'A tall mirror in a brass frame.', slot: 'decor', room: 'bedroom', model: 'mirror', a: 0xb8923f, b: 0xa8c4d4, c: 0x3a2d22, w: 0.75, d: 0.1, value: 120, standing: 1, wall: true },
  { id: 'bed_rug', name: 'Wool Bedroom Rug', price: 130, desc: 'A thick rug beside the bed.', slot: 'decor', room: 'bedroom', model: 'rug', a: 0x8a7a6a, b: 0xa89a88, c: 0x6a5c50, w: 2.6, d: 1.8, value: 100, standing: 1, flat: true },
  { id: 'bench', name: 'Upholstered Bench', price: 190, desc: 'A padded bench at the foot of the bed.', slot: 'sleep', room: 'bedroom', model: 'bench', a: 0x6a4a52, b: 0x3a2d28, c: 0x7a5a62, w: 1.3, d: 0.45, value: 150, standing: 1 },
  { id: 'reading_chair', name: 'Reading Chair', price: 210, desc: 'A deep green chair for a quiet corner.', slot: 'sleep', room: 'bedroom', model: 'armchair', a: 0x4f6a52, b: 0x5f7a62, c: 0x3a2d28, w: 0.95, d: 0.95, value: 170, standing: 1 },
  { id: 'wardrobe', name: 'Fitted Wardrobe', price: 520, desc: 'A tall two-door wardrobe in walnut.', slot: 'sleep', room: 'bedroom', model: 'wardrobe', a: 0x7a5a3a, b: 0x8a6a48, c: 0xb8923f, w: 1.4, d: 0.6, value: 420, standing: 2 },
  { id: 'dressing_table', name: 'Dressing Table', price: 320, desc: 'A cream table with a gold stool and a mirror.', slot: 'sleep', room: 'bedroom', model: 'desk', a: 0xe0d6c8, b: 0xc9aa5a, c: 0xb8923f, w: 1.1, d: 0.5, value: 260, standing: 2 },
  // ── Kitchen & dining ──────────────────────────────────────────────────
  { id: 'dining', name: 'Round Breakfast Table', price: 310, desc: 'A round table with three chairs.', slot: 'kitchen', room: 'kitchen', model: 'table_round', a: 0x9a7448, b: 0x3a2d22, c: 0x8a6a48, w: 2.0, d: 1.9, value: 250, standing: 1 },
  { id: 'chairs_pair', name: 'Pair of Dining Chairs', price: 180, desc: 'Two padded chairs in oak and dark leather.', slot: 'kitchen', room: 'kitchen', model: 'chair_pair', a: 0x8a6a48, b: 0x3a2d22, c: 0x7a5a3a, w: 1.1, d: 0.48, value: 140, standing: 1 },
  { id: 'kitchen_island', name: 'Butcher Block Island', price: 560, desc: 'A heavy island with an oak top and open shelves.', slot: 'kitchen', room: 'kitchen', model: 'kitchen_island', a: 0xb58a55, b: 0xc79a5e, c: 0x2a2d31, w: 1.5, d: 0.75, value: 450, standing: 2 },
  { id: 'bar_stools', name: 'Bar Stools', price: 140, desc: 'Two tall stools on a steel frame.', slot: 'kitchen', room: 'kitchen', model: 'stool_pair', a: 0x3a2d28, b: 0x8a6a48, c: 0x9aa2a8, w: 1.0, d: 0.4, value: 110, standing: 1 },
  { id: 'china_cabinet', name: 'China Cabinet', price: 480, desc: 'A walnut cabinet with dark doors and good plates.', slot: 'kitchen', room: 'kitchen', model: 'cabinet', a: 0x7a5a3a, b: 0x8a6a48, c: 0xd8d2c5, w: 1.4, d: 0.5, value: 380, standing: 2 },
  { id: 'kitchen_cart', name: 'Rolling Kitchen Cart', price: 220, desc: 'A steel cart with a wooden top and bottles.', slot: 'kitchen', room: 'kitchen', model: 'bar_cart', a: 0x9aa2a8, b: 0xc79a5e, c: 0x7a352c, w: 0.9, d: 0.55, value: 180, standing: 1 },
  { id: 'wine_rack', name: 'Wine Rack', price: 160, desc: 'A wall rack of red and white bottles.', slot: 'decor', room: 'kitchen', model: 'shelf_small', a: 0x6e5a46, b: 0x7a352c, c: 0x48623f, w: 0.8, d: 0.3, value: 120, standing: 1, wall: true },
  { id: 'herb_planter', name: 'Herb Planter', price: 60, desc: 'Fresh herbs in a clay pot.', slot: 'decor', room: 'kitchen', model: 'plant', a: 0x5f8a52, b: 0xb5714e, c: 0x3f5a3c, w: 0.5, d: 0.5, value: 45, standing: 0 },
  { id: 'pantry', name: 'Pantry Cupboard', price: 360, desc: 'A tall cream cupboard for dry goods.', slot: 'kitchen', room: 'kitchen', model: 'wardrobe', a: 0xe6e2d8, b: 0xcfcbc2, c: 0x9a7448, w: 1.2, d: 0.55, value: 290, standing: 1 },
  { id: 'coffee_station', name: 'Coffee Station', price: 240, desc: 'A black cabinet with a machine and steel trim.', slot: 'kitchen', room: 'kitchen', model: 'cabinet', a: 0x2a2d31, b: 0xc79a5e, c: 0x9aa2a8, w: 1.1, d: 0.45, value: 190, standing: 2 },
  // ── Bathroom ──────────────────────────────────────────────────────────
  { id: 'bath_mat', name: 'Bath Mat', price: 40, desc: 'A soft mat for wet feet.', slot: 'decor', room: 'bathroom', model: 'rug', a: 0xcfd6d2, b: 0x9fb0b5, c: 0x7a8088, w: 1.0, d: 0.65, value: 30, standing: 0, flat: true },
  { id: 'towel_rail', name: 'Heated Towel Rail', price: 140, desc: 'A brass rail with warm towels.', slot: 'decor', room: 'bathroom', model: 'towel_rack', a: 0xb8923f, b: 0xe8e4dc, c: 0x9aa2a8, w: 0.8, d: 0.12, value: 110, standing: 1, wall: true },
  { id: 'hamper', name: 'Wicker Laundry Hamper', price: 80, desc: 'A tall basket with a lid.', slot: 'decor', room: 'bathroom', model: 'hamper', a: 0xb59a6a, b: 0xd8d2c5, c: 0x8a6a48, w: 0.5, d: 0.5, value: 60, standing: 1 },
  { id: 'vanity', name: 'Vanity & Basin', price: 560, desc: 'A wood vanity with a stone top and a mirror.', slot: 'media', room: 'bathroom', model: 'vanity', a: 0x7a5a3a, b: 0xe8e4dc, c: 0xb8923f, w: 1.0, d: 0.45, value: 450, standing: 2 },
  { id: 'mirror_cabinet', name: 'Mirror Cabinet', price: 220, desc: 'A wall cabinet with a mirrored front.', slot: 'decor', room: 'bathroom', model: 'shelf_small', a: 0xe8e4dc, b: 0xa8c4d4, c: 0xb8923f, w: 0.8, d: 0.2, value: 170, standing: 2, wall: true },
  { id: 'bath_stool', name: 'Bath Stool', price: 70, desc: 'A small white stool for the shower corner.', slot: 'decor', room: 'bathroom', model: 'stool', a: 0xe8e4dc, b: 0x9a7448, c: 0xc9c5bc, w: 0.42, d: 0.42, value: 50, standing: 0 },
  { id: 'fern', name: 'Fern in Ceramic Pot', price: 70, desc: 'A fern that likes the steam.', slot: 'decor', room: 'bathroom', model: 'plant', a: 0x5f8a52, b: 0xd8d2c5, c: 0x3f5a3c, w: 0.5, d: 0.5, value: 50, standing: 1 },
  { id: 'glass_shelf', name: 'Glass Shelf', price: 110, desc: 'A shelf of soaps and bottles.', slot: 'decor', room: 'bathroom', model: 'shelf_small', a: 0xd8d2c5, b: 0x7fa0b5, c: 0xc9aa5a, w: 0.9, d: 0.22, value: 80, standing: 1, wall: true },
  { id: 'bath_rug', name: 'Bathroom Rug', price: 90, desc: 'A blue rug that dries fast.', slot: 'decor', room: 'bathroom', model: 'rug', a: 0x9fb0b5, b: 0xdfe6ea, c: 0x7a8088, w: 1.6, d: 1.0, value: 70, standing: 1, flat: true },
  { id: 'spa_bench', name: 'Spa Bench', price: 230, desc: 'A slatted cedar bench for the bathroom.', slot: 'kitchen', room: 'bathroom', model: 'bench', a: 0xd8c9a8, b: 0x7a5a3a, c: 0xa88a68, w: 1.0, d: 0.4, value: 190, standing: 2 },
  // ── Office ────────────────────────────────────────────────────────────
  { id: 'desk', name: 'Writing Desk', price: 290, desc: 'A desk, a lamp, and a drawer that sticks.', slot: 'office', room: 'office', model: 'desk', a: 0x9a7a52, b: 0x2a2d31, c: 0x7a5a3a, w: 1.5, d: 0.7, value: 230, standing: 1 },
  { id: 'office_chair', name: 'Swivel Office Chair', price: 180, desc: 'A black padded chair that turns.', slot: 'office', room: 'office', model: 'armchair', a: 0x2a2d31, b: 0x3a3d42, c: 0x55585c, w: 0.65, d: 0.65, value: 140, standing: 1 },
  { id: 'filing_cabinet', name: 'Filing Cabinet', price: 160, desc: 'A steel cabinet with three locked drawers.', slot: 'office', room: 'office', model: 'dresser', a: 0x7d8389, b: 0x9aa2a8, c: 0x2a2d31, w: 0.5, d: 0.55, value: 130, standing: 1 },
  { id: 'legal_bookcase', name: 'Legal Bookcase', price: 420, desc: 'A dark bookcase full of law books.', slot: 'office', room: 'office', model: 'bookshelf', a: 0x5a3d2b, b: 0x7a352c, c: 0x2f4d6b, w: 1.2, d: 0.42, value: 340, standing: 2 },
  { id: 'bankers_lamp', name: "Banker's Lamp", price: 80, desc: 'A green-glass lamp with a brass stem.', slot: 'office', room: 'office', model: 'lamp_small', a: 0xb8923f, b: 0x8fd6a8, c: 0x000000, w: 0.35, d: 0.35, value: 60, standing: 1 },
  { id: 'printer_stand', name: 'Printer & Stand', price: 210, desc: 'A grey printer on a black stand.', slot: 'media', room: 'office', model: 'cabinet', a: 0x6a6f75, b: 0x2a2d31, c: 0x3a3d42, w: 0.8, d: 0.5, value: 170, standing: 1 },
  { id: 'guest_armchair', name: 'Guest Armchair', price: 240, desc: 'A brown leather chair for visitors.', slot: 'office', room: 'office', model: 'armchair', a: 0x6a4a3e, b: 0x7a5a4a, c: 0x3a2d22, w: 0.95, d: 0.95, value: 190, standing: 1 },
  { id: 'office_rug', name: 'Wool Office Rug', price: 170, desc: 'A dark green rug that hides the floor.', slot: 'decor', room: 'office', model: 'rug', a: 0x5a6a5c, b: 0x7a8a6c, c: 0x3f4a40, w: 2.6, d: 1.8, value: 140, standing: 1, flat: true },
  { id: 'certificates', name: 'Framed Certificates', price: 90, desc: 'Two framed papers in a brass frame.', slot: 'decor', room: 'office', model: 'art', a: 0xb8923f, b: 0xe8e4dc, c: 0x7a352c, w: 0.9, d: 0.1, value: 70, standing: 1, wall: true },
  { id: 'globe', name: 'Globe on Stand', price: 140, desc: 'A blue globe on a wooden stand.', slot: 'media', room: 'office', model: 'globe', a: 0x3a6a8a, b: 0xb8923f, c: 0x9a7448, w: 0.5, d: 0.5, value: 110, standing: 2 },
];

export const CLOTHING_CATALOG: { id: OutfitId; name: string; price: number; desc: string }[] = [
  { id: 'casual', name: 'Casual Wear', price: 45, desc: 'Jeans, a soft jacket, plain sneakers. Easy to forget.' },
  { id: 'street', name: 'Street Wear', price: 95, desc: 'Dark layers, high tops, a cut that stands out.' },
  { id: 'workwear', name: 'Workwear', price: 70, desc: 'Canvas trousers and a high-visibility jacket.' },
  { id: 'coat', name: 'Long Coat', price: 160, desc: 'A heavy wool coat for cold nights.' },
  { id: 'business', name: 'Business Suit', price: 230, desc: 'Charcoal suit, pale shirt, dark tie.' },
  { id: 'luxury', name: 'Luxury Attire', price: 680, desc: 'Tailored black wool with gold accents.' },
];

export const VEHICLE_CATALOG: VehicleDef[] = [
  { kind: 'bicycle', name: 'City Bicycle', price: 190, speed: 8.5, fuelUse: 0, seats: 1, desc: 'No fuel. No plates. No noise.' },
  { kind: 'sedan', name: 'Marrow S4 Sedan', price: 1900, speed: 26, fuelUse: 0.022, seats: 4, desc: 'A sensible four-door with 96,000 miles.' },
  { kind: 'pickup', name: 'Ridge Pickup', price: 3400, speed: 24, fuelUse: 0.03, seats: 4, desc: 'A dented workhorse with a deep bed.' },
  { kind: 'van', name: 'Halcyon Cargo Van', price: 2700, speed: 21, fuelUse: 0.028, seats: 4, desc: 'A plain white van with tinted rear windows.' },
  { kind: 'motorcycle', name: 'Vesper 650', price: 1500, speed: 34, fuelUse: 0.018, seats: 1, desc: 'Quick, loud, and easy to park.' },
  { kind: 'sports', name: 'Apex GT Coupe', price: 9400, speed: 40, fuelUse: 0.036, seats: 2, desc: 'Low, wide, and expensive to keep on the road.' },
];

export const VEHICLE_NAMES: Record<VehicleKind, string> = {
  sedan: 'Sedan', pickup: 'Pickup', van: 'Van', sports: 'Coupe', motorcycle: 'Motorcycle', bicycle: 'Bicycle', truck: 'Truck', taxi: 'Taxi',
};

export function personality(greed: number, aggression: number, friendliness: number, suspicion: number, honesty: number, ambition: number, charm: number): Personality {
  return { greed, aggression, friendliness, suspicion, honesty, ambition, charm };
}

export function ap(skin: number, hairStyle: Appearance['hairStyle'], hairColor: number, facialHair: Appearance['facialHair'], faceShape: Appearance['faceShape'], build: number, height: number, glasses = false, accessory: Appearance['accessory'] = 'none', tattoo = false, scar = false): Appearance {
  return { skin, hairStyle, hairColor, facialHair, faceShape, build, height, glasses, accessory, tattoo, scar };
}

export const PRISON_WAYPOINTS: Record<string, [number, number]> = {
  gw_cor_w: [-21, -15], gw_cor_m: [-8, -15], gw_cor_e: [8, -15], gw_cor_east: [17, -15],
  gw_alley: [22, -12], gw_alley_n: [22, -38], gw_court: [-8, 0.8], gw_court_e: [12, 0.8],
  gw_west: [-24.5, 10], gw_south_walk: [-16, 23], gw_east_west: [-24.5, 23],
  gw_yard_out: [23, 23], gw_yard_mid: [34, 23.5], gw_yard_s: [36, 34], gw_yard_n: [34, 11],
  gw_dock: [44.6, 26], gw_dock_n: [44.6, 14], gw_service: [46.5, 31],
  gw_caf_out: [40, -4], gw_workshop_out: [34, -32], gw_workshop_in: [35, -38], gw_checkpoint_out: [43.6, 0],
};

export const PRISON_SPOTS: Record<string, [number, number][]> = {
  corridor: [[-21.5, -15.6], [-11, -14.2], [-1.5, -15.8], [8, -14.3], [16, -15.7], [-6, -14.4], [2, -15.6], [-17, -14.1]],
  cafeteria: [[28, -8.6], [33.5, -14], [40, -12.5], [46, -14], [32.5, -18.2], [45, -18.2], [29, -19.1], [38, -8.5], [48, -8.6], [36, -11]],
  kitchen: [[27.5, -22.5], [44, -23.5], [48, -24.5], [40, -24.8], [36.5, -27.5]],
  yard: [[29, 11], [36, 12], [39, 17], [30, 27], [36, 25], [40, 32], [31, 35], [37, 35.5], [28, 20], [34, 31]],
  laundry: [[-36, -26], [-29.5, -24], [-29.5, -12], [-36, -11], [-31, -17], [-34, -22], [-31, -26]],
  shower: [[-37, -14], [-34, -12], [-30, -19]],
  workshop: [[29, -37], [33, -38.5], [37, -37], [40, -39], [31, -42], [36, -42], [41, -42.5]],
  library: [[-9, 6], [-2, 7], [0.9, 10.5], [-8, 14], [-2, 15.5], [-9, 17], [0.9, 16.5]],
  gym: [[-40, 7], [-33, 7], [-39, 14], [-31, 17], [-36, 19], [-31, 10]],
  medical: [[-2, 28], [4, 28], [6, 34], [0, 35]],
};

function inmateSchedule(work: string, afternoon: string, evening: string) {
  return [
    { from: 0, to: 360, loc: 'cell', activity: 'sleeping' },
    { from: 360, to: 420, loc: 'cell', activity: 'waking' },
    { from: 420, to: 510, loc: 'cafeteria', activity: 'breakfast' },
    { from: 510, to: 720, loc: work, activity: 'working' },
    { from: 720, to: 810, loc: 'cafeteria', activity: 'lunch' },
    { from: 810, to: 1020, loc: afternoon, activity: 'free time' },
    { from: 1020, to: 1110, loc: 'cafeteria', activity: 'dinner' },
    { from: 1110, to: 1290, loc: evening, activity: 'free time' },
    { from: 1290, to: 1440, loc: 'cell', activity: 'locked in' },
  ];
}

function guardSchedule(from: number, to: number) {
  const out: { from: number; to: number; loc: string }[] = [];
  if (from < to) {
    if (from > 0) out.push({ from: 0, to: from, loc: 'off' });
    out.push({ from, to, loc: 'duty' });
    if (to < 1440) out.push({ from: to, to: 1440, loc: 'off' });
  } else {
    out.push({ from: 0, to, loc: 'duty' });
    out.push({ from: to, to: from, loc: 'off' });
    out.push({ from, to: 1440, loc: 'duty' });
  }
  return out.sort((a, b) => a.from - b.from);
}

const PRISON_NPCS: NPCDef[] = [
  {
    id: 'dex', name: 'Marcus "Dex" Hale', role: 'Inmate — Yard Broker', mode: 'prison', gender: 'm',
    appearance: ap(4, 'buzz', 0x161616, 'goatee', 'square', 0.65, 1.03, false, 'chain', true, true),
    outfit: 'inmate', personality: personality(0.85, 0.45, 0.65, 0.6, 0.25, 0.7, 0.8),
    bio: 'Runs the yard economy from a fixed card game. Says he is only a businessman.', motivation: 'Keep the yard calm and his pockets full.', fear: 'Losing his supply line.',
    schedule: inmateSchedule('yard', 'yard', 'yard'), isDealer: true,
    greeting: ['You look like you need something. Everybody does.', 'Sit down. You are blocking my light.'],
    smallTalk: ['Everything in here has a price. Even silence.', 'The guards count bodies at lockup. They do not count what is in your pockets.', 'You want to get by? Watch who moves where. Then watch who is not looking.'],
    observation: 'Tools walk out of the workshop every week. So do uniforms. That is all I will say for free.',
  },
  {
    id: 'eli', name: 'Eli Ward', role: 'Inmate — Laundry Detail', mode: 'prison', gender: 'm',
    appearance: ap(1, 'short', 0x8a5a33, 'stubble', 'long', 0.35, 0.97, true, 'watch', false, false),
    outfit: 'inmate', personality: personality(0.3, 0.1, 0.75, 0.65, 0.85, 0.3, 0.4),
    bio: 'Works the laundry room and notices more than he lets on.', motivation: 'Finish his sentence quietly.', fear: 'Being linked to someone else\'s trouble.',
    schedule: inmateSchedule('laundry', 'library', 'cafeteria'),
    greeting: ['Oh — hello. Careful with the wet floor.', 'You are new, aren\'t you? Word gets around.'],
    smallTalk: ['The laundry truck comes around midday on most days. The drivers never stay long.', 'Visiting hours are busy, but nobody looks twice at a delivery cart.', 'A rack of clean guard uniforms sits by the washers. Nobody counts them until inspection.'],
    observation: 'The truck is the same one every time. White sides, orange laundry logo.',
  },
  {
    id: 'viktor', name: 'Viktor Cole', role: 'Inmate — Workshop', mode: 'prison', gender: 'm',
    appearance: ap(1, 'short', 0x513423, 'beard', 'square', 0.85, 1.06, false, 'none', true, true),
    outfit: 'inmate', personality: personality(0.5, 0.85, 0.35, 0.75, 0.4, 0.45, 0.3),
    bio: 'A former metalworker with a short temper and long memory.', motivation: 'Respect, and a better card game.', fear: 'Being made weak in front of the block.',
    schedule: inmateSchedule('workshop', 'yard', 'gym'),
    greeting: ['What do you want?', 'You are in my way. Say something worth hearing.'],
    smallTalk: ['Everything in that workshop is accounted for. On paper.', 'Boone walks the dock around the hour. Sato visits the workshop at shift change.', 'You want to get past a locked cover, you need leverage. Real leverage.'],
    observation: 'The maintenance shed has a hatch older than the building. Watch the guards\' feet when they walk past it.',
  },
  {
    id: 'samir', name: 'Samir Okafor', role: 'Inmate — Library Detail', mode: 'prison', gender: 'm',
    appearance: ap(4, 'buzz', 0x161616, 'stubble', 'long', 0.45, 1.01, true, 'none', false, false),
    outfit: 'inmate', personality: personality(0.2, 0.15, 0.8, 0.5, 0.9, 0.65, 0.6),
    bio: 'Reads three books a week and remembers most of them.', motivation: 'Keep his mind free until his body is.', fear: 'Losing his library job.',
    schedule: inmateSchedule('library', 'library', 'cafeteria'),
    greeting: ['Quiet, please. This is the one place they let us think.', 'You have the look of someone making calculations.'],
    smallTalk: ['People tell you who they are by what they remember. Be careful what you give them to remember.', 'A new name is only a story. A story only holds if you tell it the same way twice.', 'The warden files incident reports in the admin block. More incidents means more fences, more cameras, more guards.'],
    observation: 'There is a service gate on the east wall behind the yard. It is the only part of the wall they patch with chain-link.',
  },
  {
    id: 'luis', name: 'Luis Vega', role: 'Inmate — Yard Crew', mode: 'prison', gender: 'm',
    appearance: ap(2, 'short', 0x161616, 'goatee', 'angular', 0.9, 1.04, false, 'none', true, false),
    outfit: 'inmate', personality: personality(0.25, 0.5, 0.8, 0.4, 0.75, 0.5, 0.75),
    bio: 'Spends every free hour in the gym or on the yard court.', motivation: 'Come out stronger than he went in.', fear: 'Wasting years on nothing.',
    schedule: inmateSchedule('yard', 'gym', 'gym'),
    greeting: ['Hey, new blood. You lift?', 'Yard gets crowded after lunch. Get your spot early.'],
    smallTalk: ['Boone does a full loop past the dock and the service gate three times a shift.', 'Lockup is at nine-thirty. After that, a shadow in the wrong hallway gets you a cell with no window.', 'Reyes watches that front checkpoint like it owes him money. Which, honestly, it might.'],
    observation: 'If you can move fast and keep low, you can make it along the east wall before Boone circles back.',
  },
  {
    id: 'ray', name: 'Ray Donnelly', role: 'Inmate — Kitchen', mode: 'prison', gender: 'm',
    appearance: ap(0, 'short', 0x8a5a33, 'mustache', 'round', 0.7, 1.02, false, 'none', false, false),
    outfit: 'inmate', personality: personality(0.35, 0.2, 0.85, 0.35, 0.8, 0.3, 0.7),
    bio: 'Twenty years in kitchens, eight of them in this one.', motivation: 'A quiet shift and a little extra on every plate.', fear: 'Getting replaced by someone sloppy.',
    schedule: inmateSchedule('kitchen', 'yard', 'cafeteria'),
    greeting: ['Tray. Over there. Move.', 'You look hungry. Sit down before the good bread is gone.'],
    smallTalk: ['Kitchen work is honest. The pay is small but it spends in the yard.', 'They lock the knives up between shifts. They do not lock up everything else.', 'Sato counts the trays at the door. He is slower about it when he is tired.'],
    observation: 'The loading dock takes deliveries every day. Laundry, food, supplies. All of it comes through the east side.',
  },
  {
    id: 'tobias', name: 'Tobias Finch', role: 'Inmate — New Arrival', mode: 'prison', gender: 'm',
    appearance: ap(0, 'short', 0x513423, 'none', 'round', 0.3, 0.94, false, 'none', false, false),
    outfit: 'inmate', personality: personality(0.2, 0.1, 0.7, 0.8, 0.75, 0.25, 0.35),
    bio: 'Arrived two weeks ago. Still jumps when a door slams.', motivation: 'Make it through one day without trouble.', fear: 'Almost everything.',
    schedule: inmateSchedule('workshop', 'library', 'cell'),
    greeting: ['Hi. Sorry. You are not a guard.', 'I keep telling myself it is just a building. It is not just a building.'],
    smallTalk: ['I saw them bring in a laundry cart big enough to fit a person. I did not sleep well after that.', 'The guards change shifts and forget to check the maintenance corridor. I think they assume it is locked.', 'I heard someone say the tunnel under the maintenance shed is old. Real old.'],
    observation: 'There is an old service tunnel. I do not know where it goes. I did not want to know.',
  },
  {
    id: 'mo', name: 'Morris "Old Mo" Bell', role: 'Inmate — Long-Timer', mode: 'prison', gender: 'm',
    appearance: ap(2, 'bald', 0xcfcfcf, 'beard', 'round', 0.4, 0.96, true, 'none', false, true),
    outfit: 'inmate', personality: personality(0.15, 0.2, 0.65, 0.7, 0.7, 0.1, 0.55),
    bio: 'Has been inside longer than most guards have been employed.', motivation: 'A decent cup of coffee and no surprises.', fear: 'Dying in the infirmary.',
    schedule: inmateSchedule('library', 'yard', 'library'),
    greeting: ['Sit, sit. My knees do not work before noon.', 'Another face. They get younger every year.'],
    smallTalk: ['Security goes up when they think you are trouble. More eyes, more rounds, shorter fuses.', 'The warden wants no noise, no scandal. Make noise and they will bury you in the hole.', 'A quiet way out is worth ten loud ones.'],
    observation: 'The front checkpoint only opens for staff and scheduled departures. Reyes decides who counts as either.',
  },
  {
    id: 'guard_reyes', name: 'Officer Reyes', role: 'Gate Officer', mode: 'prison', gender: 'm',
    appearance: ap(3, 'short', 0x161616, 'stubble', 'square', 0.65, 1.02, false, 'watch', false, false),
    outfit: 'officer', personality: personality(0.8, 0.4, 0.4, 0.6, 0.3, 0.5, 0.5),
    bio: 'Holds the front checkpoint. Has a reputation for flexibility when the price is right.', motivation: 'Make it to his pension with a fuller pocket.', fear: 'An audit that looks too closely at the gate log.',
    schedule: guardSchedule(360, 1320), isGuard: true,
    greeting: ['Step back from the gate.', 'This is a controlled checkpoint. State your business.'],
    smallTalk: ['Shift change is the only time this gate opens without a written order.', 'I am not saying I can be bought. I am saying I am underpaid.'],
    observation: 'A man in the right uniform could walk through this gate at shift change and I would not blink.',
  },
  {
    id: 'guard_mora', name: 'Captain Mora', role: 'Block Captain', mode: 'prison', gender: 'f',
    appearance: ap(2, 'bun', 0x2b1d16, 'none', 'angular', 0.5, 1.0, false, 'none', false, false),
    outfit: 'officer', personality: personality(0.1, 0.6, 0.3, 0.85, 0.95, 0.8, 0.3),
    bio: 'Runs the cell blocks with a tight schedule and a tighter memory for faces.', motivation: 'Order. Every hour, every count.', fear: 'An escape on her watch.',
    schedule: guardSchedule(360, 1320), isGuard: true, guardRoute: ['gw_cor_w', 'gw_cor_m', 'gw_cor_e', 'gw_court_e', 'gw_caf_out', 'gw_court', 'gw_cor_w'],
    greeting: ['Eyes forward. Keep moving.', 'You are out of place. Explain yourself.'],
    smallTalk: ['Lockup is at nine-thirty. After that, this corridor belongs to me.', 'I remember every face in this block. Do not give me a reason to remember yours.'],
    observation: 'The service gate is meant for maintenance. If it is damaged, I will know before breakfast.',
  },
  {
    id: 'guard_boone', name: 'Officer Boone', role: 'Yard & Dock Patrol', mode: 'prison', gender: 'm',
    appearance: ap(1, 'buzz', 0x513423, 'mustache', 'square', 0.75, 1.04, false, 'none', false, false),
    outfit: 'officer', personality: personality(0.3, 0.55, 0.4, 0.7, 0.7, 0.4, 0.25),
    bio: 'Walks the yard and the loading dock. Knows every loose fence post.', motivation: 'A shift without paperwork.', fear: 'Being embarrassed by an inmate.',
    schedule: guardSchedule(480, 1380), isGuard: true, guardRoute: ['gw_yard_mid', 'gw_yard_s', 'gw_yard_n', 'gw_yard_out', 'gw_dock', 'gw_service', 'gw_dock', 'gw_yard_out'],
    greeting: ['Stay off the grass line.', 'Yard is that way. Dock is not your business.'],
    smallTalk: ['I walk the dock every hour. The service gate is rusting, but it holds.', 'The laundry boys hate when I check the carts. That is how I know it is worth checking.'],
    observation: 'That chain-link service gate is the weak point in the east wall. I keep telling them to replace it.',
  },
  {
    id: 'guard_sato', name: 'Officer Sato', role: 'Kitchen & Workshop Detail', mode: 'prison', gender: 'm',
    appearance: ap(2, 'short', 0x161616, 'none', 'round', 0.55, 0.99, true, 'none', false, false),
    outfit: 'officer', personality: personality(0.35, 0.35, 0.5, 0.6, 0.8, 0.45, 0.4),
    bio: 'Counts trays, tools, and heads. Trusts lists more than people.', motivation: 'End each shift with every item accounted for.', fear: 'A missing tool with his name on the sign-out sheet.',
    schedule: guardSchedule(360, 1200), isGuard: true, guardRoute: ['gw_cor_e', 'gw_caf_out', 'gw_workshop_out', 'gw_workshop_in', 'gw_workshop_out', 'gw_alley_n', 'gw_alley'],
    greeting: ['Hands where I can see them.', 'You are not on the work roster for this area.'],
    smallTalk: ['Tools go back on the rack at the end of every shift. I count them myself.', 'The workshop is off-limits unless you are assigned there.'],
    observation: 'A missing tool is an incident. Enough incidents and the warden raises the security rating.',
  },
  {
    id: 'guard_kowalski', name: 'Officer Kowalski', role: 'Night Patrol', mode: 'prison', gender: 'm',
    appearance: ap(0, 'buzz', 0x8a5a33, 'stubble', 'long', 0.7, 1.05, false, 'none', false, true),
    outfit: 'officer', personality: personality(0.35, 0.65, 0.25, 0.85, 0.7, 0.3, 0.2),
    bio: 'Works the graveyard shift. Speaks little and notices everything.', motivation: 'Finish his rounds and go home.', fear: 'Falling asleep at his post.',
    schedule: guardSchedule(1200, 360), isGuard: true, guardRoute: ['gw_cor_w', 'gw_cor_m', 'gw_cor_e', 'gw_court_e', 'gw_yard_out', 'gw_yard_mid', 'gw_yard_s', 'gw_dock', 'gw_service', 'gw_dock', 'gw_yard_out', 'gw_court'],
    greeting: ['It is late to be walking.', 'Back to your cell.'],
    smallTalk: ['Night belongs to the people who stay in their cells.', 'I hear every door in this block. Every one.'],
    observation: 'The maintenance shed is quiet at night. Too quiet. I check it twice.'},
];

const CITY_WORKERS: NPCDef[] = [
  {
    id: 'nadia', name: 'Dr. Nadia Okoye', role: 'Clinic Physician', mode: 'city', gender: 'f', buildingId: 'st_annes_clinic',
    appearance: ap(4, 'bun', 0x161616, 'none', 'long', 0.4, 1.01, true, 'watch', false, false),
    outfit: 'doctor', personality: personality(0.1, 0.15, 0.7, 0.45, 0.95, 0.7, 0.5),
    bio: 'Runs the walk-in clinic on Northside. Treats everyone, asks few questions.', motivation: 'Keep the clinic open and her notes tidy.', fear: 'A patient who waits too long to come in.',
    greeting: ['Take a seat. What hurts?', 'You look like you have not slept properly in days.'],
    smallTalk: ['Sleep and water fix more than people admit.', 'I do not report every bruise that walks through that door. But I do remember them.'],
    observation: 'People come in here with new names and old scars. I treat the scars.',
    canEmploy: { placeId: 'st_annes_clinic', title: 'Clinic Aide', wage: 100, shiftHours: 4 },
  },
  {
    id: 'tara', name: 'Tara Voss', role: 'Clothier', mode: 'city', gender: 'f', buildingId: 'threadline',
    appearance: ap(1, 'long', 0x9b3a2a, 'none', 'round', 0.35, 0.98, false, 'chain', true, false),
    outfit: 'clerk', personality: personality(0.45, 0.2, 0.8, 0.4, 0.8, 0.55, 0.85),
    bio: 'Buys and sells good clothes at the Threadline on Midtown North.', motivation: 'Turn a tiny shop into a name people know.', fear: 'Being stuck behind the counter forever.',
    greeting: ['Welcome in. The mirror is honest, the prices are fair.', 'Looking for something that fits, or something that changes how you are seen?'],
    smallTalk: ['Clothes do half the talking before you open your mouth.', 'A sharp suit opens doors. A good coat keeps you warm while you decide which door to try.'],
    observation: 'Hoodies are for blending in. Suits are for being remembered the right way.',
    canEmploy: { placeId: 'threadline', title: 'Retail Assistant', wage: 72, shiftHours: 4 },
  },
  {
    id: 'walter', name: 'Walter Finch', role: 'Bank Manager', mode: 'city', gender: 'm', buildingId: 'first_ledger',
    appearance: ap(0, 'short', 0x8a5a33, 'mustache', 'round', 0.5, 0.99, true, 'watch', false, false),
    outfit: 'worker', personality: personality(0.6, 0.15, 0.55, 0.55, 0.85, 0.7, 0.4),
    bio: 'Has managed First Ledger for nineteen years. Believes every problem has a form.', motivation: 'Retire with the branch still solvent.', fear: 'A run on the bank.',
    greeting: ['Good day. Deposits at the counter.', 'The ledger balances. That is what matters.'],
    smallTalk: ['Keep money in the bank and doors open easier. Loans, leases, salaries. All of it starts with a balance.', 'Credit is a slow thing to build and a fast thing to break. Miss a payment and we remember.'],
    observation: 'We see applications for leases and loans from all over town. Some names appear and disappear quickly.',
    canEmploy: { placeId: 'first_ledger', title: 'Bank Teller', wage: 92, shiftHours: 4 },
  },
  {
    id: 'nora', name: 'Nora Whitfield', role: 'Hotel Manager', mode: 'city', gender: 'f', buildingId: 'grandview_hotel',
    appearance: ap(2, 'bun', 0x2b1d16, 'none', 'angular', 0.35, 0.99, true, 'watch', false, false),
    outfit: 'clerk', personality: personality(0.4, 0.2, 0.7, 0.5, 0.85, 0.6, 0.65),
    bio: 'Runs the front desk at the Grandview. Remembers regulars and forgets nothing.', motivation: 'Five-star reviews and full rooms.', fear: 'A guest causing trouble under her roof.',
    greeting: ['Welcome to the Grandview. A room for the night?', 'Checkout is at eleven. Everything else is negotiable.'],
    smallTalk: ['A room gives you a bed, a shower, and a door that locks. Sometimes that is everything.', 'People who stay here are either celebrating, hiding, or both.'],
    observation: 'I do not ask why a guest pays cash. I only ask for the deposit.',
    canEmploy: { placeId: 'grandview_hotel', title: 'Front Desk Clerk', wage: 70, shiftHours: 4 },
  },
  {
    id: 'holly', name: 'Holly Mercer', role: 'Motel Clerk', mode: 'city', gender: 'f', buildingId: 'rosewood_motel',
    appearance: ap(0, 'long', 0xc69c5e, 'none', 'round', 0.4, 0.97, true, 'none', false, false),
    outfit: 'clerk', personality: personality(0.35, 0.15, 0.75, 0.45, 0.8, 0.35, 0.6),
    bio: 'Works nights at the Rosewood Motel on Southside. Knows who comes and goes.', motivation: 'Quiet shifts and good tips.', fear: 'Being alone on a night with trouble.',
    greeting: ['Thirty a night. Cash or card.', 'Room seven is free. It has the working heater.'],
    smallTalk: ['People at the Rosewood mind their own business. Mostly because they have their own to mind.', 'Transit hub is just down the road. You can get across town for a couple of dollars.'],
    observation: 'A man used to come through here every week with a different name. He tipped well. Never saw his face clearly.',
    canEmploy: { placeId: 'rosewood_motel', title: 'Motel Clerk', wage: 68, shiftHours: 4 },
  },
  {
    id: 'jonah', name: 'Jonah Price', role: 'Garage Owner', mode: 'city', gender: 'm', buildingId: 'ironworks_garage',
    appearance: ap(1, 'short', 0x513423, 'stubble', 'square', 0.8, 1.03, false, 'none', true, false),
    outfit: 'worker', personality: personality(0.45, 0.5, 0.55, 0.6, 0.8, 0.65, 0.35),
    bio: 'Owns Ironworks Garage. Can tell an engine\'s history by the sound it makes.', motivation: 'Keep the bays busy and the debts small.', fear: 'The bank calling in his loan.',
    greeting: ['If it rolls, I can fix it. If it does not roll, I charge more.', 'You are dripping oil on my clean floor.'],
    smallTalk: ['Bring a damaged vehicle into my bay and I will straighten it out. For a price.', 'Fuel pumps are at the Fuel Stop on the east side. Do not run a tank dry if you like your legs.'],
    observation: 'Every car that comes through here has a story. Some of them are stolen. I do not ask.',
    canEmploy: { placeId: 'ironworks_garage', title: 'Mechanic', wage: 110, shiftHours: 4 },
  },
  {
    id: 'maya', name: 'Maya Chen', role: 'Restaurant Owner', mode: 'city', gender: 'f', buildingId: 'maya_kitchen',
    appearance: ap(1, 'short', 0x161616, 'none', 'round', 0.4, 0.98, false, 'none', false, false),
    outfit: 'worker', personality: personality(0.35, 0.25, 0.85, 0.35, 0.9, 0.8, 0.7),
    bio: 'Cooked in other people\'s kitchens for ten years before opening her own.', motivation: 'Make Maya\'s Kitchen the best room on the block.', fear: 'The rent going up again.',
    greeting: ['Welcome to Maya\'s. Sit anywhere that is clean.', 'You look like you could use a hot meal.'],
    smallTalk: ['I started waiting tables for someone else. Then I stopped waiting.', 'Good food brings people back. A good room makes them stay. Both cost money.'],
    observation: 'The corner bistro on Civic Center is empty. Good spot for someone with a plan and a lease.',
    canEmploy: { placeId: 'maya_kitchen', title: 'Line Cook', wage: 86, shiftHours: 4 },
  },
  {
    id: 'rosa', name: 'Rosa Delgado', role: 'Diner Cook', mode: 'city', gender: 'f', buildingId: 'night_owl_diner',
    appearance: ap(2, 'bun', 0x2b1d16, 'none', 'round', 0.55, 0.97, false, 'none', false, false),
    outfit: 'worker', personality: personality(0.3, 0.3, 0.8, 0.4, 0.85, 0.5, 0.6),
    bio: 'Has worked the grill at the Night Owl for as long as anyone can remember.', motivation: 'Get through the lunch rush and home to her garden.', fear: 'The diner closing for good.',
    greeting: ['Coffee is fresh. Sit, sit.', 'You look like you have been on your feet all day.'],
    smallTalk: ['The Night Owl sees everyone. Late-shift nurses, cab drivers, people who do not want to be seen.', 'Work a shift and you will learn more about this town than any newspaper.'],
    observation: 'That pawn shop on the east side buys and sells all sorts. Sal does not ask where things come from.',
    canEmploy: { placeId: 'night_owl_diner', title: 'Diner Cook', wage: 76, shiftHours: 4 },
  },
  {
    id: 'silas', name: 'Silas Reed', role: 'Owner of the Velvet Room', mode: 'city', gender: 'm', buildingId: 'velvet_room',
    appearance: ap(1, 'short', 0x161616, 'goatee', 'long', 0.55, 1.01, false, 'watch', true, true),
    outfit: 'bartender', personality: personality(0.7, 0.5, 0.5, 0.75, 0.3, 0.85, 0.9),
    bio: 'Keeps a quiet bar and noisy friends. Everyone in the underworld eventually drinks at the Velvet Room.', motivation: 'Control the information and the money follows.', fear: 'A rival taking his seat at the table.',
    greeting: ['Take a stool. Keep your voice down.', 'New face. You buying, selling, or just thirsty?'],
    smallTalk: ['I know people who need things moved. Discreetly. It is not a career for the careless.', 'Rival crews are pushing into the old harbor blocks. Pressure changes prices. It changes loyalties too.', 'If you are going to work for me, you will need a name that people fear. Or one they trust. Choose before you knock.'],
    isUnderworld: true,
    observation: 'The police only know what witnesses tell them. No witness, no case. Plenty of witness, plenty of trouble.',
  },
  {
    id: 'ben', name: 'Ben Okafor', role: 'Fuel Stop Attendant', mode: 'city', gender: 'm', buildingId: 'fuel_stop',
    appearance: ap(4, 'buzz', 0x161616, 'none', 'square', 0.6, 1.02, false, 'none', false, false),
    outfit: 'worker', personality: personality(0.3, 0.2, 0.75, 0.4, 0.85, 0.3, 0.5),
    bio: 'Works the register and the pumps at Fuel Stop 24.', motivation: 'A quiet shift and no spills.', fear: 'Getting blamed for a drive-off.',
    greeting: ['Pump first, pay after.', 'Long drive? You look it.'],
    smallTalk: ['Bring a car to the pump and I will fill it up. Bring a bicycle and I will admire it.', 'The blocks south of here get quiet at night. The blocks north get loud.'],
    observation: 'A car with a dented door came through twice last week. Different driver both times.',
    canEmploy: { placeId: 'fuel_stop', title: 'Station Attendant', wage: 64, shiftHours: 4 },
  },
  {
    id: 'deshawn', name: 'Deshawn Carter', role: 'Sales Manager', mode: 'city', gender: 'm', buildingId: 'apex_motors',
    appearance: ap(4, 'short', 0x161616, 'goatee', 'angular', 0.6, 1.03, false, 'watch', false, false),
    outfit: 'worker', personality: personality(0.65, 0.2, 0.8, 0.35, 0.75, 0.8, 0.95),
    bio: 'Could sell a bicycle to a fish. Runs the floor at Apex Motors.', motivation: 'Beat last month\'s numbers.', fear: 'A lot full of cars nobody wants.',
    greeting: ['Now this is a showroom. What are we driving home today?', 'You have the look of someone who has been walking too much.'],
    smallTalk: ['A bicycle is cheap and never runs dry. A car opens up the whole county. Pick your pace.', 'We offer insurance if you want it. Does not make you a better driver, but it helps the bill.'],
    observation: 'The coupe in the corner is fast. Fast attracts attention. That is the whole point, and the whole problem.',
    canEmploy: { placeId: 'apex_motors', title: 'Sales Assistant', wage: 94, shiftHours: 4 },
  },
  {
    id: 'sal', name: 'Sal Romano', role: 'Pawnbroker', mode: 'city', gender: 'm', buildingId: 'second_chance_pawn',
    appearance: ap(0, 'bald', 0xcfcfcf, 'mustache', 'round', 0.7, 0.97, true, 'none', false, false),
    outfit: 'clerk', personality: personality(0.8, 0.35, 0.45, 0.8, 0.35, 0.5, 0.45),
    bio: 'Buys low, sells high, and never asks where a thing came from.', motivation: 'Find a bargain before anyone else does.', fear: 'The police taking a closer look at his stock.',
    greeting: ['Buying or selling? Do not waste my time either way.', 'Everything in here has a previous owner. Some have two.'],
    smallTalk: ['I sell tools. Wrenches, cutters, flashlights. Nothing that cannot be explained.', 'A phone with no name on it is worth more than a phone with the wrong name on it.'],
    observation: 'If you need tools for a job, I have them. I do not ask what the job is.',
    sells: ['wrench', 'cutters', 'flashlight', 'phone', 'lockpick', 'energy_bar', 'painkillers'],
    canEmploy: { placeId: 'second_chance_pawn', title: 'Shop Clerk', wage: 72, shiftHours: 4 },
  },
  {
    id: 'iris', name: 'Iris Bell', role: 'Transit Clerk', mode: 'city', gender: 'f', buildingId: 'central_transit',
    appearance: ap(3, 'long', 0x161616, 'none', 'angular', 0.35, 0.99, false, 'none', false, false),
    outfit: 'clerk', personality: personality(0.2, 0.15, 0.7, 0.4, 0.9, 0.4, 0.5),
    bio: 'Sells tickets and keeps the bus depot running on time, more or less.', motivation: 'A timetable that holds.', fear: 'A late bus and an angry crowd.',
    greeting: ['Tickets here. Where are you headed?', 'Next bus leaves when it leaves.'],
    smallTalk: ['A couple of dollars gets you across town. The bus stops are marked along the main roads.', 'You can ride from here to the airfield, or out by the prison road. No questions at the counter.'],
    observation: 'People think a bus is hard to disappear into. It is the easiest place in town to be nobody.',
    canEmploy: { placeId: 'central_transit', title: 'Transit Clerk', wage: 70, shiftHours: 4 },
  },
  {
    id: 'clyde', name: 'Clyde Foster', role: 'Airfield Desk Clerk', mode: 'city', gender: 'm', buildingId: 'cross_county_airfield',
    appearance: ap(2, 'short', 0x513423, 'none', 'long', 0.45, 1.0, true, 'none', false, false),
    outfit: 'worker', personality: personality(0.25, 0.2, 0.65, 0.5, 0.85, 0.35, 0.4),
    bio: 'Books charter flights and crop-dusting runs from a desk older than the runway.', motivation: 'Keep the runway clear and the books straight.', fear: 'A crash on his watch.',
    greeting: ['Airfield office. Charters are by arrangement.', 'You are a long way from downtown.'],
    smallTalk: ['The buses do not come out this far often. Most people here drive.', 'A charter ticket costs more than most people carry. One day, maybe.'],
    observation: 'The old county road runs past the airfield. Nothing out here but fields and quiet.',
    canEmploy: { placeId: 'cross_county_airfield', title: 'Airfield Clerk', wage: 74, shiftHours: 4 },
  },
];

const CITY_STREET_NPCS: NPCDef[] = [
  {
    id: 'dana', name: 'Officer Dana Cole', role: 'Patrol Officer', mode: 'city', gender: 'f', street: true, district: 'downtown', outfit: 'officer',
    appearance: ap(2, 'bun', 0x2b1d16, 'none', 'angular', 0.5, 1.0, false, 'watch', false, false),
    personality: personality(0.15, 0.5, 0.4, 0.75, 0.95, 0.6, 0.4),
    bio: 'Walks the downtown beat. Fair, tired, and hard to fool.', motivation: 'Close the cases that land on her desk.', fear: 'Letting a real criminal walk because the file was thin.',
    greeting: ['Keep moving. Nothing to see.', 'You need something, or are you just enjoying the sidewalk?'],
    smallTalk: ['We follow the evidence. Thin file, thin case.', 'Witnesses matter more than most people think. So does keeping your story straight.'],
    observation: 'If you have nothing to hide, you have nothing to worry about. Usually.',
  },
  {
    id: 'elena', name: 'Elena Ruiz', role: 'Property Agent', mode: 'city', gender: 'f', street: true, district: 'downtown', outfit: 'clerk',
    appearance: ap(2, 'long', 0x2b1d16, 'none', 'angular', 0.4, 1.0, true, 'watch', false, false),
    personality: personality(0.45, 0.2, 0.8, 0.35, 0.85, 0.75, 0.85),
    bio: 'Shows apartments and houses around Harbor Hill and Downtown.', motivation: 'Close one more deal before the quarter ends.', fear: 'A client who stops paying rent.',
    greeting: ['Looking for a place? The signs on the doors tell you what is available.', 'Harbor Hill has the best light in town.'],
    smallTalk: ['Rent is easier to start. Buying builds something that is yours.', 'The landlord keeps the deposit. The bank keeps the deed. Either way, read the sign on the door.'],
    observation: 'Some of my clients pay in cash and give a name I have never heard before. I do not judge.',
  },
  {
    id: 'theo', name: 'Theo Marsh', role: 'Bike Courier', mode: 'city', gender: 'm', street: true, district: 'commercial', outfit: 'worker',
    appearance: ap(0, 'short', 0x8a5a33, 'none', 'long', 0.55, 1.0, false, 'none', false, false),
    personality: personality(0.3, 0.25, 0.75, 0.3, 0.8, 0.55, 0.5),
    bio: 'Pedals packages across the city for whoever pays on time.', motivation: 'Beat the clock and keep his bike in one piece.', fear: 'A crash with no insurance.',
    greeting: ['Can\'t stop — actually, I can. Two minutes.', 'You are on foot? Bold choice in this city.'],
    smallTalk: ['Get a bicycle if you are staying on this side of town. Cheap and faster than walking.', 'The buses are cheap too. Stop at the sign, pay the driver.'],
    observation: 'I see police patrols on Wall Street and around Civic Center. They watch the north side of town more.',
  },
  {
    id: 'priya', name: 'Priya Nair', role: 'Student', mode: 'city', gender: 'f', street: true, district: 'residential', outfit: 'workwear',
    appearance: ap(2, 'long', 0x161616, 'none', 'round', 0.35, 0.96, true, 'none', false, false),
    personality: personality(0.15, 0.1, 0.8, 0.4, 0.9, 0.7, 0.5),
    bio: 'Studies at the community college and works evenings at a call center.', motivation: 'Finish her degree and leave town on her own terms.', fear: 'Ending up stuck.',
    greeting: ['Oh — hi. Sorry, I was somewhere else.', 'Do you know if the bus is running late?'],
    smallTalk: ['This city is strange. Everyone is running from something, even the people who live here.', 'I study people mostly. You can learn a lot just by listening.'],
    observation: 'People remember a name longer than a face. Names go on leases and job forms.',
  },
  {
    id: 'gus', name: 'Gus Holloway', role: 'Retired Dockworker', mode: 'city', gender: 'm', street: true, district: 'industrial', outfit: 'clerk',
    appearance: ap(0, 'bald', 0xcfcfcf, 'beard', 'square', 0.65, 0.95, true, 'none', false, true),
    personality: personality(0.2, 0.3, 0.65, 0.65, 0.8, 0.2, 0.45),
    bio: 'Worked the docks for thirty-five years. Now he walks them for free.', motivation: 'A bench with a view of the water and someone to talk to.', fear: 'The old docks being torn down for glass towers.',
    greeting: ['Forty years I worked these streets. Now I just watch them.', 'You walk like a man with nowhere to be.'],
    smallTalk: ['The old dock crews had rules. You kept your mouth shut and your word good.', 'The Harbor Kings used to be just a few families. Now they talk about territory like it is a country.'],
    observation: 'A man came through here last month, paid cash for a warehouse south of Dockside. No one knew his real name.',
  },
  {
    id: 'lena', name: 'Lena Ortiz', role: 'Nurse', mode: 'city', gender: 'f', street: true, district: 'downtown', outfit: 'doctor',
    appearance: ap(1, 'bun', 0x2b1d16, 'none', 'round', 0.45, 0.98, false, 'watch', false, false),
    personality: personality(0.15, 0.15, 0.8, 0.4, 0.9, 0.5, 0.55),
    bio: 'Works nights at St. Anne\'s and walks home through downtown at dawn.', motivation: 'Sleep. More sleep.', fear: 'Making a mistake when she is too tired to see straight.',
    greeting: ['Long shift. Do not mind me.', 'You look like you could use a full night\'s sleep.'],
    smallTalk: ['Sleep is not a luxury. Everything else falls apart without it.', 'A hot shower, clean clothes, and a bed. Half the city is fighting for those three things.'],
    observation: 'The clinic treats anyone who walks in. Cash, no forms if you pay up front.',
  },
  {
    id: 'omar', name: 'Omar Haddad', role: 'Street Vendor', mode: 'city', gender: 'm', street: true, district: 'commercial', outfit: 'worker',
    appearance: ap(2, 'short', 0x161616, 'mustache', 'round', 0.65, 1.0, false, 'none', false, false),
    personality: personality(0.4, 0.2, 0.85, 0.35, 0.8, 0.6, 0.9),
    bio: 'Sells coffee and pastries from a cart near the park.', motivation: 'Save enough for a small café of his own.', fear: 'A bad season wiping out his savings.',
    greeting: ['Coffee! Hot coffee! You look like you need it.', 'Best coffee on this block. I am biased, but I am also right.'],
    smallTalk: ['I have a cart. One day I will have a room with chairs and a sign. You will see.', 'A business is just a name people trust, a thing they want, and a price they will pay.'],
    observation: 'I watch who comes to the park each morning. The same faces, mostly. New faces stand out.',
  },
  {
    id: 'june', name: 'June Park', role: 'Street Artist', mode: 'city', gender: 'f', street: true, district: 'residential', outfit: 'worker',
    appearance: ap(1, 'mohawk', 0x52204f, 'none', 'angular', 0.4, 0.98, false, 'chain', true, false),
    personality: personality(0.2, 0.25, 0.75, 0.45, 0.85, 0.65, 0.6),
    bio: 'Paints murals on any wall the owner will allow.', motivation: 'Make the city look like it has a pulse.', fear: 'Being told her work is meaningless.',
    greeting: ['Do not step on the chalk.', 'You are standing in the middle of my next idea.'],
    smallTalk: ['The city has two faces. One for the day, one for after dark. I paint the one in between.', 'Everyone here is performing something. The trick is deciding what you want the audience to believe.'],
    observation: 'People believe what is repeated. Say the same story twice and it starts to sound true.',
  },
  {
    id: 'ike', name: 'Ike Turner', role: 'Warehouse Worker', mode: 'city', gender: 'm', street: true, district: 'industrial', outfit: 'worker',
    appearance: ap(4, 'buzz', 0x161616, 'stubble', 'square', 0.8, 1.04, false, 'none', true, false),
    personality: personality(0.3, 0.4, 0.6, 0.55, 0.75, 0.45, 0.35),
    bio: 'Loads trucks at the docks. Knows which warehouses are empty and which are not.', motivation: 'Make rent before the first of the month.', fear: 'A layoff before winter.',
    greeting: ['You lost? This is dock country.', 'Careful where you walk around here after dark.'],
    smallTalk: ['Half these warehouses have signs up for lease. Owners want tenants with cash and no questions.', 'The industrial blocks are cheap. Good place to start something if you can stand the smell.'],
    observation: 'A quiet warehouse with the right lease can make a lot of money moving things nobody wants to look at too closely.',
  },
  {
    id: 'bea', name: 'Beatrice "Bea" Shaw', role: 'Jogger', mode: 'city', gender: 'f', street: true, district: 'residential', outfit: 'worker',
    appearance: ap(2, 'bun', 0x8a5a33, 'none', 'angular', 0.45, 1.0, false, 'watch', false, false),
    personality: personality(0.2, 0.3, 0.7, 0.5, 0.85, 0.7, 0.5),
    bio: 'Runs the same loop through Harbor Hill every morning.', motivation: 'Beat her best time and her anxiety.', fear: 'Slowing down.',
    greeting: ['Morning! Or afternoon. Time is fake when you run.', 'You are not from this block. I know the regulars.'],
    smallTalk: ['A good pair of shoes and a plain jacket and you can walk anywhere without being noticed.', 'Harbor Hill is quiet. Too quiet for some. I like it.'],
    observation: 'The apartment blocks here are full of people who came from somewhere else. Nobody asks questions.',
  },
  {
    id: 'kofi', name: 'Kofi Mensah', role: 'Musician', mode: 'city', gender: 'm', street: true, district: 'commercial', outfit: 'worker',
    appearance: ap(4, 'short', 0x161616, 'none', 'round', 0.5, 1.01, false, 'none', false, false),
    personality: personality(0.3, 0.15, 0.9, 0.25, 0.85, 0.55, 0.95),
    bio: 'Plays guitar for tips outside the restaurants.', motivation: 'Get a real gig at the Velvet Room.', fear: 'Playing to empty chairs forever.',
    greeting: ['Any requests? I take tips and compliments.', 'You have got a good face for a sad song.'],
    smallTalk: ['The Velvet Room after dark is where the real city meets. Silas runs it. He does not forget a face.', 'A name is like a song. People remember the chorus if you sing it the same way every time.'],
    observation: 'Silas knows everyone who matters in the underworld. If you want work, he is the one to ask.',
  },
  {
    id: 'marco', name: 'Marco Silva', role: 'Hustler', mode: 'city', gender: 'm', street: true, district: 'industrial', outfit: 'clerk',
    appearance: ap(2, 'short', 0x161616, 'goatee', 'square', 0.6, 1.0, true, 'chain', true, false),
    personality: personality(0.7, 0.45, 0.5, 0.7, 0.35, 0.5, 0.7),
    bio: 'Hangs around the industrial blocks and sells information to anyone with cash.', motivation: 'Take a cut of everything that moves.', fear: 'Picking the wrong side in a turf war.',
    greeting: ['Hey, friend. You look like you could use a shortcut.', 'Careful. Some people around here do not like strangers.'],
    smallTalk: ['The Harbor Kings run the docks. The Iron Circle is pushing south from Midtown. It is getting tense.', 'I hear things. Sometimes I sell what I hear. Not cheap.'],
    observation: 'The Velvet Room is neutral ground. Start trouble there and both crews will remember you.',
  },
];

export const NPCS: NPCDef[] = [...PRISON_NPCS, ...CITY_WORKERS, ...CITY_STREET_NPCS];
export const NPC_BY_ID: Record<string, NPCDef> = Object.fromEntries(NPCS.map((n) => [n.id, n]));

export const BLOCK_X = [146, 198, 250, 302, 354];
export const BLOCK_Z = [-130, -78, -26, 26, 78, 130];
export const CITY_BOUNDS = { minX: 108, maxX: 400, minZ: -170, maxZ: 172 };

const ZONE_DEFAULTS: Record<BuildingDef['zone'], { d: number; h: number; colors: number[]; roof: number }> = {
  downtown: { d: 22, h: 28, colors: [0x49576a, 0x39475b, 0x5a6270, 0x465060], roof: 0x222932 },
  commercial: { d: 18, h: 11, colors: [0xb08a6a, 0x9c6b52, 0xa99983, 0x8d725f], roof: 0x3c332c },
  residential: { d: 15, h: 8.6, colors: [0x9b6a4f, 0x8d7a67, 0xa8896a, 0x7f6758], roof: 0x372e28 },
  industrial: { d: 20, h: 11, colors: [0x67707a, 0x7a6d65, 0x59626a, 0x707a7f], roof: 0x2f353c },
  rural: { d: 15, h: 8.2, colors: [0x7d6a52, 0x6f5f48, 0x88745a], roof: 0x3a3128 },
};

type BExtra = Partial<BuildingDef> & { dz?: number; w?: number; d?: number; h?: number; color?: number; roofColor?: number };

/** Interior shell used by any building whose kind has no dedicated interior of its own. */
function interiorForKind(kind: string): string {
  if (kind === 'house') return 'house';
  if (kind === 'apartment') return 'apartment';
  if (kind === 'warehouse' || kind === 'factory') return 'garage';
  if (kind === 'office') return 'business';
  return 'store';
}

function mk(col: number, row: number, side: 'L' | 'R' | 'C', id: string, name: string, kind: string, zone: BuildingDef['zone'], district: string, interior: string | undefined, description: string, extra: BExtra = {}): BuildingDef {
  const def = ZONE_DEFAULTS[zone];
  const palette = def.colors;
  const colIndex = [...id].reduce((a, c) => a + c.charCodeAt(0), 0) % palette.length;
  const x = extra.x ?? (BLOCK_X[col] + (side === 'L' ? -10.5 : side === 'R' ? 10.5 : 0));
  const z = BLOCK_Z[row] + (extra.dz ?? 0);
  const w = extra.w ?? 17;
  const d = extra.d ?? def.d;
  const h = extra.h ?? def.h;
  const { dz: _dz, description: _description, ...rest } = extra;
  return {
    id, name, kind, zone, district, x, z, w, d, h,
    color: rest.color ?? palette[colIndex], roofColor: rest.roofColor ?? def.roof,
    enterable: rest.enterable ?? true, interior: rest.enterable === false ? interior : (interior ?? interiorForKind(kind)), description,
    signColor: rest.signColor ?? (zone === 'downtown' ? '#e0ad48' : zone === 'industrial' ? '#d7953f' : '#e2a548'),
    ...rest,
  };
}

export const CITY_BUILDINGS: BuildingDef[] = [
  // ── Northside / row 0 ────────────────────────────────────────────────
  mk(0, 0, 'L', 'alder_house_12', '12 Alder Row', 'house', 'residential', 'Northside', 'house', 'A narrow two-storey house with a blue door.', { price: 3600 }),
  mk(0, 0, 'R', 'alder_house_14', '14 Alder Row', 'house', 'residential', 'Northside', undefined, 'A tidy family home. Curtains drawn, toys on the porch.', { d: 12, dz: -1 }),
  mk(1, 0, 'L', 'kessler_fab', 'Kessler Fabrication', 'warehouse', 'industrial', 'Midtown North', 'business', 'A dead fabrication shop with a crane rail and a stubborn landlord.', { businessLot: true, businessRent: 650 }),
  mk(1, 0, 'R', 'northside_storage', 'Northside Storage', 'warehouse', 'industrial', 'Midtown North', undefined, 'Roller doors and a rusted sign. No lights on.', { d: 16, h: 9 }),
  mk(2, 0, 'L', 'st_annes_clinic', 'St. Anne\'s Clinic', 'clinic', 'commercial', 'Midtown North', 'clinic', 'A walk-in clinic with a green cross over the door.', { workers: ['nadia'] }),
  mk(2, 0, 'R', 'corner_pharmacy', 'Corner Pharmacy', 'pharmacy', 'commercial', 'Midtown North', 'store', 'Shelves of medicine, bandages, and overpriced vitamins.'),
  mk(3, 0, 'L', 'maple_court', 'Maple Court Apartments', 'apartment', 'residential', 'Northside', 'apartment', 'A walk-up block with thin walls and a shared entrance.', { price: 3200, rent: 150, h: 13, d: 18 }),
  mk(3, 0, 'R', 'the_brownstone', 'The Brownstone', 'apartment', 'residential', 'Northside', 'apartment', 'A converted townhouse. Cleaner than most.', { price: 4800, rent: 230, h: 10, d: 15 }),
  mk(4, 0, 'L', 'harbor_freight', 'Harbor Freight Offices', 'warehouse', 'industrial', 'Ironworks District', undefined, 'A freight office that closed years ago. Weeds through the loading bay.', { h: 8, d: 16 }),
  mk(4, 0, 'R', 'ridgeway_warehouse', 'Ridgeway Warehousing', 'warehouse', 'industrial', 'Ironworks District', 'business', 'A long brick warehouse with a loading yard and a lease sign.', { businessLot: true, businessRent: 600 }),
  // ── Row 1 ─────────────────────────────────────────────────────────────
  mk(0, 1, 'L', 'juniper_8', '8 Juniper Lane', 'house', 'residential', 'Northside', 'house', 'A worn but solid house on a quiet street.', { price: 5200, h: 9, d: 16 }),
  mk(0, 1, 'R', 'juniper_10', '10 Juniper Lane', 'house', 'residential', 'Northside', undefined, 'A neat house with a fenced garden. Someone is home.', { d: 12 }),
  mk(1, 1, 'L', 'threadline', 'Threadline Clothing', 'clothing', 'commercial', 'Midtown North', 'clothing', 'Racks of clothes behind a wide shop window.', { workers: ['tara'] }),
  mk(1, 1, 'R', 'hearth_home', 'Hearth & Home Furniture', 'furniture', 'commercial', 'Midtown North', 'store', 'Sofas and lamps arranged like a showroom. A catalogue sits by the door.'),
  mk(2, 1, 'L', 'meridian_workspace', 'Meridian Workspace', 'office', 'downtown', 'Midtown North', 'business', 'A glass-fronted office floor, empty and waiting for a tenant.', { businessLot: true, businessRent: 1100, h: 18 }),
  mk(2, 1, 'R', 'civic_tower', 'Civic Tower', 'office', 'downtown', 'Midtown North', undefined, 'A tall office tower full of firms you will never need to visit.', { h: 36 }),
  mk(3, 1, 'L', 'first_ledger', 'First Ledger Bank', 'bank', 'downtown', 'Downtown', 'bank', 'Marble steps and brass lettering. The oldest bank in the city.', { h: 17, workers: ['walter'] }),
  mk(3, 1, 'R', 'grandview_hotel', 'The Grandview Hotel', 'hotel', 'downtown', 'Downtown', 'hotel', 'A tall hotel with a lit canopy and a doorman\'s empty stool.', { h: 24, workers: ['nora'] }),
  mk(4, 1, 'L', 'ironworks_garage', 'Ironworks Garage', 'garage', 'industrial', 'Ironworks District', 'garage', 'Three repair bays and the smell of old oil.', { h: 9, workers: ['jonah'] }),
  mk(4, 1, 'R', 'rustbelt_parts', 'Rustbelt Parts', 'warehouse', 'industrial', 'Ironworks District', undefined, 'Shelves of engine parts behind a locked roller door.', { h: 9, d: 17 }),
  // ── Row 2 ─────────────────────────────────────────────────────────────
  mk(1, 2, 'L', 'maya_kitchen', 'Maya\'s Kitchen', 'restaurant', 'commercial', 'West End', 'restaurant', 'A warm little restaurant with red awnings and a chalkboard menu.', { workers: ['maya'] }),
  mk(1, 2, 'R', 'night_owl_diner', 'Night Owl Diner', 'restaurant', 'commercial', 'West End', 'restaurant', 'A chrome diner that looks best after midnight.', { workers: ['rosa'] }),
  mk(2, 2, 'L', 'atrium_offices', 'Atrium Executive Offices', 'office', 'downtown', 'Downtown', 'business', 'A prestige address. The lease costs more than most people earn in a month.', { businessLot: true, businessRent: 1500, h: 24 }),
  mk(2, 2, 'R', 'continental_tower', 'Continental Bank Tower', 'office', 'downtown', 'Downtown', undefined, 'The tallest building in the city. It watches everything.', { h: 44 }),
  mk(3, 2, 'L', 'velvet_room', 'The Velvet Room', 'bar', 'downtown', 'Downtown', 'bar', 'A dark bar with red velvet booths and a heavy door.', { workers: ['silas'], signColor: '#d8576b' }),
  mk(3, 2, 'R', 'metro_police', 'Metro Police Station', 'police', 'downtown', 'Downtown', 'police', 'A squat concrete building with blue lights over the entrance.'),
  mk(4, 2, 'L', 'fuel_stop', 'Fuel Stop 24', 'gas', 'industrial', 'Dockside Industrial', 'gas', 'A lit forecourt, two pumps, and a small shop.', { workers: ['ben'] }),
  mk(4, 2, 'R', 'dockside_depot', 'Dockside Depot', 'warehouse', 'industrial', 'Dockside Industrial', 'business', 'A deep warehouse near the docks with a faded lease sign.', { businessLot: true, businessRent: 800 }),
  // ── Row 3 ─────────────────────────────────────────────────────────────
  mk(0, 3, 'L', 'harbor_view_apts', 'Harbor View Apartments', 'apartment', 'residential', 'Harbor Hill', 'apartment', 'Brick apartments with balconies that catch the morning light.', { price: 6200, rent: 260, h: 14, d: 18 }),
  mk(0, 3, 'R', 'bay_laundromat', 'Bay Street Laundromat', 'laundromat', 'commercial', 'Harbor Hill', 'store', 'Rows of humming machines and a change machine that sometimes works.'),
  mk(1, 3, 'L', 'freshway_market', 'Freshway Market', 'market', 'commercial', 'West End', 'store', 'A corner grocery with fruit outside and everything else inside.'),
  mk(1, 3, 'R', 'second_chance_pawn', 'Second Chance Pawn', 'pawn', 'commercial', 'West End', 'pawn', 'Three gold balls over the door. Tools, phones, and other people\'s bad days.', { workers: ['sal'] }),
  mk(2, 3, 'L', 'apex_motors', 'Apex Motors', 'dealership', 'downtown', 'Civic Center', 'dealership', 'A glass showroom full of new cars and a wide forecourt.', { h: 12, d: 22, workers: ['deshawn'] }),
  mk(2, 3, 'R', 'lumen_ent', 'Lumen Entertainment', 'office', 'downtown', 'Civic Center', 'business', 'An old theatre converted into offices and a small stage.', { businessLot: true, businessRent: 1300, h: 14, signColor: '#e8a33d' }),
  mk(3, 3, 'L', 'corner_bistro', 'The Corner Bistro', 'restaurant', 'commercial', 'Civic Center', 'business', 'A closed corner restaurant. Tables still inside under dust sheets.', { businessLot: true, businessRent: 700, signColor: '#d98a3d' }),
  mk(3, 3, 'R', 'iron_oak_gym', 'Iron & Oak Gym', 'gym', 'commercial', 'Civic Center', 'gym', 'A no-frills gym with heavy bags and a squeaking treadmill.'),
  mk(4, 3, 'L', 'yard_9', 'Yard 9 Construction Lot', 'warehouse', 'industrial', 'Dockside Industrial', 'business', 'A fenced yard, a portable office, and a stack of steel beams.', { businessLot: true, businessRent: 500, h: 8, d: 18 }),
  mk(4, 3, 'R', 'cobalt_works', 'Cobalt Works', 'factory', 'industrial', 'Dockside Industrial', undefined, 'A factory with its lights off and its gates chained.', { h: 13, d: 20 }),
  // ── Row 4 ─────────────────────────────────────────────────────────────
  mk(0, 4, 'L', 'willow_21', '21 Willow Lane', 'house', 'residential', 'Harbor Hill', 'house', 'A narrow house with a bay window and a small garden.', { price: 4500, h: 9 }),
  mk(0, 4, 'R', 'willow_23', '23 Willow Lane', 'house', 'residential', 'Harbor Hill', undefined, 'A family house with a bicycle on the lawn.', { d: 12 }),
  mk(1, 4, 'L', 'orchard_7', '7 Orchard Close', 'house', 'residential', 'Harbor Hill', 'house', 'A large house set back from the road behind a hedge.', { price: 6800, h: 10, d: 17 }),
  mk(1, 4, 'R', 'orchard_9', '9 Orchard Close', 'house', 'residential', 'Harbor Hill', 'house', 'A modern house with wide windows and a double garage.', { price: 5900, h: 9.5, d: 16 }),
  mk(2, 4, 'C', 'central_transit', 'Central Transit Hub', 'transit', 'commercial', 'Southside', 'transit', 'The city bus depot. Timetables cover the walls, and every bus seems late.', { x: 241.5, z: 78, w: 23, d: 20, h: 11, workers: ['iris'], signColor: '#e8a33d' }),
  mk(3, 4, 'L', 'rosewood_motel', 'Rosewood Motel', 'hotel', 'commercial', 'Southside', 'hotel', 'A low motel with a flickering vacancy sign and doors facing the road.', { h: 8.5, d: 16, workers: ['holly'], signColor: '#e3794b' }),
  mk(3, 4, 'R', 'crosstown_services', 'Crosstown Services', 'office', 'commercial', 'Southside', 'business', 'A small office with a service counter and a lease sign in the window.', { businessLot: true, businessRent: 550, h: 9, d: 16 }),
  mk(4, 4, 'L', 'titan_trucking', 'Titan Trucking Depot', 'warehouse', 'industrial', 'Dockside Industrial', undefined, 'A truck yard with trailers parked behind a high fence.', { h: 9, d: 18 }),
  mk(4, 4, 'R', 'blackwater_warehouse', 'Blackwater Warehouse', 'warehouse', 'industrial', 'Dockside Industrial', 'business', 'A big dark warehouse at the edge of the docks. The lease is cheap.', { businessLot: true, businessRent: 750, h: 10, d: 20 }),
  // ── Row 5 / county line ───────────────────────────────────────────────
  mk(0, 5, 'L', 'meadowbrook_farm', 'Meadowbrook Farmhouse', 'house', 'rural', 'County Line', 'house', 'A farmhouse with a long porch and fields on three sides.', { price: 3200, h: 8, d: 16 }),
  mk(0, 5, 'R', 'meadowbrook_barn', 'Meadowbrook Barn', 'house', 'rural', 'County Line', undefined, 'A leaning barn. The doors are padlocked.', { d: 12, h: 7 }),
  mk(1, 5, 'L', 'county_5', '5 County Road', 'house', 'rural', 'County Line', 'house', 'A tired fixer-upper with good bones and bad plumbing.', { price: 2800, h: 8, d: 15 }),
  mk(1, 5, 'R', 'county_7', '7 County Road', 'house', 'rural', 'County Line', undefined, 'A farmhouse with smoke in the chimney.', { d: 12, h: 7 }),
  mk(2, 5, 'L', 'cross_county_airfield', 'Cross County Airfield', 'airport', 'commercial', 'County Line', 'transit', 'A small terminal, a control hut, and one long runway.', { w: 24, d: 18, h: 10, workers: ['clyde'] }),
  mk(2, 5, 'R', 'skyline_hangar', 'Skyline Hangar', 'warehouse', 'industrial', 'County Line', undefined, 'A corrugated hangar with a light aircraft parked inside.', { w: 15, d: 18, h: 9 }),
  mk(3, 5, 'L', 'palmer_strip', 'Palmer Strip Center', 'office', 'commercial', 'Route 9 Strip', 'business', 'An end unit in a quiet strip mall. Cheap rent, steady foot traffic.', { businessLot: true, businessRent: 450, h: 8.5, d: 16 }),
  mk(3, 5, 'R', 'quickstop_liquor', 'QuickStop Liquor', 'market', 'commercial', 'Route 9 Strip', 'store', 'A brightly lit convenience store that never seems to close.', { h: 8.5, d: 16 }),
  mk(4, 5, 'L', 'millers_salvage', 'Miller\'s Salvage', 'warehouse', 'industrial', 'Route 9 Strip', undefined, 'Stacks of scrap and a guard dog you can hear but not see.', { h: 8, d: 18 }),
  mk(4, 5, 'R', 'southgate_grain', 'Southgate Grain', 'warehouse', 'industrial', 'Route 9 Strip', 'business', 'A grain store with silos and an office looking for a tenant.', { businessLot: true, businessRent: 400, h: 9, d: 18 }),
];

export const BUILDING_BY_ID: Record<string, BuildingDef> = Object.fromEntries(CITY_BUILDINGS.map((b) => [b.id, b]));

export const PARKS = [
  { id: 'alder_park', name: 'Alder Park', x: 146, z: -26, w: 36, d: 34, kind: 'park' },
  { id: 'southside_green', name: 'Southside Green', x: 261.5, z: 78, w: 15, d: 30, kind: 'plaza' },
];

export const BUS_FARE = 2.5;

export const CLIENT_NAMES = ['Nora P.', 'Elias Grant', 'Mina Sol', 'Ray Patel', 'Judith Crane', 'Owen Blake', 'Carla Mendes', 'Hugo Price', 'Tess Morgan', 'Ivan Petrov', 'Dara Osei', 'Miles Kerr', 'June Tan', 'Felix Ward', 'Sofia Lang', 'Arthur Bell'];
export const EMPLOYEE_NAMES = ['Ava Brooks', 'Noah Kim', 'Mia Santos', 'Liam O\'Connor', 'Zoe Ashford', 'Ethan Cole', 'Layla Hassan', 'Owen Price', 'Ivy Chen', 'Caleb Reed', 'Nina Patel', 'Hugo Marsh', 'Rita Solano', 'Finn Doyle', 'Maeve Quinn', 'Andre Lewis'];
export const EMPLOYEE_TRAITS = ['Reliable', 'Fast learner', 'Charismatic', 'Quiet', 'Ambitious', 'Careful', 'Night owl', 'Team player', 'Stubborn', 'Inventive'];

export const COMPANY_NAME_A = ['Northline', 'Blackwater', 'Redwood', 'Civic', 'Marlow', 'Lantern', 'Ironwood', 'Harbor', 'Solace', 'Copper', 'Vesper', 'Anchor', 'Foxglove', 'Meridian', 'Cinder'];
export const COMPANY_NAME_B: Record<string, string[]> = {
  restaurant: ['Kitchen', 'Table', 'Grill', 'Dining Room', 'Supper Club'],
  garage: ['Auto Works', 'Motor Co.', 'Garage', 'Repair Shop'],
  clothing: ['Threads', 'Apparel', 'Clothiers', 'Wardrobe'],
  construction: ['Builders', 'Construction', 'Contracting', 'Works'],
  factory: ['Manufacturing', 'Mills', 'Fabrication', 'Industries'],
  nightclub: ['Lounge', 'Club', 'After Dark', 'Room'],
  retail: ['Goods', 'Market', 'Supply', 'Store'],
  entertainment: ['Live', 'Stage Co.', 'Productions', 'Events'],
  tech: ['Systems', 'Labs', 'Digital', 'Works'],
  warehouse: ['Logistics', 'Storage', 'Freight', 'Depot'],
  service: ['Services', 'Cleaning Co.', 'Home Care', 'Solutions'],
  lawfirm: ['Law', 'Legal Group', '& Associates', 'Law Offices'],
};

export const CONTRACT_TEMPLATES = [
  { id: 'courier', name: 'Sealed Courier Run', desc: 'Carry a sealed case across town and hand it to a man who will not give a name.', pay: [140, 220], heat: 8, evidence: 0.22, notoriety: 2, underworld: 3, minUnderworld: -20 },
  { id: 'collection', name: 'Debt Collection', desc: 'Persuade a shop owner to pay what he owes. No weapons. Just presence.', pay: [220, 340], heat: 13, evidence: 0.34, notoriety: 4, underworld: 5, minUnderworld: -10 },
  { id: 'nighthaul', name: 'Night Haul', desc: 'Move unmarked crates from a warehouse to a waiting van before dawn.', pay: [360, 560], heat: 19, evidence: 0.4, notoriety: 6, underworld: 7, minUnderworld: 5 },
  { id: 'informant', name: 'Sell What You Hear', desc: 'Pass along something useful about a rival crew. Words are cheaper than bullets.', pay: [180, 280], heat: 6, evidence: 0.15, notoriety: 3, underworld: 6, minUnderworld: 10 },
  { id: 'ledger', name: 'The Long Score', desc: 'A crew you have never met needs a calm face and steady hands. Details stay vague until it is done.', pay: [1400, 2800], heat: 38, evidence: 0.58, notoriety: 14, underworld: 14, minUnderworld: 22 },
];

export const TURF_FACTIONS = ['Harbor Kings', 'Iron Circle', 'Neutral'];
export const DISTRICTS_TURF = ['harbor', 'downtown', 'industrial'] as const;

// @@DATA-APPEND@@

export const BUS_STOPS: { id: string; name: string; x: number; z: number }[] = [
  { id: 'prison_road', name: 'Prison Road', x: 76, z: 8.4 },
  { id: 'west_end', name: 'West End — Night Owl', x: 198, z: -8.4 },
  { id: 'downtown', name: 'Downtown — Civic Center', x: 276, z: -8.4 },
  { id: 'dockside', name: 'Dockside — Fuel Stop', x: 328, z: -8.4 },
  { id: 'southside', name: 'Southside — Transit Hub', x: 222, z: 96.2 },
  { id: 'airfield', name: 'County Line — Airfield', x: 246, z: 96.2 },
];

// @@DATA-APPEND@@
