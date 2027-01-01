// Runs beside the page of the phone, and gives it its files when there is no network: they are kept as soon as it has been
// opened once. What the notebook holds is none of its business: see web/src/phone/link.ts.
export {}; // a module of its own, for `self` to be a worker

declare const self: ServiceWorkerGlobalScope;
// The files of the page, and a print of them all. Written by offline.ts.
declare const __FILES__: readonly string[];
declare const __PRINT__: string;

const PAGE = "/phone/",
  KEPT = "loose-threads-phone-files ",
  NOW = `${KEPT}${__PRINT__}`;

// The name of a file says what is in it, but that of the page: those that haven't changed are there already.
async function fill(): Promise<void> {
  const cache = await caches.open(NOW);
  await Promise.all(
    __FILES__.map(async (path) => {
      const known = path === PAGE ? undefined : await caches.match(path),
        // Led elsewhere, it isn't the file: the person has to say who they are first.
        file = known ?? (await fetch(path, { cache: "no-cache", redirect: "error" }));
      if (!file.ok) throw new Error(`${path}: ${file.status}`);
      await cache.put(path, file);
    }),
  );
}
async function dropOld(): Promise<void> {
  for (const name of await caches.keys())
    if (name.startsWith(KEPT) && name !== NOW) await caches.delete(name);
}
const answer = async (request: Request, path: string): Promise<Response> =>
  (await (await caches.open(NOW)).match(path)) ?? fetch(request);

self.addEventListener("install", (event) => {
  event.waitUntil(fill().then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(dropOld().then(() => self.clients.claim()));
});
self.addEventListener("fetch", (event) => {
  const { request } = event,
    { origin, pathname } = new URL(request.url);
  if (request.method === "GET" && origin === self.location.origin && __FILES__.includes(pathname))
    event.respondWith(answer(request, pathname));
});
