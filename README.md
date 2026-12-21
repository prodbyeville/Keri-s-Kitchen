# Keri's Kitchen

A personal recipe book that works as a website and installs on a phone like an app (PWA).

## What it does

- **Add recipes** from a link, a photo or screenshot (several at once), pasted text, or by hand. AI reads the source, then you review it before saving.
- **Filter** by course (Breakfast, Dinner, Dessert, ...), then category (Cakes, Cookies, Chicken, ...), plus tags (cuisine, diet, method, occasion, flavor), favorites, and under 30 minutes. Search covers titles, ingredients and tags.
- **Lists**: add a recipe's ingredients to a list, or tick several recipes and make a meal-plan list. Check items off, copy the list.
- **Cooking view**: tap ingredients to cross them off, keep the screen awake.
- **Backup/restore** as a JSON file (More tab).

Categories and tag suggestions live in `src/taxonomy.ts` and are easy to edit.

## Starter recipes

`public/seed/recipes.json` holds the recipes scanned from Keri's recipe book and binder. On the **More** page, **Add recipes from the recipe book** merges them into the app (safe to tap repeatedly, nothing duplicates). All are tagged "To Review" until checked against the original card.

## Run it locally

```bash
npm install
npm run dev          # app only
npx vercel dev       # app + the /api functions (import and sync)
```

Copy `.env.example` to `.env` and fill it in. For going live, see [SETUP.md](SETUP.md).

## How sync works

The recipe book is one JSON file (`data/kitchen.json`) on a `data` branch of this repo. `api/sync.ts` merges each device's copy with GitHub's copy (newest edit wins per recipe, deletes are remembered) and saves it. Each device also keeps a local copy, so the app works offline.
