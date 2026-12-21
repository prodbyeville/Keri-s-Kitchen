import type { RecipeDraft } from "./types";

type Payload = { url?: string } | { text?: string } | { images: { mediaType: string; data: string }[] };

export const getPasscode = () => localStorage.getItem("kk.pass") || "";
export const setPasscode = (p: string) => localStorage.setItem("kk.pass", p);

export async function importRecipe(payload: Payload): Promise<RecipeDraft> {
  let res: Response;
  try {
    res = await fetch("/api/import", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-passcode": getPasscode() },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error("Can't reach the import service. Check your connection.");
  }
  const body = await res.json().catch(() => ({}));
  if (res.status === 401) throw new Error("PASSCODE");
  if (res.status === 404) throw new Error("Import needs the deployed app (or `npx vercel dev` locally).");
  if (!res.ok) throw new Error(body.error || "Import failed");
  const r = body.recipe;
  return {
    title: r.title || "Untitled recipe",
    description: r.description || "",
    course: r.course || "Other",
    category: r.category || "",
    tags: Array.isArray(r.tags) ? r.tags : [],
    servings: r.servings || "",
    prepMin: r.prepMin || undefined,
    cookMin: r.cookMin || undefined,
    ingredients: (r.ingredients || []).map((i: any) => ({ amount: i.amount || "", item: i.item || "", group: i.group || undefined })),
    steps: r.steps || [],
    notes: r.notes || "",
    source: r.source || undefined,
  };
}

export type ShotGroup = { images: number[]; title: string };

/** Asks the server which screenshots (up to 16 at a time) show the same recipe. */
export async function groupScreenshots(images: { mediaType: string; data: string }[]): Promise<ShotGroup[]> {
  let res: Response;
  try {
    res = await fetch("/api/group", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-passcode": getPasscode() },
      body: JSON.stringify({ images }),
    });
  } catch {
    throw new Error("Can't reach the import service. Check your connection.");
  }
  const body = await res.json().catch(() => ({}));
  if (res.status === 401) throw new Error("PASSCODE");
  if (!res.ok) throw new Error(body.error || "Couldn't sort the screenshots");
  return body.groups || [];
}
