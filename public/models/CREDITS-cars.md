# Dealer car models — extra files

The 16 extra cars of the dealer list (sedan, SUV, truck and sports car, five models each; see
`src/game/carList.ts`) come from the same CC0 library as the other vehicles:

- Library: **Rally Cars Low Poly 3D Models** by Kayque Rotondo
- GitHub: https://github.com/kayquer/rally-cars-low-poly-3d-models
- License: CC0-1.0
- Commit: `8cfbbb49c0f230852fe197ba0ae6ce880e5bd277`

They are not stored in this repository: `scripts/fetch-models.mjs` downloads them from the pinned
commit through `scripts/cars.json` and checks size and SHA-256 before `npm run dev` and `npm run build`.

Files (in `vehicles/`): `rally_sedan_candeia`, `rally_van_cafune`, `rally_suv_cateto`, `rally_suv_macuco`,
`rally_suv_caparao`, `rally_suv_boreal`, `rally_suv_pamonha`, `rally_pickup_riacho`, `rally_pickup_lenha`,
`rally_pickup_jangada`, `rally_pickup_ravina`, `rally_truck_brutamontes`, `rally_coupe_lampiao`,
`rally_convertible_fornalha`, `rally_exotic_vibora`, `rally_hatchback_rojao` (each `.glb`).

Four more models of the list (`street_hatchback_brigadeiro`, `street_wagon_rapadura`,
`street_minivan_pudim`, `street_coupe_dengo`) are already part of the main vehicle set in `scripts/models.json`.
