// As the page of the phone is built, tells its worker which files to keep.
import type { Plugin } from "vite";

const WORKER = "worker.js",
  PAGE = "index.html";

export const keepOffline = (base: string): Plugin => ({
  name: "keep-offline",
  apply: "build",
  enforce: "post", // once the page itself is made
  generateBundle: {
    order: "post",
    async handler(_, bundle) {
      const worker = bundle[WORKER],
        page = bundle[PAGE];
      if (worker?.type !== "chunk" || page?.type !== "asset")
        throw new Error(`${WORKER} or ${PAGE} isn't there`);
      const names = Object.keys(bundle).filter((name) => name !== WORKER),
        files = names.map((name) => base + (name === PAGE ? "" : name)).toSorted();
      // The names of the others say what is in them.
      const all = new TextEncoder().encode([...files, String(page.source)].join("\n")),
        digest = new Uint8Array(await crypto.subtle.digest("SHA-256", all)),
        print = Array.from(digest.slice(0, 8), (byte) => byte.toString(16)).join("");
      for (const [place, value] of [
        ["__FILES__", files],
        ["__PRINT__", print],
      ] as const) {
        if (!worker.code.includes(place)) throw new Error(`${place} is missing from ${WORKER}`);
        worker.code = worker.code.replaceAll(place, JSON.stringify(value));
      }
    },
  },
});
