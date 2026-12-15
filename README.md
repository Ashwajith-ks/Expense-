# Daily expense tracker

A mobile-friendly daily expense tracker for household use. It records expenses by date, category, and payer; summarizes weekly and monthly spending; estimates savings from entered income and expenses; and tracks loan balances.

## Demo behavior

The app starts with a blank ledger and no prefilled salary. Enter monthly income using **Edit** beside Household income. Expenses and loans are saved in the current browser only. This deployed static version does not synchronize between devices yet. Do not use it as a shared household ledger until Firebase sign-in and Firestore sync are configured.

## Deploy

The GitHub Actions workflow in `.github/workflows/pages.yml` publishes the static app to GitHub Pages on pushes to `main`. Once the workflow finishes, GitHub Pages shows the site URL under repository Settings > Pages.

## Files

- `index.html`: app UI, mobile layout, expense/loan forms, summaries, and local demo logic.
- `manifest.webmanifest` and `sw.js`: installable PWA metadata and offline cache.
- `.github/workflows/pages.yml`: GitHub Pages deployment workflow.

