import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      manifest: {
        name: "Keri's Kitchen",
        short_name: "Keri's Kitchen",
        description: "Keri's recipes, all in one place.",
        theme_color: "#b4532a",
        background_color: "#fbf6ef",
        display: "standalone",
        icons: [{ src: "icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any maskable" }],
      },
      workbox: { navigateFallbackDenylist: [/^\/api/] },
    }),
  ],
});
