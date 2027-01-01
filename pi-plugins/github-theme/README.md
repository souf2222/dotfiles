# GitHub theme

A GitHub (Primer) light and dark theme for Pi Roam: pick **GitHub Light** or **GitHub Dark** in your settings
(Preferences → Appearance) and the whole page follows GitHub's colours — canvas, surfaces, borders, accent, success,
attention and danger, focus rings, code syntax and the system font stack.

The theme rides on top of Pi Roam's own theme: the page's styles read semantic tokens, and this plugin re-points
those tokens at GitHub's palette while the preference is on. **Off** restores the page's own look.

## Develop

```sh
npm install --ignore-scripts
npm run format
npm run check
```

`npm run check` runs TypeScript, Biome and `pi-roam plugin check`.
