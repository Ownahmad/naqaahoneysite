import path from 'path';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import { productPages } from './product-pages';

export default defineConfig({
  base: '/',
  plugins: [react(), tailwindcss(), productPages()],
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, 'src') },
    dedupe: ['react', 'react-dom'],
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // The product pages (/products/<id>/) are static HTML with their own small script (cart + 3D jar).
    rollupOptions: { input: { main: path.resolve(import.meta.dirname, 'index.html'), 'product-page': path.resolve(import.meta.dirname, 'src/product-page/main.ts') } },
  },
});
