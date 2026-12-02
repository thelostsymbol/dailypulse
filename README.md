# Daily Pulse — your personal daily feed (iPhone app)

A Reels-style feed with one card per screen. It covers tech launches, startups, research papers (AI, robotics,
industrial automation, sensors, copper & precious-metal metallurgy), metals & mining news, mining startups,
the share market, economics, geopolitics, sports, Bollywood, Hollywood, new shows and bizarre news.
Each day it also shows **one psychology concept** and **one English word, idiom or story**.

- **Online:** the cloud refreshes the feed every 3 hours, 8 times a day, from 70+ sources.
- **Offline:** everything you've downloaded stays on the phone for **30 days**, then deletes itself. Saved ★ stories are kept.
- **Accuracy check:** the same story from different publishers is merged into one card.
  `✓ 3 sources` means it was cross-checked; `1 source` means treat it with caution.
- **Tap** a card for details and all sources. **Open article ↗** takes you to the web page.
  **Double-tap** saves the story.

---

## One-time setup (about 10 minutes, free)

You need a laptop or desktop browser for steps 1–4. Everything after that happens on the iPhone.

1. **Create a GitHub account** at github.com (free).
2. **New repository:** use the **+** button at the top right, then **New repository**.
   Name it `dailypulse`, make it **Public**, and click **Create**.
3. **Upload the files:** on the repo page, click **uploading an existing file**.
   Drag in *everything inside* the unzipped `dailypulse` folder, then click **Commit changes**.
   - On a Mac, Finder hides the `.github` folder. If `.github/workflows/update-feed.yml` doesn't appear in the repo,
     use **Add file → Create new file**, type `.github/workflows/update-feed.yml` as the name, paste that file's content, and commit.
4. **Turn on hosting:** go to **Settings → Pages** and under **Source** choose **GitHub Actions**.
5. **First run:** go to the **Actions** tab, open **Update feed & deploy**, click **Run workflow**, and wait about 2–3 minutes for the green tick.
6. **On your iPhone:** open **Safari** and go to `https://<your-github-username>.github.io/dailypulse/`.
   Tap **Share → Add to Home Screen → Add**.
7. Open **Daily Pulse** from your home screen. Done ✅

After this, the feed updates by itself. Open the app whenever you like; it pulls new stories on its own (or tap ⟳).

---

## Customising

| What | Where |
|---|---|
| Add or remove news sources and topics | `scripts/sources.mjs` (one line per source) |
| How often the feed refreshes | `cron` line in `.github/workflows/update-feed.yml` |
| Days kept on the phone | `KEEP_DAYS` in `public/app.js` |
| Psychology concepts and English words | `public/learn.json` (102 concepts, 112 words/idioms/stories that rotate daily) |
| Look & colours | `public/styles.css`, plus category colours in `COLORS` in `public/app.js` |

Edit any file directly on github.com (pencil icon). Saving it rebuilds the app automatically.

**Checking source health:** open `https://<username>.github.io/dailypulse/sources-status.json` to see which feeds worked in the last run.
A broken feed is skipped and never breaks the app.

## Notes
- iPhone doesn't let web apps refresh in the background. New stories load when you open the app (or after 15 minutes away).
- Offline you can read every card and its summary. Opening the full original web page needs internet.
- Summaries come straight from the publishers' feeds. Google News items often have only a headline, so tap through for the full story.

## Files
```
public/            ← the app (installed on iPhone)
  index.html  app.js  styles.css  sw.js  manifest.webmanifest  learn.json  icons/
scripts/
  build-feed.mjs   ← fetches, cleans, merges same story across sources
  sources.mjs      ← the source list
.github/workflows/update-feed.yml  ← runs every 3 h and publishes
test/test-parse.mjs                ← offline tests (npm test)
```
