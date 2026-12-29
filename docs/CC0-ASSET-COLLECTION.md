# CC0 asset collection for NO TRACE

A working list of free 3D model sources that fit a low-poly, modern-day browser game (Three.js, GLB). Every entry below is CC0 or lists its license, and every link was checked when this list was written. Only sources the game already uses are marked "in use" — the rest are candidates for later.

## 1. In use in NO TRACE (all CC0-1.0, all by Kayque Rotondo / `kayquer` on GitHub)

| Need | Pack | Link | Notes |
| --- | --- | --- | --- |
| Buildings | Retro Town Buildings Low Poly 3D | https://github.com/kayquer/retro-town-buildings-low-poly-3d | 71 GLB town buildings; the game uses 15. |
| Buildings | Kit Cidade Lowpoly | https://github.com/kayquer/kit-cidade-lowpoly | 813 GLB models: modern public buildings, vehicles (incl. an ambulance) and more. The game uses 6 buildings. |
| People (rigged, animated) | Low Poly Characters: Rigged & Animated 3D People | https://github.com/kayquer/low-poly-characters-rigged-animated | 55 people, 19-bone skeleton, 10 looping clips. The game uses all 55. Pack page: https://kkyqr.itch.io/low-poly-characters-rigged-animated |
| Interior and street props | Race Track & Street Props Low Poly 3D | https://github.com/kayquer/race-track-street-props-low-poly-3d | 166 GLB props: furniture, boxes, crates, tyres, signs, barriers, lamps, plants. The game uses 20 as interior props. |
| Cars | Rally Cars Low Poly 3D Models | https://github.com/kayquer/rally-cars-low-poly-3d-models | 160 GLB cars in 15 body types. The game uses 12 (sedan, taxi, sports, van, pickup). Pack page: https://kkyqr.itch.io/rally-cars-low-poly-3d-models |

More CC0 packs from the same author that the game does not use yet:

- **Kit Predios Brasil Lowpoly** — 60 Brazilian buildings, with `publico/delegacia.glb` (a police station) and `publico/quartel_bombeiros.glb` (fire station): https://github.com/kayquer/kit-predios-brasil-lowpoly
- **Kit Props Brasil Lowpoly** — 121 Brazilian street props (bus stop, trees, bins, fauna): https://github.com/kayquer/kit-props-brasil-lowpoly
- **Agribusiness & Agriculture 3D Props** — 82 farm models: https://github.com/kayquer/agribusiness-agriculture-3d-props
- **Nature Countryside Low Poly 3D** — 65 nature models (trees, rocks, farm): https://github.com/kayquer/nature-countryside-low-poly-3d-models

## 2. Uniformed people: guards, police, FBI, SWAT, medical, legal

No CC0 pack of rigged, animated people in these uniforms was found. Options, in order of cost:

- **Make the uniform from the people we have** (what the game does now): take a suited or overalls person and add game-made gear on the skeleton bones — peak cap, badge, duty belt, shoulder radio, sunglasses (FBI), tactical vest and helmet (SWAT), hi-vis vest (paramedic), white coat and stethoscope (doctor), cap and cross (nurse), black robe (judge). See `src/game/glbGear.ts`.
- **Quaternius — Universal Base Characters** (CC0, glTF): plain rigged bases, no uniforms: https://quaternius.com/packs/universalbasecharacters.html
- **Quaternius — Ultimate Animated Character Pack** (CC0, FBX/OBJ/Blend only, needs conversion to GLB): https://quaternius.com/packs/ultimatedanimatedcharacter.html
- **Kenney — Character / Mini Characters kits** (CC0; check format on the pack page): https://kenney.nl/assets (search "characters")

## 3. Interiors, furniture, cells, offices

- **Race Track & Street Props** (above, no login): armchairs, bar stools, office chairs, desks, coffee tables, crates, barrels, tyres, tool carts — no prison-cell or hospital beds in it.
- **Kenney — Furniture Kit** (CC0, ZIP with GLB): beds, chairs, tables, shelves, kitchen and bathroom pieces. Page: https://kenney.nl/assets/furniture-kit — ZIP: https://kenney.nl/media/pages/assets/furniture-kit/440e0608a4-1677580847/kenney_furniture-kit.zip
- **Quaternius — Ultimate Furniture Pack** and **Ultimate House Interior Pack** (CC0, FBX/OBJ/Blend only, needs conversion): https://quaternius.com/packs/ultimatefurniture.html , https://quaternius.com/packs/ultimatehomeinterior.html

## 4. Vehicles beyond the street cars

- **Kit Cidade Lowpoly** (above) includes an ambulance GLB: https://github.com/kayquer/kit-cidade-lowpoly/blob/main/models/veiculos/ambulancia.glb
- **Kenney — Car Kit** (CC0, ZIP with GLB; the pack page lists cars, trucks, vans and an ambulance): https://kenney.nl/assets/car-kit — ZIP: https://kenney.nl/media/pages/assets/car-kit/1a312ec241-1775131960/kenney_car-kit.zip
- **Lyricsz — Ultimate 3D Car Assets Pack** (CC0, 20 cars, glTF/Blend/FBX, on OpenGameArt): https://opengameart.org/content/ultimate-3d-car-assets-pack-w-interiors-and-animations

## 5. Textures and materials (not used yet)

- **ambientCG** — CC0 PBR textures (concrete, brick, asphalt, wood, plaster): https://ambientcg.com/
- **Poly Haven** — CC0 textures, HDRIs and models: https://polyhaven.com/

## Notes

- Look for a CC0 license file or a CC0 line on the page before downloading. A free download is not always CC0 (Sketchfab is mixed).
- Models that carry their own skeleton and clips are rare. A static model cannot walk or run by itself; it needs a rig that matches the game's people (19 bones, same name set).
- For more people, the easiest source is another pack by the same author with the same skeleton; that keeps all animations working.
