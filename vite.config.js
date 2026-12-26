import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
// base: './' ensures assets and ./data/exams.json resolve cleanly on GitHub Pages
// project subpaths (https://<username>.github.io/<repo-name>/) without 404s.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
})
