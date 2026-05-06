# AI Briefing Web

This is a static, zero-backend web app that reads the latest briefing snapshot JSON and renders a premium, mobile-first experience.

## Files

- `web/index.html`: app shell
- `web/styles.css`: UI styling
- `web/app.js`: client logic (filters, personas, ratings)
- `web/data/briefings.json`: generated data snapshot (committed)

## Local Preview

Open `web/index.html` in a browser.

## GitHub Pages

Recommended setup:

1. Push this repo to GitHub
2. In GitHub: Settings -> Pages
3. Source: Deploy from a branch
4. Branch: `main`, Folder: `/web`

The site will be published at a public URL like:

`https://<username>.github.io/<repo>/`

