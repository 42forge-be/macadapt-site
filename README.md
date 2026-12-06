# MacAdapt site

The product page for MacAdapt, a menu bar app that brings Alt+Tab style window switching to macOS.

Live at https://42forge-be.github.io/macadapt-site/

## Files

- `index.html`: the page
- `style.css`: styling. System fonts only, nothing is loaded from other sites.
- `demo.js`: the working switcher demo in the page header
- `og.png`, `apple-touch-icon.png`, `favicon-32.png`, `favicon.svg`: the picture and icons shown when the link is pasted or bookmarked. Rendered from `tools/og.html` and `tools/icon.svg` by `tools/make-images.sh`, which needs Google Chrome. Run it again after changing the demo's look.

There is no build step. GitHub Pages serves the `main` branch as it is.

## Preview locally

```bash
python3 -m http.server 4173
```

Then open http://localhost:4173/

## Licence

Copyright © 2026 42forge. All rights reserved.
