// As the page of the phone is built, tells its worker which files to keep.
import type { Plugin } from "vite";
import { HEADERS } from "../../src/headers.ts";

const WORKER = "worker.js",
  PAGE = "index.html";

// It is another one as soon as something in them is. The names of the files say what is in them, but that of the page. It is
// kept with what came with it, which says what it may do.
export async function printOf(files: string[], page: string, headers: object): Promise<string> {
  const all = new TextEncoder().encode([...files, page, JSON.stringify(headers)].join("\n")),
    digest = new Uint8Array(await crypto.subtle.digest("SHA-256", all));
  return Array.from(digest.slice(0, 8), (byte) => byte.toString(16)).join("");
}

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
        files = names.map((name) => base + (name === PAGE ? "" : name)).toSorted(),
        print = await printOf(files, String(page.source), HEADERS);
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
