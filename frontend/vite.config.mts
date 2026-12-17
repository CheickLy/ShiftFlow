import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
export default defineConfig({
  plugins: [tailwindcss()],
  server: {
    proxy: { "/api": process.env.API_TARGET || "http://127.0.0.1:8061" },
  },
});
