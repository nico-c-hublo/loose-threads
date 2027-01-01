// The web interface: starts it in its page.
import { createRoot } from "react-dom/client";
import { messageOf } from "../../src/errors.ts";
import { App } from "./App.tsx";
import { connect } from "./connection.ts";
import { keepLapsTogether } from "./motion.ts";
import { isAgain } from "./once.ts";
import "@fontsource-variable/cabin/index.css";
import "./theme.css";
import "./style.css";

// Before anything in the page hears of it. In a field, a key that is held down types.
const actsOnce =
  (what: string) =>
  (event: MouseEvent | KeyboardEvent): void => {
    if (!isAgain(event) || !(event.target instanceof Element && event.target.closest(what))) return;
    event.preventDefault();
    event.stopPropagation();
  };
document.addEventListener("click", actsOnce("button"), true);
document.addEventListener("keydown", actsOnce("button, [role=row]"), true);

keepLapsTogether();
connect();
const root = document.getElementById("root");
if (root)
  createRoot(root, {
    // React takes down a page that it fails to draw: what went wrong takes its place.
    onUncaughtError: (error) => {
      console.error(error);
      root.textContent = messageOf(error);
    },
  }).render(<App />);
