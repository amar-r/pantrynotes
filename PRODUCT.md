# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users and purpose

PantryNotes is a public cookbook for home cooks. Visitors should be able to find a dish quickly, open a shared recipe link, and follow the steps on a phone in the kitchen. Each recipe must make sense to someone visiting for the first time.

## Recipe collection

- Preserve existing recipes, IDs, and links.
- Default to alphabetical order (A–Z) by recipe title in both the full collection and saved recipes. Keep alternative sorting available.
- Support search by recipe or ingredient, category filters, and bookmarks saved on the current device.
- Keep ingredients and numbered instructions easy to read on mobile. Support ingredient checkoffs, printing, and keeping the screen awake where available.

## Editorial commitments

- Write each recipe independently of private conversations, family routines, and shared meal plans. Include relevant cooking times, yield, and equipment in the recipe itself.
- Use brand-neutral equipment names and cooking methods. For example, use “Grilled” as a filter and “pellet grill” in the directions.
- Keep generated images out of the published site. A planning mockup is never a site asset.
- Avoid claims that a recipe was tested unless there is evidence.

## Reviews

Recipes and reviews are public. A verified email address is required to post an overall one-to-five-star rating and an optional comment. Each reviewer can update or delete their own review. Show the average and number of ratings. Keep email addresses private.

## Implementation and evidence

The React and Vite project targets GitHub Pages. The remaining original recipes are in src/data/recipes.json. The three additions are in src/data/traeger.json. The filename reflects their source. Public copy uses generic equipment names. Review permissions are defined in reviews.sql. Live reviews require a configured Supabase project and email delivery.
