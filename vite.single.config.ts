import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// One self-contained index.html for private artifact hosting (phone testing). Output: dist-single/.
export default defineConfig({
  plugins: [viteSingleFile()],
  resolve: { alias: [{ find: /^three$/, replacement: 'three/webgpu' }] },
  build: { target: 'es2022', outDir: 'dist-single', assetsInlineLimit: 100000000 },
});
