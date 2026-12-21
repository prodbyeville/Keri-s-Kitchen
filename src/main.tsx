import { createRoot } from "react-dom/client";
import { App } from "./App";
import { startSync } from "./sync";
import { setPasscode } from "./importApi";
import "./styles.css";

// A link like https://your-app.vercel.app/#/unlock/CODE saves the passcode on that device, so Keri never has to type it.
const m = location.hash.match(/^#\/unlock\/(.+)$/);
if (m) { setPasscode(decodeURIComponent(m[1])); history.replaceState(null, "", location.pathname); }

createRoot(document.getElementById("root")!).render(<App />);
startSync();
