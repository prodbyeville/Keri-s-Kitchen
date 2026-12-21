import type { VercelRequest, VercelResponse } from "@vercel/node";
import Anthropic from "@anthropic-ai/sdk";

// Looks at a batch of screenshots and works out which ones belong to the same recipe,
// so a recipe split across a title shot, an ingredients shot and a directions shot
// becomes one recipe instead of three.
export const config = { maxDuration: 60 };

const TOOL: Anthropic.Tool = {
  name: "save_groups",
  description: "Save how the images group into recipes.",
  input_schema: {
    type: "object",
    required: ["groups"],
    properties: {
      groups: {
        type: "array",
        items: {
          type: "object",
          required: ["images", "title"],
          properties: {
            images: { type: "array", items: { type: "integer" }, description: "Image numbers that show this one recipe, in reading order." },
            title: { type: "string", description: "The recipe's name as shown, or a short best guess. Empty if the images show no recipe." },
          },
        },
      },
    },
  },
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const pass = process.env.APP_PASSCODE;
  if (!pass || req.headers["x-passcode"] !== pass) return res.status(401).json({ error: "Wrong passcode" });
  if (!process.env.ANTHROPIC_API_KEY) return res.status(500).json({ error: "ANTHROPIC_API_KEY is not set on the server" });

  const images: { mediaType?: string; data: string }[] = Array.isArray(req.body?.images) ? req.body.images.slice(0, 16) : [];
  if (!images.length) return res.status(400).json({ error: "Send images" });

  const content: Anthropic.ContentBlockParam[] = [];
  images.forEach((im, i) => {
    content.push({ type: "text", text: `Image ${i}:` });
    content.push({ type: "image", source: { type: "base64", media_type: (im.mediaType || "image/jpeg") as "image/jpeg", data: im.data } });
  });
  content.push({
    type: "text",
    text: `These ${images.length} screenshots are numbered 0 to ${images.length - 1} in the order they were picked. ` +
      "People often take several screenshots of one recipe: for example a photo with the title, then the ingredients, then the directions, or one long page scrolled in parts. " +
      "Group the images so each group is exactly one recipe. An image showing only ingredients, only directions, or the rest of a list continues a recipe, usually the one in the image just before it; look at matching ingredients, fonts, layout and numbering. " +
      "Only start a new group when an image clearly shows a different recipe. Every image number must appear in exactly one group. Keep groups in order.",
  });

  try {
    const client = new Anthropic();
    const msg = await client.messages.create({
      model: "claude-sonnet-5-5",
      max_tokens: 2000,
      system: "You sort recipe screenshots into recipes. Always respond by calling the save_groups tool exactly once, with no other text.",
      tools: [TOOL],
      tool_choice: { type: "auto" },
      messages: [{ role: "user", content }],
    });
    const block = msg.content.find((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
    const raw = ((block?.input as { groups?: { images: number[]; title: string }[] })?.groups) || [];
    // Make sure every image is used exactly once, whatever the model returned.
    const seen = new Set<number>();
    const groups = raw
      .map((g) => ({ title: String(g.title || ""), images: (g.images || []).filter((n) => Number.isInteger(n) && n >= 0 && n < images.length && !seen.has(n) && (seen.add(n), true)) }))
      .filter((g) => g.images.length);
    images.forEach((_, i) => { if (!seen.has(i)) groups.push({ title: "", images: [i] }); });
    groups.sort((a, b) => Math.min(...a.images) - Math.min(...b.images));
    return res.status(200).json({ groups });
  } catch (e) {
    return res.status(500).json({ error: e instanceof Error ? e.message : "Couldn't sort the screenshots" });
  }
}
