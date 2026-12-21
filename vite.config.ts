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
        theme_color: "#F5F1EA",
        background_color: "#F5F1EA",
        display: "standalone",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: { navigateFallbackDenylist: [/^\/api/], globPatterns: ["**/*.{js,css,html,woff2,png}"],
        // Cover photos load as you scroll, then stay saved for offline use.
        runtimeCaching: [{ urlPattern: /\/covers\//, handler: "CacheFirst",
          options: { cacheName: "covers", expiration: { maxEntries: 300 } } }],
      },
    }),
  ],
});
