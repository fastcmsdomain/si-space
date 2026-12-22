# SI Space

Dwadzieścia osiem interaktywnych wizualizacji z dźwiękiem na strony WWW: Burza, Ul, Pryzmat, Struny, Tunel, Orbita, Meduza, Horyzont, Plazma, Flora, Tesserakt, Przypływ, Metropolia, Szyfr, Kalejdoskop, Atrament, Żurawie, Kule, Rave, Usterka, Acid, Winyl, Krzyk, Zderzacz, Koral, Automat, Oczy i Makaron. Reagują na mysz i dotyk. Każda to jeden plik bez zależności.

## Uruchomienie

```
node scripts/build.mjs                      # buduje stronę do docs/
python3 -m http.server 8000 -d docs         # podgląd: http://localhost:8000
```

`docs/` jest w repozytorium i przed commitem trzeba je przebudować (sprawdza to GitHub Actions).

## Wdrożenie

Każdy push do `main` publikuje `docs/` na https://space.silabsdigital.com (`.github/workflows/deploy.yml`, rsync przez SSH do `domains/space.silabsdigital.com/public_html`). Pull requesty tylko sprawdzają build. Sekrety w Settings > Secrets and variables > Actions, te same co w `si-labs-digital`:

| Sekret | Wartość |
| --- | --- |
| `HOSTIDO_HOST` | adres serwera |
| `HOSTIDO_USER` | konto SSH |
| `HOSTIDO_SSH_PORT` | port SSH |
| `HOSTIDO_SSH_KEY` | klucz prywatny do wdrożeń |
| `HOSTIDO_KNOWN_HOSTS` | wynik `ssh-keyscan -p PORT HOST` |

Ścieżka celowo nie jest sekretem: `rsync --delete` czyści folder docelowy, a na tym samym koncie leży silabsdigital.com.

## Osadzenie wizualizacji

```html
<div data-si-viz="storm" style="height:100vh"></div>
<script src="si-storm.js"></script>
```

| Atrybut | Znaczenie |
| --- | --- |
| `data-si-viz` | `storm`, `hive`, `prism`, `strings`, `warp`, `orbit`, `medusa`, `horizon`, `plasma`, `flora`, `tesseract`, `tide`, `metropolis`, `cipher`, `kaleido`, `ink`, `cranes`, `marbles`, `rave`, `glitch`, `acid`, `vinyl`, `riot`, `collider`, `coral`, `arcade`, `eyes`, `noodles` |
| `data-colors` | kolory po przecinku, np. `#ff00ff,#38c6ff` |
| `data-sound` | pokazuje przycisk dźwięku (dźwięk zawsze startuje wyłączony) |
| `data-space` | `off` wyłącza galaktykę w tle |
| `data-bg` | kolor tła albo `transparent` (na ciemną stronę) (Żurawie mają własne niebo i nie zmieniają tła) |

Z kodu: `SiViz.storm.mount(element, { colors, bg })` zwraca `{ sound, set, point, pause, play, destroy }`. `point(x, y, klik)` steruje obrazem z innego źródła niż mysz (x i y od 0 do 1), a `point(null)` puszcza.

## Sterowanie ręką

Na stronie każdej wizualizacji przycisk „Steruj ręką” włącza kamerę (`src/hand/hand.js`). Dłoń rozpoznaje MediaPipe z `src/hand/vendor` (około 22 MB, pobierane dopiero po kliknięciu), w całości w przeglądarce, bez wysyłania obrazu. Wymaga HTTPS. Pliki do pobrania dla innych stron tej funkcji nie zawierają.

## Struktura

- `src/core.js`: płótno, poświata, mysz i dotyk, zatrzymywanie poza ekranem, `prefers-reduced-motion`
- `src/sound.js`: synteza dźwięku (Web Audio), bez plików audio
- `src/space.js`: mgławice, galaktyka i gwiazdy w tle
- `src/viz/*.js`: po jednym pliku na wizualizację (`init`, `tap`, `frame`, `sound`, `galaxy`)
- `src/site/content.mjs`: wszystkie teksty PL i EN oraz kolejność kart
- `src/site/`: style i skrypt strony
- `docs/`: wynik budowania, nie edytować ręcznie

Nowa wizualizacja: dodaj `src/viz/nazwa.js`, wpis w `content.mjs` i uruchom build.

Kroje pisma: Tilt Neon i Instrument Sans, licencja SIL OFL (`src/fonts/`).
