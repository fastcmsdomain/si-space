# SI Space

Twenty-nine interactive visualisations with sound for any website. They react to mouse, touch and clicks, and each one is a single file with no dependencies.

**Live demo and downloads: https://space.silabsdigital.com/en/**

## Add one to your website

Download a script from the site (or from `docs/download/`), upload it next to your page and paste:

```html
<div data-si-viz="storm" style="height:100vh"></div>
<script src="si-storm.js"></script>
```

| Attribute | Meaning |
| --- | --- |
| `data-si-viz` | `storm`, `hive`, `prism`, `strings`, `warp`, `orbit`, `medusa`, `horizon`, `plasma`, `flora`, `tesseract`, `tide`, `metropolis`, `cipher`, `kaleido`, `ink`, `cranes`, `marbles`, `rave`, `glitch`, `acid`, `vinyl`, `riot`, `collider`, `coral`, `arcade`, `eyes`, `noodles`, `backrooms` |
| `data-colors` | comma-separated colours, e.g. `#ff00ff,#38c6ff` |
| `data-sound` | shows a sound button (sound always starts off) |
| `data-space` | `off` removes the galaxy in the background |
| `data-bg` | background colour or `transparent` (for a dark page); `cranes` and `backrooms` paint their own surroundings and ignore it |
| `data-swipe` | `backrooms` only: `off` lets vertical swipes scroll the page as well |

From code, `SiViz.storm.mount(element, { colors, bg })` returns `{ sound, set, point, pause, play, destroy }`. `point(x, y, click)` drives the picture from something other than a mouse (x and y from 0 to 1), and `point(null)` lets go.

## Hand control

On each visualisation's page, the hand control button turns on the camera (`src/hand/hand.js`). MediaPipe (`src/hand/vendor`, about 22 MB, loaded only after the click) recognises the hand entirely in the browser, and no image is sent anywhere. It needs HTTPS. The downloadable files do not include this feature.

## Run it locally

```
node scripts/build.mjs                      # builds the site into docs/
python3 -m http.server 8000 -d docs         # preview: http://localhost:8000
```

`docs/` is committed, so rebuild it before each commit (GitHub Actions checks this).

## Structure

- `src/core.js`: canvas, glow, mouse and touch, pausing off screen, `prefers-reduced-motion`
- `src/sound.js`: sound synthesis (Web Audio), no audio files
- `src/space.js`: nebulae, galaxy and stars in the background
- `src/viz/*.js`: one file per visualisation (`init`, `tap`, `frame`, `sound`, `galaxy`)
- `src/site/content.mjs`: all Polish and English texts, and the order of the cards
- `src/site/`: site styles and script
- `docs/`: build output, do not edit by hand

To add a visualisation, create `src/viz/name.js`, add an entry in `content.mjs` and run the build.

## Deployment

Every push to `main` publishes `docs/` to https://space.silabsdigital.com (`.github/workflows/deploy.yml`, rsync over SSH to `domains/space.silabsdigital.com/public_html`). Pull requests only check the build. The secrets are in Settings > Secrets and variables > Actions:

| Secret | Value |
| --- | --- |
| `HOSTIDO_HOST` | server address |
| `HOSTIDO_USER` | SSH account |
| `HOSTIDO_SSH_PORT` | SSH port |
| `HOSTIDO_SSH_KEY` | private deployment key |
| `HOSTIDO_KNOWN_HOSTS` | output of `ssh-keyscan -p PORT HOST` |

The path is deliberately not a secret: `rsync --delete` clears the target folder, and silabsdigital.com lives on the same account.

## Licence

[MIT](LICENSE), copyright 2026 SI Labs Digital. You can use, change and sell the visualisations, also in commercial projects, as long as the copyright and licence notice at the top of each file stays in place.

Want one made for your brand? Write to info@silabsdigital.com.

Third-party parts keep their own licences:

- Typefaces: Tilt Neon and Instrument Sans, SIL OFL licence (`src/fonts/`).
- Hand recognition: MediaPipe, Apache License 2.0, with its licence and notice in `src/hand/vendor/`.
