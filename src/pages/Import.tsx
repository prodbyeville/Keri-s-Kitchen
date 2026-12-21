import { useState } from "react";
import { importRecipe, getPasscode, setPasscode } from "../importApi";
import { resizeImage } from "../util";
import { setPending } from "../draft";
import { go } from "../router";

export function Import() {
  const [mode, setMode] = useState<"link" | "photo" | "text">("link");
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [needPass, setNeedPass] = useState(false);
  const [pass, setPass] = useState(getPasscode());

  const run = async () => {
    setErr(""); setBusy(true);
    try {
      const payload = mode === "link" ? { url: url.trim() }
        : mode === "text" ? { text }
        : { images: await Promise.all(files.map(async (f) => { const r = await resizeImage(f, 1800, 0.85); return { mediaType: r.mediaType, data: r.base64 }; })) };
      const draft = await importRecipe(payload);
      if (mode === "photo" && files[0]) draft.image = (await resizeImage(files[0], 900, 0.75)).dataUrl;
      setPending(draft);
      go("new");
    } catch (e) {
      if (e instanceof Error && e.message === "PASSCODE") setNeedPass(true);
      else setErr(e instanceof Error ? e.message : "Something went wrong");
    } finally { setBusy(false); }
  };

  const ready = mode === "link" ? /^https?:\/\//.test(url.trim()) : mode === "text" ? text.trim().length > 20 : files.length > 0;

  return (
    <div className="form">
      <h1>Add a recipe</h1>
      <div className="seg">
        {(["link", "photo", "text"] as const).map((m) => <button key={m} className={mode === m ? "on" : ""} onClick={() => setMode(m)}>{{ link: "From a link", photo: "Photo or screenshot", text: "Paste text" }[m]}</button>)}
      </div>

      {mode === "link" && <label>Recipe link<input type="url" inputMode="url" placeholder="https://…" value={url} onChange={(e) => setUrl(e.target.value)} /></label>}
      {mode === "photo" && (
        <label>Photos or screenshots (several pages are fine)
          <input type="file" accept="image/*" multiple onChange={(e) => setFiles([...(e.target.files || [])])} />
          {files.length > 0 && <small>{files.length} selected</small>}
        </label>
      )}
      {mode === "text" && <label>Paste the recipe<textarea rows={10} value={text} onChange={(e) => setText(e.target.value)} /></label>}

      {needPass && (
        <div className="panel">
          <label>Passcode<input value={pass} onChange={(e) => setPass(e.target.value)} /></label>
          <button className="btn small" onClick={() => { setPasscode(pass); setNeedPass(false); run(); }}>Save and retry</button>
        </div>
      )}
      {err && <p className="error">{err}</p>}
      <div className="actions">
        <button className="btn" disabled={!ready || busy} onClick={run}>{busy ? "Reading the recipe…" : "Import"}</button>
        <a className="link" href="#/new">Or type it in by hand</a>
      </div>
      <p className="muted">You'll get to review and fix anything before it's saved.</p>
    </div>
  );
}
