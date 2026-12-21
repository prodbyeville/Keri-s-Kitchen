import { useState } from "react";
import { importRecipe, getPasscode, setPasscode } from "../importApi";
import { actions } from "../store";
import { resizeImage } from "../util";
import { setPending } from "../draft";
import { go } from "../router";

export function Import() {
  const [mode, setMode] = useState<"link" | "photo" | "bulk" | "text">("link");
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [needPass, setNeedPass] = useState(false);
  const [pass, setPass] = useState(getPasscode());

  const [prog, setProg] = useState<{ name: string; state: "wait" | "work" | "ok" | "fail"; msg?: string; id?: string }[]>([]);

  const runBulk = async () => {
    setErr(""); setBusy(true);
    const rows: typeof prog = files.map((f) => ({ name: f.name, state: "wait" }));
    setProg([...rows]);
    const upd = (i: number, r: (typeof prog)[number]) => { rows[i] = r; setProg([...rows]); };
    let next = 0;
    const worker = async () => {
      while (next < files.length) {
        const i = next++;
        upd(i, { name: files[i].name, state: "work" });
        try {
          const r = await resizeImage(files[i], 1500, 0.8);
          const d = await importRecipe({ images: [{ mediaType: r.mediaType, data: r.base64 }] });
          const id = actions.addRecipe({ ...d, tags: [...new Set([...d.tags, "To Review"])] });
          upd(i, { name: files[i].name, state: "ok", msg: d.title, id });
        } catch (e) {
          const m = e instanceof Error ? e.message : "Failed";
          upd(i, { name: files[i].name, state: "fail", msg: m === "PASSCODE" ? "Passcode needed" : m });
          if (m === "PASSCODE") { next = files.length; setNeedPass(true); }
        }
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    setFiles([]); // so the same photos can't be imported twice by accident
    setBusy(false);
  };

  const run = async () => {
    setErr(""); setBusy(true);
    try {
      const payload = mode === "link" ? { url: url.trim() }
        : mode === "text" ? { text }
        : { images: await Promise.all(files.map(async (f) => { const r = await resizeImage(f, files.length > 2 ? 1300 : 1800, 0.8); return { mediaType: r.mediaType, data: r.base64 }; })) };
      const draft = await importRecipe(payload);
      setPending(draft);
      go("new");
    } catch (e) {
      if (e instanceof Error && e.message === "PASSCODE") setNeedPass(true);
      else setErr(e instanceof Error ? e.message : "Something went wrong");
    } finally { setBusy(false); }
  };

  const bulkDone = mode === "bulk" && !busy && prog.length > 0 && prog.every((p) => p.state === "ok" || p.state === "fail");
  const added = prog.filter((p) => p.state === "ok" && p.id);
  const ready = mode === "link" ? /^https?:\/\//.test(url.trim()) : mode === "text" ? text.trim().length > 20 : files.length > 0;

  return (
    <div className="form">
      <h1>Add a <em>recipe</em></h1>
      <div className="seg">
        {(["link", "photo", "bulk", "text"] as const).map((m) => <button key={m} className={mode === m ? "on" : ""} onClick={() => setMode(m)}>{{ link: "Link", photo: "Photo", bulk: "Many", text: "Text" }[m]}</button>)}
      </div>

      {mode === "link" && <label>Recipe link<input type="url" inputMode="url" placeholder="https://…" value={url} onChange={(e) => setUrl(e.target.value)} /></label>}
      {mode === "photo" && (
        <label>Photos or screenshots (several pages are fine)
          <input type="file" accept="image/*" multiple onChange={(e) => setFiles([...(e.target.files || [])])} />
          {files.length > 0 && <small>{files.length} selected</small>}
        </label>
      )}
      {mode === "bulk" && (
        <>
          <label>Pick lots of screenshots. Each image becomes its own recipe.
            <input type="file" accept="image/*" multiple onChange={(e) => { setFiles([...(e.target.files || [])]); setProg([]); }} />
            {bulkDone && <small>Pick more photos to import another batch.</small>}
            {files.length > 0 && <small>{files.length} selected</small>}
          </label>
          <p className="muted">They're saved right away and tagged "To Review" so you can check each one later. If a recipe is split across several screenshots, use the Photo tab for that one instead.</p>
          {prog.length > 0 && (
            <>
              <div className="bar2"><i style={{ width: `${(prog.filter((p) => p.state === "ok" || p.state === "fail").length / prog.length) * 100}%` }} /></div>
              <p className="muted">{prog.filter((p) => p.state === "ok").length} added · {prog.filter((p) => p.state === "fail").length} failed · {prog.length} total</p>
              {bulkDone && added.length > 0 && (
                <div className="done-list">
                  <h4>Added to your recipes</h4>
                  <ul>{added.map((p) => <li key={p.id}><a href={`#/recipe/${p.id}`}>{p.msg}</a><span>To review</span></li>)}</ul>
                </div>
              )}
              <ul className="prog">{prog.filter((p) => p.state === "fail" || p.state === "work").map((p, i) => <li key={i}><span>{p.name}</span><span>{p.state === "work" ? "reading…" : p.msg}</span></li>)}</ul>
            </>
          )}
        </>
      )}
      {mode === "text" && <label>Paste the recipe<textarea rows={10} value={text} onChange={(e) => setText(e.target.value)} /></label>}

      {needPass && (
        <div className="panel">
          <label>Passcode<input value={pass} onChange={(e) => setPass(e.target.value)} /></label>
          <button className="btn small" onClick={() => { setPasscode(pass); setNeedPass(false); }}>Save passcode, then try again</button>
        </div>
      )}
      {err && <p className="error">{err}</p>}
      {bulkDone ? (
        <div className="actions">
          <a className="btn" href="#/">See them in your recipes</a>
        </div>
      ) : (
      <div className="actions">
        <button className="btn" disabled={!ready || busy} onClick={mode === "bulk" ? runBulk : run}>{busy ? "Reading…" : mode === "bulk" ? `Import ${files.length || ""} recipes` : "Import"}</button>
        <a className="link" href="#/new">Or type it in by hand</a>
      </div>
      )}
      {mode !== "bulk" && <p className="muted">You'll get to review and fix anything before it's saved.</p>}
    </div>
  );
}
