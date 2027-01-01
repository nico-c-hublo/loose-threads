// The page of the phone is built apart: all that it needs is under its own address, the only one that can be reached from
// outside this computer.
import { defineConfig } from "vite";
import { onwarn } from "../vite.config.ts";
import { keepOffline } from "./offline.ts";

const BASE = "/phone/";

export default defineConfig({
  base: BASE,
  plugins: [keepOffline(BASE)],
  build: {
    outDir: "../dist/phone",
    emptyOutDir: true,
    target: "es2024",
    assetsInlineLimit: 0, // the server lets the page load files, not data
    rolldownOptions: {
      onwarn,
      input: { index: "index.html", worker: "worker.ts" },
      output: {
        // The browser asks for the worker again by its name, which says nothing of what is in it.
        entryFileNames: ({ name }) => (name === "worker" ? "worker.js" : "assets/[name]-[hash].js"),
      },
    },
  },
});
