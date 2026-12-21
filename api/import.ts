import type { VercelRequest, VercelResponse } from "@vercel/node";
import Anthropic from "@anthropic-ai/sdk";

// Turns a link, pasted text, or photos/screenshots into a structured recipe draft.
export const config = { maxDuration: 60 };

const COURSES: Record<string, string[]> = {
  Breakfast: ["Eggs", "Pancakes & Waffles", "Baked Goods", "Oats & Grains", "Smoothies", "Brunch"],
  Lunch: ["Sandwiches", "Salads", "Soups", "Wraps & Bowls"],
  Dinner: ["Chicken", "Beef", "Pork", "Seafood", "Pasta", "Vegetarian", "Casseroles", "Soups & Stews", "Slow Cooker", "Pizza"],
  Appetizer: ["Dips", "Finger Foods", "Boards"],
  Side: ["Vegetables", "Potatoes", "Rice & Grains", "Breads & Rolls", "Salads"],
  Snack: ["Sweet", "Savory", "Kid Friendly"],
  Dessert: ["Cakes", "Cupcakes", "Cookies", "Brownies & Bars", "Pies & Tarts", "Frozen", "Candy", "Puddings", "Muffins & Quick Breads"],
  Drink: ["Cocktails", "Coffee & Tea", "Smoothies", "Punch"],
  Other: [],
};

const TOOL: Anthropic.Tool = {
  name: "save_recipe",
  description: "Save the extracted recipe.",
  input_schema: {
    type: "object",
    required: ["title", "course", "tags", "ingredients", "steps"],
    properties: {
      title: { type: "string" },
      description: { type: "string", description: "One or two sentences, optional." },
      course: { type: "string", enum: Object.keys(COURSES) },
      category: { type: "string", description: "Best match from the allowed categories for the chosen course, or empty." },
      tags: { type: "array", items: { type: "string" }, description: "8-15 specific Title Case tags: cuisine, diet (only if clearly true), cooking method, occasion/season, flavor, main ingredients, speed (e.g. 'Quick'), and so on." },
      servings: { type: "string" },
      prepMin: { type: "number" },
      cookMin: { type: "number" },
      ingredients: {
        type: "array",
        items: {
          type: "object", required: ["item"],
          properties: { amount: { type: "string", description: "Quantity and unit, e.g. '1 1/2 cups'" }, item: { type: "string" }, group: { type: "string", description: "Sub-section such as 'Frosting', if any." } },
        },
      },
      steps: { type: "array", items: { type: "string" }, description: "One instruction per entry, no numbering." },
      notes: { type: "string" },
    },
  },
};

function pageToText(html: string): string {
  // Prefer schema.org Recipe JSON-LD: small and accurate.
  const ld = [...html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  const hit = ld.find((s) => /"Recipe"/.test(s));
  if (hit) return "Structured data from the page:\n" + hit.slice(0, 30000);
  return html
    .replace(/<(script|style|noscript|svg|nav|footer|header)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim().slice(0, 30000);
}

function isSafeUrl(u: string): boolean {
  try {
    const x = new URL(u);
    if (!/^https?:$/.test(x.protocol)) return false;
    return !/^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.|\[)/i.test(x.hostname);
  } catch { return false; }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const pass = process.env.APP_PASSCODE;
  if (!pass || req.headers["x-passcode"] !== pass) return res.status(401).json({ error: "Wrong passcode" });
  if (!process.env.ANTHROPIC_API_KEY) return res.status(500).json({ error: "ANTHROPIC_API_KEY is not set on the server" });

  const { url, text, images } = req.body || {};
  const content: Anthropic.ContentBlockParam[] = [];
  let source: string | undefined;

  try {
    if (Array.isArray(images) && images.length) {
      for (const im of images.slice(0, 8)) {
        content.push({ type: "image", source: { type: "base64", media_type: im.mediaType || "image/jpeg", data: im.data } });
      }
      content.push({ type: "text", text: "These images show one recipe (photo, screenshot, or handwritten card). Read all of it carefully." });
    } else if (url) {
      if (!isSafeUrl(url)) return res.status(400).json({ error: "That link doesn't look valid" });
      const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (compatible; KerisKitchen/1.0)" }, redirect: "follow" });
      if (!r.ok) return res.status(422).json({ error: `Couldn't open that page (${r.status}). Try pasting the recipe text instead.` });
      source = url;
      content.push({ type: "text", text: `Recipe page from ${url}:\n\n${pageToText(await r.text())}` });
    } else if (text) {
      content.push({ type: "text", text: String(text).slice(0, 30000) });
    } else {
      return res.status(400).json({ error: "Send a url, text, or images" });
    }

    const client = new Anthropic();
    const msg = await client.messages.create({
      model: "claude-sonnet-5-5",
      max_tokens: 8000,
      system:
        "You extract recipes into a structured format for a family cookbook. Be faithful to the source: never invent ingredients, quantities, or steps. " +
        "Keep amounts as written. Tag generously and consistently so the recipe is easy to filter later. " +
        "Always respond by calling the save_recipe tool exactly once, with no other text. If no recipe is visible, call it with an empty title. Allowed categories per course: " + JSON.stringify(COURSES),
      tools: [TOOL],
      tool_choice: { type: "auto" },
      messages: [{ role: "user", content }],
    });
    const block = msg.content.find((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
    if (!block) return res.status(502).json({ error: "No recipe found" });
    return res.status(200).json({ recipe: { ...(block.input as object), source } });
  } catch (e) {
    return res.status(500).json({ error: e instanceof Error ? e.message : "Import failed" });
  }
}
