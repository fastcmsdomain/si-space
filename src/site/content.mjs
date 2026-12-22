/* Every text on the site, in Polish and English. The order here is the order of the cards. */
export const visuals = [
  {
    id: 'storm',
    pl: {
      name: 'Burza', line: 'Pioruny przeskakują do kursora, a dotknięcie sprowadza uderzenie z nieba.',
      about: 'Pole małych przewodników czeka na ładunek. Najbliższe z nich wysyłają w stronę kursora trzaskające łuki elektryczne, a część łuków przeskakuje dalej, do sąsiadów. Dobrze wygląda za krótkim, mocnym nagłówkiem.',
      move: 'Wyładowania podążają za kursorem i zapalają punkty wokół niego.', tap: 'Piorun uderza w kliknięte miejsce, sypie iskrami i wysyła falę światła.', idle: 'Łuki wędrują same, a co kilka sekund uderza piorun.',
      sound: 'Ruch wywołuje trzaski i podnosi wiatr. Kliknięcie to huk i grzmot, który odtacza się w dal.'
    },
    en: {
      name: 'Storm', line: 'Lightning jumps to the cursor, and a tap brings a strike down from the sky.',
      about: 'A field of small conductors waits for a charge. The nearest ones send crackling arcs towards the cursor, and some of those arcs hop on to their neighbours. It works well behind a short, strong headline.',
      move: 'The discharges follow the cursor and light the points around it.', tap: 'A bolt hits the spot you clicked, throws sparks and sends out a wave of light.', idle: 'The arcs wander on their own, and a bolt strikes every few seconds.',
      sound: 'Moving sets off static and lifts the wind. A click is a crack with thunder rolling away.'
    }
  },
  {
    id: 'hive',
    pl: {
      name: 'Ul', line: 'Sześciokątne kolumny wyrastają pod palcem, a po krawędziach plastra biegnie prąd.',
      about: 'Płaski plaster miodu zamienia się w trójwymiarowy krajobraz tam, gdzie jest kursor. Impulsy biegną dokładnie po krawędziach komórek, jak po ścieżkach układu scalonego. Pasuje do technologii, danych i energetyki.',
      move: 'Kolumny pod kursorem rosną i świecą, a za nim powoli opadają.', tap: 'Fala podnosi kolejne kręgi kolumn i wypuszcza serię impulsów.', idle: 'Wzniesienie spaceruje po plastrze, a impulsy pojawiają się co chwilę.',
      sound: 'Kolejne komórki pod kursorem grają szklane nuty: wyżej na ekranie to wyższy dźwięk. Kliknięcie gra wznoszącą się melodię.'
    },
    en: {
      name: 'Hive', line: 'Hexagonal columns rise under your finger while current runs along the comb.',
      about: 'A flat honeycomb turns into a three-dimensional landscape wherever the cursor is. Pulses travel exactly along the cell edges, like tracks on a circuit board. It suits technology, data and energy.',
      move: 'Columns under the cursor grow and glow, then slowly sink behind it.', tap: 'A wave lifts ring after ring of columns and releases a burst of pulses.', idle: 'The hill walks across the comb and new pulses keep appearing.',
      sound: 'The cells you cross play glassy notes: higher on the screen means a higher note. A click plays a rising run.'
    }
  },
  {
    id: 'prism',
    pl: {
      name: 'Pryzmat', line: 'Tafla z trójkątów ugina się pod kursorem i rozpryskuje po kliknięciu.',
      about: 'Sieć trójkątów zawieszona na sprężynach. Światło przesuwa się po niej powoli, a każda ścianka łapie je pod innym kątem. Po rozbiciu odłamki wracają na swoje miejsca. Pasuje do mody, muzyki i premier produktów.',
      move: 'Tafla rozstępuje się przed kursorem, a między wierzchołkami strzelają łuki.', tap: 'Trójkąty rozlatują się na boki, obracają i wracają na miejsce.', idle: 'Światło płynie po tafli, która co jakiś czas pęka i składa się na nowo.',
      sound: 'Ruch potrąca kryształowe dzwonki. Kliknięcie to brzęk pękającego szkła i narastający akord, gdy odłamki wracają.'
    },
    en: {
      name: 'Prism', line: 'A sheet of triangles bends under the cursor and shatters when you click.',
      about: 'A mesh of triangles hung on springs. Light moves across it slowly, and each facet catches it at its own angle. After it breaks, the shards return to their places. It suits fashion, music and product launches.',
      move: 'The sheet parts in front of the cursor and arcs fire between its corners.', tap: 'Triangles fly apart, spin and come back into place.', idle: 'Light flows over the sheet, which breaks and mends itself from time to time.',
      sound: 'Moving brushes crystal chimes. A click is the ring of breaking glass and a chord that swells as the shards return.'
    }
  },
  {
    id: 'strings',
    pl: {
      name: 'Struny', line: 'Harfa ze światła. Przeciągnij po niej, a każda struna zadrży w swoim kolorze.',
      about: 'Każda struna drga jak prawdziwa: miejsce szarpnięcia decyduje o kształcie fali, a drgania stopniowo cichną. Gdy dwie sąsiednie struny brzmią mocno, przeskakuje między nimi iskra. Pasuje do muzyki, wydarzeń i kultury.',
      move: 'Kursor szarpie struny, które przecina. Im szybciej, tym mocniej.', tap: 'Drgania rozchodzą się od dotkniętego miejsca na całą harfę.', idle: 'Niewidzialna ręka przesuwa się po strunach tam i z powrotem.',
      sound: 'Prawdziwy instrument: każda struna ma swoją nutę, niską po lewej i wysoką po prawej. Możesz na niej zagrać.'
    },
    en: {
      name: 'Strings', line: 'A harp made of light. Drag across it and every string rings in its own colour.',
      about: 'Each string moves like a real one: where you pluck it decides the shape of the wave, and the vibration slowly dies away. When two neighbours ring loudly, a spark jumps between them. It suits music, events and culture.',
      move: 'The cursor plucks the strings it crosses. The faster it moves, the harder they ring.', tap: 'The vibration spreads from that spot across the whole harp.', idle: 'An invisible hand moves back and forth over the strings.',
      sound: 'A real instrument: each string has its own note, low on the left and high on the right. You can play it.'
    }
  },
  {
    id: 'warp',
    pl: {
      name: 'Tunel', line: 'Lot przez rozżarzone bramy. Kursor steruje, a dotknięcie włącza dopalacz.',
      about: 'Kwadratowe bramy wyłaniają się z rozgrzanego wnętrza i mijają widza, a po narożnikach tunelu biegną wyładowania. Daje mocne poczucie ruchu do przodu. Pasuje do gier, sportu, motoryzacji i startów kampanii.',
      move: 'Koniec tunelu podąża za kursorem, a szybki ruch go obraca.', tap: 'Lot przyspiesza, iskry się wydłużają, wyładowań przybywa.', idle: 'Tunel skręca łagodnie i co jakiś czas przyspiesza.',
      sound: 'Sterowanie podnosi ton silnika i wywołuje świst mijanych bram. Kliknięcie to narastający ryk dopalacza.'
    },
    en: {
      name: 'Warp', line: 'A flight through glowing gates. The cursor steers and a tap fires the boost.',
      about: 'Square gates emerge from a molten core and pass the viewer while discharges run along the corners of the tunnel. It gives a strong sense of moving forward. It suits games, sport, cars and campaign launches.',
      move: 'The end of the tunnel follows the cursor, and a quick move spins it.', tap: 'The flight speeds up, the sparks stretch and the lightning multiplies.', idle: 'The tunnel turns gently and speeds up every so often.',
      sound: 'Steering raises the engine and sends gates whooshing past. A click is the rising roar of the boost.'
    }
  },
  {
    id: 'orbit',
    pl: {
      name: 'Orbita', line: 'Planeta z punktów, którą można zakręcić. Dotknięcie wysyła wyładowania przez cały glob.',
      about: 'Kula z setek świecących punktów, dwie orbity i wyładowania, które przeskakują nad powierzchnią najkrótszą drogą. Pasuje do firm działających międzynarodowo, sieci, logistyki i podróży.',
      move: 'Ruch kursora obraca planetę, a jej powierzchnia unosi się w jego stronę.', tap: 'Od wybranego punktu rozchodzi się fala, a łuki lecą na drugą stronę globu.', idle: 'Planeta obraca się powoli i wymienia sygnały między punktami.',
      sound: 'Kręcenie planetą stroi kosmiczny chór i wywołuje sygnały telemetrii. Kliknięcie to sonar z odległą odpowiedzią.'
    },
    en: {
      name: 'Orbit', line: 'A planet of points you can spin. A tap sends discharges across the globe.',
      about: 'A sphere of hundreds of glowing points, two orbits, and discharges that leap over the surface along the shortest route. It suits international companies, networks, logistics and travel.',
      move: 'Moving the cursor spins the planet, and its surface rises towards it.', tap: 'A wave spreads from the chosen point and arcs fly to the far side.', idle: 'The planet turns slowly and trades signals between its points.',
      sound: 'Spinning the planet tunes a cosmic choir and triggers telemetry bleeps. A click is a sonar ping with a distant reply.'
    }
  }
];

export const ui = {
  pl: {
    lang: 'pl', other: 'en', otherLabel: 'English', otherShort: 'EN',
    title: 'SI Space: neonowe wizualizacje na stronę',
    description: 'Sześć interaktywnych, neonowych wizualizacji, które reagują na mysz i dotyk. Pobierz jeden plik i dodaj go do swojej strony.',
    skip: 'Przejdź do treści', all: 'Wszystkie wizualizacje',
    h1: 'Neonowe tła, które reagują na każdy ruch',
    intro: 'Sześć animacji do Twojej strony. Włącz dźwięk, porusz kursorem albo dotknij ekranu.',
    cta: 'Zobacz wizualizacje', pause: 'Zatrzymaj animacje', resume: 'Wznów animacje', pauseOne: 'Zatrzymaj', resumeOne: 'Wznów',
    what: 'Co to jest', whatText: 'Zestaw gotowych wizualizacji rysowanych na żywo w przeglądarce. To nie są filmy, więc każdy odwiedzający widzi trochę inny obraz i sam na niego wpływa.',
    who: 'Dla kogo', whoText: 'Dla właścicieli stron, projektantów i agencji, którzy chcą mocnego pierwszego ekranu na stronie firmy, wydarzenia, produktu albo kampanii.',
    why: 'Po co', whyText: 'Ruch przyciąga wzrok, a reakcja na dłoń zatrzymuje na dłużej. Każda wizualizacja to jeden plik bez dodatkowych bibliotek, więc strona nie musi pobierać ciężkiego wideo.',
    pick: 'Wybierz wizualizację', open: 'Otwórz',
    download: 'Pobierz', downloadHtml: 'Pobierz stronę HTML', downloadJs: 'Pobierz skrypt JS', addLink: 'Jak dodać do strony',
    sound: 'Dźwięk', soundOn: 'Włącz dźwięk', soundOff: 'Wyłącz dźwięk',
    reacts: 'Jak reaguje', move: 'Ruch myszy lub palca', tap: 'Kliknięcie lub dotknięcie', idle: 'Gdy nikt nie dotyka',
    colours: 'Dopasuj kolory', coloursText: 'Zmianę od razu widać na górze strony i w kodzie do wklejenia. Pobrana strona HTML też będzie miała Twoje kolory.',
    colour: 'Kolor', background: 'Tło', reset: 'Przywróć kolory',
    add: 'Dodaj do swojej strony', step1: 'Pobierz skrypt i wgraj go na swój serwer.', step2: 'Wklej ten kod tam, gdzie ma być animacja. Popraw ścieżkę do pliku, jeśli leży w innym folderze.', step3: 'Ustaw wysokość elementu. Animacja sama wypełni całe miejsce. Jeśli nie chcesz przycisku dźwięku, usuń z kodu data-sound.',
    copy: 'Kopiuj kod', copied: 'Skopiowano', copyFail: 'Zaznacz kod i skopiuj go ręcznie',
    frame: 'Twój kreator stron nie przyjmuje skryptów? Pobierz stronę HTML, wgraj ją na serwer i osadź w ramce:',
    notes: 'Dźwięk jest zawsze wyłączony, dopóki odwiedzający sam go nie włączy. Animacja zatrzymuje się, gdy nie widać jej na ekranie. U osób, które w systemie ograniczyły ruch, pokazuje nieruchomy obraz i porusza się tylko w odpowiedzi na dotyk. Tekst i przyciski możesz umieścić nad animacją, nadal będą działać.',
    others: 'Zobacz pozostałe', by: 'Projekt SI Labs Digital', noCanvas: 'Ta wizualizacja wymaga włączonego JavaScriptu.',
  },
  en: {
    lang: 'en', other: 'pl', otherLabel: 'Polski', otherShort: 'PL',
    title: 'SI Space: neon visualisations for your website',
    description: 'Six interactive neon visualisations that react to mouse and touch. Download one file and add it to your website.',
    skip: 'Skip to content', all: 'All visualisations',
    h1: 'Neon backgrounds that react to every move',
    intro: 'Six animations for your website. Turn the sound on, then move the cursor or touch the screen.',
    cta: 'See the visualisations', pause: 'Pause animations', resume: 'Resume animations', pauseOne: 'Pause', resumeOne: 'Resume',
    what: 'What it is', whatText: 'A set of ready-made visualisations drawn live in the browser. They are not videos, so every visitor sees a slightly different picture and can change it.',
    who: 'Who it is for', whoText: 'For site owners, designers and agencies who want a strong first screen for a company, an event, a product or a campaign.',
    why: 'Why use it', whyText: 'Movement catches the eye, and a response to your hand makes people stay. Each visualisation is one file with no extra libraries, so your page does not have to load a heavy video.',
    pick: 'Choose a visualisation', open: 'Open',
    download: 'Download', downloadHtml: 'Download HTML page', downloadJs: 'Download JS script', addLink: 'How to add it',
    sound: 'Sound', soundOn: 'Turn sound on', soundOff: 'Turn sound off',
    reacts: 'How it reacts', move: 'Moving the mouse or a finger', tap: 'A click or a tap', idle: 'When nobody touches it',
    colours: 'Match your colours', coloursText: 'Changes show at the top of this page and in the code below straight away. The HTML page you download will use your colours too.',
    colour: 'Colour', background: 'Background', reset: 'Reset colours',
    add: 'Add it to your website', step1: 'Download the script and upload it to your server.', step2: 'Paste this code where the animation should appear. Change the file path if it sits in another folder.', step3: 'Set the height of the element. The animation fills all of it. If you do not want the sound button, remove data-sound from the code.',
    copy: 'Copy code', copied: 'Copied', copyFail: 'Select the code and copy it by hand',
    frame: 'Does your site builder block scripts? Download the HTML page, upload it to your server and embed it in a frame:',
    notes: 'Sound is always off until the visitor turns it on. The animation stops when it is off screen. For people who have reduced motion turned on, it shows a still picture and moves only in response to touch. You can place text and buttons over it and they will keep working.',
    others: 'See the others', by: 'Made by SI Labs Digital', noCanvas: 'This visualisation needs JavaScript turned on.',
  }
};
