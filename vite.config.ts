import { defineConfig } from 'vite';

// three/webgpu uses top-level await, so the build target must be modern.
export default defineConfig({
  build: { target: 'es2022' },
});
