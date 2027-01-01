import solid from "@solidjs/vite-plugin"
import tailwindcss from "@tailwindcss/vite"
import { defineConfig } from "vite"
import { VitePWA } from "vite-plugin-pwa"

export default defineConfig({
  resolve: { tsconfigPaths: true },
  build: {
    outDir: "build/client",
    emptyOutDir: true,
    rollupOptions: {
      // The second page is temporary: see push-test.html
      input: ["index.html", "push-test.html"],
      output: {
        // Analytics is lazy-loaded, so its chunk gets a recognizable name and stays out of the precache.
        chunkFileNames: (chunk) =>
          chunk.moduleIds.some((id) => id.includes("/posthog-js/")) ? "assets/posthog-[hash].js" : "assets/[name]-[hash].js",
      },
    },
  },
  plugins: [
    tailwindcss(),
    solid(),
    VitePWA({
      // "prompt": a new worker waits until the user taps Reload, so a deploy never
      // swaps the app out from under someone mid-log.
      registerType: "prompt",
      // app/lib/app-update.ts registers the worker, after first paint.
      injectRegister: false,
      manifest: {
        id: "/",
        name: "Istiqamah",
        short_name: "Istiqamah",
        description: "Keep daily habits and make up missed prayers",
        start_url: "/",
        scope: "/",
        display: "standalone",
        orientation: "portrait",
        theme_color: "#d3f1d6",
        background_color: "#ffffff",
        lang: "id",
        icons: [
          { src: "/pwa-192.png", sizes: "192x192", type: "image/png" },
          { src: "/pwa-512.png", sizes: "512x512", type: "image/png" },
          { src: "/pwa-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{html,js,css,woff2,svg,png,ico}"],
        // Only link previews on other sites ask for this one.
        globIgnores: ["og.png", "**/posthog-*.js", "push-*"],
        // Real files must not be answered with the SPA shell when navigated to directly.
        navigateFallbackDenylist: [/^\/sw\.js$/, /^\/workbox-[^/]+\.js$/, /^\/manifest\.webmanifest$/, /^\/push-test/],
      },
    }),
    {
      // The test page installs as its own app, so it must not carry the app's manifest too.
      name: "push-test-manifest",
      enforce: "post",
      transformIndexHtml: {
        order: "post",
        handler: (html, page) =>
          page.filename.endsWith("push-test.html") ? html.replace('<link rel="manifest" href="/manifest.webmanifest">', "") : html,
      },
    },
  ],
})
