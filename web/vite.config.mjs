import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const here = (file) => fileURLToPath(new URL(file, import.meta.url));
const STORE = "http://localhost:3000"; // `npm run dev` needs the store server running too (npm start)
const proxy = { target: STORE, headers: { Origin: STORE } };

export default defineConfig({
  root: here("."), // only this folder is built or served, never the server, data or .env
  envDir: here(".."), // reads only VITE_* variables from the project root .env
  plugins: [react()],
  build: {
    outDir: here("../dist"),
    emptyOutDir: true,
    target: "es2022",
    rolldownOptions: { input: { shop: here("index.html"), admin: here("admin.html"), signin: here("sign-in.html"), signup: here("sign-up.html"), profile: here("profile.html") } },
  },
  server: {
    headers: { "Cross-Origin-Opener-Policy": "same-origin-allow-popups" },
    proxy: { "/api": proxy, "/images": proxy },
    fs: { allow: [here("."), here("../node_modules")] }, // keeps the database and .env private while developing
  },
});
