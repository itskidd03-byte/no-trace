# 3D model sources

All models the game uses are CC0 (public domain). No credit is required. They are copied from GitHub libraries.

Some files are stored in this repository (`buildings/`, `characters/`). The other files are not stored here: `scripts/fetch-models.mjs` downloads them from the pinned commit listed in `scripts/models.json` and checks size and SHA-256 before `npm run dev` and `npm run build`. Then `scripts/optimize-models.mjs` writes a smaller copy of every person into `characters-opt/` (not stored in the repository): it drops the shape keys (morph targets) that the game never uses and rebuilds the buffer tables. Base mesh, skeleton, skin weights, animations and texture are copied byte for byte.

## Buildings — `buildings/*.glb` (21)

### Retro Town Buildings Low Poly 3D (stored in this repository)

- Library: **Retro Town Buildings Low Poly 3D** by Kayque Rotondo
- GitHub: https://github.com/kayquer/retro-town-buildings-low-poly-3d
- License: CC0-1.0
- Commit: `f77b3e770fbb6b662576ff9bba34a7a101541426`
- Files: 15 GLB town buildings (offices, tower, apartments, low-rise blocks, shops, houses, warehouses, fuel station). The game recolours the wall material to the colour of each city building.

### Kit Cidade Lowpoly (fetched at build)

- Library: **Kit Cidade Lowpoly** by Kayque Rotondo
- GitHub: https://github.com/kayquer/kit-cidade-lowpoly
- License: CC0-1.0
- Commit: `7936e2e069c0dee5804eff67b023a3f982af415d`
- Files: 6 modern buildings, one for each public / commercial kind in the city:
  - `posto_saude.glb` (source `models/publicos/posto_saude.glb`) — health clinic, for `clinic` buildings
  - `banco.glb` (source `models/comercial/banco.glb`) — bank, for `bank` buildings
  - `galeria_salas.glb` (source `models/comercial/galeria_salas.glb`) — two-storey shop block, for `dealership` buildings
  - `hotel.glb` (source `models/comercial/hotel.glb`) — hotel, for `hotel` buildings 16 m or taller
  - `aeroporto.glb` (source `models/transporte/aeroporto.glb`) — air terminal, for `airport` buildings
  - `rodoviaria.glb` (source `models/transporte/rodoviaria.glb`) — bus station, for `transit` buildings

## Characters — `characters/*.glb` (55, all fetched at build; smaller copies in `characters-opt/`)

### Low Poly Characters: Rigged & Animated 3D People

- Library: **Low Poly Characters: Rigged & Animated 3D People** by Kayque Rotondo
- GitHub: https://github.com/kayquer/low-poly-characters-rigged-animated
- License: CC0-1.0
- Commit: `06fb177e7936275010dcd2523a1db0b0ff236b26`
- Files: all 55 people of the pack. Each has one skinned mesh, one 256x512 texture, a shared 19-bone skeleton and 10 looping animations (idle, walk, run, push, celebrate, wave, jump, sit, crowd cheer, point).
- 26 of them were in the game first (crowd spectators, marshals, mechanics, workers, three rally drivers, a farmer). 16 more were added next: `rally_driver_woman_01`, `co_driver_caetano`, `co_driver_ines`, `co_driver_fiona`, `co_driver_lucia`, `head_mechanic_dito`, `team_director_marta`, `rival_team_owner_augusto`, `privateer_team_founder_tiao`, `team_boss_rosa`, `radio_host_lu`, `driver_academy_head_rafa`, `mentor_zelia`, `rival_driver_breno`, `rally_driver_man_07`, `rally_driver_woman_08`. The last 13 are `co_driver_cody`, `crowd_driver_man_blue_racing_suit`, `crowd_driver_woman_green_racing_suit`, `rally_driver_man_02`, `rally_driver_man_03`, `rally_driver_man_04`, `rally_driver_man_08`, `rally_driver_woman_02` ... `rally_driver_woman_07`.
- The game plays the shipped animations; it does not edit the meshes or textures. For the uniform styles (police, guards, corrections, FBI, SWAT, doctors, nurses, paramedics, judges) the game adds its own gear (cap, badge, belt, radio, vest, coat, robe) on the skeleton bones (see `src/game/glbGear.ts`).

## Interior props — `props/*.glb` (20, all fetched at build)

### Race Track & Street Props Low Poly 3D

- Library: **Race Track & Street Props Low Poly 3D** by Kayque Rotondo
- GitHub: https://github.com/kayquer/race-track-street-props-low-poly-3d
- License: CC0-1.0
- Commit: `f7ecebff63dea046547ef568ff5362390603ff3c`
- Files in `models/`: `armchair`, `bar_stool`, `bottle_crate`, `cardboard_box`, `cardboard_box_stack`, `cooler_box`, `folding_table`, `glass_coffee_table`, `market_crate_fruit`, `metal_drum_blue`, `office_chair`, `plastic_chair`, `potted_plant`, `rope_stanchion`, `tire_rack`, `tire_stack_3`, `tool_cart`, `water_jug`, `wheel_display_stand`, `wooden_barrel` (each `.glb`).
- Placed as decoration in building interiors, on free floor along the walls (see `src/game/glbProps.ts` and `src/game/interiorsProps.ts`). No collision.

## Vehicles — `vehicles/*.glb` (12, all fetched at build)

### Rally Cars Low Poly 3D Models

- Library: **Rally Cars Low Poly 3D Models** by Kayque Rotondo
- GitHub: https://github.com/kayquer/rally-cars-low-poly-3d-models
- License: CC0-1.0
- Commit: `8cfbbb49c0f230852fe197ba0ae6ce880e5bd277`
- Files in `models/`: `street_hatchback_brigadeiro`, `street_hatchback_fosforo`, `street_hatchback_cocada`, `street_hatchback_lampejo`, `street_hatchback_jujuba`, `street_hatchback_rastilho`, `street_hatchback_polvora` (taxi), `street_wagon_rapadura`, `street_coupe_dengo` (sports), `street_minivan_pudim`, `rally_van_borralho` (van), `rally_pickup_chapadao` (pickup) (each `.glb`).
- Used for the plain street vehicles: sedan, taxi, sports, van, pickup. Police, FBI, SWAT, prison, ambulance, truck, motorcycle, bicycle and helicopter keep the code-built vehicles (see `src/game/glbVehicles.ts` and `src/game/vehicleModelGlb.ts`).
