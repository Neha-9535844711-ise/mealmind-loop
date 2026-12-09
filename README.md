# MEALMIND LOOP

**Predict Better. Cook Smarter. Waste Less.**

## Submission links (replace before submitting)

- Demo video: https://drive.google.com/file/d/1iExAVscqyPN9EAHfc7JJL9sOOinWNgrQ/view?usp=sharing
- Live deployed application: https://neha-9535844711-ise.github.io/mealmind-loop/
- LinkedIn post (mention COPG Global and Zero Day Arena):  https://lnkd.in/p/dM22N6Tv



## Introduction

MEALMIND LOOP is a browser-based food management platform for restaurants, college hostels, hotels and event
caterers. It forecasts how much food to prepare, tracks what was actually served and wasted, calculates the
financial loss, and lists safe surplus food so that organisations can claim it.https://drive.google.com/file/d/1iExAVscqyPN9EAHfc7JJL9sOOinWNgrQ/view?usp=sharing

## Problem Statement

Kitchens often cook more than they need because daily demand is hard to predict. The result is excess food,
wasted money, weak inventory control and no structured way to pass surplus food on to people who need it.

## Features

- **Dashboard**: meals prepared and served, waste, waste percentage, financial loss, donations and waste reduction.
- **Demand Prediction**: rule-based forecast from historical demand, weekday trends, events, expected customers
  and previous leftovers, with recommended quantity, expected surplus, shortage risk and demand trend.
- **Food Waste Tracker**: waste = prepared - served, waste % and loss = waste x cost per unit, with validation.
- **Food Redistribution**: surplus listings that need explicit safety confirmation and a collection deadline,
  partial claims, over-claim protection, and available / partially claimed / claimed / completed / expired states.
- **Feedback Loop**: actual demand is compared with the forecast, accuracy is stored, and the engine uses the
  history to correct later forecasts.
- **Analytics**: six Chart.js charts built from real application data.

The prediction engine is a transparent rule-based predictive analytics engine. It is not a trained AI or
machine-learning model.

## Technologies Used

HTML5, CSS3, vanilla JavaScript (ES modules), Vite, Chart.js, Vitest, browser localStorage, GitHub Actions
and Vercel. No frontend framework and no paid backend.

## Installation

Requires Node.js 18 or newer.

```bash
npm install
npm run dev
npm run build
npm test
```

`npm run dev` serves the app at http://127.0.0.1:5173. `npm run build` writes the production build to `dist/`.

## Usage

1. Open the app; demo data is loaded on the first launch only and never overwrites existing data.
2. **Demand Prediction**: enter a dish and the previous figures, then press *Predict demand*.
3. **Food Waste Tracker**: record prepared, served and remaining quantities and the cost per unit.
4. **Food Redistribution**: list surplus food (tick both safety boxes), then claim portions as an organisation.
5. **Feedback & History**: pick a forecast, enter the actual figures and save to improve future predictions.
6. **Analytics** and the **Dashboard** update automatically.

Important: localStorage is specific to one browser on one device. Data is not synchronised between users or
machines, so this version is a single-kitchen demonstration, not a shared multi-user system.

## Architecture

```text
src/         logic modules (prediction, waste, donations, history, analytics, storage, validation, errors)
components/  reusable UI pieces (navigation and DOM helpers, form builder, donation card, charts)
styles/      style.css, dashboard.css, responsive.css
tests/       Vitest suites, one per logic area
```

Logic functions are pure and unit-tested; each screen module mounts into the page and re-renders from
localStorage whenever data changes. All text is written with `textContent`, so user input is never parsed
as markup.

## Testing

```bash
npm test
```

The suite runs in jsdom and covers prediction, waste, donations, validation, storage and analytics.
GitHub Actions runs `npm ci`, `npm test` and `npm run build` on every push (`.github/workflows/tests.yml`).

## Deployment

1. Create an empty repository on GitHub, then run `git init`, `git add .`, `git commit -m "MEALMIND LOOP"`,
   `git branch -M main`, `git remote add origin <your-repo-url>` and `git push -u origin main`.
2. In Vercel choose *Add New Project*, import the GitHub repository and keep the detected Vite settings
   (`vercel.json` already sets them).
3. After the first deployment Vercel shows the live URL; paste it into the placeholder above.
Built for the Zero Day Aerna Challenge.
