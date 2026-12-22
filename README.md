# SI Space

Sześć neonowych, interaktywnych wizualizacji na strony WWW: Burza, Ul, Pryzmat, Struny, Tunel i Orbita. Reagują na mysz i dotyk. Każda to jeden plik bez zależności.

## Uruchomienie

```
node scripts/build.mjs                      # buduje stronę do docs/
python3 -m http.server 8000 -d docs         # podgląd: http://localhost:8000
```

`docs/` jest w repozytorium, więc można je wgrać na dowolny serwer albo włączyć GitHub Pages (Settings > Pages > gałąź `main`, folder `/docs`). Wszystkie ścieżki są względne.

## Osadzenie wizualizacji

```html
<div data-si-viz="storm" style="height:100vh"></div>
<script src="si-storm.js"></script>
```

| Atrybut | Znaczenie |
| --- | --- |
| `data-si-viz` | `storm`, `hive`, `prism`, `strings`, `warp`, `orbit` |
| `data-colors` | kolory po przecinku, np. `#ff00ff,#38c6ff` |
| `data-bg` | kolor tła albo `transparent` (na ciemną stronę) |

Z kodu: `SiViz.storm.mount(element, { colors, bg })` zwraca `{ set, pause, play, destroy }`.

## Struktura

- `src/core.js`: płótno, poświata, mysz i dotyk, zatrzymywanie poza ekranem, `prefers-reduced-motion`
- `src/viz/*.js`: po jednym pliku na wizualizację (`init`, `tap`, `frame`)
- `src/site/content.mjs`: wszystkie teksty PL i EN oraz kolejność kart
- `src/site/`: style i skrypt strony
- `docs/`: wynik budowania, nie edytować ręcznie

Nowa wizualizacja: dodaj `src/viz/nazwa.js`, wpis w `content.mjs` i uruchom build.

Kroje pisma: Tilt Neon i Instrument Sans, licencja SIL OFL (`src/fonts/`).
