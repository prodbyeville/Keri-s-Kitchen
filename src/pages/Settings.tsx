import { useRef, useState } from "react";
import { actions, useStore } from "../store";
import { download } from "../util";
import { getPasscode, setPasscode } from "../importApi";
import { retrySync, useSyncStatus } from "../sync";
import { WhoSwitch } from "../Who";

export function Settings() {
  const { recipes, lists } = useStore();
  const file = useRef<HTMLInputElement>(null);
  const [pass, setPass] = useState(getPasscode());
  const [msg, setMsg] = useState("");
  const { status, detail } = useSyncStatus();
  const label = { off: "Not set up", idle: "Waiting", syncing: "Syncing…", synced: "All synced", offline: "Offline, will retry", passcode: "Passcode needed", error: "Problem" }[status];
  return (
    <div className="form">
      <h1>Settings &amp; <em>more</em></h1>
      <h2>Who's using this phone</h2>
      <p className="muted">Recipes are shared by everyone. Meal plans, lists, the pantry and favorites belong to each person.</p>
      <WhoSwitch />
      <p className="muted">{recipes.length} recipes · {lists.length} lists. Saved on this device and synced to the cloud when it's set up.</p>
      <div className="actions">
        <button className="btn" onClick={() => download(`kerris-kitchen-${new Date().toISOString().slice(0, 10)}.json`, actions.exportJSON())}>Download backup</button>
        <button className="btn ghost" onClick={() => file.current?.click()}>Restore from backup</button>
        <input ref={file} type="file" accept="application/json" hidden onChange={async (e) => {
          const f = e.target.files?.[0]; if (!f) return;
          try { actions.importJSON(await f.text()); setMsg("Backup restored"); } catch (er) { setMsg(er instanceof Error ? er.message : "Couldn't read that file"); }
        }} />
      </div>
      <h2>Starter recipes</h2>
      <p className="muted">Adds the recipes scanned from Keri's recipe book and binder. Safe to tap more than once, nothing gets duplicated.</p>
      <button className="btn ghost" onClick={async () => {
        try {
          const r = await fetch("/seed/recipes.json");
          if (!r.ok) throw new Error("Couldn't find the recipe file");
          actions.importJSON(await r.text());
          setMsg("Recipes added. Look for the \"To Review\" tag.");
        } catch (er) { setMsg(er instanceof Error ? er.message : "Couldn't add recipes"); }
      }}>Add recipes from the recipe book</button>
      <h2>Sync</h2>
      <p>{label}{detail ? ` · ${detail}` : ""}</p>
      <label>Passcode (needed for sync and importing)<input value={pass} onChange={(e) => { setPass(e.target.value); setPasscode(e.target.value); }} /></label>
      <button className="btn small" onClick={retrySync}>Sync now</button>
      {msg && <p className="toast">{msg}</p>}
    </div>
  );
}
