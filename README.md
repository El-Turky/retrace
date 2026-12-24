# Retrace

Photo vs design forensics. Drop in the original photos and a finished design; Retrace finds each photo inside the design and checks whether it was used as shot, retouched, or rebuilt by AI.

Everything runs in the browser. Images are never uploaded.

## What it checks

- **Locate**: each photo is searched across the design at many scales (and mirrored), then aligned to sub-pixel accuracy.
- **Compare**: colour-graded differences, structural similarity (SSIM), edge alignment, perceptual hash, grain/texture residuals and frequency spectrum.
- **Verdict per photo**: original, locally altered (generative fill / retouch), regenerated (AI re-render or upscale), heavily edited, or not found.
- **Design forensics**: error level analysis, noise consistency, frequency spectrum, EXIF/XMP/PNG metadata, IPTC AI labels, C2PA credentials and signatures of common AI tools.
- **Viewer**: side by side, swipe, onion skin, blink, heatmap, difference, structure, texture match, edges, grain, plus a loupe.
- Placement editor, HTML/JSON reports, heatmap downloads, history, keyboard shortcuts (`?`), offline support and install as an app.

## Structure

```
index.html              page markup
assets/css/style.css    styles
assets/js/main.js       entry point, service worker, install button
assets/js/util.js       canvas, maths, colour and FFT helpers
assets/js/engine.js     locating, aligning, comparing and scoring
assets/js/meta.js       metadata and AI-signature scanning
assets/js/forensics.js  error level, noise and spectrum of the design
assets/js/demo.js       generated sample photos
assets/js/fx.js         motion text, background, scroll reveals
assets/js/ui.js         workspace, results, viewers, exports, history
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

When you change CSS or JS, bump the `?v=` numbers in `index.html` and the `CACHE` name and `?v=` entries in `sw.js`, so browsers pick up the new files.

## Limits

Retrace measures how much of each original photo survives in the design. That is strong evidence, not proof: heavy compression, sharpening, noise reduction and text laid over a photo also register as changes, and a design can contain AI elements that came from none of your photos.

The site asks search engines not to index it (`robots.txt` and a `noindex` tag), but a GitHub Pages site can be opened by anyone who has the link.
