import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    babel({ presets: [reactCompilerPreset()] })
  ],
  server: {
    host: true,
    port: 3000,
    proxy: {
      '/ws': {
        target: 'https://nginx:443',
        changeOrigin: true,
        secure: false,
        ws: true,
      },
      '/download-engine': {
        target: 'https://nginx:443',
        changeOrigin: true,
        secure: false,
      },
    },
  }
})
