# PantryNotes

Use Node 22 or newer. Run `npm ci`, then `npm run dev`. Run `npm test` for isolated SQLite review and email quota tests with a mock sender and `npm run build` to produce the static site in dist.

The remaining original records in src/data/recipes.json retain their IDs and /#/recipe/ links. The three additions and the storage notes live in src/data/traeger.json. Their total times include prep and exclude preheating. Saved recipes stay in this browser. The old placeholder admin login was removed. Edit recipes in the JSON files. For new dishes, also update the summary and duration mappings in src/App.jsx and allow their IDs in the Worker and database constraint.

## Public reviews

The site reads /api/reviews on pantrynotes.com. The Cloudflare Worker and D1 database are separate from GitHub Pages. Run `npx wrangler d1 migrations apply pantrynotes-reviews --remote` before `npx wrangler deploy`. For a new installation only, populate AUTH_SECRET with 32 random bytes using Wrangler secrets. Keep it stable. It signs email identifiers, codes and sessions. Changing it disconnects readers from their old reviews.

Verify auth.pantrynotes.com in Resend using the DNS records supplied for that subdomain. Use a sending-only API key restricted to that domain. Save it with `npx wrangler secret put RESEND_API_KEY` or in the Worker dashboard as a secret. Never put either secret in Vite or Git. Without the key, no email is sent. Removing the key pauses new sign-ins while existing sessions and public reviews continue working.

A single D1 statement reserves each send before contacting Resend. A timeout still consumes a slot. Limits are one per second globally, 75 per rolling 24 hours (at most 2,325 per 31 days), ten per IP per hour and four per email per day with a 90-second cooldown. Resend response headers pause sending at 75 daily until midnight UTC or 2,400 monthly for 24 hours. Other apps or inbound mail can consume quota between responses. Use a dedicated free team for predictable headroom. Check usage before enabling. Keep the deliveries table intact across deployments.

Codes expire in ten minutes and allow five attempts. Signed-in sessions last 30 days. Each reader can edit or delete one rating per recipe. The public API returns the display name, stars, comment, recipe, date and an ownership flag. D1 stores keyed digests for email and IP. Resend receives the delivery address. For moderation use the reviews table in D1.

## Publishing

The GitHub Pages workflow builds pushes to main and pull requests targeting main. Review the commit before approving its github-pages deployment. The custom domain is in public/CNAME.
