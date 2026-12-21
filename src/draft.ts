import type { RecipeDraft } from "./types";
// Hands an imported draft from the Import page to the editor for review.
let pending: RecipeDraft | null = null;
export const setPending = (d: RecipeDraft | null) => { pending = d; };
export const takePending = () => { const d = pending; pending = null; return d; };
