# Putting Keri's Kitchen online (about 20 minutes, one time)

You need three free accounts: GitHub (you have it), Vercel, and Anthropic (for reading recipes).

## 1. Where the recipes are saved

Nothing to create. Recipes are saved on a branch called `data` in this same repo (`prodbyeville/Keri-s-Kitchen`). The app creates the branch the first time it syncs. Note this repo is public, so the recipe file is publicly readable on GitHub. Keep private things out of recipe notes, or move to a private repo later by changing `GITHUB_DATA_REPO`.

## 2. Make a GitHub token for it

1. GitHub, Settings, Developer settings, Personal access tokens, **Fine-grained tokens**, Generate new token.
2. Repository access: **Only select repositories**, pick `Keri-s-Kitchen`.
3. Permissions, Repository permissions, **Contents: Read and write**.
4. Copy the token (starts with `github_pat_`). Keep it somewhere safe. You only see it once.

## 3. Get a Claude API key

1. Go to console.anthropic.com, create an account, add a few dollars of credit.
2. API keys, Create key, copy it. Importing one recipe costs roughly a cent or two, so 100 screenshots is a few dollars.

## 4. Put the website online with Vercel

1. Go to vercel.com and sign up with GitHub.
2. Add New, Project, pick `Keri-s-Kitchen`. It deploys the repo's default branch, which is currently `claude/epic-knuth-kpbg7h`, so no merge is needed.
3. Before clicking Deploy, open **Environment Variables** and add:

| Name | Value |
|---|---|
| `ANTHROPIC_API_KEY` | the Claude key from step 3 |
| `GITHUB_TOKEN` | the token from step 2 |
| `GITHUB_DATA_REPO` | `prodbyeville/Keri-s-Kitchen` |
| `GITHUB_DATA_BRANCH` | `data` |
| `APP_PASSCODE` | any password you make up, e.g. `ginger-snap-42` |

4. Deploy. You get an address like `keris-kitchen.vercel.app`.

## 5. Set up the phone

On the iPhone, open this in **Safari** (not Chrome, Instagram, or a text message preview):

`https://YOUR-ADDRESS.vercel.app/#/unlock/YOUR-PASSCODE`

That saves the passcode on the phone so nobody has to type it. Then tap Share, **Add to Home Screen**. It now opens full screen like a normal app.

Do the same on your own phone, then use the **Many** tab on Add to import your screenshots.

## Notes

- The app works offline. Changes sync when there's a connection. The small dot by the logo is green when synced.
- The `data` branch's history is a free safety net: every save is a commit you can roll back. `vercel.json` stops those saves from triggering new website deploys.
- Never share the unlock link publicly. Anyone with it can use your Claude credits.
