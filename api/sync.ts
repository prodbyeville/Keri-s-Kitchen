import type { VercelRequest, VercelResponse } from "@vercel/node";
import { merge, type Data } from "../src/merge.js";

// Stores the whole recipe book as one JSON file in a private GitHub repo.
// Each request merges the client's copy with GitHub's copy, writes if changed, and returns the result.
export const config = { maxDuration: 30 };

const FILE = "data/kitchen.json";
const empty = (): Data => ({ recipes: [], lists: [], plan: [], deleted: {} });

async function gh(path: string, init: RequestInit = {}) {
  return fetch(`https://api.github.com/repos/${process.env.GITHUB_DATA_REPO}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "kerris-kitchen",
      ...(init.headers || {}),
    },
  });
}
const ref = () => (process.env.GITHUB_DATA_BRANCH ? `?ref=${encodeURIComponent(process.env.GITHUB_DATA_BRANCH)}` : "");

// Make sure the data branch exists (created from the default branch the first time).
async function ensureBranch() {
  const b = process.env.GITHUB_DATA_BRANCH;
  if (!b) return;
  if ((await gh(`/branches/${encodeURIComponent(b)}`)).status !== 404) return;
  const repo = await (await gh("")).json();
  const head = await (await gh(`/git/ref/heads/${repo.default_branch}`)).json();
  const r = await gh("/git/refs", { method: "POST", body: JSON.stringify({ ref: `refs/heads/${b}`, sha: head.object.sha }) });
  if (!r.ok && r.status !== 422) throw new Error(`Couldn't create the ${b} branch (${r.status}). The token needs Contents: Read and write.`);
}

async function read(): Promise<{ data: Data; sha?: string }> {
  let r = await gh(`/contents/${FILE}${ref()}`);
  if (r.status === 404) {
    await ensureBranch();
    r = await gh(`/contents/${FILE}${ref()}`);
    if (r.status === 404) return { data: empty() };
  }
  if (!r.ok) throw new Error(`GitHub read failed (${r.status}). Check GITHUB_TOKEN and GITHUB_DATA_REPO.`);
  const j = await r.json();
  let b64: string = j.content || "";
  if (!b64) { // files over 1 MB come back without content: fetch the blob instead
    const b = await gh(`/git/blobs/${j.sha}`);
    b64 = (await b.json()).content;
  }
  const data = JSON.parse(Buffer.from(b64, "base64").toString("utf8"));
  return { data: { ...empty(), ...data }, sha: j.sha };
}

async function write(data: Data, sha?: string) {
  const r = await gh(`/contents/${FILE}`, {
    method: "PUT",
    body: JSON.stringify({
      message: "Update recipes",
      content: Buffer.from(JSON.stringify(data)).toString("base64"),
      sha,
      branch: process.env.GITHUB_DATA_BRANCH || undefined,
    }),
  });
  return r;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  if (!process.env.GITHUB_TOKEN || !process.env.GITHUB_DATA_REPO) return res.status(501).json({ error: "Sync not configured" });
  const pass = process.env.APP_PASSCODE;
  if (!pass || req.headers["x-passcode"] !== pass) return res.status(401).json({ error: "Wrong passcode" });

  const mine: Data = { ...empty(), ...(req.body || {}) };
  try {
    for (let attempt = 0; attempt < 4; attempt++) {
      const { data: theirs, sha } = await read();
      const merged = merge(theirs, mine);
      if (sha && JSON.stringify(merged) === JSON.stringify(theirs)) return res.status(200).json(merged);
      const w = await write(merged, sha);
      if (w.ok) return res.status(200).json(merged);
      if (w.status !== 409 && w.status !== 422) throw new Error(`GitHub write failed (${w.status})`);
      // someone else saved at the same moment: loop and merge again
    }
    return res.status(409).json({ error: "Too many simultaneous edits, try again" });
  } catch (e) {
    return res.status(500).json({ error: e instanceof Error ? e.message : "Sync failed" });
  }
}
