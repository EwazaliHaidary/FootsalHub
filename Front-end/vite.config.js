import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig(({ mode }) => ({
  base: mode === "android" ? "/__fh_app/" : "/",
  // The browser build stays modern; installed Android can ship an older WebView.
  ...(mode === "android" ? { build: { target: "chrome80" } } : {}),
  plugins: [
    react(),
    tailwindcss(),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.js',
  },
}))
