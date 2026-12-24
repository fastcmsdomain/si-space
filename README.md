# SI Space: free interactive animations for websites

[![A mosaic of colourful animations from SI Space](src/og/home-en.jpg)](https://space.silabsdigital.com/en/)

SI Space is a set of twenty-nine free interactive animations with sound for any website. They react to mouse, touch and clicks, and each one is a single JavaScript file with no dependencies, under the MIT licence. Use them as an animated background, a hero section or a page of their own.

**Live demo and downloads: https://space.silabsdigital.com/en/**

## The visualisations

| Name | What you see | `data-si-viz` |
| --- | --- | --- |
| [Storm](https://space.silabsdigital.com/en/storm/) | Lightning jumps to the cursor, and a tap brings a strike down from the sky. | `storm` |
| [Hive](https://space.silabsdigital.com/en/hive/) | Hexagonal columns rise under your finger while current runs along the comb. | `hive` |
| [Prism](https://space.silabsdigital.com/en/prism/) | A sheet of triangles bends under the cursor and shatters when you click. | `prism` |
| [Strings](https://space.silabsdigital.com/en/strings/) | A harp made of light. Drag across it and every string rings in its own colour. | `strings` |
| [Warp](https://space.silabsdigital.com/en/warp/) | A flight through glowing gates. The cursor steers and a tap fires the boost. | `warp` |
| [Orbit](https://space.silabsdigital.com/en/orbit/) | A planet of points you can spin. A tap sends discharges across the globe. | `orbit` |
| [Medusa](https://space.silabsdigital.com/en/medusa/) | An electric jellyfish made of light swims after you and frees its young when touched. | `medusa` |
| [Horizon](https://space.silabsdigital.com/en/horizon/) | A black hole bends the light of its own disc. Feed it a star. | `horizon` |
| [Plasma](https://space.silabsdigital.com/en/plasma/) | Living liquid drawn only with flowing lines. Your cursor is one of its drops. | `plasma` |
| [Flora](https://space.silabsdigital.com/en/flora/) | A flower no one has catalogued. Every tap grows a new species. | `flora` |
| [Tesseract](https://space.silabsdigital.com/en/tesseract/) | Solids from the fourth dimension turn through ours. A tap folds one into the next. | `tesseract` |
| [Tide](https://space.silabsdigital.com/en/tide/) | An opal ocean under an eclipse. The water rises to your hand, and a tap calls down a meteor. | `tide` |
| [Metropolis](https://space.silabsdigital.com/en/metropolis/) | An endless city at night. Towers rise under your finger, and a tap cuts the power. | `metropolis` |
| [Cipher](https://space.silabsdigital.com/en/cipher/) | A lock from another civilisation. Turn its rings by hand, and a tap opens the gate. | `cipher` |
| [Kaleido](https://space.silabsdigital.com/en/kaleido/) | You paint and sixteen mirrors repeat. Every move makes a mandala. | `kaleido` |
| [Ink](https://space.silabsdigital.com/en/ink/) | Fluorescent dye in dark water. Stir it with your finger. | `ink` |
| [Cranes](https://space.silabsdigital.com/en/cranes/) | A paper world at dusk. A flock of origami follows your hand. | `cranes` |
| [Marbles](https://space.silabsdigital.com/en/marbles/) | Polished planets with real weight. Every knock plays a note. | `marbles` |
| [Rave](https://space.silabsdigital.com/en/rave/) | A warehouse at four in the morning. Lasers chase your hand and the crowd jumps to the kick. | `rave` |
| [Glitch](https://space.silabsdigital.com/en/glitch/) | A test card you tear apart by hand. It tries to heal, but you never let it. | `glitch` |
| [Acid](https://space.silabsdigital.com/en/acid/) | A chequered floor that refuses to lie flat, and far too many smiles. | `acid` |
| [Vinyl](https://space.silabsdigital.com/en/vinyl/) | One enormous record to scratch, and a whole shop of others flying around it. | `vinyl` |
| [Riot](https://space.silabsdigital.com/en/riot/) | A poster that shouts. Giant letters shove their way towards your hand. | `riot` |
| [Collider](https://space.silabsdigital.com/en/collider/) | Ink on white paper. Particles curl into spirals and leave their tracks behind. | `collider` |
| [Coral](https://space.silabsdigital.com/en/coral/) | Chemistry that grows. You feed it by hand and it draws living mazes. | `coral` |
| [Arcade](https://space.silabsdigital.com/en/arcade/) | A coin-operated war in big square pixels. Your hand is the ship. | `arcade` |
| [Eyes](https://space.silabsdigital.com/en/eyes/) | A whole wall of eyes, and every one is looking at you. | `eyes` |
| [Noodles](https://space.silabsdigital.com/en/noodles/) | Glossy tubes that wriggle without end and leave no empty space. | `noodles` |
| [Backrooms](https://space.silabsdigital.com/en/backrooms/) | Empty rooms without end. Swipe to walk on. | `backrooms` |

## Add one to your website

Download a script from the site (or from `docs/download/`), upload it next to your page and paste:

```html
<div data-si-viz="storm" style="height:100vh"></div>
<script src="si-storm.js"></script>
```

| Attribute | Meaning |
| --- | --- |
| `data-si-viz` | the name of the visualisation, from the table above |
| `data-colors` | comma-separated colours, e.g. `#ff00ff,#38c6ff` |
| `data-sound` | shows a sound button (sound always starts off) |
| `data-space` | `off` removes the galaxy in the background |
| `data-bg` | background colour or `transparent` (for a dark page); `cranes` and `backrooms` paint their own surroundings and ignore it |
| `data-swipe` | `backrooms` only: `off` lets vertical swipes scroll the page as well |

From code, `SiViz.storm.mount(element, { colors, bg })` returns `{ sound, set, point, pause, play, destroy }`. `point(x, y, click)` drives the picture from something other than a mouse (x and y from 0 to 1), and `point(null)` lets go.

## Hand control

The hand control button turns on the camera (`src/hand/hand.js`). MediaPipe (`src/hand/vendor`, about 22 MB, loaded only after the click) recognises the hand entirely in the browser, and no image is sent anywhere. It needs HTTPS. The downloadable files do not include this feature.

On a visualisation's page the picture keeps every swipe, so the page does not scroll while someone plays. The strip under the picture (`.down` in `src/site/style.css`) is the way down.

The camera and the recogniser start once per visit. Links between pages of the site do not reload the browser page: `src/site/page.js` fetches the next page, puts it in place of the current one with a view transition, and points the running hand control at the new picture. If that fails, the link opens as an ordinary page. A new control on a page belongs in `wire()`, which runs for every page shown.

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

To add a visualisation, create `src/viz/name.js`, add an entry in `content.mjs`, run the build, make its sharing picture with `node scripts/og.mjs name` and run the build again.

## Search, AI assistants and sharing

The build writes everything from `content.mjs`, in both languages: titles and descriptions, canonical and `hreflang` links, Open Graph and X (Twitter) cards, JSON-LD (organisation, website, list of visualisations, source code, breadcrumbs, questions and answers), `sitemap.xml`, `robots.txt` and `llms.txt`. The sharing pictures are in `src/og/`, made by `scripts/og.mjs` (needs Playwright; the build does not).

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

The SI Labs Digital logos (`src/site/si-mark.svg` and `src/site/logo-si-labs-digital.svg`) belong to SI Labs Digital and are not covered by the MIT licence. They are not part of the files people download.

Third-party parts keep their own licences:

- Typefaces: Tilt Neon and Instrument Sans, SIL OFL licence (`src/fonts/`).
- Hand recognition: MediaPipe, Apache License 2.0, with its licence and notice in `src/hand/vendor/`.
