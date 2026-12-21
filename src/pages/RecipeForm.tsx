import { useState } from "react";
import { actions, useStore } from "../store";
import { COURSES, COURSE_NAMES, ALL_SUGGESTED } from "../taxonomy";
import { takePending } from "../draft";
import { resizeImage } from "../util";
import { go } from "../router";
import type { RecipeDraft } from "../types";
import { byline } from "../byline";

const blank: RecipeDraft = { title: "", description: "", course: "Dinner", category: "", tags: [], servings: "", ingredients: [{ amount: "", item: "" }], steps: [""], notes: "" };

export function RecipeForm({ id }: { id?: string }) {
  const { recipes } = useStore();
  const existing = id ? recipes.find((r) => r.id === id) : undefined;
  const [d, setD] = useState<RecipeDraft>(() => existing || takePending() || blank);
  const [tagText, setTagText] = useState("");
  const set = <K extends keyof RecipeDraft>(k: K, v: RecipeDraft[K]) => setD((x) => ({ ...x, [k]: v }));
  const allTags = [...new Set([...recipes.flatMap((r) => r.tags), ...ALL_SUGGESTED])].sort();
  const addTag = (t: string) => { t = t.trim(); if (t && !d.tags.some((x) => x.toLowerCase() === t.toLowerCase())) set("tags", [...d.tags, t]); setTagText(""); };

  const save = () => {
    const clean: RecipeDraft = {
      ...d,
      title: d.title.trim() || "Untitled recipe",
      ingredients: d.ingredients.filter((i) => i.item.trim() || i.amount.trim()),
      steps: d.steps.map((s) => s.trim()).filter(Boolean),
    };
    if (existing) { actions.updateRecipe(existing.id, clean); go("recipe/" + existing.id); }
    else go("recipe/" + actions.addRecipe(clean));
  };

  const cats = COURSES[d.course] || [];
  return (
    <div className="form">
      <h1>{existing ? "Edit recipe" : "New recipe"}</h1>
      {!existing && d.source && <p className="note">Imported from {d.source}. Check it over, then save.</p>}
      <label>Title<input value={d.title} onChange={(e) => set("title", e.target.value)} /></label>
      <label>From the kitchen of<input placeholder={byline({ title: d.title }).name || "Who this recipe came from"} value={d.by || ""} onChange={(e) => set("by", e.target.value || undefined)} /></label>
      <label>Short description<input value={d.description || ""} onChange={(e) => set("description", e.target.value)} /></label>

      <div className="two">
        <label>Course<select value={d.course} onChange={(e) => setD({ ...d, course: e.target.value, category: "" })}>{COURSE_NAMES.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label>Category<select value={d.category || ""} onChange={(e) => set("category", e.target.value)}><option value="">None</option>{cats.map((c) => <option key={c}>{c}</option>)}</select></label>
      </div>
      <div className="three">
        <label>Serves<input value={d.servings || ""} onChange={(e) => set("servings", e.target.value)} /></label>
        <label>Prep (min)<input type="number" inputMode="numeric" value={d.prepMin ?? ""} onChange={(e) => set("prepMin", e.target.value ? +e.target.value : undefined)} /></label>
        <label>Cook (min)<input type="number" inputMode="numeric" value={d.cookMin ?? ""} onChange={(e) => set("cookMin", e.target.value ? +e.target.value : undefined)} /></label>
      </div>

      <label>Tags
        <div className="chips">{d.tags.map((t) => <button type="button" key={t} className="tag on" onClick={() => set("tags", d.tags.filter((x) => x !== t))}>{t} ✕</button>)}</div>
        <input list="tags" placeholder="Type a tag and press Enter" value={tagText} onChange={(e) => setTagText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addTag(tagText); } }} onBlur={() => addTag(tagText)} />
        <datalist id="tags">{allTags.map((t) => <option key={t} value={t} />)}</datalist>
      </label>

      <h2>Ingredients</h2>
      {d.ingredients.map((i, n) => (
        <div className="ingrow" key={n}>
          <input className="amt" placeholder="1 cup" value={i.amount} onChange={(e) => set("ingredients", d.ingredients.map((x, k) => (k === n ? { ...x, amount: e.target.value } : x)))} />
          <input placeholder="flour" value={i.item} onChange={(e) => set("ingredients", d.ingredients.map((x, k) => (k === n ? { ...x, item: e.target.value } : x)))} />
          <input className="grp" placeholder="Section" value={i.group || ""} onChange={(e) => set("ingredients", d.ingredients.map((x, k) => (k === n ? { ...x, group: e.target.value || undefined } : x)))} />
          <button type="button" className="x" aria-label="Remove" onClick={() => set("ingredients", d.ingredients.filter((_, k) => k !== n))}>✕</button>
        </div>
      ))}
      <button type="button" className="link" onClick={() => set("ingredients", [...d.ingredients, { amount: "", item: "", group: d.ingredients.at(-1)?.group }])}>＋ Add ingredient</button>

      <h2>Steps</h2>
      {d.steps.map((s, n) => (
        <div className="steprow" key={n}>
          <span>{n + 1}</span>
          <textarea rows={2} value={s} onChange={(e) => set("steps", d.steps.map((x, k) => (k === n ? e.target.value : x)))} />
          <button type="button" className="x" aria-label="Remove" onClick={() => set("steps", d.steps.filter((_, k) => k !== n))}>✕</button>
        </div>
      ))}
      <button type="button" className="link" onClick={() => set("steps", [...d.steps, ""])}>＋ Add step</button>

      <label>Notes<textarea rows={3} value={d.notes || ""} onChange={(e) => set("notes", e.target.value)} /></label>
      <label>Cover photo
        <input type="file" accept="image/*" onChange={async (e) => { const f = e.target.files?.[0]; if (f) set("image", (await resizeImage(f, 900, 0.75)).dataUrl); }} />
      </label>
      {d.image && <img className="hero small" src={d.image} alt="" />}

      <div className="actions">
        <button className="btn" onClick={save}>Save recipe</button>
        <button className="link" onClick={() => history.back()}>Cancel</button>
      </div>
    </div>
  );
}
