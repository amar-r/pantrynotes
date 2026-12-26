# PantryNotes

Use Node 22 or newer. Run `npm ci`, then `npm run dev`. Run `npm test` for isolated Postgres permission tests and `npm run build` to produce the static site in dist.

The seven original records in src/data/recipes.json retain their IDs and /#/recipe/ links. The three additions and the storage notes live in src/data/traeger.json. Their total times include prep and resting and exclude preheating. Saved recipes stay in this browser. The old placeholder admin login was removed. Edit recipes in the JSON files. For new dishes, also update the icon and duration mappings in src/App.jsx and allow their IDs in the database constraint.

## Enable public reviews

The cookbook works independently of Supabase. With no project configured the review section shows an offline message. No sample reviews are published.

1. Use a dedicated Supabase project. Run reviews.sql once in its SQL editor. The private table has one row per recipe and account. Public readers receive ratings, names, timestamps and comments through pantry_reviews. Authenticated writes check the confirmed email on the server.
2. Enable email signups and require email confirmation. Configure an SMTP sender for public delivery. In the Magic Link and Confirm Signup templates include the one-time code using `{{ .Token }}`. The form accepts a code on the recipe page. Test both a new and a returning reader.
3. Set the two public build variables below in .env.local for development and in .env.production for the Pages build. Use only the project's publishable key. Never put a service role or secret key in the browser.
4. Restart Vite or rebuild after changes. Verify with two different inboxes, then open a signed-out window to check the average and comments. Editing a review replaces that reader’s earlier score. To moderate, remove the relevant row in pantry_private.reviews.

```dotenv
VITE_SUPABASE_URL=https://PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

## Publishing

The GitHub Pages workflow builds pushes to main and pull requests targeting main. Review the commit before approving its github-pages deployment. The custom domain is in public/CNAME.
