# NO TRACE

**A life built on a lie.** Prison escape and open-world life simulation, playable in the browser.

Play: https://itskidd03-byte.github.io/no-trace/

## The game

- You start in **Blackridge State Penitentiary** with a life sentence. The city is closed to you until you escape.
- Escape routes, guards, contraband, disguise and stealth.
- Alder City opens when you get out: jobs, businesses, housing, vehicles, crime, police and a wanted system.
- Built with Three.js, TypeScript and Vite. No plugins, no backend needed to play.

## Mobile

- Touch controls: joystick, look area and action buttons appear on touch devices.
- Play in **portrait** or **landscape**: pick one on the title screen or in Settings. If the device is held the other way round, the game asks you to turn it.

## This repository

This repository holds the published site (a static build of `dist/`).

- `.github/workflows/publish.yml` downloads the built site archive, unpacks it into the repository root and commits it. GitHub Pages then serves the root of `main`.
- To publish a new build, put the new zip at a direct link and change `SITE_ARCHIVE_URL` in the workflow (or run the workflow from the Actions tab).
