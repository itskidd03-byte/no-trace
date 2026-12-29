# 3D model sources

All models the game uses are CC0 (public domain). No credit is required. They are copied unchanged from GitHub libraries.

The first two libraries are stored in this repository (`buildings/` and `characters/`). The extra files marked "fetched at build" are not stored here: `scripts/fetch-models.mjs` downloads them from the pinned commit and checks their SHA-256 before `npm run dev` and `npm run build`.

## Buildings — `buildings/*.glb`

### Retro Town Buildings Low Poly 3D (stored in this repository)

- Library: **Retro Town Buildings Low Poly 3D** by Kayque Rotondo
- GitHub: https://github.com/kayquer/retro-town-buildings-low-poly-3d
- License: CC0-1.0
- Commit: `f77b3e770fbb6b662576ff9bba34a7a101541426`
- Files: 15 GLB models of town buildings (offices, tower, apartments, low-rise blocks, shops, houses, warehouses, fuel station).
- The game recolours the wall material to the colour of each city building. Other materials are used as shipped.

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
- Each model keeps its own shipped colours. The game fits it to the building box like the first kit.

## Characters — `characters/*.glb`

### Low Poly Characters: Rigged & Animated 3D People (26 stored in this repository + 16 fetched at build)

- Library: **Low Poly Characters: Rigged & Animated 3D People** by Kayque Rotondo
- GitHub: https://github.com/kayquer/low-poly-characters-rigged-animated
- License: CC0-1.0
- Commit: `06fb177e7936275010dcd2523a1db0b0ff236b26`
- Files: people with one skinned mesh, one 256x512 texture, a shared 19-bone skeleton and 10 looping animations (idle, walk, run, push, celebrate, wave, jump, sit, crowd cheer, point).
- Stored in this repository: 26 people (crowd spectators, marshals, mechanics, workers, three rally drivers, a farmer).
- Fetched at build: 16 more people from the same pack — `rally_driver_woman_01`, `co_driver_caetano`, `co_driver_ines`, `co_driver_fiona`, `co_driver_lucia`, `head_mechanic_dito`, `team_director_marta`, `rival_team_owner_augusto`, `privateer_team_founder_tiao`, `team_boss_rosa`, `radio_host_lu`, `driver_academy_head_rafa`, `mentor_zelia`, `rival_driver_breno`, `rally_driver_man_07`, `rally_driver_woman_08`. They add blazers and ties, overalls, chefs, polo shirts and women to the inmate, business, workwear, street and gang outfits.
- The game plays the shipped animations; it does not edit the meshes or textures.
