import { defineConfig } from 'vite';

// three/webgpu uses top-level await, so the build target must be modern.
// Addons (GLTFLoader) import plain 'three'; alias it to the WebGPU build so there is one copy of every class.
export default defineConfig({
  build: { target: 'es2022', rollupOptions: { input: { main: 'index.html', legacy: 'legacy.html', skate: 'skate.html', surf: 'surf.html', skimdeck: 'skimdeck.html' } } },
  define: { __VERSION__: JSON.stringify(process.env.npm_package_version ?? 'dev') },
  resolve: { alias: [{ find: /^three$/, replacement: 'three/webgpu' }] },
});
