import { getState, replaceState } from "./store";

const BIG = 60_000; // characters; only look at photos bigger than this

/** Returns a smaller copy, or null if the photo is already small enough (so this never re-compresses). */
function shrink(dataUrl: string, max = 800, quality = 0.72): Promise<string | null> {
  return new Promise((ok, fail) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      if (scale === 1 && dataUrl.length < 250_000) return ok(null);
      const c = document.createElement("canvas");
      c.width = Math.round(img.naturalWidth * scale);
      c.height = Math.round(img.naturalHeight * scale);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      ok(c.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => fail(new Error("bad image"));
    img.src = dataUrl;
  });
}

/** Recipe photos saved before were sometimes several hundred KB each. Make them smaller once;
 *  sync then shares the smaller copies so every phone gets them. */
export async function shrinkPhotos() {
  const big = getState().recipes.filter((r) => r.image?.startsWith("data:") && r.image.length > BIG);
  if (!big.length) return;
  const smaller = new Map<string, string>();
  for (const r of big) {
    try { const s = await shrink(r.image!); if (s && s.length < r.image!.length) smaller.set(r.id, s); } catch { /* leave it */ }
  }
  if (!smaller.size) return;
  const s = getState();
  // Saved as a normal edit (not silent) so the change syncs.
  replaceState({ ...s, recipes: s.recipes.map((r) => (smaller.has(r.id) ? { ...r, image: smaller.get(r.id), updatedAt: Date.now() } : r)) }, false);
}
