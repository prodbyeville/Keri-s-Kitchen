import type { VercelRequest, VercelResponse } from "@vercel/node";
import Anthropic from "@anthropic-ai/sdk";

// "Here's what I have this week" -> recipes from Keri's own book that fit.
export const config = { maxDuration: 60 };

const TOOL: Anthropic.Tool = {
  name: "suggest_recipes",
  description: "Return the best matching recipes from the provided list.",
  input_schema: {
    type: "object",
    required: ["picks"],
    properties: {
      picks: {
        type: "array",
        description: "Up to 8 recipes, best fit first.",
        items: {
          type: "object",
          required: ["id", "reason"],
          properties: {
            id: { type: "string", description: "Exactly an id from the provided list." },
            reason: { type: "string", description: "One short, friendly sentence on why it fits what they have." },
            missing: { type: "array", items: { type: "string" }, description: "Key ingredients they did NOT mention (skip salt, pepper, oil, butter, flour, sugar and other pantry basics)." },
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

  const { have, recipes } = req.body || {};
  if (!have || !Array.isArray(recipes) || !recipes.length) return res.status(400).json({ error: "Send what you have and the recipe list" });

  try {
    const client = new Anthropic();
    const msg = await client.messages.create({
      model: "claude-sonnet-5-5",
      max_tokens: 3000,
      system:
        "You help one home cook plan the week from her own recipe book. Choose ONLY from the recipes provided, using their exact ids. " +
        "Prefer recipes that use the most of what she has, and give a sensible variety (different proteins and styles) unless she asks otherwise. " +
        "Assume pantry basics (salt, pepper, oil, butter, flour, sugar, common spices) are on hand. Respond only by calling suggest_recipes.",
      tools: [TOOL],
      tool_choice: { type: "auto" },
      messages: [{ role: "user", content: `What I have this week:\n${String(have).slice(0, 2000)}\n\nMy recipes (JSON):\n${JSON.stringify(recipes).slice(0, 60000)}` }],
    });
    const block = msg.content.find((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
    if (!block) return res.status(502).json({ error: "No suggestions came back" });
    return res.status(200).json(block.input);
  } catch (e) {
    return res.status(500).json({ error: e instanceof Error ? e.message : "Suggestion failed" });
  }
}
