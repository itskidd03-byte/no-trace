# NO TRACE — A LIFE BUILT ON A LIE

An open-world low-poly 3D prison escape and life simulator built with Three.js, TypeScript and Vite.

**Play in the browser:** https://itskidd03-byte.github.io/no-trace/ — works on desktop and on touch devices, in portrait or landscape.

You wake up as an inmate in Blackridge State Penitentiary serving life without parole, with nothing but a jumpsuit and an intake record. There is no release date, no parole and no early release: the only way out is an escape. There are no mission markers, no tutorials, no suggested escape routes, and no predefined identity. You watch the prison, experiment, take risks, and live with what happens. If you get out, the city of Alder is yours to figure out: work, a place to live, a name to give people, a business to run, people to know — or the other kind of life.

## Run it

```bash
npm ci
npm run dev      # http://localhost:3000
npm run build    # typecheck + production bundle in dist/
npm run preview  # serve the production build on port 3000
```

Android-first and desktop-compatible: WASD / arrows + mouse (pointer lock) or on-screen joystick and drag-to-look on touch devices.

| Key | Action |
| --- | --- |
| E | Interact / talk / use |
| F | Enter or exit vehicle |
| C | Crouch |
| I | Inventory |
| J | Identity |
| K | Bank, assets, records, journal |
| M | Map |
| Esc | Pause / settings / save |

## Optional cloud sync (Supabase)

Local saves (auto + 3 slots) always work offline. Cloud sync is on for the published site: the build workflow sets `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (the public publishable key) and the `no_trace_saves` table comes from `supabase/schema.sql`. To run it locally, create a Supabase project, run `supabase/schema.sql` in the SQL editor, and set these in `.env`:

```
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

Saves are stored under a player-chosen sync phrase. Anyone who knows the phrase can read those slots; do not use a valuable password.

## Project layout

- `src/main.ts` — entry point (fonts, styles, boots the game).
- `src/style.css` — all UI styling.
- `src/game/ui.ts` — DOM UI: title screen, character creator, HUD, touch controls, dialogue, shops, business computer, map, saves.
- `src/game/orientation.ts` — portrait / landscape play choice for touch devices.
- `src/game/glbModels.ts` — loads the CC0 GLB model packs and falls back to procedural models.
- `src/game/game.ts` — main controller: worlds, player, NPCs, vehicles, time, simulation wiring.
- `src/game/prison.ts`, `city.ts`, `interiors.ts` — procedural 3D world builders.
- `src/game/engine.ts` — renderer, camera, lighting, weather, sky, post look, input.
- `src/game/humanoid.ts`, `vehicleModel.ts`, `worldkit.ts`, `textures.ts` — characters, vehicles, shared geometry/collision/nav, procedural textures.
- `src/game/data.ts`, `types.ts`, `state.ts`, `systems.ts`, `cloud.ts` — content, data model, save/load, economy/business/crime simulation, Supabase sync.
- `public/models/` — CC0 GLB model packs (credits in `public/models/CREDITS.md`).
- `public/favicon.svg` — site icon.
- `supabase/schema.sql` — cloud-save table and policies.

## Build and publish

The GitHub Actions workflow `.github/workflows/deploy.yml` runs on every push to `main` that changes the game (and can be started by hand from the Actions tab): it installs the pinned dependencies with `npm ci`, builds the game with `npm run build` and publishes `dist/` to GitHub Pages. GitHub Pages uses the "GitHub Actions" source. Everything the build needs is in this repository — no outside files or links. The build step gets the public Supabase settings (URL and publishable key) from the workflow's `env` block, which turns on cloud save sync for the site.

## Notes

All crime, identity and law-enforcement content is fictional and abstracted to game systems (meters, records, dialogue, consequences). Nothing is a guide to real-world wrongdoing, documents or evasion. World geometry, characters, vehicles and textures are generated in code; the CC0 model packs in `public/models/` (listed in `public/models/CREDITS.md`) are optional extras, and the game falls back to procedural versions when they are missing.
