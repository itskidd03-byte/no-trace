import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// Small wrapper modules add CC0 GLB models (cars, interior props) and the cell wall tablet to the big
// code-built files without editing them: './vehicleModel' resolves to vehicleModelGlb.ts, './interiors'
// to interiorsProps.ts and './prison' to prisonTablet.ts. Each wrapper imports the original file by
// another path, so there is no loop.
const src = (p: string): string => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  base: './',
  server: { host: '0.0.0.0', port: 3000 },
  build: { target: 'es2020', chunkSizeWarningLimit: 1800 },
  resolve: {
    alias: [
      { find: /^\.\/vehicleModel$/, replacement: src('./src/game/vehicleModelGlb.ts') },
      { find: /^\.\/interiors$/, replacement: src('./src/game/interiorsProps.ts') },
      { find: /^\.\/prison$/, replacement: src('./src/game/prisonTablet.ts') },
    ],
  },
});
