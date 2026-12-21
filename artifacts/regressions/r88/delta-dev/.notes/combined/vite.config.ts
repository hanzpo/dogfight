import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // Online play runs in the Worker, under `npm run dev:online`; the rest of the API in Node.
      "/api/online": { target: "http://localhost:8788", changeOrigin: true, ws: true },
      "/api": { target: "http://localhost:8787" },
      "/.auth": { target: "http://localhost:8787" },
    },
  },
  build: {
    rollupOptions: {
      output: {
        // Keep stable libraries cacheable across game updates. Physics and
        // menus can use Three's math without also pulling in the renderer.
        manualChunks(id) {
          if (id.endsWith("/three/build/three.core.js")) return "three-core";
          if (id.endsWith("/three/build/three.module.js")) return "three-renderer";
          if (/\/node_modules\/(react|react-dom|react-router|react-router-dom|scheduler)\//.test(id)) return "react";
        },
      },
    },
  },
});
