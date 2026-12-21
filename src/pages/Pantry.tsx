import { useMemo, useState } from "react";
import { actions, PANTRY_ID, useStore } from "../store";
import { pantryKey } from "../ingredients";

const BASICS = ["salt", "pepper", "water", "olive oil", "vegetable oil", "flour", "sugar", "brown sugar", "baking soda", "baking powder", "vanilla", "garlic powder", "onion powder", "cinnamon", "paprika", "oregano", "Italian seasoning", "ketchup", "mustard", "mayonnaise", "soy sauce", "vinegar", "cornstarch"];

export function Pantry() {
  const { lists, recipes } = useStore();
  const [text, setText] = useState("");
  const items = lists.find((l) => l.id === PANTRY_ID)?.items || [];
  const have = new Set(items.map((i) => pantryKey(i.text)));

  // The things Keri's own recipes ask for most often, so the pantry fits her cooking.
  const common = useMemo(() => {
    const c = new Map<string, { n: number; name: string }>();
    for (const r of recipes) for (const i of r.ingredients) {
      const k = pantryKey(i.item);
      if (!k) continue;
      const e = c.get(k) || { n: 0, name: i.item.split(",")[0].replace(/\([^)]*\)/g, "").trim() };
      e.n++; c.set(k, e);
    }
    return [...c.entries()].filter(([k, v]) => v.n >= 4 && !have.has(k)).sort((a, b) => b[1].n - a[1].n).slice(0, 16);
  }, [recipes, items.length]);

  const add = (t: string[]) => actions.addPantry(t);
  const basics = BASICS.filter((b) => !have.has(pantryKey(b)));

  return (
    <>
      <a href="#/lists" className="back">‹ Lists</a>
      <h1>The <em>pantry</em></h1>
      <p className="muted">Things you always have at home. They're left off your grocery lists, and unchecked when you add a recipe's ingredients.</p>
      <form className="addrow" onSubmit={(e) => { e.preventDefault(); add(text.split(",")); setText(""); }}>
        <input placeholder="Add an item, like olive oil" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn small">Add</button>
      </form>

      {items.length > 0 && (
        <>
          <h4>In your pantry ({items.length})</h4>
          <div className="chips">
            {items.map((i) => (
              <span key={i.id} className="tag pantryitem">{i.text}<button aria-label={`Remove ${i.text}`} onClick={() => actions.removePantry(i.id)}>✕</button></span>
            ))}
          </div>
        </>
      )}

      {common.length > 0 && (
        <>
          <h4>Used a lot in your recipes</h4>
          <div className="chips">
            {common.map(([k, v]) => <button key={k} className="chip" onClick={() => add([v.name])}>＋ {v.name} <span>{v.n}</span></button>)}
          </div>
        </>
      )}

      {basics.length > 0 && (
        <>
          <h4>Common basics</h4>
          <div className="chips">
            {basics.map((b) => <button key={b} className="chip" onClick={() => add([b])}>＋ {b}</button>)}
          </div>
          <div className="actions"><button className="btn ghost small" onClick={() => add(basics.slice(0, 12))}>Add the first 12 basics</button></div>
        </>
      )}
    </>
  );
}
