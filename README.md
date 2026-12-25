# Retrace

Three tools in one site. The pixel comparison and social tools run entirely in the browser; images leave it only when you run the optional AI inspection or AI Detection.

## Change check

Drop in the original photos and a finished design. Retrace finds each photo inside the design and shows what was changed in it: logos removed, swapped or recoloured, objects added or painted out. Colour grading and filters are ignored.

- **Keypoint matching**: finds a photo even when only a small part of it is visible (split screens, tight crops), then compares just that part at full detail. A photo that wasn't used is reported as not used.
- **AI inspection** (optional): pairs every object in the design with the same object in the photos (trophy parts, crests, ribbons, shirt, hands), zooms in on each pair side by side, and lists the differences as mistakes or ordinary differences. Works even when the design was made from another picture. Uses the viewer's Claude account inside Claude, a free copy-and-paste way with any AI chat and no key, or your own Claude or Gemini API key elsewhere (stored in localStorage, sent only to that service).
- **Locate** (fallback): each photo is searched across the design at many scales (and mirrored), including photos the layout crops with a frame or lets bleed off the edge, then aligned to sub-pixel accuracy.
- **Filter-proof compare**: a colour model learns the design's grade (curves, mixing, black and white, fades) and a local correction removes vignettes and uneven light, so only real content changes remain.
- **Change types**: removed, added, changed, recoloured, each with before/after crops.
- **Logo marks**: mark the logos that matter on each photo and get a status for each (intact, removed, changed, recoloured, hidden by the layout).
- **Viewer**: changes, side by side, swipe, onion skin, blink, shape map, colour map, difference, edges, plus a loupe.
- Placement editor, HTML/JSON reports, history, keyboard shortcuts (`?`), offline support and install as an app.
- **Tutorial** button: a step-by-step guided tour of either tool, with an optional walkthrough of real results on a generated sample set. The page starts empty.

## AI Detection

Checks one photo or design with no original. Lists every club crest, sponsor and badge with a verdict (looks right, error, suspicious, not readable), plus garbled text, bad hands and other signs of AI. Every logo and suspicious spot gets a second, zoomed-in look before it is reported. It relies on what the AI model knows about each logo, so check suspicions against the official one. Uses the same AI connection as the AI inspection.

## Social tools

- **Crop & resize**: 9:16, 4:5, 3:4, 1:1, 16:9, 4:3, 2:3, 3:2, 1.91:1, free and custom ratios; platform sizes for Instagram, TikTok, Facebook, X, LinkedIn, YouTube, Pinterest, Snapchat, WhatsApp and Threads; safe-zone, thirds, profile-grid and profile-picture overlays; rotate, flip, batch crop; Undo, Redo (Ctrl+Z / Ctrl+Shift+Z) and Reset to the original photo.
- **Compress & convert**: JPEG, WebP or PNG, resize the longest side, target a quality or a maximum file size. Re-saving also strips location and camera data.
- **Caption counter**: characters, words, hashtags, mentions, emojis and limits for each platform; Instagram preview, line-break fix, duplicate hashtag removal, fancy text.
- **Carousel & grid**: split a wide image into seamless carousel slides or a 3-column profile grid, numbered in posting order.
- **Watermark**: text or logo, position, size, opacity, tiled; batch.
- **Colour palette** and **contrast check** (WCAG AA/AAA).

## Structure

```
index.html              page markup
assets/css/style.css    styles
assets/js/main.js       entry point, service worker, install button
assets/js/util.js       canvas and maths helpers
assets/js/engine.js     locating, aligning, comparing and scoring
assets/js/features.js   keypoint matching
assets/js/ai.js         AI inspection
assets/js/demo.js       generated sample photos
assets/js/fx.js         motion text, background, scroll reveals
assets/js/ui.js         change check: workspace, results, viewers, exports, history
assets/js/tools.js      social tools
assets/js/tour.js       guided tutorial
sw.js                   offline cache (bump CACHE when files change)
```

## Run locally

ES modules need a web server:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Updating

The live site is built from the `gh-pages` branch. Push changes to `main`, then `git push origin main:gh-pages` to publish them.

When you change CSS or JS, bump every `?v=` number together: in `index.html`, in `sw.js` (and its `CACHE` name) and in the `import` lines of all files in `assets/js`. Every file must use the same number, otherwise a browser can mix old cached files with new ones and the page stops working:

```bash
sed -i 's/?v=11/?v=12/g' index.html sw.js assets/js/*.js && sed -i 's/retrace-v11/retrace-v12/' sw.js
```

## Limits

Retrace measures how much of each original photo survives in the design. That is strong evidence, not proof: heavy compression, sharpening, noise reduction and text laid over a photo also register as changes, and a design can contain AI elements that came from none of your photos.

The site asks search engines not to index it (`robots.txt` and a `noindex` tag), but a GitHub Pages site can be opened by anyone who has the link.
