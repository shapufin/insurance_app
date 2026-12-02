import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

// Dev: the SPA runs on 5173 and proxies API and media to Django.
// Port 8000 is taken by another project on this machine, so the default is 8100.
// Never port 3000: that port belongs to the mockup.
const apiTarget = process.env.VITE_API_TARGET ?? "http://127.0.0.1:8100";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      "/api": { target: apiTarget, changeOrigin: true },
      "/media": { target: apiTarget, changeOrigin: true },
    },
  },
});
