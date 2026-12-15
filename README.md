# Common Ground — shared expense tracker

A mobile-friendly shared household tracker for daily expenses, monthly and weekly summaries, savings estimates, and loan balances.

## Private shared storage

The live app uses Firebase Authentication (anonymous sign-in) and Cloud Firestore in the Mumbai region. The public GitHub Pages site contains only the app and public Firebase client configuration; the Firestore rules restrict household data to signed-in members.

The owner creates the household in the app and uses **Invite partner** to copy a one-time invite URL. Share it privately with the partner. The invite is a bearer link: anyone who receives it first can join. The invite is consumed on the first successful join. Do not post the link publicly.

Income, expenses, and loans are written to Firestore, not local storage. Each browser keeps its anonymous sign-in locally. Clearing that browser’s site data may remove that device’s access; invite again from the household owner if needed.

## Setup and deployment

- GitHub Pages publishes the static web app from `main`.
- `app.js` initializes the Firebase web client.
- `firestore.rules` is the production-mode data access policy. Review the rules before changing them.
- `firebase.json` and `.firebaserc` allow rules deployment with the Firebase CLI from this folder.

## Features

- Add daily expenses with date, category, and payer
- View the same entries from both household devices as changes arrive
- Monthly totals, category breakdown, week-by-week totals, and savings estimate
- Track loan balances and monthly payments
- Installable responsive web app


Deployment refreshed after Firebase sharing setup.
