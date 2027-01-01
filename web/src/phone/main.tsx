// The notebook on a phone: starts it in its page, and keeps the files of that page on the phone, to open without a network.
import { createRoot } from "react-dom/client";
import { messageOf } from "../../../src/errors.ts";
import { stringsFor } from "../../../src/strings/index.ts";
import { isAgain } from "../once.ts";
import { langOfReader } from "../words.ts";
import { App } from "./App.tsx";
import { connect } from "./link.ts";
import { followBack } from "./going.ts";
import { say } from "./toast.ts";
import "@fontsource-variable/cabin/index.css";
import "../theme.css";
import "./phone.css";

// The second tap of a double one would act on what has taken the place of the first.
document.addEventListener(
  "click",
  (event) => {
    if (!isAgain(event) || !(event.target instanceof Element && event.target.closest("button")))
      return;
    event.preventDefault();
    event.stopPropagation();
  },
  true,
);

// A page that is open goes on with what it was made of. It changes as the person leaves it or comes back, and never under
// their fingers: what they were writing is kept.
let worker: ServiceWorkerRegistration | undefined;
async function keepPage(): Promise<void> {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  let isOld = false;
  const isFirst = !navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    isOld = !isFirst;
  });
  document.addEventListener("visibilitychange", () => {
    if (isOld) location.reload();
  });
  worker = await navigator.serviceWorker.register("/phone/worker.js");
  await navigator.storage.persist(); // or else the browser may forget the notes that wait, if it lacks room
}

followBack();
void connect({
  onSent: (count) =>
    say({
      sign: "done",
      text: stringsFor(langOfReader([document.documentElement.lang])).phone.sent(count),
    }),
  onNewer: () => void worker?.update().catch(() => {}), // the network has left: it is for the next time
});
keepPage().catch(console.error); // the page works all the same, as long as there is a network
const root = document.getElementById("root");
if (root)
  createRoot(root, {
    // React takes down a page that it fails to draw: what went wrong takes its place.
    onUncaughtError: (error) => {
      console.error(error);
      root.textContent = messageOf(error);
    },
  }).render(<App />);
