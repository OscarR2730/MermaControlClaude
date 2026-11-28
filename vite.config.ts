import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Ruta base:
//  - Local (npm run dev) y por defecto: './' (rutas relativas, funciona en cualquier carpeta).
//  - GitHub Actions define VITE_BASE=/<nombre-del-repositorio>/ para GitHub Pages.
// Como la app usa HashRouter, la ruta base solo afecta a los archivos estáticos (JS, CSS, íconos).
export default defineConfig({
  base: process.env.VITE_BASE ?? './',
  plugins: [react()],
  build: { outDir: 'dist', sourcemap: false, chunkSizeWarningLimit: 1200 },
  test: {
    environment: 'node',
    include: ['src/tests/**/*.test.ts'],
  },
});
