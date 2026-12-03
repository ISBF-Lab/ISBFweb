import { defineConfig } from "vite";

// Served by Rails: index.html at /wrapped/<year>, files at /wrapped/static/<name>-<hash>.<ext>
// (see lib/isbf_wrapped/assets.rb). Fonts must stay out of any `fonts/` or `assets/` path so the
// production NGINX static-font rule never intercepts them, and nothing may be inlined because the
// page CSP is `default-src 'none'` with only 'self' sources.
export default defineConfig({
  base: "/wrapped/",
  publicDir: false,
  build: {
    outDir: "dist",
    emptyOutDir: true,
    assetsDir: "static",
    assetsInlineLimit: 0,
    cssCodeSplit: false,
    modulePreload: { polyfill: false },
    sourcemap: false,
    rollupOptions: {
      output: {
        entryFileNames: "static/[name]-[hash].js",
        chunkFileNames: "static/[name]-[hash].js",
        assetFileNames: "static/[name]-[hash][extname]",
      },
    },
  },
  server: {
    host: "127.0.0.1",
    port: 5174,
    fs: { deny: [".env", ".env.*", "**/.git/**", "**/*.{crt,pem}"] },
    // With ?live=1 the page calls the real endpoints of a local Discourse.
    proxy: {
      "^/wrapped/\\d{4}/(community|me)\\.json": "http://127.0.0.1:3000",
      "/session/csrf.json": "http://127.0.0.1:3000",
    },
  },
});
