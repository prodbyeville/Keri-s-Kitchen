import { useState } from "react";
import { useStore, actions } from "../store";
import { fmtMin } from "../util";
import { go } from "../router";

export function RecipeView({ id }: { id?: string }) {
  const { recipes, lists } = useStore();
  const r = recipes.find((x) => x.id === id);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [pick, setPick] = useState(false);
  const [msg, setMsg] = useState("");
  if (!r) return <p className="muted">Recipe not found. <a href="#/">Back to recipes</a></p>;

  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(""), 2200); };
  const groups = [...new Set(r.ingredients.map((i) => i.group || ""))];
  const text = r.title + "\n\n" + r.ingredients.map((i) => "• " + [i.amount, i.item].filter(Boolean).join(" ")).join("\n");
  const wake = () => (navigator as any).wakeLock?.request?.("screen").then(() => flash("Screen will stay on")).catch(() => {});

  return (
    <article className="recipe">
      <a href="#/" className="back">← All recipes</a>
      {r.image && <img className="hero" src={r.image} alt="" />}
      <h1>{r.title}</h1>
      {r.description && <p className="lede">{r.description}</p>}
      <p className="meta">
        {[r.category || r.course, r.servings && `Serves ${r.servings}`, r.prepMin && `Prep ${fmtMin(r.prepMin)}`, r.cookMin && `Cook ${fmtMin(r.cookMin)}`].filter(Boolean).join(" · ")}
      </p>
      <div className="chips">{r.tags.map((t) => <a key={t} className="tag" href="#/" onClick={() => sessionStorage.setItem("kk.tag", t)}>{t}</a>)}</div>

      <div className="bar">
        <button className={r.favorite ? "pill on" : "pill"} onClick={() => actions.updateRecipe(r.id, { favorite: !r.favorite })}>♥ {r.favorite ? "Favorited" : "Favorite"}</button>
        <button className="pill" onClick={() => setPick(!pick)}>＋ Add to list</button>
        <button className="pill" onClick={() => navigator.clipboard.writeText(text).then(() => flash("Ingredients copied"))}>Copy ingredients</button>
        <button className="pill" onClick={wake}>Keep screen on</button>
        <a className="pill" href={`#/edit/${r.id}`}>Edit</a>
      </div>
      {msg && <p className="toast">{msg}</p>}

      {pick && (
        <div className="panel">
          {lists.map((l) => <button key={l.id} className="row" onClick={() => { actions.addRecipeToList(l.id, r.id); setPick(false); flash(`Added to ${l.name}`); }}>{l.name}</button>)}
          <button className="row strong" onClick={() => { const n = prompt("Name your list", "Groceries"); if (n) { const lid = actions.createList(n, [r.id]); go("lists/" + lid); } }}>＋ New list</button>
        </div>
      )}

      <div className="cols">
        <section>
          <h2>Ingredients</h2>
          {groups.map((g) => (
            <div key={g}>
              {g && <h4>{g}</h4>}
              <ul className="ings">
                {r.ingredients.map((i, n) => ({ i, k: String(n) })).filter(({ i }) => (i.group || "") === g).map(({ i, k }) => (
                  <li key={k} className={checked.has(k) ? "done" : ""} onClick={() => setChecked((s) => { const x = new Set(s); x.has(k) ? x.delete(k) : x.add(k); return x; })}>
                    <b>{i.amount}</b> {i.item}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
        <section>
          <h2>Steps</h2>
          <ol className="steps">{r.steps.map((s, n) => <li key={n}>{s}</li>)}</ol>
          {r.notes && <><h2>Notes</h2><p className="notes">{r.notes}</p></>}
          {r.source && <p className="muted">Source: {/^https?:/.test(r.source) ? <a href={r.source} target="_blank" rel="noreferrer">{new URL(r.source).hostname}</a> : r.source}</p>}
        </section>
      </div>
      <button className="link danger" onClick={() => { if (confirm("Delete this recipe?")) { actions.deleteRecipe(r.id); go(""); } }}>Delete recipe</button>
    </article>
  );
}
