# Keri's Kitchen

A personal recipe book that works as a website and installs on a phone like an app (PWA).

## What it does

- **Add recipes** from a link, a photo or screenshot (several at once), pasted text, or by hand. AI reads the source, then you review it before saving.
- **Filter** by course (Breakfast, Dinner, Dessert, ...), then category (Cakes, Cookies, Chicken, ...), plus tags (cuisine, diet, method, occasion, flavor), favorites, and under 30 minutes. Search covers titles, ingredients and tags.
- **Lists**: add a recipe's ingredients to a list, or tick several recipes and make a meal-plan list. Check items off, copy the list.
- **Cooking view**: tap ingredients to cross them off, keep the screen awake.
- **Backup/restore** as a JSON file (More tab).

Categories and tag suggestions live in `src/taxonomy.ts` and are easy to edit.

## Run it

```bash
npm install
npm run dev          # app only (importing needs the API, see below)
npx vercel dev       # app + /api/import together
```

Copy `.env.example` to `.env` and fill in `ANTHROPIC_API_KEY` and `APP_PASSCODE`.

## Deploy

Import the repo into Vercel, add the two env vars, deploy. Open the URL on a phone and use "Add to Home Screen".

## Where data lives

Recipes and lists are stored in the browser (localStorage) for now. That means they live on one device, so use Backup regularly. Next step is a small cloud database so they sync across devices (see the roadmap discussion).
