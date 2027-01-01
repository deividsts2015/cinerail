import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: [
      { find: "@/lib/browse-catalog", replacement: path.resolve("src/lib/browse-catalog.apk.ts") },
      { find: "@", replacement: path.resolve("src") },
    ],
  },
  build: {
    outDir: "dist-apk",
    emptyOutDir: true,
    rollupOptions: {
      input: path.resolve("apk.html"),
    },
  },
});
