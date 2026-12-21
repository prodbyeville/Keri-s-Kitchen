import { useState } from "react";
import { useStore, actions, pantryKeys, PANTRY_ID } from "../store";
import { fmtMin } from "../util";
import { go } from "../router";
import { iso, MEALS } from "../dates";
import { scaleAmount, inPantry } from "../ingredients";
import { Icon, Tile, useNumbers } from "../look";
import { byline } from "../byline";

export function RecipeView({ id }: { id?: string }) {
  const { recipes, lists: allLists } = useStore();
  const lists = allLists.filter((l) => l.id !== PANTRY_ID);
  const pk = pantryKeys(allLists);
  const nums = useNumbers(recipes);
  const r = recipes.find((x) => x.id === id);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [mode, setMode] = useState<"" | "list" | "plan">("");
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [target, setTarget] = useState("");
  const [date, setDate] = useState(iso(new Date()));
  const [meal, setMeal] = useState("Dinner");
  const [msg, setMsg] = useState("");
  const [scale, setScale] = useState(1);
  if (!r) return <p className="muted">Recipe not found. <a href="#/">Back to recipes</a></p>;

  const b = byline(r);
  const fromCard = /^handwritten|recipe binder|card/i.test(r.source || "");
  const card: [string, string][] = [
    ["No.", (nums.get(r.id) || "").replace("N°", "")],
    ["Serves", r.servings || ""],
    ["Prep", r.prepMin ? fmtMin(r.prepMin) : ""],
    ["Cook", r.cookMin ? fmtMin(r.cookMin) : ""],
    ["Total", r.prepMin && r.cookMin ? fmtMin(r.prepMin + r.cookMin) : ""],
    ["From", (fromCard ? "Family card" : /^https?:/.test(r.source || "") ? "The web" : "")],
  ].filter(([, v]) => v) as [string, string][];
  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(""), 2200); };
  const groups = [...new Set(r.ingredients.map((i) => i.group || ""))];
  const sc = (a: string) => scaleAmount(a, scale);
  const text = r.title + "\n\n" + r.ingredients.map((i) => "• " + [sc(i.amount), i.item].filter(Boolean).join(" ")).join("\n");
  const fullText = text + (r.steps.length ? "\n\n" + r.steps.map((s, n) => `${n + 1}. ${s}`).join("\n") : "") + (r.notes ? "\n\nNotes: " + r.notes : "");
  const share = () => (navigator as any).share ? (navigator as any).share({ title: r.title, text: fullText }).catch(() => {}) : navigator.clipboard.writeText(fullText).then(() => flash("Recipe copied"));
  const needsReview = r.tags.includes("To Review");
  const openList = () => {
    setMode(mode === "list" ? "" : "list");
    setSel(new Set(r.ingredients.map((x, i) => i).filter((i) => !inPantry(r.ingredients[i].item, pk))));
    setTarget(lists[0]?.id || "new");
  };
  const addTo = (idx: number[]) => {
    if (!idx.length) return;
    let id = target;
    if (id === "new" || !lists.some((l) => l.id === id)) {
      const n = prompt("Name your list", "Groceries");
      if (!n) return;
      id = actions.createList(n);
    }
    actions.addItemsToList(id, r.id, idx.map((i) => r.ingredients[i]), scale);
    const name = (lists.find((l) => l.id === id)?.name) || "your new list";
    setMode(""); flash(`Added ${idx.length} item${idx.length === 1 ? "" : "s"} to ${name}`);
  };

  return (
    <article className="recipe">
      <a href="#/" className="back">‹ Recipes</a>
      <p className="kicker">{[r.course, r.category].filter(Boolean).join(" · ")}</p>
      <h1>{b.title}</h1>
      {b.label && <p className="byline">{b.label}</p>}
      {r.description && <p className="lede">{r.description}</p>}
      <Tile r={r} big />
      <dl className="recipecard">
        {card.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
      </dl>
      {r.tags.length > 0 && <div className="chips">{r.tags.map((t) => <a key={t} className="tag" href="#/" onClick={() => sessionStorage.setItem("kk.tag", t)}>{t}</a>)}</div>}

      {needsReview && (
        <div className="note review">
          Imported from a photo of the original card. Check it over and fix anything that looks off.
          <button className="btn small" onClick={() => actions.updateRecipe(r.id, { tags: r.tags.filter((t) => t !== "To Review") })}>✓ Looks right</button>
        </div>
      )}
      {!r.steps.length && <p className="note">This recipe has no steps yet. Tap Edit to add them.</p>}
      <a className="btn cookbtn" href={`#/cook/${r.id}${scale !== 1 ? "/" + scale : ""}`}>Start cooking</a>
      <div className="actionrow">
        <button className={r.favorite ? "on" : ""} onClick={() => actions.updateRecipe(r.id, { favorite: !r.favorite })}><Icon name="heart" /><span>{r.favorite ? "Saved" : "Favorite"}</span></button>
        <button className={mode === "list" ? "on" : ""} onClick={openList}><Icon name="list" /><span>Add to list</span></button>
        <button className={mode === "plan" ? "on" : ""} onClick={() => setMode(mode === "plan" ? "" : "plan")}><Icon name="calendar" /><span>Plan</span></button>
        <button onClick={share}><Icon name="share" /><span>Share</span></button>
        <a href={`#/edit/${r.id}`}><Icon name="edit" /><span>Edit</span></a>
      </div>
      {msg && <p className="toast">{msg}</p>}

      {mode === "list" && (
        <div className="panel">
          <label>Add to
            <select value={target} onChange={(e) => setTarget(e.target.value)}>
              {lists.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              <option value="new">＋ New list…</option>
            </select>
          </label>
          <p className="muted small">Uncheck anything you already have at home.{pk.size > 0 && " Pantry items are left out. You can still tick them."} <a href="#/pantry">Edit pantry</a></p>
          <ul className="ingpick">
            {r.ingredients.map((i, n) => (
              <li key={n}><label>
                <input type="checkbox" checked={sel.has(n)} onChange={() => setSel((s) => { const x = new Set(s); x.has(n) ? x.delete(n) : x.add(n); return x; })} />
                <span><b>{sc(i.amount)}</b> {i.item}{inPantry(i.item, pk) && <em className="inpantry"> in your pantry</em>}</span>
              </label></li>
            ))}
          </ul>
          <div className="actions">
            <button className="btn small" onClick={() => addTo(r.ingredients.map((_, i) => i).filter((i) => !inPantry(r.ingredients[i].item, pk)))}>Add all ({r.ingredients.filter((i) => !inPantry(i.item, pk)).length})</button>
            <button className="btn small ghost" disabled={!sel.size} onClick={() => addTo([...sel].sort((x, y) => x - y))}>Add selected ({sel.size})</button>
            <button className="link" onClick={() => setMode("")}>Cancel</button>
          </div>
        </div>
      )}

      {mode === "plan" && (
        <div className="panel">
          <div className="addrow">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            <select value={meal} onChange={(e) => setMeal(e.target.value)}>{MEALS.map((m) => <option key={m}>{m}</option>)}</select>
            <button className="btn small" disabled={!date} onClick={() => { actions.addToPlan(r.id, date, meal); setMode(""); flash("Added to your meal plan"); }}>Add</button>
          </div>
          <a className="small" href="#/plan">Open meal plan</a>
        </div>
      )}

      <div className="cols">
        <section>
          <h2>Ingredients <button className="link copy" onClick={() => navigator.clipboard.writeText(text).then(() => flash("Ingredients copied"))}><Icon name="copy" size={16} /> Copy</button></h2>
          <div className="scale" role="group" aria-label="Recipe size">
            {[0.5, 1, 2, 3].map((x) => <button key={x} className={scale === x ? "pill on" : "pill"} onClick={() => setScale(x)}>{x === 0.5 ? "½×" : x + "×"}</button>)}
          </div>
          {groups.map((g) => (
            <div key={g}>
              {g && <h4>{g}</h4>}
              <ul className="ings">
                {r.ingredients.map((i, n) => ({ i, k: String(n) })).filter(({ i }) => (i.group || "") === g).map(({ i, k }) => (
                  <li key={k} className={checked.has(k) ? "done" : ""} onClick={() => setChecked((s) => { const x = new Set(s); x.has(k) ? x.delete(k) : x.add(k); return x; })}>
                    <b>{sc(i.amount)}</b><span>{i.item}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
        <section>
          <h2>Directions</h2>
          <ol className="steps">{r.steps.map((s, n) => <li key={n}>{s}</li>)}</ol>
          {r.notes && <><h2>Notes</h2><p className="notes">{r.notes}</p></>}
          {r.source && <p className="muted">Source: {/^https?:/.test(r.source) ? <a href={r.source} target="_blank" rel="noreferrer">{new URL(r.source).hostname}</a> : r.source}</p>}
        </section>
      </div>
      <button className="link danger" onClick={() => { if (confirm("Delete this recipe?")) { actions.deleteRecipe(r.id); go(""); } }}>Delete recipe</button>
    </article>
  );
}
