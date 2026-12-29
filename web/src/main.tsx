// The web interface: starts it in its page.
import { createRoot } from "react-dom/client";
import { messageOf } from "../../src/errors.ts";
import { App } from "./App.tsx";
import { connect } from "./connection.ts";
import "@fontsource-variable/cabin/index.css";
import "./style.css";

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
