import http from "node:http";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, type ProxyOptions } from "vite";

// Dev: the SPA runs on 5173 and proxies API and media to Django.
// Port 8000 is taken by another project on this machine, so the default is 8100.
// Never port 3000: that port belongs to the mockup.
const apiTarget = process.env.VITE_API_TARGET ?? "http://127.0.0.1:8100";

// Django runserver closes connections per request; disabling Node keep-alive prevents stale socket ECONNRESETs.
const proxyAgent = new http.Agent({ keepAlive: false });

// P8 parity harness only: when the dev server runs on a port other than 5173,
// Django's frozen CSRF_TRUSTED_ORIGINS rejects the browser Origin. Rewrite it at
// the proxy so parity specs can use any free port. Unset in normal dev.
const parityOrigin = process.env.APP_PARITY_ORIGIN;
const proxyHeaders: Pick<ProxyOptions, "configure"> = parityOrigin
  ? {
      configure: (proxy) =>
        proxy.on("proxyReq", (proxyReq) => proxyReq.setHeader("origin", parityOrigin)),
    }
  : {};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      "/api": { target: apiTarget, changeOrigin: true, agent: proxyAgent, ...proxyHeaders },
      "/media": { target: apiTarget, changeOrigin: true, agent: proxyAgent, ...proxyHeaders },
    },
  },
});
