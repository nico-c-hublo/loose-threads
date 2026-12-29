// The web interface: starts it in its page.
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { connect } from "./connection.ts";
import "./style.css";

connect();
const root = document.getElementById("root");
if (root) createRoot(root).render(<App />);
