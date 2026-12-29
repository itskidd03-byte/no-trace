import { FURNITURE } from './data';
import type { GameState, JobState, PropertyState } from './types';

// ── Home design: the build menu on the home computer ─────────────────────
// Nine categories, ten options each. Option 0 is always "as built" and free.
// Every option has its own look, its own price, and adds to the value of the
// house. A better house (and a better job) makes the player known in town.

export type DesignCat = 'bedroom' | 'kitchen' | 'bathroom' | 'dining' | 'office' | 'floor' | 'interiorWall' | 'exteriorWall' | 'garage';

export interface DesignStyle {
  id: string;
  name: string;
  /** Price to apply this style. Option 0 is free. */
  price: number;
  desc: string;
  /** Extra home value in dollars. */
  value: number;
  /** Town standing points. */
  standing: number;
  /** Main colour, 0xRRGGBB. */
  a: number;
  /** Second colour. */
  b: number;
  /** Accent colour. */
  c: number;
  /** Texture base colour (hex string) for floors. */
  hex?: string;
  /** Shape or material variant read by the renderers. */
  kind?: string;
  /** Wainscot colour for interior walls (0 = none). */
  wain?: number;
  /** Footprint of an add-on garage in metres (w = x, d = z, h = height). */
  w?: number;
  d?: number;
  h?: number;
}

export interface DesignCatDef {
  id: DesignCat;
  name: string;
  where: 'interior' | 'exterior';
  blurb: string;
  styles: DesignStyle[];
}

const z = (desc: string, name = 'As built'): DesignStyle => ({ id: 'base', name, price: 0, desc, value: 0, standing: 0, a: 0, b: 0, c: 0 });

export const DESIGN_CATS: DesignCatDef[] = [
  {
    id: 'bedroom', name: 'Bedroom', where: 'interior', blurb: 'The bed, its frame and its bedding.',
    styles: [
      z('The plain frame and bedding the house came with.'),
      { id: 'pine', name: 'Pine Frame', price: 350, value: 300, standing: 1, kind: 'wood', a: 0xc9a26b, b: 0xe8e2d4, c: 0x8a9a6a, desc: 'Honey-coloured pine with a tall board head.' },
      { id: 'oak', name: 'Oak Headboard', price: 700, value: 600, standing: 1, kind: 'headboard', a: 0x9a7448, b: 0xd9d3c4, c: 0x7b6a58, desc: 'Solid oak with a wide panel headboard.' },
      { id: 'brass', name: 'Brass Bedstead', price: 1100, value: 950, standing: 2, kind: 'brass', a: 0xb8923f, b: 0xeae4d8, c: 0x6a7f8f, desc: 'A polished brass frame with ball finials.' },
      { id: 'walnut', name: 'Walnut Four-Poster', price: 1800, value: 1550, standing: 2, kind: 'fourposter', a: 0x5a3d2b, b: 0xe6ddc9, c: 0x7a3b32, desc: 'Dark walnut posts and a deep red blanket.' },
      { id: 'platform', name: 'Low Platform', price: 1400, value: 1200, standing: 1, kind: 'platform', a: 0x3a3d42, b: 0xc9c3b8, c: 0x5a6a72, desc: 'A wide, low charcoal frame. Clean and modern.' },
      { id: 'canopy', name: 'Velvet Canopy', price: 2600, value: 2250, standing: 3, kind: 'canopy', a: 0x7a2a3a, b: 0xe9dccb, c: 0x8a3a4a, desc: 'A draped canopy over a red velvet frame.' },
      { id: 'tatami', name: 'Tatami Room', price: 2200, value: 1900, standing: 2, kind: 'tatami', a: 0xb59a6a, b: 0xeee9dd, c: 0x4f6a52, desc: 'Low bed, shoji screen and green linen.' },
      { id: 'deco', name: 'Art Deco Suite', price: 3400, value: 2950, standing: 3, kind: 'deco', a: 0x24252a, b: 0xe8dfc8, c: 0x2e3a5a, desc: 'Black lacquer, gold lines and stepped panels.' },
      { id: 'glam', name: 'Glam Master', price: 4800, value: 4200, standing: 4, kind: 'glam', a: 0xe6dfd2, b: 0xf1ece2, c: 0xc7a45a, desc: 'A cream tufted headboard, gold legs and satin bedding.' },
    ],
  },
  {
    id: 'kitchen', name: 'Kitchen', where: 'interior', blurb: 'Cabinets, counter tops and upper units.',
    styles: [
      z('The plain kitchen the house came with.'),
      { id: 'pine', name: 'Country Pine', price: 450, value: 400, standing: 1, a: 0xc59a63, b: 0xe4dccb, c: 0xa77f4e, desc: 'Warm pine cabinets with a pale top.' },
      { id: 'shaker', name: 'White Shaker', price: 800, value: 720, standing: 1, a: 0xe6e2d8, b: 0xcfcbc2, c: 0xdcd7cc, desc: 'Simple white panels that suit any home.' },
      { id: 'sage', name: 'Sage Green', price: 1100, value: 1000, standing: 2, a: 0x8a9a7c, b: 0xd9d4c7, c: 0x768a6a, desc: 'Soft green cabinets and a stone-coloured top.' },
      { id: 'navy', name: 'Navy Blue', price: 1400, value: 1250, standing: 2, a: 0x2f3f5a, b: 0xe2ddd0, c: 0x263450, desc: 'Deep blue cabinets with brass-warm trim.' },
      { id: 'butcher', name: 'Butcher Block', price: 1500, value: 1350, standing: 2, a: 0x9a7a52, b: 0xc79a5e, c: 0x8a6a48, desc: 'An oak block worktop for people who cook.' },
      { id: 'steel', name: 'Stainless Steel', price: 1900, value: 1700, standing: 2, kind: 'steel', a: 0x9aa2a8, b: 0x3b4147, c: 0x848c93, desc: 'A professional steel kitchen with a dark top.' },
      { id: 'granite', name: 'Black Granite', price: 2300, value: 2050, standing: 3, kind: 'steel', a: 0x2a2c30, b: 0x3f4247, c: 0x232529, desc: 'Black cabinets and a black stone worktop.' },
      { id: 'terracotta', name: 'Terracotta', price: 2700, value: 2400, standing: 3, a: 0xb56a48, b: 0xeadfc9, c: 0x9a5539, desc: 'Sun-baked clay colours with a cream top.' },
      { id: 'marble', name: 'Marble & Brass', price: 3600, value: 3200, standing: 4, a: 0xf0ede6, b: 0xe8e6e0, c: 0xd8cfb8, desc: 'Cream units, a marble top and brass pulls.' },
    ],
  },
  {
    id: 'bathroom', name: 'Bathroom', where: 'interior', blurb: 'Tiles, the vanity, the mat and the fittings.',
    styles: [
      z('The plain white bathroom the house came with.'),
      { id: 'blue', name: 'Blue Tile', price: 350, value: 300, standing: 1, a: 0x7f9bb5, b: 0xdfe6ea, c: 0xb8bcc0, desc: 'Cool blue tiles behind the shower.' },
      { id: 'subway', name: 'Subway White', price: 600, value: 540, standing: 1, a: 0xe7e4dc, b: 0xcfd6d2, c: 0x9aa0a6, desc: 'Classic white tile laid in courses.' },
      { id: 'terra', name: 'Terracotta', price: 900, value: 800, standing: 1, a: 0xb87a58, b: 0xead8c4, c: 0x6b5a48, desc: 'Warm clay tiles and a woven mat.' },
      { id: 'spa', name: 'Spa Green', price: 1300, value: 1150, standing: 2, a: 0x7fa08a, b: 0xdde6dc, c: 0xb8923f, desc: 'Eucalyptus green with brass fittings.' },
      { id: 'marble', name: 'Marble Bath', price: 1700, value: 1500, standing: 2, a: 0xe9e7e2, b: 0xd9d4ca, c: 0xc9aa5a, desc: 'Pale marble and gold taps.' },
      { id: 'slate', name: 'Black Slate', price: 2000, value: 1750, standing: 2, a: 0x33373b, b: 0x4a4f55, c: 0x9aa2a8, desc: 'Dark slate with steel fittings.' },
      { id: 'travertine', name: 'Brass & Travertine', price: 2500, value: 2200, standing: 3, a: 0xd6c3a5, b: 0xefe6d6, c: 0xb8923f, desc: 'Honey stone and brass. Like a hotel.' },
      { id: 'deco', name: 'Art Deco', price: 3000, value: 2650, standing: 3, a: 0x1f2a30, b: 0x2f4048, c: 0xc9aa5a, desc: 'Dark teal tiles with gold lines.' },
      { id: 'cedar', name: 'Stone & Cedar', price: 3800, value: 3350, standing: 4, a: 0x8f8578, b: 0xc9b38f, c: 0x4a4038, desc: 'Stone walls, cedar boards and a deep tub mat.' },
    ],
  },
  {
    id: 'dining', name: 'Dining room', where: 'interior', blurb: 'A sideboard, a rug, a hanging lamp and a styled table.',
    styles: [
      z('No dining room. A table comes only if you buy one.'),
      { id: 'pine', name: 'Pine Farmhouse', price: 500, value: 450, standing: 1, a: 0xb58a55, b: 0x8a4a3a, c: 0xb58a55, desc: 'A long pine dresser and a red rug.' },
      { id: 'french', name: 'White French', price: 900, value: 800, standing: 1, kind: 'glass', a: 0xe8e3d8, b: 0x9a8a78, c: 0xe0dbd0, desc: 'White painted wood and soft grey linen.' },
      { id: 'walnut', name: 'Walnut Modern', price: 1300, value: 1150, standing: 2, a: 0x5a3d2b, b: 0x4a4440, c: 0x5a3d2b, desc: 'A dark walnut sideboard on a grey rug.' },
      { id: 'chrome', name: 'Glass & Chrome', price: 1700, value: 1500, standing: 2, kind: 'glass', a: 0x6a6f75, b: 0x5a6068, c: 0x9aa2a8, desc: 'A glass-topped table and chrome frames.' },
      { id: 'oak', name: 'Rustic Oak', price: 2000, value: 1750, standing: 2, a: 0x9a7448, b: 0x7a5a3a, c: 0x9a7448, desc: 'Heavy oak boards and a woven rug.' },
      { id: 'industrial', name: 'Black Industrial', price: 2400, value: 2100, standing: 3, a: 0x2c2e32, b: 0x55585c, c: 0x2c2e32, desc: 'Black steel, dark wood and a concrete-grey rug.' },
      { id: 'bistro', name: 'Marble Bistro', price: 2900, value: 2550, standing: 3, kind: 'marble', a: 0xeae7e0, b: 0x8a3a3a, c: 0xc9aa5a, desc: 'Marble top, brass legs and a red rug.' },
      { id: 'teak', name: 'Mid-Century Teak', price: 3400, value: 3000, standing: 3, a: 0xb07a48, b: 0x4f6a5a, c: 0xb07a48, desc: 'Teak furniture on a deep green rug.' },
      { id: 'mahogany', name: 'Grand Mahogany', price: 4200, value: 3700, standing: 4, kind: 'marble', a: 0x5a2a22, b: 0x2f4a3a, c: 0x5a2a22, desc: 'A carved mahogany sideboard for big dinners.' },
    ],
  },
  {
    id: 'office', name: 'Office room', where: 'interior', blurb: 'A desk, a chair, shelving and a picture.',
    styles: [
      z('No office. A writing desk comes only if you buy one.'),
      { id: 'fold', name: 'Fold-Down Desk', price: 350, value: 300, standing: 1, kind: 'simple', a: 0x9a7a52, b: 0x3a3d42, c: 0x7a6a58, desc: 'A small pine desk and a folding chair.' },
      { id: 'study', name: 'Home Study', price: 700, value: 620, standing: 1, a: 0x9a7448, b: 0x5a6a72, c: 0x8a6a48, desc: 'Oak desk, blue-grey chair, low shelf.' },
      { id: 'minimal', name: 'Minimal White', price: 1100, value: 1000, standing: 2, a: 0xe6e3dc, b: 0x2a2d31, c: 0xd8d5ce, desc: 'White desk, black chair, nothing spare.' },
      { id: 'exec', name: 'Dark Executive', price: 1700, value: 1500, standing: 2, a: 0x2c2520, b: 0x1f1e1e, c: 0x5a3d2b, desc: 'A big dark desk and a leather chair.' },
      { id: 'library', name: 'Library Wall', price: 2200, value: 1900, standing: 2, kind: 'library', a: 0x5a3d2b, b: 0x4a6a52, c: 0x7a352c, desc: 'A wall of books behind a walnut desk.' },
      { id: 'tech', name: 'Tech Studio', price: 2700, value: 2400, standing: 3, a: 0x3a3f45, b: 0x2a6a8a, c: 0x2f3439, desc: 'Screens, a steel desk and blue light.' },
      { id: 'legal', name: 'Legal Office', price: 3200, value: 2800, standing: 3, kind: 'library', a: 0x4a2f22, b: 0x2f4a3a, c: 0x8a6a2f, desc: 'Mahogany, green leather and law books.' },
      { id: 'loft', name: 'Artist Loft', price: 3800, value: 3350, standing: 3, a: 0xd8d2c5, b: 0xc25a3a, c: 0x4a6a7a, desc: 'A paint-marked table and bright colours.' },
      { id: 'suite', name: 'Corner Suite', price: 4600, value: 4050, standing: 4, kind: 'library', a: 0x3a2c22, b: 0x7a2a3a, c: 0xc9aa5a, desc: 'A dark corner suite with brass and books.' },
    ],
  },
  {
    id: 'floor', name: 'Floors', where: 'interior', blurb: 'The floor under every room.',
    styles: [
      z('The floor the house came with.'),
      { id: 'pine', name: 'Pine Boards', price: 400, value: 350, standing: 0, kind: 'wood', a: 0xc9a26b, hex: '#a1794a', b: 0, c: 0, desc: 'Light pine boards that make a room feel bigger.' },
      { id: 'herringbone', name: 'Herringbone Oak', price: 900, value: 800, standing: 1, kind: 'wood', a: 0xb08a5a, hex: '#8a6238', b: 0, c: 0, desc: 'Warm oak laid in a close pattern.' },
      { id: 'walnut', name: 'Walnut Parquet', price: 1500, value: 1350, standing: 2, kind: 'wood', a: 0x8a5f3c, hex: '#5a3a24', b: 0, c: 0, desc: 'Dark parquet blocks with a deep shine.' },
      { id: 'laminate', name: 'Grey Laminate', price: 800, value: 700, standing: 1, kind: 'wood', a: 0xa2a2a0, hex: '#7d7d7b', b: 0, c: 0, desc: 'Quiet grey boards that hide dust.' },
      { id: 'checker', name: 'Checker Tile', price: 1200, value: 1050, standing: 2, kind: 'checker', a: 0xd8d4c8, hex: '#d8d4c8', b: 0x33363b, c: 0, desc: 'Black and cream squares. A classic hall.' },
      { id: 'terracotta', name: 'Terracotta Tile', price: 1300, value: 1150, standing: 1, kind: 'tile', a: 0xb5714e, hex: '#b5714e', b: 0x8a4f36, c: 0, desc: 'Red clay tiles with dark grout.' },
      { id: 'slate', name: 'Dark Slate', price: 1800, value: 1600, standing: 2, kind: 'tile', a: 0x3f4448, hex: '#3f4448', b: 0x24282b, c: 0, desc: 'Dark stone tiles that feel cool underfoot.' },
      { id: 'concrete', name: 'Polished Concrete', price: 1600, value: 1400, standing: 1, kind: 'concrete', a: 0xa9a9a4, hex: '#8a8a85', b: 0, c: 0, desc: 'Smooth grey concrete. Simple and tough.' },
      { id: 'marble', name: 'Marble Tile', price: 3000, value: 2650, standing: 3, kind: 'tile', a: 0xe9e7e2, hex: '#e9e7e2', b: 0xc9c5bc, c: 0, desc: 'Pale marble tiles with fine grey veins.' },
    ],
  },
  {
    id: 'interiorWall', name: 'Interior walls', where: 'interior', blurb: 'Wall paint, skirting boards and panelling.',
    styles: [
      z('The wall colour the house came with.'),
      { id: 'warm', name: 'Warm White', price: 300, value: 260, standing: 1, a: 0xe2dccd, b: 0xb8ad98, c: 0, desc: 'A clean warm white with soft skirting.' },
      { id: 'sage', name: 'Sage', price: 500, value: 440, standing: 1, a: 0xa9b5a0, b: 0x7f8a76, c: 0, desc: 'A calm green-grey on every wall.' },
      { id: 'blue', name: 'Dusty Blue', price: 550, value: 480, standing: 1, a: 0x9fb0c0, b: 0x748696, c: 0, desc: 'A soft blue that makes rooms feel cool.' },
      { id: 'terra', name: 'Terracotta', price: 600, value: 520, standing: 1, a: 0xc08f74, b: 0x94654e, c: 0, desc: 'A warm clay colour with brown skirting.' },
      { id: 'blush', name: 'Blush', price: 700, value: 600, standing: 1, a: 0xd8bcb4, b: 0xb08f86, c: 0, desc: 'A soft pink that suits bedrooms.' },
      { id: 'charcoal', name: 'Charcoal', price: 800, value: 700, standing: 2, a: 0x4a4e54, b: 0x2f3237, c: 0, desc: 'Dark grey walls with near-black skirting.' },
      { id: 'wainscot', name: 'Wainscot Green', price: 900, value: 800, standing: 2, a: 0x6f8468, b: 0x4f6248, c: 0, wain: 0xe8e3d6, desc: 'Deep green walls with cream panel boards.' },
      { id: 'graphite', name: 'Graphite & Oak', price: 1200, value: 1050, standing: 2, a: 0x5a5e62, b: 0x3a3d42, c: 0, wain: 0x9a7448, desc: 'Graphite walls with an oak panelled lower half.' },
      { id: 'panel', name: 'Townhouse Panels', price: 1600, value: 1400, standing: 3, a: 0x3a4a5a, b: 0x263240, c: 0, wain: 0xe4dfd2, desc: 'Dark blue walls with white townhouse panelling.' },
    ],
  },
  {
    id: 'exteriorWall', name: 'Exterior walls', where: 'exterior', blurb: 'The outside of the house, seen from the street.',
    styles: [
      z('The outside the house came with.'),
      { id: 'brick', name: 'Red Brick', price: 1200, value: 1000, standing: 1, kind: 'brick', a: 0x9a4f3a, b: 0x3a3330, c: 0xe2d8c4, desc: 'A red brick face with a dark slate roof.' },
      { id: 'stucco', name: 'Cream Stucco', price: 1800, value: 1500, standing: 1, kind: 'stucco', a: 0xe6dcc4, b: 0x5a4a3e, c: 0x8a6a52, desc: 'Smooth cream render and a brown roof.' },
      { id: 'sage', name: 'Sage Siding', price: 2200, value: 1850, standing: 2, kind: 'siding', a: 0x9aa88e, b: 0x3f4440, c: 0xe8e3d6, desc: 'Pale sage boards with cream trim.' },
      { id: 'slate', name: 'Slate Blue', price: 2600, value: 2200, standing: 2, kind: 'siding', a: 0x5f7386, b: 0x2c3238, c: 0xd8d2c4, desc: 'Blue-grey boards that look sharp in rain.' },
      { id: 'white', name: 'Whitewash', price: 3000, value: 2550, standing: 2, kind: 'siding', a: 0xeeeae0, b: 0x4a4640, c: 0x7a8a92, desc: 'A bright white face with a grey roof.' },
      { id: 'charcoal', name: 'Charcoal Modern', price: 3600, value: 3050, standing: 3, kind: 'stucco', a: 0x3d4247, b: 0x26292c, c: 0xb8923f, desc: 'A dark modern face with brass trim.' },
      { id: 'stone', name: 'Warm Stone', price: 4200, value: 3600, standing: 3, kind: 'stone', a: 0xb8a88c, b: 0x4a3d33, c: 0x6a5a48, desc: 'Dressed stone the colour of sand.' },
      { id: 'villa', name: 'Terracotta Villa', price: 5000, value: 4300, standing: 3, kind: 'stucco', a: 0xc67a52, b: 0x9a4a34, c: 0xf0e6d0, desc: 'Terracotta walls and a red clay roof.' },
      { id: 'timber', name: 'Midnight Timber', price: 6000, value: 5200, standing: 4, kind: 'siding', a: 0x2e3238, b: 0x1f2226, c: 0x9a7448, desc: 'Black stained timber with oak trim. The talk of the row.' },
    ],
  },
  {
    id: 'garage', name: 'Garage (add-on)', where: 'exterior', blurb: 'A garage built beside the house. It shows from the street.',
    styles: [
      z('No garage. No extra value.'),
      { id: 'carport', name: 'Open Carport', price: 3000, value: 2400, standing: 1, kind: 'carport', a: 0xd8d2c4, b: 0, c: 0x3a3330, w: 4.2, d: 5.6, h: 2.6, desc: 'Four posts and a roof. A car stays dry.' },
      { id: 'single', name: 'Single Garage', price: 6000, value: 5000, standing: 1, kind: 'single', a: 0xcfc6b4, b: 0xe8e2d6, c: 0x3a3330, w: 3.9, d: 5.8, h: 2.8, desc: 'One bay, white door, shut behind you.' },
      { id: 'timber', name: 'Timber Garage', price: 8500, value: 7200, standing: 2, kind: 'timber', a: 0x9a7448, b: 0x6e5a46, c: 0x3a2d24, w: 4.3, d: 6.0, h: 2.9, desc: 'Warm timber boards and double doors.' },
      { id: 'store', name: 'Carport & Store', price: 9500, value: 8100, standing: 2, kind: 'store', a: 0xe6dcc4, b: 0x6e5a46, c: 0x3a3330, w: 5.0, d: 6.2, h: 2.7, desc: 'An open bay beside a locked storeroom.' },
      { id: 'double', name: 'Brick Double Garage', price: 12000, value: 10200, standing: 3, kind: 'double', a: 0x9a4f3a, b: 0xe8e2d6, c: 0x3a3330, w: 6.4, d: 6.2, h: 2.9, desc: 'Two bays in red brick. Room for two cars.' },
      { id: 'workshop', name: 'Workshop Garage', price: 14000, value: 12000, standing: 3, kind: 'workshop', a: 0x7a7f84, b: 0x4a4f55, c: 0x2f3338, w: 5.2, d: 6.4, h: 3.4, desc: 'A high grey workshop with a long window strip.' },
      { id: 'glass', name: 'Glass Studio Garage', price: 15000, value: 13000, standing: 4, kind: 'glass', a: 0x2e3238, b: 0x8fb4c8, c: 0x1f2226, w: 5.2, d: 6.0, h: 3.1, desc: 'A dark frame with a wall of glass. Very modern.' },
      { id: 'coach', name: 'Coach House', price: 20000, value: 17500, standing: 4, kind: 'coach', a: 0x9a4f3a, b: 0xe8e2d6, c: 0x3a3330, w: 4.6, d: 5.8, h: 5.8, desc: 'Two storeys: a garage below, a room above.' },
      { id: 'court', name: 'Motor Court', price: 24000, value: 21000, standing: 5, kind: 'court', a: 0xe8e2d6, b: 0, c: 0x2e3238, w: 7.2, d: 6.4, h: 3.0, desc: 'A pillared court for three cars. The whole street will see it.' },
    ],
  },
];

export const DESIGN: Record<DesignCat, DesignCatDef> = Object.fromEntries(DESIGN_CATS.map((c) => [c.id, c])) as Record<DesignCat, DesignCatDef>;

/** Normalised style index (0..9) for a category on a property. */
export function styleIndex(prop: PropertyState | undefined, cat: DesignCat): number {
  const raw = prop?.design?.[cat];
  const n = typeof raw === 'number' && Number.isFinite(raw) ? Math.round(raw) : 0;
  return Math.max(0, Math.min(9, n));
}

/** The style object for a category and index. Out-of-range values fall back to option 0. */
export function pick(cat: DesignCat, index: number | undefined): DesignStyle {
  const list = DESIGN[cat].styles;
  const n = typeof index === 'number' && Number.isFinite(index) ? Math.round(index) : 0;
  return list[Math.max(0, Math.min(list.length - 1, n))];
}

/** The chosen style for every category on a property. */
export function designOf(prop: PropertyState | undefined): Record<DesignCat, DesignStyle> {
  const out = {} as Record<DesignCat, DesignStyle>;
  for (const c of DESIGN_CATS) out[c.id] = pick(c.id, styleIndex(prop, c.id));
  return out;
}

/** Extra home value from all applied styles. */
export function designValue(prop: PropertyState | undefined): number {
  if (!prop) return 0;
  let v = 0;
  for (const c of DESIGN_CATS) v += pick(c.id, styleIndex(prop, c.id)).value;
  return v;
}

/** Town standing points from all applied styles. */
export function designStanding(prop: PropertyState | undefined): number {
  if (!prop) return 0;
  let v = 0;
  for (const c of DESIGN_CATS) v += pick(c.id, styleIndex(prop, c.id)).standing;
  return v;
}

/** Extra home value from owned furniture. */
export function furnitureValue(ids: string[] | undefined): number {
  if (!ids || !ids.length) return 0;
  let v = 0;
  for (const id of ids) { const f = FURNITURE.find((x) => x.id === id); if (f) v += f.value ?? 0; }
  return v;
}

/** Total value of a home uses this: price paid plus styles plus furniture. */
export function homeWorth(prop: PropertyState): number {
  return Math.round(prop.purchasePrice + designValue(prop) + furnitureValue(prop.furniture));
}

/** Town standing points from furniture. */
export function furnitureStanding(ids: string[] | undefined): number {
  if (!ids || !ids.length) return 0;
  let v = 0;
  for (const id of ids) { const f = FURNITURE.find((x) => x.id === id); if (f) v += f.standing ?? 0; }
  return v;
}

// ── Town standing: more expensive house + better job = more popular ──────

export type PublicFace = 'quiet' | 'neighbour' | 'showy';

export const PUBLIC_FACES: { id: PublicFace; name: string; desc: string }[] = [
  { id: 'neighbour', name: 'A good neighbour', desc: 'You do good turns in public. With no open case and no warrant, people vouch for you and heat falls every day. With a case in the open, your face is known and heat rises.' },
  { id: 'quiet', name: 'Keep it quiet', desc: 'You do not talk about money or your job. Standing counts for less, and fewer people watch you. Heat falls a little every day.' },
  { id: 'showy', name: 'Show it off', desc: 'You let the town see the house and the job. Standing rises fast, and so does the attention. Heat rises every day.' },
];

export function publicFace(s: GameState): PublicFace {
  const f = s.flags.publicFace;
  return f === 'quiet' || f === 'showy' || f === 'neighbour' ? f : 'neighbour';
}

export interface StandingInfo {
  score: number;
  label: string;
  homePart: number;
  jobPart: number;
  stylePart: number;
  facePart: number;
  homeName: string;
  homeValue: number;
  jobLabel: string;
  face: PublicFace;
  /** Expected change to heat per day. Negative is good for the player. */
  heat: number;
  heatText: string;
  /** True when an open case or a warrant makes a good name a risk. */
  watched: boolean;
}

const round1 = (n: number): number => Math.round(n * 10) / 10;

export function standingLabel(score: number): string {
  if (score >= 80) return 'Town name';
  if (score >= 60) return 'Local figure';
  if (score >= 40) return 'Known around town';
  if (score >= 22) return 'A familiar face';
  return 'Nobody special';
}

export function standingInfo(s: GameState): StandingInfo {
  const props = s.properties ?? [];
  let best: PropertyState | undefined;
  let bestVal = 0;
  for (const p of props) { const v = homeWorth(p); if (v > bestVal) { bestVal = v; best = p; } }
  const homePart = Math.min(25, Math.round(bestVal / 800));
  let jw = 0; let jtitle = '';
  for (const j of Object.values(s.jobs ?? {}) as JobState[]) if (j.wage > jw) { jw = j.wage; jtitle = j.title; }
  const car = s.expansion?.career;
  const rank = car?.rank ?? 0;
  const jobPart = Math.min(20, Math.round(jw / 6 + (rank > 0 ? 3 + rank * 1.7 : 0)));
  const styles = best ? designStanding(best) : 0;
  const fur = best ? furnitureStanding(best.furniture) : 0;
  const stylePart = Math.max(-6, Math.min(12, Math.round((styles + fur) * 0.5)));
  const face = publicFace(s);
  const facePart = face === 'quiet' ? -6 : face === 'showy' ? 10 : 2;
  const raw = 12 + homePart + jobPart + stylePart + facePart;
  const score = Math.max(0, Math.min(100, Math.round(face === 'quiet' ? raw * 0.75 : raw)));
  const open = (s.records.crimes ?? []).some((c) => c.status === 'open');
  const watched = !!s.records.wanted || open;
  const prom = homePart + jobPart;
  let heat = 0;
  let heatText = '';
  if (s.player.inPrison) {
    heat = 0; heatText = 'Nobody in town is talking about you while you are inside.';
  } else if (face === 'quiet') {
    heat = -0.4;
    heatText = 'You keep your head down. The town has little to say about you. Heat -0.4 a day.';
  } else if (face === 'neighbour') {
    if (watched) {
      heat = round1(0.6 + prom * 0.04);
      heatText = `People know your face, and so do the police. Heat +${heat.toFixed(1)} a day.`;
    } else {
      heat = -round1(Math.min(2, 0.4 + prom * 0.035));
      heatText = `Neighbours vouch for you. Heat ${heat.toFixed(1)} a day.`;
    }
  } else {
    heat = round1(0.6 + prom * 0.055 + score * 0.012);
    heatText = `The big house and the good job draw eyes. Heat +${heat.toFixed(1)} a day.`;
  }
  const jobLabel = jtitle ? (rank > 0 ? `${jtitle} (career rank ${rank})` : jtitle) : rank > 0 ? `Career rank ${rank}` : 'No job';
  return {
    score, label: standingLabel(score), homePart, jobPart, stylePart, facePart,
    homeName: best?.name ?? 'No home', homeValue: bestVal, jobLabel, face, heat, heatText, watched,
  };
}
