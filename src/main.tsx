import { createRoot } from "react-dom/client";
import { App } from "./App";
import { startSync } from "./sync";
import { initStore } from "./store";
import { shrinkPhotos } from "./shrink";
import { setPasscode } from "./importApi";
import "./styles.css";

// A link like https://your-app.vercel.app/#/unlock/CODE saves the passcode on that device, so Keri never has to type it.
const m = location.hash.match(/^#\/unlock\/(.+)$/);
if (m) { setPasscode(decodeURIComponent(m[1])); history.replaceState(null, "", location.pathname); }

// iOS keeps fixed sheets behind the keyboard. Track the visible area so sheets sit above it.
const vv = window.visualViewport;
if (vv) {
  const fit = () => {
    const r = document.documentElement.style;
    r.setProperty("--vvh", vv.height + "px");
    r.setProperty("--vvt", vv.offsetTop + "px");
  };
  vv.addEventListener("resize", fit);
  vv.addEventListener("scroll", fit);
  fit();
}

initStore().finally(() => {
  createRoot(document.getElementById("root")!).render(<App />);
  shrinkPhotos().finally(startSync);
});
