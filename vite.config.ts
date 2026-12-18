import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { build as esbuild } from 'esbuild';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'bundle-mv3-scripts-and-assets',
        apply: 'build',
        async closeBundle(error?: Error): Promise<void> {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }

          // Bundle MV3 service worker and content clipper as self-contained scripts
          await esbuild({
            entryPoints: [path.resolve(import.meta.dirname, 'src/background/service-worker.ts')],
            bundle: true,
            format: 'esm',
            platform: 'browser',
            target: 'es2022',
            outfile: path.resolve(distDir, 'background/service-worker.js'),
            sourcemap: false,
            minify: true,
          });

          await esbuild({
            entryPoints: [path.resolve(import.meta.dirname, 'src/content/clipper.ts')],
            bundle: true,
            format: 'iife',
            platform: 'browser',
            target: 'es2022',
            outfile: path.resolve(distDir, 'content/clipper.js'),
            sourcemap: false,
            minify: true,
          });
        },
      },
    ],
    build: {
      rollupOptions: {
        input: {
          main: path.resolve(import.meta.dirname, 'index.html'),
          dashboard: path.resolve(import.meta.dirname, 'dashboard.html'),
          popup: path.resolve(import.meta.dirname, 'popup.html'),
        },
      },
    },
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'antd', 'dexie', 'dexie-react-hooks'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
