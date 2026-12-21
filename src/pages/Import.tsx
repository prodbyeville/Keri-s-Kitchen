import { useState } from "react";
import { importRecipe, groupScreenshots, getPasscode, setPasscode } from "../importApi";
import { actions } from "../store";
import { resizeImage } from "../util";
import { setPending } from "../draft";
import { go } from "../router";

type Group = { images: number[]; title: string };
type Prog = { title: string; state: "wait" | "work" | "ok" | "fail"; msg?: string; id?: string };

/** Sorts screenshots into recipes, 12 at a time. The last recipe of each batch is
 *  carried into the next one, in case it continues there. */
async function findRecipes(shots: { mediaType: string; data: string }[], onStep: (done: number) => void): Promise<Group[]> {
  const out: Group[] = [];
  let start = 0, carry: number[] = [];
  while (start < shots.length || carry.length) {
    const idx = [...carry, ...Array.from({ length: Math.max(0, Math.min(12, shots.length - start)) }, (_, k) => start + k)];
    start += idx.length - carry.length;
    const groups = (await groupScreenshots(idx.map((i) => shots[i]))).map((g) => ({ title: g.title, images: g.images.map((n) => idx[n]) }));
    onStep(Math.min(start, shots.length));
    const more = start < shots.length;
    const last = groups[groups.length - 1];
    if (more && last && last.images.length < idx.length && last.images.includes(idx[idx.length - 1])) {
      out.push(...groups.slice(0, -1));
      carry = last.images;
    } else {
      out.push(...groups);
      carry = [];
    }
  }
  return out;
}

export function Import() {
  const [mode, setMode] = useState<"link" | "photo" | "bulk" | "text">("link");
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [needPass, setNeedPass] = useState(false);
  const [pass, setPass] = useState(getPasscode());
  const [thumbs, setThumbs] = useState<string[]>([]);
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [prog, setProg] = useState<Prog[]>([]);

  const pickBulk = (fs: File[]) => { setFiles(fs); setGroups(null); setProg([]); setThumbs([]); setErr(""); };

  const sortShots = async () => {
    setErr(""); setBusy("Looking at your screenshots…");
    try {
      const small = await Promise.all(files.map((f) => resizeImage(f, 1000, 0.55)));
      setThumbs(small.map((s) => s.dataUrl));
      const shots = small.map((s) => ({ mediaType: s.mediaType, data: s.base64 }));
      const g = await findRecipes(shots, (n) => setBusy(`Looking at your screenshots… ${n} of ${files.length}`));
      setGroups(g);
    } catch (e) {
      const m = e instanceof Error ? e.message : "Something went wrong";
      if (m === "PASSCODE") setNeedPass(true); else setErr(m);
    } finally { setBusy(""); }
  };

  // Fixing the grouping by hand.
  const split = (gi: number) => setGroups((gs) => gs && [...gs.slice(0, gi), ...gs[gi].images.map((n) => ({ images: [n], title: n === gs[gi].images[0] ? gs[gi].title : "" })), ...gs.slice(gi + 1)]);
  const joinUp = (gi: number) => setGroups((gs) => gs && [...gs.slice(0, gi - 1), { title: gs[gi - 1].title || gs[gi].title, images: [...gs[gi - 1].images, ...gs[gi].images] }, ...gs.slice(gi + 1)]);

  const importGroups = async () => {
    if (!groups) return;
    setErr(""); setBusy("Reading recipes…");
    const rows: Prog[] = groups.map((g) => ({ title: g.title || "Recipe", state: "wait" }));
    setProg([...rows]);
    const upd = (i: number, r: Prog) => { rows[i] = r; setProg([...rows]); };
    let next = 0;
    const worker = async () => {
      while (next < groups.length) {
        const i = next++;
        const g = groups[i];
        upd(i, { ...rows[i], state: "work" });
        try {
          const imgs = await Promise.all(g.images.slice(0, 8).map(async (n) => { const r = await resizeImage(files[n], g.images.length > 2 ? 1300 : 1600, 0.8); return { mediaType: r.mediaType, data: r.base64 }; }));
          const d = await importRecipe({ images: imgs });
          const id = actions.addRecipe({ ...d, tags: [...new Set([...d.tags, "To Review"])] });
          upd(i, { title: d.title, state: "ok", id });
        } catch (e) {
          const m = e instanceof Error ? e.message : "Failed";
          upd(i, { ...rows[i], state: "fail", msg: m === "PASSCODE" ? "Passcode needed" : m });
          if (m === "PASSCODE") { next = groups.length; setNeedPass(true); }
        }
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    setFiles([]); // so the same screenshots can't be imported twice by accident
    setBusy("");
  };

  const run = async () => {
    setErr(""); setBusy("Reading…");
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
    } finally { setBusy(""); }
  };

  const importing = prog.length > 0;
  const bulkDone = mode === "bulk" && !busy && importing && prog.every((p) => p.state === "ok" || p.state === "fail");
  const added = prog.filter((p) => p.state === "ok" && p.id);
  const ready = mode === "link" ? /^https?:\/\//.test(url.trim()) : mode === "text" ? text.trim().length > 20 : files.length > 0;
  const shotsIn = (n: number) => `${n} screenshot${n === 1 ? "" : "s"}`;

  return (
    <div className="form">
      <h1>Add a <em>recipe</em></h1>
      <div className="seg">
        {(["link", "photo", "bulk", "text"] as const).map((m) => <button key={m} className={mode === m ? "on" : ""} onClick={() => setMode(m)}>{{ link: "Link", photo: "Photo", bulk: "Many", text: "Text" }[m]}</button>)}
      </div>

      {mode === "link" && <label>Recipe link<input type="url" inputMode="url" placeholder="https://…" value={url} onChange={(e) => setUrl(e.target.value)} /></label>}
      {mode === "photo" && (
        <label>Photos or screenshots of one recipe (several pages are fine)
          <input type="file" accept="image/*" multiple onChange={(e) => setFiles([...(e.target.files || [])])} />
          {files.length > 0 && <small>{files.length} selected</small>}
        </label>
      )}
      {mode === "bulk" && (
        <>
          <label>Pick all your screenshots, for as many recipes as you like.
            <input type="file" accept="image/*" multiple onChange={(e) => pickBulk([...(e.target.files || [])])} />
            {files.length > 0 && !groups && <small>{files.length} selected</small>}
            {bulkDone && <small>Pick more screenshots to import another batch.</small>}
          </label>
          {!groups && <p className="muted">Screenshots of the same recipe, like the title, the ingredients and the directions, are put together into one recipe. You can check the groups before anything is saved.</p>}

          {groups && !importing && (
            <div className="groups">
              <h4>{groups.length} recipe{groups.length === 1 ? "" : "s"} in {shotsIn(files.length)}</h4>
              <p className="muted small">Check each one. Join screenshots that belong to the recipe above, or split ones that don't belong together.</p>
              <ol>
                {groups.map((g, gi) => (
                  <li key={g.images.join("-")}>
                    <div className="ghead">
                      <span className="gno">{String(gi + 1).padStart(2, "0")}</span>
                      <b>{g.title || "Untitled recipe"}</b>
                      <small>{shotsIn(g.images.length)}</small>
                    </div>
                    <div className="gthumbs">{g.images.map((n) => <img key={n} src={thumbs[n]} alt="" />)}</div>
                    <div className="gacts">
                      {gi > 0 && <button className="link" onClick={() => joinUp(gi)}>Join with recipe above</button>}
                      {g.images.length > 1 && <button className="link" onClick={() => split(gi)}>Split up</button>}
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {importing && (
            <>
              <div className="bar2"><i style={{ width: `${(prog.filter((p) => p.state === "ok" || p.state === "fail").length / prog.length) * 100}%` }} /></div>
              <p className="muted">{added.length} added · {prog.filter((p) => p.state === "fail").length} failed · {prog.length} total</p>
              {bulkDone && added.length > 0 && (
                <div className="done-list">
                  <h4>Added to your recipes</h4>
                  <ul>{added.map((p) => <li key={p.id}><a href={`#/recipe/${p.id}`}>{p.title}</a><span>To review</span></li>)}</ul>
                </div>
              )}
              <ul className="prog">{prog.filter((p) => p.state === "fail" || p.state === "work").map((p, i) => <li key={i}><span>{p.title}</span><span>{p.state === "work" ? "reading…" : p.msg}</span></li>)}</ul>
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
      {busy && mode === "bulk" && <p className="muted">{busy}</p>}

      {mode !== "bulk" ? (
        <>
          <div className="actions">
            <button className="btn" disabled={!ready || !!busy} onClick={run}>{busy ? "Reading…" : "Import"}</button>
            <a className="link" href="#/new">Or type it in by hand</a>
          </div>
          <p className="muted">You'll get to review and fix anything before it's saved.</p>
        </>
      ) : bulkDone ? (
        <div className="actions"><a className="btn" href="#/">See them in your recipes</a></div>
      ) : groups && !importing ? (
        <div className="actions">
          <button className="btn" disabled={!!busy} onClick={importGroups}>Import {groups.length} recipe{groups.length === 1 ? "" : "s"}</button>
          <button className="link" onClick={() => pickBulk(files)}>Start over</button>
        </div>
      ) : !importing ? (
        <div className="actions">
          <button className="btn" disabled={!ready || !!busy} onClick={sortShots}>{busy ? "Looking…" : "Find recipes"}</button>
          <a className="link" href="#/new">Or type it in by hand</a>
        </div>
      ) : null}
    </div>
  );
}
