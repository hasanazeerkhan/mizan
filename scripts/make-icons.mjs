// Builds the Android launcher icons from one drawing: a green gradient with four
// rounded tiles. Run: node scripts/make-icons.mjs
//
// Adaptive icon (Android 8+): the background layer is the full-bleed green and the
// foreground is only the tiles, so the phone's own mask (circle / squircle) rounds the
// green. Older launchers get ic_launcher.png with rounded corners and a round version.
// Don't regenerate with @capacitor/assets: it insets the background and brings back
// the square "box" look.
import sharp from 'sharp';
import { writeFileSync, mkdirSync } from 'fs';

const RES = 'android/app/src/main/res';
const DENSITIES = { ldpi: 0.75, mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const TILES = ['#f7f3ea', '#e6c77a', '#e8a29d', '#97baa3']; // top-left, top-right, bottom-left, bottom-right

const gradient = `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="#2f8a5f"/><stop offset="1" stop-color="#1e6b47"/></linearGradient></defs>`;

// Four tiles in a size×size box, the group `span` wide (fraction of size), centred.
function tiles(size, span) {
  const group = size * span;
  const tile = group * (240 / 544); // proportions of the original artwork
  const gap = group - tile * 2;
  const r = tile * 0.3;
  const o = (size - group) / 2;
  return TILES.map((c, i) => {
    const x = o + (i % 2) * (tile + gap);
    const y = o + Math.floor(i / 2) * (tile + gap);
    return `<rect x="${x}" y="${y}" width="${tile}" height="${tile}" rx="${r}" fill="${c}"/>`;
  }).join('');
}

const svg = (size, body) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${gradient}${body}</svg>`);
const png = (buf, out) => sharp(buf).png().toFile(out);

// Full icon: the tiles cover 53% of it, as in the original.
const full = (size, shape) => {
  const bg = shape === 'round'
    ? `<circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="url(#g)"/>`
    : shape === 'rounded'
      ? `<rect width="${size}" height="${size}" rx="${size * 0.225}" fill="url(#g)"/>`
      : `<rect width="${size}" height="${size}" fill="url(#g)"/>`;
  return svg(size, bg + tiles(size, 0.53));
};

for (const [d, k] of Object.entries(DENSITIES)) {
  const dir = `${RES}/mipmap-${d}`;
  mkdirSync(dir, { recursive: true });
  const legacy = Math.round(48 * k);
  const layer = Math.round(108 * k); // adaptive layers are 108dp; the middle 72dp shows
  await png(full(legacy, 'rounded'), `${dir}/ic_launcher.png`);
  await png(full(legacy, 'round'), `${dir}/ic_launcher_round.png`);
  await png(svg(layer, `<rect width="${layer}" height="${layer}" fill="url(#g)"/>`), `${dir}/ic_launcher_background.png`);
  // 53% of the visible 72dp = 35.3% of the 108dp layer
  await png(svg(layer, tiles(layer, 0.53 * 72 / 108)), `${dir}/ic_launcher_foreground.png`);
}

const adaptive = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@mipmap/ic_launcher_background" />
    <foreground android:drawable="@mipmap/ic_launcher_foreground" />
</adaptive-icon>
`;
writeFileSync(`${RES}/mipmap-anydpi-v26/ic_launcher.xml`, adaptive);
writeFileSync(`${RES}/mipmap-anydpi-v26/ic_launcher_round.xml`, adaptive);

// Source artwork in assets/ kept in step.
await png(full(1024, 'square'), 'assets/icon-only.png');
await png(svg(1024, `<rect width="1024" height="1024" fill="url(#g)"/>`), 'assets/icon-background.png');
await png(svg(1024, tiles(1024, 0.53 * 72 / 108)), 'assets/icon-foreground.png');
console.log('Icons written.');
