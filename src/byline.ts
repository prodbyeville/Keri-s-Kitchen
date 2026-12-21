/**
 * Family bylines. Recipe cards often carry who they came from, as in
 * "Chicken Parmesan (Mary Neidig)" or "Gram's Mac n Cheese". This pulls that
 * name out so the title reads cleanly and the name gets its own line.
 */

// Possessives that are brands, not people.
const BRANDS = /^(campbell|kraft|heinz|betty|pillsbury|duncan|herlocher|wegmans|hershey|nestl|mccormick|kellogg|hellmann|lipton|ortega|reese|ghirardelli|bisquick|jiffy|velveeta|stouffer|hormel|smucker|land o|aldi|costco|chili|applebee|wendy|arby|denny|carrabba|olive garden|trader joe)/i;
// Words that mean a bracket is a cooking note, not a name.
const NOT_A_NAME = /\b(slow|cooker|crock|pot|instant|oven|grill|air|fryer|vegan|vegetarian|easy|quick|best|copycat|homemade|baked|fried|style|version|gluten|free|keto|low|carb|sugar|double|batch|large|small|mini|makes|serves|optional|healthy|leftover|stovetop|microwave|sheet|pan|one)\b/i;
const NAME_WORD = /^(Mr|Mrs|Ms|Dr|Aunt|Uncle|Grandma|Grandpa|Gram|Nana|Mom|Dad)\.?$|^[A-Z][a-z'’-]+$/;

export interface Byline { title: string; name: string; label: string }

export function byline(r: { title: string; by?: string }): Byline {
  const title = r.title.trim();
  const by = r.by?.trim();
  if (by) {
    const stripped = title.replace(new RegExp(`\\s*\\(${by.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\)\\s*$`, "i"), "");
    return { title: stripped || title, name: by, label: `From the kitchen of ${by}` };
  }
  const paren = title.match(/^(.*\S)\s*\(([^()]+)\)\s*$/);
  if (paren) {
    const inner = paren[2].trim();
    const words = inner.split(/\s+/);
    if (words.length <= 3 && words.every((w) => NAME_WORD.test(w)) && !NOT_A_NAME.test(inner) && !/\d/.test(inner)) {
      return { title: paren[1], name: inner, label: `From the kitchen of ${inner}` };
    }
  }
  const poss = title.match(/^([A-Z][a-z]+)['’]s\s+\S/);
  if (poss && !BRANDS.test(poss[1])) {
    return { title, name: poss[1], label: `From ${poss[1]}'s kitchen` };
  }
  return { title, name: "", label: "" };
}

/** Just the clean title, for lists and cards. */
export const cleanTitle = (r: { title: string; by?: string }) => byline(r).title;
