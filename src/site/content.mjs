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
  // Six forces of nature: realistic scenes ("scene" in their files) with film music and a voice (src/voice).
  {
    id: 'supercell',
    pl: {
      name: 'Superkomórka', line: 'Wiatr. Obracająca się chmura burzowa opuszcza na równinę tornado, które idzie za Twoją ręką.',
      about: 'Pusta droga, linia słupów i chmura wielkości miasta, która kręci się nad głową. Lej wciąga kurz i szczątki, a w środku chmury błyska. Scena jest liczona na żywo, więc każde przejście trąby wygląda inaczej. Mogą wystąpić błyski światła.',
      move: 'Trąba powietrzna sunie w stronę kursora, a szybki ruch rozkręca wiatr.', tap: 'Piorun uderza w ziemię i rozświetla całą chmurę.', idle: 'Tornado wędruje po równinie, a w chmurze co jakiś czas błyska.',
      sound: 'Wycie wiatru, grzmoty i muzyka filmowa. Im mocniej się bawisz, tym więcej bębnów. Po dotknięciu odzywa się głos obserwatora burz.'
    },
    en: {
      name: 'Supercell', line: 'Wind. A turning storm cloud lowers a tornado onto the plain, and it follows your hand.',
      about: 'An empty road, a line of poles and a cloud the size of a city turning overhead. The funnel pulls in dust and debris while the cloud flickers inside. The scene is calculated live, so the tornado never passes the same way twice. It may contain flashes of light.',
      move: 'The tornado moves towards the cursor, and fast movement whips up the wind.', tap: 'Lightning strikes the ground and lights up the whole cloud.', idle: 'The tornado wanders across the plain and the cloud flickers now and then.',
      sound: 'Howling wind, thunder and film music. The harder you play, the more drums join in. After a tap you hear the voice of a storm spotter.'
    }
  },
  {
    id: 'wildfire',
    pl: {
      name: 'Pożar', line: 'Ogień. Nocą płonie las nad jeziorem, a wiatr z Twojej ręki niesie iskry nad wodą.',
      about: 'Czarne sosny stoją na tle ściany ognia, a wszystko odbija się w spokojnej wodzie. Płomienie, dym i odbicie są liczone na żywo. Nastrojowe tło dla filmu, gry, muzyki albo kampanii o ochronie lasów.',
      move: 'Ręka jest wiatrem. Pochyla płomienie i niesie iskry w swoją stronę.', tap: 'Ogień wybucha w dotkniętym miejscu i wyrzuca snop iskier.', idle: 'Las płonie powoli, a iskry unoszą się nad jeziorem.',
      sound: 'Trzask gałęzi, huk ognia i smyczki. Dotknięcie to podmuch płomieni, a po nim spokojny głos opowiada, co się dzieje.'
    },
    en: {
      name: 'Wildfire', line: 'Fire. A forest burns by a lake at night, and the wind from your hand carries embers over the water.',
      about: 'Black pines stand against a wall of fire, and all of it is mirrored in still water. The flames, the smoke and the reflection are calculated live. A moody background for a film, a game, music or a forest protection campaign.',
      move: 'Your hand is the wind. It bends the flames and carries the embers with it.', tap: 'Fire bursts out where you tap and throws up a sheaf of sparks.', idle: 'The forest burns slowly and embers drift over the lake.',
      sound: 'Cracking branches, the roar of fire and strings. A tap is a rush of flame, and then a calm voice tells you what is happening.'
    }
  },
  {
    id: 'tsunami',
    pl: {
      name: 'Tsunami', line: 'Woda. Za latarnią morską rośnie ściana wody, a Ty decydujesz, jak wysoko.',
      about: 'Wzburzone morze, mała latarnia i fala, przez którą prześwieca światło zachodu. Piana spływa po jej ścianie, a wiatr zrywa z grzbietu wodny pył. Pokazuje skalę żywiołu lepiej niż zdjęcie.',
      move: 'Kamera podąża za ręką, a szybki ruch podnosi falę.', tap: 'Fala uderza, rośnie i wyrzuca w niebo fontannę piany.', idle: 'Fala stoi nad latarnią i oddycha, a morze faluje.',
      sound: 'Głęboki szum oceanu, uderzenia wody i muzyka filmowa, która narasta razem z falą. Po dotknięciu mówi głos z brzegu.'
    },
    en: {
      name: 'Tsunami', line: 'Water. A wall of water rises behind a lighthouse, and you decide how high.',
      about: 'A rough sea, a small lighthouse and a wave with sunset light shining through it. Foam runs down its face and the wind tears spray from the crest. It shows the scale of nature better than a photograph.',
      move: 'The camera follows your hand, and fast movement lifts the wave.', tap: 'The wave surges, grows and throws a fountain of foam into the sky.', idle: 'The wave hangs over the lighthouse and breathes while the sea rolls.',
      sound: 'The deep rush of the ocean, breaking water and film music that grows with the wave. After a tap, a voice speaks from the shore.'
    }
  },
  {
    id: 'volcano',
    pl: {
      name: 'Wulkan', line: 'Ziemia. Rzeki lawy spływają po zboczu, a z krateru bije słup popiołu.',
      about: 'Góra otwiera się o zmierzchu. Lawa świeci w pęknięciach gruntu, popiół zasłania gwiazdy, a w jego wnętrzu przeskakują błyskawice. Mocny pierwszy ekran dla premiery, wydarzenia albo gry. Mogą wystąpić błyski światła.',
      move: 'Ręka obraca widok i przechyla słup popiołu.', tap: 'Erupcja. Krater wyrzuca bomby lawowe i piorun przebija popiół.', idle: 'Lawa płynie, a wulkan co jakiś czas pluje ogniem.',
      sound: 'Pomruk z głębi ziemi, wybuchy, spadające kamienie i ciężkie bębny. Po erupcji odzywa się głos narratora.'
    },
    en: {
      name: 'Volcano', line: 'Earth. Rivers of lava run down the slope while a column of ash pours from the crater.',
      about: 'The mountain opens at dusk. Lava glows in the cracked ground, ash hides the stars, and lightning jumps inside it. A powerful first screen for a launch, an event or a game. It may contain flashes of light.',
      move: 'Your hand turns the view and tilts the column of ash.', tap: 'An eruption. The crater throws out lava bombs and lightning cuts through the ash.', idle: 'The lava flows and the volcano spits fire now and then.',
      sound: 'A rumble from deep in the ground, explosions, falling rocks and heavy drums. After an eruption you hear the narrator.'
    }
  },
  {
    id: 'avalanche',
    pl: {
      name: 'Lawina', line: 'Lód. Cisza w wysokich górach, jedno dotknięcie i cały stok rusza w Twoją stronę.',
      about: 'Słoneczny zimowy dzień, skały, świerki na zboczu i chmura śnieżnego pyłu, która rośnie, aż zasłoni wszystko. Potem biel opada, góra znów jest cicha i wszystko zaczyna się od nowa. Pasuje do sportu, turystyki i zimowych kampanii.',
      move: 'Ręka kieruje lawiną i wiatrem, który niesie płatki śniegu.', tap: 'Stok pęka. Jeśli lawina już schodzi, robi się jeszcze większa.', idle: 'Lawiny schodzą same, jedna po drugiej, z chwilą ciszy pomiędzy.',
      sound: 'Wiatr na grani, suchy trzask pękającego śniegu i narastający huk. Spokojny głos mówi krótko, a potem znów jest cisza.'
    },
    en: {
      name: 'Avalanche', line: 'Ice. Silence in the high mountains, one tap, and the whole slope moves towards you.',
      about: 'A sunny winter day, rock, spruces on the slope and a cloud of powder snow that grows until it hides everything. Then the white settles, the mountain is quiet again and it all starts over. It suits sport, travel and winter campaigns.',
      move: 'Your hand steers the avalanche and the wind that carries the snowflakes.', tap: 'The slope breaks. If an avalanche is already on its way, it gets even bigger.', idle: 'Avalanches come down on their own, one after another, with a moment of silence between them.',
      sound: 'Wind on the ridge, the dry crack of breaking snow and a roar that keeps growing. A calm voice says a few words, and then it is quiet again.'
    }
  },
  {
    id: 'meteor',
    pl: {
      name: 'Meteoryt', line: 'Kosmos. Skała z kosmosu przecina Drogę Mleczną i spada za góry nad jeziorem.',
      about: 'Najpierw ogień rozświetla chmury i zbocza, potem za grzbietem wschodzi drugie słońce, a po niebie biegnie fala uderzeniowa. Jezioro odbija każdą sekundę. Dobre tło dla premiery, astronomii, gier i muzyki. Mogą wystąpić błyski światła.',
      move: 'Ręka porusza niebem i górami, a szybki ruch sprowadza deszcz spadających gwiazd.', tap: 'Meteoryt leci tam, gdzie dotkniesz, i uderza za górami.', idle: 'Co kilka sekund niebo przecina kolejna kula ognia.',
      sound: 'Nocna cisza, rozdzierane powietrze i uderzenie, które wraca echem od gór. Do tego orkiestra i głos obserwatora.'
    },
    en: {
      name: 'Meteor', line: 'Space. A rock from space cuts across the Milky Way and falls behind the mountains by a lake.',
      about: 'First the fire lights up the clouds and the slopes, then a second sun rises behind the ridge and a shock wave runs across the sky. The lake reflects every second of it. A good background for a launch, astronomy, games and music. It may contain flashes of light.',
      move: 'Your hand moves the sky and the mountains, and fast movement brings a shower of shooting stars.', tap: 'The meteor flies to where you tap and strikes behind the mountains.', idle: 'Another ball of fire crosses the sky every few seconds.',
      sound: 'Night silence, tearing air and an impact that echoes back from the mountains, with an orchestra and the voice of an observer.'
    }
  },
  // Seven for five fingers ("multi" in their files): "fingers" and "hold" describe what a whole hand does.
  {
    id: 'butterfly',
    pl: {
      name: 'Motyl', line: 'Efekt motyla na żywo. Drobny ruch palca i ze świetlnego pyłu wyrasta inne stworzenie.',
      about: 'Skrzydła rysuje dziwny atraktor, czyli wzór z teorii chaosu. O kształcie decydują cztery liczby, a każdy palec trzyma dwie z nich, więc nie da się dwa razy ułożyć tego samego motyla. Pasuje do nauki, technologii, kosmetyków i wydarzeń.',
      move: 'Pył zbiega się do palca i owija wokół niego, a skrzydła powoli zmieniają kształt.', tap: 'Motyl trzepocze i zaczyna zamieniać się w inny gatunek.', idle: 'Skrzydła falują i same szukają nowych kształtów.',
      fingers: 'Każdy palec zmienia inne liczby, więc pięć palców to pięć pokręteł jednocześnie.', hold: 'Skrzydła zwijają się w świetlny kokon. Gdy puścisz, rozsypują się i odrastają.',
      sound: 'Spokojny, dryfujący ambient. Kolejne palce dokładają bas, szklane dzwonki, arpeggio i cichy puls. Dotknięcie to trzepot i dzwonek.'
    },
    en: {
      name: 'Butterfly', line: 'The butterfly effect, live. Move a finger slightly and another creature grows from the glowing dust.',
      about: 'The wings are drawn by a strange attractor, a formula from chaos theory. Four numbers decide the shape and each finger holds two of them, so nobody can make the same butterfly twice. It suits science, technology, beauty and events.',
      move: 'The dust runs to your finger and winds around it while the wings slowly change shape.', tap: 'The butterfly flutters and starts turning into another species.', idle: 'The wings sway and look for new shapes on their own.',
      fingers: 'Each finger changes different numbers, so five fingers are five dials at once.', hold: 'The wings fold into a cocoon of light. Let go and they scatter, then grow back.',
      sound: 'Calm, drifting ambient. More fingers add bass, glass bells, an arpeggio and a quiet pulse. A tap is a flutter and a bell.'
    }
  },
  {
    id: 'pendula',
    pl: {
      name: 'Wahadła', line: 'Pięć podwójnych wahadeł wisi na pięciu palcach i maluje obraz, którego nikt nie przewidzi.',
      about: 'Podwójne wahadło to najprostsza maszyna, której ruchu nie da się przewidzieć. Tutaj każde ma na końcu pędzel i zostawia ślad na papierze. Farba powoli blaknie, więc obraz nigdy nie jest skończony. Pasuje do galerii, szkół, designu i warsztatów.',
      move: 'Wahadło wisi na Twoim palcu. Szarpnij, a zacznie wirować.', tap: 'Na papier leci kleks, a wahadła dostają pchnięcie.', idle: 'Wahadła malują same i nigdy się nie zatrzymują.',
      fingers: 'Każdy palec trzyma własne wahadło z własnym kolorem.', hold: 'Ramiona się skracają i wirują coraz szybciej. Gdy puścisz, farba pryska na wszystkie strony.',
      sound: 'Ciepły, drewniany ambient. Na kalimbie grają same wahadła, za każdym razem w innej kolejności. Dotknięcie to mokry plask farby.'
    },
    en: {
      name: 'Pendula', line: 'Five double pendulums hang from five fingers and paint a picture nobody can predict.',
      about: 'A double pendulum is the simplest machine whose movement cannot be predicted. Here each one carries a brush and leaves a trail on paper. The paint slowly fades, so the picture is never finished. It suits galleries, schools, design and workshops.',
      move: 'A pendulum hangs from your finger. Jerk it and it starts to whirl.', tap: 'A blot lands on the paper and the pendulums get a shove.', idle: 'The pendulums paint by themselves and never stop.',
      fingers: 'Each finger holds its own pendulum with its own colour.', hold: 'The arms shorten and spin faster and faster. Let go and paint flies everywhere.',
      sound: 'Warm, wooden ambient. The pendulums play the kalimba themselves, in a different order every time. A tap is a wet slap of paint.'
    }
  },
  {
    id: 'silk',
    pl: {
      name: 'Jedwab', line: 'Tkanina na wietrze, którą można złapać, naciągnąć i rozedrzeć pięcioma palcami.',
      about: 'Płachta jedwabiu utkana z tysięcy nitek, które ciągną się nawzajem jak w prawdziwej tkaninie. Światło ślizga się po fałdach, a rozdarcia po chwili się zrastają. Pasuje do mody, wnętrz, perfum i premier.',
      move: 'Palec chwyta materiał i ciągnie go za sobą. Pociągnij za mocno, a pęknie.', tap: 'Po tkaninie rozchodzi się fala.', idle: 'Wiatr porusza materiałem, a niewidzialna dłoń czasem go szarpie.',
      fingers: 'Każdy palec trzyma swój kawałek. Rozsuń je szybko, żeby rozedrzeć jedwab.', hold: 'Materiał zbiera się w węzeł. Gdy puścisz, wybucha i drze się w strzępy.',
      sound: 'Powolny ambient z szerokimi akordami. Naciąganie jedwabiu otwiera brzmienie, a każda pękająca nitka trzeszczy.'
    },
    en: {
      name: 'Silk', line: 'Cloth in the wind that you can grab, stretch and tear with five fingers.',
      about: 'A sheet of silk woven from thousands of threads that pull on one another as they do in real cloth. Light slides along the folds, and the tears mend after a moment. It suits fashion, interiors, perfume and launches.',
      move: 'Your finger catches the cloth and drags it along. Pull too hard and it rips.', tap: 'A wave runs through the fabric.', idle: 'The wind moves the cloth, and an invisible hand tugs at it now and then.',
      fingers: 'Each finger holds its own piece. Spread them quickly to tear the silk.', hold: 'The cloth gathers into a knot. Let go and it bursts into shreds.',
      sound: 'Slow ambient with wide chords. Stretching the silk opens up the sound, and every snapping thread crackles.'
    }
  },
  {
    id: 'ferro',
    pl: {
      name: 'Ferro', line: 'Czarna ciecz magnetyczna. Każdy palec to magnes, a pod nim rosną lśniące kolce.',
      about: 'Ferrofluid to ciecz, która jeży się w polu magnetycznym. Tutaj czarne lustro pełznie po stole laboratoryjnym, dzieli się, zlewa i odbija kolorowe światła studia. Pasuje do technologii, motoryzacji, zegarków i muzyki.',
      move: 'Ciecz goni magnes i stawia kolce tuż pod nim.', tap: 'Uderzenie odpycha krople i jeży całą powierzchnię.', idle: 'Magnesy krążą pod stołem, a krople nie mogą się zdecydować, za którym iść.',
      fingers: 'Pięć magnesów rozrywa plamę na pięć części, które walczą o krople.', hold: 'Wszystko zlewa się w jedną najeżoną kulę. Gdy puścisz, rozpryskuje się po stole.',
      sound: 'Mroczny ambient: głęboki bas i metal pocierany smyczkiem. Dotknięcie to gęsta kropla i dźwięk stali.'
    },
    en: {
      name: 'Ferro', line: 'Black magnetic liquid. Every finger is a magnet, and shiny spikes grow beneath it.',
      about: 'Ferrofluid is a liquid that bristles in a magnetic field. Here a black mirror creeps across a lab table, splits, merges and reflects the coloured lights of a studio. It suits technology, cars, watches and music.',
      move: 'The liquid chases the magnet and raises its spikes right under it.', tap: 'The blow pushes the drops away and makes the whole surface bristle.', idle: 'Magnets circle under the table and the drops cannot decide which one to follow.',
      fingers: 'Five magnets tear the pool into five parts that fight over the drops.', hold: 'Everything flows into one spiked ball. Let go and it splashes across the table.',
      sound: 'Dark ambient: a deep bass and bowed metal. A tap is a thick drop and the ring of steel.'
    }
  },
  {
    id: 'twister',
    pl: {
      name: 'Tornado', line: 'Każdy palec to trąba powietrzna. Porywa krowy, domy, samochody i jednego krasnala.',
      about: 'Spokojna wieś, dopóki nie dotkniesz ekranu. Trąby powietrzne wciągają wszystko, co stoi na ziemi, kręcą tym w powietrzu i wyrzucają z chmur. Krowy wracają na pastwisko całe i zdrowe. Pasuje do gier, kampanii z humorem i stron 404.',
      move: 'Tornado idzie za palcem, a im wyżej palec, tym jest większe.', tap: 'Uderza piorun i podrzuca wszystko wokół.', idle: 'Trąby same wędrują po polu i zbierają, co popadnie.',
      fingers: 'Pięć palców to pięć tornad, które wyrywają sobie zdobycz.', hold: 'Trąby łączą się w jedną ogromną. Gdy puścisz, wszystko leci prosto na Ciebie.',
      sound: 'Burzowy ambient: niskie smyczki, wiatr i odległy dzwon. Do tego grzmoty, łomot spadających rzeczy i oburzone krowy.'
    },
    en: {
      name: 'Twister', line: 'Every finger is a tornado. It takes cows, houses, cars and one garden gnome.',
      about: 'A quiet stretch of countryside until you touch the screen. The tornadoes pull in everything that stands on the ground, whirl it around and throw it out of the clouds. The cows return to the field safe and sound. It suits games, campaigns with a sense of humour and 404 pages.',
      move: 'The tornado follows your finger, and the higher the finger, the bigger it gets.', tap: 'Lightning strikes and tosses up everything around it.', idle: 'The tornadoes roam the field on their own and collect whatever they meet.',
      fingers: 'Five fingers are five tornadoes stealing from one another.', hold: 'The funnels join into one giant. Let go and everything flies straight at you.',
      sound: 'Stormy ambient: low strings, wind and a distant bell. On top of it thunder, the thud of falling things and indignant cows.'
    }
  },
  {
    id: 'fireworks',
    pl: {
      name: 'Fajerwerki', line: 'Północ nad jeziorem. Palce sypią iskrami, a każde dotknięcie wystrzeliwuje rakietę.',
      about: 'Dziewięć rodzajów fajerwerków nad małym miasteczkiem, odbitych w falującej wodzie. Bez huku pod oknami i bez wystraszonych psów. Pasuje do Nowego Roku, urodzin firmy, premier i podziękowań za zakup.',
      move: 'Palec jest zimnym ogniem i zostawia ślad z iskier.', tap: 'Rakieta leci dokładnie w to miejsce i wybucha.', idle: 'Pokaz trwa sam, w nieskończoność.',
      fingers: 'Pięć zimnych ogni w pięciu kolorach. Dotknij całą dłonią, a poleci pięć rakiet.', hold: 'Iskry zbiegają się w ognistą kulę. Gdy puścisz, zaczyna się wielki finał.',
      sound: 'Filmowy ambient z pozytywką nad wodą. Każda rakieta ma swój świst, huk i trzask.'
    },
    en: {
      name: 'Fireworks', line: 'Midnight over a lake. Your fingers shed sparks and every tap launches a rocket.',
      about: 'Nine kinds of firework above a small town, reflected in rippling water. No bangs under the window and no frightened dogs. It suits New Year, company birthdays, launches and thank-you pages.',
      move: 'Your finger is a sparkler and leaves a trail of sparks.', tap: 'A rocket flies to that exact spot and bursts.', idle: 'The show goes on by itself, without end.',
      fingers: 'Five sparklers in five colours. Tap with the whole hand and five rockets go up.', hold: 'The sparks rush into a ball of fire. Let go and the grand finale begins.',
      sound: 'Cinematic ambient with a music box over the water. Every rocket has its own whistle, boom and crackle.'
    }
  },
  {
    id: 'feedback',
    pl: {
      name: 'Sprzężenie', line: 'Kamera patrzy we własny ekran. Każdy palec to wir w obrazie, który połyka sam siebie.',
      about: 'Każda klatka powstaje z poprzedniej: obróconej, rozciągniętej i wyostrzonej. Z takiej pętli same wyrastają paski, spirale i labirynty, a mały ruch zmienia cały obraz. Pasuje do klubów, festiwali, okładek i odważnych marek.',
      move: 'Palec wkręca obraz wokół siebie. Im szybszy ruch, tym mocniejszy wir.', tap: 'Od palca biegnie pierścień, który zagina wzór.', idle: 'Obraz sam się miesza i nigdy się nie powtarza.',
      fingers: 'Pięć wirów kręci się w przeciwne strony i rozrywa wzór między sobą.', hold: 'Wiry zasysają obraz do środka. Gdy puścisz, wybucha na zewnątrz.',
      sound: 'Elektronika w stylu szkoły berlińskiej: sekwencer, który powoli zapomina własną melodię. Kolejne palce dokładają bas, drugi głos i rytm.'
    },
    en: {
      name: 'Feedback', line: 'A camera looks into its own screen. Every finger is a whirlpool in a picture that swallows itself.',
      about: 'Every frame is made from the last one, turned, stretched and sharpened. Stripes, spirals and mazes grow out of this loop on their own, and a small move changes the whole picture. It suits clubs, festivals, cover art and bold brands.',
      move: 'Your finger winds the picture around itself. The faster you move, the stronger the whirl.', tap: 'A ring runs out from your finger and bends the pattern.', idle: 'The picture stirs itself and never repeats.',
      fingers: 'Five whirlpools turn in opposite directions and tear the pattern between them.', hold: 'The whirlpools suck the picture in. Let go and it bursts outwards.',
      sound: 'Electronics in the Berlin school style: a sequencer that slowly forgets its own tune. More fingers add bass, a second voice and a beat.'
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
  },
  {
    id: 'medusa',
    pl: {
      name: 'Meduza', line: 'Elektryczna meduza ze światła płynie za Tobą, a dotknięta wypuszcza młode.',
      about: 'Żywe stworzenie z obcego oceanu. Płynie skurczami, jak prawdziwa meduza, a jej parzydełka ciągną się w prądzie i strzelają iskrami. Wokół unosi się plankton, który zapala się od ruchu. Pasuje do wellness, kosmetyków, nauki i muzyki.',
      move: 'Meduza płynie za kursorem, a parzydełka wyciągają się w jego stronę.', tap: 'Stworzenie rusza zrywem, rozbłyska i wypuszcza małe meduzy.', idle: 'Krąży spokojnie i pulsuje w rytmie oddechu.',
      sound: 'Ruch wywołuje bąbelki i odległe zawołania. Kliknięcie to pieśń przypominająca śpiew wieloryba.'
    },
    en: {
      name: 'Medusa', line: 'An electric jellyfish made of light swims after you and frees its young when touched.',
      about: 'A living creature from an alien ocean. It swims in pulses like a real jellyfish while its tentacles trail in the current and spark. Plankton around it lights up when disturbed. It suits wellness, beauty, science and music.',
      move: 'The jellyfish follows the cursor and its tentacles reach for it.', tap: 'It darts forward, flares up and releases small jellyfish.', idle: 'It wanders calmly, pulsing at the pace of breathing.',
      sound: 'Moving sets off bubbles and distant calls. A click is a song like that of a whale.'
    }
  },
  {
    id: 'horizon',
    pl: {
      name: 'Horyzont', line: 'Czarna dziura zagina światło własnego dysku. Nakarm ją gwiazdą.',
      about: 'Dysk rozgrzanej materii okrąża czarną dziurę, a światło zza niej wygina się nad i pod cieniem, tak jak przewiduje fizyka. Strona, która obraca się w Twoją stronę, świeci mocniej. Pasuje do technologii, filmu, gier i odważnych marek.',
      move: 'Kursor przechyla dysk: raz widzisz go z góry, raz z krawędzi.', tap: 'Rozrywasz gwiazdę, dziura ją połyka i po chwili wyrzuca dwa strumienie energii.', idle: 'Dysk wiruje, a jego materia powoli opada do środka.',
      sound: 'Każda nuta spada w dół, jakby wciągała ją grawitacja. Kliknięcie to długi wdech i potężny wybuch.'
    },
    en: {
      name: 'Horizon', line: 'A black hole bends the light of its own disc. Feed it a star.',
      about: 'A disc of hot matter circles a black hole, and the light behind it bends over and under the shadow, as physics predicts. The side turning towards you burns brighter. It suits technology, film, games and bold brands.',
      move: 'The cursor tilts the disc, from a view above to a view along its edge.', tap: 'You tear a star apart, the hole swallows it and then fires two jets of energy.', idle: 'The disc spins while its matter slowly falls in.',
      sound: 'Every note falls, as if gravity pulled it down. A click is a long breath in and a huge eruption.'
    }
  },
  {
    id: 'plasma',
    pl: {
      name: 'Plazma', line: 'Żywa ciecz narysowana samymi płynącymi liniami. Twój kursor jest jedną z kropli.',
      about: 'Krople energii łączą się i rozdzielają, a linie jak na mapie gór pokazują pole wokół nich. Linie cały czas wypływają na zewnątrz, więc obraz nigdy się nie powtarza. Pasuje do nauki, finansów, AI i muzyki elektronicznej.',
      move: 'Twoja kropla zlewa się z innymi, a między nimi przeskakują wyładowania.', tap: 'Fala uderzeniowa marszczy całe pole i odpycha krople.', idle: 'Krople dryfują, zderzają się i dzielą.',
      sound: 'Grasz jak na thereminie: wyżej na ekranie to wyższy ton. Kliknięcie to laser odbity echem.'
    },
    en: {
      name: 'Plasma', line: 'Living liquid drawn only with flowing lines. Your cursor is one of its drops.',
      about: 'Drops of energy merge and split, and lines like those on a mountain map show the field around them. The lines keep streaming outwards, so the picture never repeats. It suits science, finance, AI and electronic music.',
      move: 'Your drop merges with the others and lightning jumps between them.', tap: 'A shock wave ripples the whole field and pushes the drops away.', idle: 'The drops drift, collide and divide.',
      sound: 'You play it like a theremin: higher on the screen is a higher pitch. A click is a laser in echoes.'
    }
  },
  {
    id: 'flora',
    pl: {
      name: 'Flora', line: 'Kwiat, którego nikt nie skatalogował. Każde dotknięcie wyhoduje nowy gatunek.',
      about: 'Trójwymiarowy kwiat z tysięcy świecących włókien otwiera się, gdy zbliżasz rękę. Ma pięć gatunków o różnych płatkach i skręcie. Pasuje do mody, perfum, kosmetyków, restauracji i marek ekologicznych.',
      move: 'Kwiat otwiera się i pochyla do kursora, a pręciki iskrzą.', tap: 'Kwiat się zamyka, wyrzuca pyłek i rozkwita jako inny gatunek.', idle: 'Oddycha powoli i sam zmienia gatunki.',
      sound: 'Ruch budzi miękkie głosy. Kliknięcie to wdech i nowy akord dla nowego gatunku.'
    },
    en: {
      name: 'Flora', line: 'A flower no one has catalogued. Every tap grows a new species.',
      about: 'A three-dimensional flower woven from glowing threads opens as your hand comes near. It has five species with different petals and twists. It suits fashion, perfume, beauty, restaurants and green brands.',
      move: 'The flower opens and leans towards the cursor while its stamens spark.', tap: 'It folds up, throws out pollen and blooms as another species.', idle: 'It breathes slowly and changes species by itself.',
      sound: 'Moving wakes soft voices. A click is an inhale and a new chord for the new species.'
    }
  },
  {
    id: 'tesseract',
    pl: {
      name: 'Tesserakt', line: 'Bryły z czwartego wymiaru obracają się w naszym. Dotknięcie składa jedną w drugą.',
      about: 'To prawdziwa geometria czterowymiarowa: widzisz cień brył, które nie mieszczą się w naszej przestrzeni, dlatego wydają się przechodzić przez siebie. Są trzy: tesserakt, 24-komórka i pierścień pierścieni. Pasuje do technologii, architektury, krypto i nauki.',
      move: 'Ruch obraca bryłę w czterech wymiarach, a jej wierzchołki łączą się z kursorem łukami.', tap: 'Bryła wywraca się na lewą stronę i ustępuje miejsca następnej.', idle: 'Obraca się sama i co jakiś czas zmienia kształt.',
      sound: 'Ruch uderza w dzwony o nieziemskim brzmieniu. Kliknięcie to gong grany do przodu i wstecz.'
    },
    en: {
      name: 'Tesseract', line: 'Solids from the fourth dimension turn through ours. A tap folds one into the next.',
      about: 'This is real four-dimensional geometry: you see the shadow of solids that do not fit in our space, so they seem to pass through themselves. There are three: the tesseract, the 24-cell and a ring of rings. It suits technology, architecture, crypto and science.',
      move: 'Moving turns the solid in four dimensions, and arcs join its corners to the cursor.', tap: 'The solid turns inside out and gives way to the next one.', idle: 'It turns by itself and changes shape from time to time.',
      sound: 'Moving strikes bells with an unearthly tone. A click is a gong played forwards and backwards.'
    }
  },
  {
    id: 'tide',
    pl: {
      name: 'Przypływ', line: 'Opalowy ocean pod zaćmieniem. Woda wznosi się do ręki, a dotknięcie ściąga meteor.',
      about: 'Krajobraz obcej planety: fale mienią się perłowymi kolorami, a nad horyzontem wisi zaćmione słońce z ruchomą koroną. Pasuje do podróży, hoteli, nieruchomości, festiwali i stron z dużym nagłówkiem na niebie.',
      move: 'Pod kursorem rośnie wzniesienie wody z iskrzącym grzbietem.', tap: 'Meteor wpada do oceanu, bucha słup światła i rozchodzą się kręgi.', idle: 'Ocean faluje, a co kilka sekund spada meteor.',
      sound: 'Ruch podnosi szum fal i strąca szklane krople. Kliknięcie to świst, plusk i dzwon z głębin.'
    },
    en: {
      name: 'Tide', line: 'An opal ocean under an eclipse. The water rises to your hand, and a tap calls down a meteor.',
      about: 'A landscape on another planet: waves shimmer in pearly colours and an eclipsed sun with a moving crown hangs over the horizon. It suits travel, hotels, property, festivals and pages with a large headline in the sky.',
      move: 'A hill of water with a sparkling crest rises under the cursor.', tap: 'A meteor drops into the ocean, a column of light bursts out and rings spread.', idle: 'The ocean rolls, and a meteor falls every few seconds.',
      sound: 'Moving lifts the surf and shakes off drops of glass. A click is a whistle, a splash and a bell from the deep.'
    }
  },
  {
    id: 'metropolis',
    pl: {
      name: 'Metropolia', line: 'Nieskończone miasto nocą. Wieżowce rosną pod palcem, a dotknięcie odcina prąd.',
      about: 'Trójwymiarowe miasto przesuwa się bez końca: bryły z oknami, ulice z ruchem i maszty z czerwonymi światłami. Pasuje do nieruchomości, budownictwa, inteligentnych miast, transportu i fintechu.',
      move: 'Reflektor podąża za kursorem, a budynki pod nim rosną i zapalają okna.', tap: 'Piorun gasi miasto falą, po czym światła wracają dzielnica po dzielnicy.', idle: 'Miasto płynie, samochody jeżdżą, a prąd czasem znika.',
      sound: 'Ruch gra linię basu, nuta po nucie. Kliknięcie to awaria zasilania i powrót całej sieci.'
    },
    en: {
      name: 'Metropolis', line: 'An endless city at night. Towers rise under your finger, and a tap cuts the power.',
      about: 'A three-dimensional city glides past without end: solid towers with windows, streets with traffic and masts with beacons. It suits property, construction, smart cities, transport and fintech.',
      move: 'A searchlight follows the cursor, and the buildings below it grow and light up.', tap: 'Lightning blacks out the city in a wave, then the lights return block by block.', idle: 'The city glides by, cars drive, and now and then the power fails.',
      sound: 'Moving plays a bass line, note by note. A click is a power cut and the whole grid coming back.'
    }
  },
  {
    id: 'cipher',
    pl: {
      name: 'Szyfr', line: 'Zamek obcej cywilizacji. Obracaj pierścienie ręką, a dotknięcie otworzy bramę.',
      about: 'Sześć pierścieni z wymyślonym alfabetem unosi się na różnych głębokościach wokół oka, które na Ciebie patrzy. Po każdym otwarciu powstają nowe znaki. Pasuje do cyberbezpieczeństwa, gier, escape roomów, muzeów i AI.',
      move: 'Pierścień pod kursorem obraca się razem z Twoją ręką, jak tarcza sejfu.', tap: 'Pierścienie blokują się po kolei, brama się otwiera, a znaki lecą w Twoją stronę.', idle: 'Mechanizm przestawia się sam, ząb po zębie.',
      sound: 'Każdy ząb to tyknięcie, inne na każdym pierścieniu. Kliknięcie to sześć rygli i śpiew bramy.'
    },
    en: {
      name: 'Cipher', line: 'A lock from another civilisation. Turn its rings by hand, and a tap opens the gate.',
      about: 'Six rings carrying an invented alphabet float at different depths around an eye that watches you. New letters are created after every opening. It suits cybersecurity, games, escape rooms, museums and AI.',
      move: 'The ring under the cursor turns with your hand, like the dial of a safe.', tap: 'The rings lock one after another, the gate opens and letters fly towards you.', idle: 'The mechanism shifts by itself, notch by notch.',
      sound: 'Every notch is a tick, different on each ring. A click is six bolts and the singing of the gate.'
    }
  },
  {
    id: 'kaleido',
    pl: {
      name: 'Kalejdoskop', line: 'Ty malujesz, szesnaście luster powtarza. Każdy ruch tworzy mandalę.',
      about: 'Obraz powstaje z Twoich ruchów i cały czas zapada się w głąb, więc nigdy nie wygląda dwa razy tak samo. Pasuje do sztuki, mody, festiwali, jogi i produktów dla dzieci.',
      move: 'Kursor jest pędzlem. Szybszy ruch daje grubszą linię.', tap: 'W szesnastu miejscach naraz rozkwita wzór i zmienia się kierunek obrotu.', idle: 'Sześć niewidzialnych pędzli maluje samo.',
      sound: 'Każda nuta ma lustrzane odbicie po drugiej stronie. Kliknięcie gra melodię w górę i w dół naraz.'
    },
    en: {
      name: 'Kaleido', line: 'You paint and sixteen mirrors repeat. Every move makes a mandala.',
      about: 'The picture is made from your movements and keeps sinking into the depth, so it never looks the same twice. It suits art, fashion, festivals, yoga and products for children.',
      move: 'The cursor is a brush. A faster move gives a thicker line.', tap: 'A pattern blooms in sixteen places at once and the rotation changes direction.', idle: 'Six invisible brushes paint by themselves.',
      sound: 'Every note has a reflection on the other side. A click plays a tune up and down at once.'
    }
  },
  {
    id: 'ink',
    pl: {
      name: 'Atrament', line: 'Fluorescencyjny barwnik w ciemnej wodzie. Zamieszaj go palcem.',
      about: 'To prawdziwa symulacja cieczy: barwniki mieszają się, zawijają w wiry i lśnią jak farba. Pasuje do kosmetyków, drukarni, sztuki, napojów i marek, które chcą miękkiego, luksusowego tła.',
      move: 'Ręka porusza wodę i zostawia smugę koloru.', tap: 'Kapsuła barwnika wybucha i rozchodzi się w wirach.', idle: 'Pięć źródeł powoli dosypuje koloru.',
      sound: 'Ruch brzmi jak palec na brzegu kieliszka. Kliknięcie to łyk głębokiej wody i obłok oddechu.'
    },
    en: {
      name: 'Ink', line: 'Fluorescent dye in dark water. Stir it with your finger.',
      about: 'This is a real fluid simulation: dyes mix, curl into whirls and shine like wet paint. It suits beauty, printing, art, drinks and brands that want a soft, luxurious background.',
      move: 'Your hand moves the water and leaves a trail of colour.', tap: 'A capsule of dye bursts and spreads in whirls.', idle: 'Five springs slowly feed in colour.',
      sound: 'Moving sounds like a finger on the rim of a glass. A click is a gulp of deep water and a cloud of breath.'
    }
  },
  {
    id: 'cranes',
    pl: {
      name: 'Żurawie', line: 'Papierowy świat o zmierzchu. Stado origami leci za Twoją ręką.',
      about: 'Góry z dartego papieru stoją w pięciu warstwach, a między nimi latają złożone żurawie, na których zmienia się światło. Spokojniejsza niż reszta. Pasuje do turystyki, wydawnictw, fundacji, edukacji i hoteli.',
      move: 'Stado leci za kursorem, a warstwy krajobrazu przesuwają się w głąb.', tap: 'Garść papieru leci w górę i sama składa się w nowe ptaki.', idle: 'Żurawie krążą nad górami.',
      sound: 'Ruch trąca struny w japońskiej skali i porusza skrzydłami. Kliknięcie to szelest papieru i flet.'
    },
    en: {
      name: 'Cranes', line: 'A paper world at dusk. A flock of origami follows your hand.',
      about: 'Mountains of torn paper stand in five layers, and folded cranes fly between them, catching the light as they turn. It is calmer than the rest. It suits tourism, publishers, charities, education and hotels.',
      move: 'The flock follows the cursor while the layers of the landscape shift in depth.', tap: 'A handful of paper flies up and folds itself into new birds.', idle: 'The cranes circle over the mountains.',
      sound: 'Moving plucks strings in a Japanese scale and stirs the wings. A click is a rustle of paper and a flute.'
    }
  },
  {
    id: 'marbles',
    pl: {
      name: 'Kule', line: 'Błyszczące planety z prawdziwą wagą. Każde zderzenie gra nutę.',
      about: 'Lakierowane, szklane i pasiaste kule skupiają się wokół Twojego światła, zderzają i toczą po sobie zgodnie z fizyką. Pasuje do zabawek, słodyczy, sklepów, aplikacji i wesołych marek.',
      move: 'Kursor jest lampą i magnesem: oświetla kule i rozpycha je na boki.', tap: 'Wybuch rozrzuca kule po ekranie i dokłada trzy nowe.', idle: 'Kule krążą za powoli wędrującym światłem.',
      sound: 'Melodię tworzą zderzenia: małe kule brzmią wysoko, duże nisko. Kliknięcie to huk i deszcz nut.'
    },
    en: {
      name: 'Marbles', line: 'Polished planets with real weight. Every knock plays a note.',
      about: 'Lacquered, glass and striped balls gather around your light, collide and roll over one another by the laws of physics. It suits toys, sweets, shops, apps and cheerful brands.',
      move: 'The cursor is a lamp and a magnet: it lights the balls and pushes them aside.', tap: 'A blast scatters the balls across the screen and adds three new ones.', idle: 'The balls drift after a slowly wandering light.',
      sound: 'The collisions make the music: small balls ring high, large ones low. A click is a boom and a shower of notes.'
    }
  },
  {
    id: 'rave',
    pl: {
      name: 'Rave', line: 'Hala o czwartej rano. Lasery gonią Twoją rękę, a tłum skacze do stopy.',
      about: 'Siedem projektorów, ściana świateł, dym i trzy rzędy ludzi z rękami w górze. Układ laserów zmienia się co kilka taktów. Pasuje do klubów, festiwali, premier i wydarzeń.',
      move: 'Lasery celują w kursor, a ludzie pod nim skaczą wyżej.', tap: 'Narastający szum i drop: snop świateł, zimny dym i konfetti.', idle: 'Lasery przeczesują halę same.',
      sound: 'Techno, 132 uderzenia na minutę. Wysokość ręki otwiera filtr syntezatora.'
    },
    en: {
      name: 'Rave', line: 'A warehouse at four in the morning. Lasers chase your hand and the crowd jumps to the kick.',
      about: 'Seven projectors, a wall of lights, smoke and three rows of people with their hands up. The laser pattern changes every few bars. It suits clubs, festivals, launches and events.',
      move: 'The lasers aim at the cursor and the people below it jump higher.', tap: 'A riser and a drop: a burst of light, cold smoke and confetti.', idle: 'The lasers sweep the hall by themselves.',
      sound: 'Techno at 132 beats per minute. The height of your hand opens the synth filter.'
    }
  },
  {
    id: 'glitch',
    pl: {
      name: 'Usterka', line: 'Obraz kontrolny, który rozrywasz ręką. Próbuje się naprawić, ale mu nie pozwalasz.',
      about: 'Telewizyjna plansza rozpada się na bloki, paski i osobne kolory, a potem powoli wraca do siebie. Pasuje do gier, mody ulicznej, agencji kreatywnych i stron z błędem 404.',
      move: 'Ciągniesz za sobą kawałki obrazu i rozmazujesz je po ekranie.', tap: 'Całkowita awaria: pasy uciekają na boki, a dane wysypują się na zewnątrz.', idle: 'Obraz drży i rwie się w rytmie.',
      sound: 'Połamana elektronika, 140 uderzeń na minutę. Każdy takt jest inny.'
    },
    en: {
      name: 'Glitch', line: 'A test card you tear apart by hand. It tries to heal, but you never let it.',
      about: 'A television test card breaks into blocks, bands and separate colours, then slowly recovers. It suits games, streetwear, creative agencies and 404 pages.',
      move: 'You drag pieces of the picture along and smear them across the screen.', tap: 'A full crash: bands slide sideways and raw data spills out.', idle: 'The picture shivers and tears in rhythm.',
      sound: 'Broken electronica at 140 beats per minute. No two bars are the same.'
    }
  },
  {
    id: 'acid',
    pl: {
      name: 'Acid', line: 'Szachownica, która nie chce leżeć płasko, i zdecydowanie za dużo uśmiechów.',
      about: 'Podłoga wybrzusza się pod kursorem, a buźki skaczą, topią się i wodzą za Tobą wzrokiem. Pasuje do barów, napojów, muzyki, naklejek i marek z poczuciem humoru.',
      move: 'Podłoga puchnie pod ręką i odpycha buźki.', tap: 'Fala biegnie przez szachownicę i wyskakuje sześć nowych twarzy.', idle: 'Buźki odbijają się bez przerwy.',
      sound: 'Acid house, 124 uderzenia na minutę. Ręka kręci dwiema gałkami: w górę i w dół to filtr, na boki rezonans.'
    },
    en: {
      name: 'Acid', line: 'A chequered floor that refuses to lie flat, and far too many smiles.',
      about: 'The floor bulges under the cursor while the faces bounce, melt and follow you with their eyes. It suits bars, drinks, music, stickers and brands with a sense of humour.',
      move: 'The floor swells under your hand and shoves the faces away.', tap: 'A wave runs through the squares and six new faces jump out.', idle: 'The faces never stop bouncing.',
      sound: 'Acid house at 124 beats per minute. Your hand turns two knobs: up and down is the filter, sideways is the resonance.'
    }
  },
  {
    id: 'vinyl',
    pl: {
      name: 'Winyl', line: 'Ogromna płyta do skreczowania i cały sklep innych, które latają dookoła.',
      about: 'Dźwięk wyrasta z rowków w postaci słupków, a kolorowe płyty koziołkują w powietrzu. Pasuje do sklepów muzycznych, radia, DJ-ów, kawiarni i marek w stylu retro.',
      move: 'Kręcisz płytą ręką, do przodu i do tyłu.', tap: 'Siedem płyt wylatuje spod palca, a główna rusza w drugą stronę.', idle: 'Płyta gra spokojnie, a pozostałe dryfują.',
      sound: 'Breakbeat, 104 uderzenia na minutę. Skrecz piszczy tym wyżej, im szybciej kręcisz.'
    },
    en: {
      name: 'Vinyl', line: 'One enormous record to scratch, and a whole shop of others flying around it.',
      about: 'Sound rises from the grooves as coloured bars while other records tumble through the air. It suits record shops, radio, DJs, cafés and brands with a retro feel.',
      move: 'You turn the record by hand, forwards and backwards.', tap: 'Seven records fly out from under your finger and the big one spins the other way.', idle: 'The record plays calmly and the others drift.',
      sound: 'Breakbeat at 104 beats per minute. The faster you turn, the higher the scratch squeals.'
    }
  },
  {
    id: 'riot',
    pl: {
      name: 'Krzyk', line: 'Plakat, który wrzeszczy. Wielkie litery rozpychają się w stronę Twojej ręki.',
      about: 'Rzędy słów pędzą w przeciwne strony, a ich wysokość skacze z każdym uderzeniem. Same litery, żadnych obrazków. Pasuje do kampanii, koncertów, portfolio i odważnych marek.',
      move: 'Rząd pod kursorem rośnie i zabiera miejsce innym.', tap: 'Dziura w plakacie, wstrząs i litery lecące na wszystkie strony.', idle: 'Słowa pędzą i zmieniają się co kilka uderzeń.',
      sound: 'Drum and bass, 174 uderzenia na minutę. Ręka wykręca bas, a kliknięcie cofa płytę.'
    },
    en: {
      name: 'Riot', line: 'A poster that shouts. Giant letters shove their way towards your hand.',
      about: 'Rows of words race in opposite directions and change height on every beat. Only type, no pictures. It suits campaigns, concerts, portfolios and brave brands.',
      move: 'The row under the cursor grows and takes room from the others.', tap: 'A hole in the poster, a shake and letters flying everywhere.', idle: 'The words race on and change every few beats.',
      sound: 'Drum and bass at 174 beats per minute. Your hand bends the bass and a click rewinds the record.'
    }
  },
  {
    id: 'collider',
    pl: {
      name: 'Zderzacz', line: 'Atrament na białym papierze. Cząstki kręcą spirale i zostawiają ślady.',
      about: 'Jedyna jasna wizualizacja w zestawie, zbudowana jak wykres z laboratorium fizyki. Pasuje do nauki, uczelni, badań, technologii i stron z białym tłem.',
      move: 'Każdy ruch wyrzuca kolejne cząstki, a szybszy ruch wyrzuca je dalej.', tap: 'Zderzenie: dziewięćdziesiąt śladów naraz i słupki energii na pierścieniu.', idle: 'Detektor obraca się i łapie pojedyncze cząstki.',
      sound: 'Psytrance, 145 uderzeń na minutę. Bas galopuje, a melodia wspina się razem z ręką.'
    },
    en: {
      name: 'Collider', line: 'Ink on white paper. Particles curl into spirals and leave their tracks behind.',
      about: 'The only light one in the set, drawn like a chart from a physics laboratory. It suits science, universities, research, technology and sites with a white background.',
      move: 'Every move throws out more particles, and a faster move throws them further.', tap: 'A collision: ninety tracks at once and bars of energy around the ring.', idle: 'The detector turns and catches single particles.',
      sound: 'Psytrance at 145 beats per minute. The bass gallops and the melody climbs with your hand.'
    }
  },
  {
    id: 'coral',
    pl: {
      name: 'Koral', line: 'Chemia, która rośnie. Karmisz ją ręką, a ona rysuje żywe labirynty.',
      about: 'To symulacja reakcji dwóch substancji, takiej samej, jaka rysuje cętki i paski na skórze zwierząt. Wzór nigdy się nie powtarza. Pasuje do biotechnologii, kosmetyków, zdrowia i sztuki.',
      move: 'Pod kursorem kiełkują nowe kształty i pada światło.', tap: 'Wypalasz dziurę, która zarasta od środka.', idle: 'Labirynt powoli rośnie i pełznie.',
      sound: 'Dub techno, 118 uderzeń na minutę. Jeden głęboki akord ginie w niekończącym się echu.'
    },
    en: {
      name: 'Coral', line: 'Chemistry that grows. You feed it by hand and it draws living mazes.',
      about: 'This simulates two reacting substances, the same process that draws spots and stripes on animal skin. The pattern never repeats. It suits biotech, beauty, health and art.',
      move: 'New shapes sprout under the cursor and light falls on them.', tap: 'You burn a hole that grows back from the middle.', idle: 'The maze slowly grows and creeps.',
      sound: 'Dub techno at 118 beats per minute. One deep chord disappears into an endless echo.'
    }
  },
  {
    id: 'arcade',
    pl: {
      name: 'Automat', line: 'Wojna na monety w wielkich pikselach. Twoja ręka jest statkiem.',
      about: 'Prawdziwa mała gra: fale najeźdźców, bossowie, punkty i seria trafień. Pasuje do gier, konkursów, stron 404, programistów i każdego, kto pamięta salony gier.',
      move: 'Statek leci za kursorem i strzela do rytmu.', tap: 'Superbomba czyści ekran i sypie punktami.', idle: 'Statek gra sam ze sobą.',
      sound: 'Chiptune, 150 uderzeń na minutę, trzy głosy starej konsoli. Wysokość ręki wybiera melodię.'
    },
    en: {
      name: 'Arcade', line: 'A coin-operated war in big square pixels. Your hand is the ship.',
      about: 'A real little game: waves of invaders, bosses, points and a hit streak. It suits games, competitions, 404 pages, developers and anyone who remembers arcades.',
      move: 'The ship follows the cursor and fires to the beat.', tap: 'A smart bomb clears the screen and showers you with points.', idle: 'The ship plays by itself.',
      sound: 'Chiptune at 150 beats per minute, three voices of an old console. The height of your hand picks the tune.'
    }
  },
  {
    id: 'eyes',
    pl: {
      name: 'Oczy', line: 'Cała ściana oczu i każde patrzy na Ciebie.',
      about: 'Duże, małe, kocie i podwójne. Mrugają do rytmu, a źrenice pulsują z basem. Pasuje do optyków, sztuki, dziecięcych marek, festiwali i Halloween.',
      move: 'Wszystkie śledzą kursor, a najbliższe otwierają się szeroko.', tap: 'Strach rozchodzi się falą: mrugnięcie, przekrwienie i panika.', idle: 'Oczy rozglądają się i mrugają.',
      sound: 'Dubstep, 140 uderzeń na minutę. Im dalej w prawo, tym szybciej faluje bas.'
    },
    en: {
      name: 'Eyes', line: 'A whole wall of eyes, and every one is looking at you.',
      about: 'Big, small, catlike and doubled. They blink in time and their pupils pulse with the bass. It suits opticians, art, children’s brands, festivals and Halloween.',
      move: 'They all follow the cursor, and the nearest open wide.', tap: 'Fright spreads in a wave: a blink, red veins and panic.', idle: 'The eyes look around and blink.',
      sound: 'Dubstep at 140 beats per minute. The further right you go, the faster the bass wobbles.'
    }
  },
  {
    id: 'noodles',
    pl: {
      name: 'Makaron', line: 'Błyszczące rurki, które wiją się bez końca i nie zostawiają wolnego miejsca.',
      about: 'Paski, gradienty i koraliki układają się warstwa na warstwie, a każda rurka ma oczy. Pasuje do jedzenia, zabawek, aplikacji, mody i wesołych sklepów.',
      move: 'Rurki pełzną do kursora i owijają się wokół niego.', tap: 'Trzynaście nowych rurek wyskakuje z jednego miejsca.', idle: 'Rurki wędrują i zamalowują ekran.',
      sound: 'Future bass, 150 uderzeń na minutę. Szerokie akordy łapią oddech z każdym uderzeniem stopy.'
    },
    en: {
      name: 'Noodles', line: 'Glossy tubes that wriggle without end and leave no empty space.',
      about: 'Stripes, gradients and beads pile up layer on layer, and every tube has eyes. It suits food, toys, apps, fashion and cheerful shops.',
      move: 'The tubes crawl to the cursor and wind around it.', tap: 'Thirteen new tubes burst out of one spot.', idle: 'The tubes wander and paint over the screen.',
      sound: 'Future bass at 150 beats per minute. Wide chords gasp with every kick.'
    }
  },
  {
    id: 'backrooms',
    pl: {
      name: 'Backrooms', line: 'Niekończące się puste pokoje. Przesuń palcem, żeby iść dalej.',
      about: 'Labirynt bez końca i bez wyjścia: żółte biuro, garaż, tunele z rurami, baseny, hotel i czerwony korytarz. Każde przejście jest inne, bo pokoje powstają w trakcie marszu. Pasuje do gier, escape roomów, filmów, Halloween i stron 404.',
      move: 'Przesuń w górę, żeby iść naprzód, w dół, żeby zawrócić, a w bok, żeby skręcić. Myszą przeciągnij z wciśniętym przyciskiem, a przed kamerą machnij dłonią w wybraną stronę. Ściana przenosi na inny poziom.', tap: 'Dotknięcie z boku, u góry lub u dołu to krok w tę stronę. Dotknięcie środka gasi światło, a w głębi korytarza czasem ktoś stoi.', idle: 'Kamera wędruje sama tylko do pierwszego ruchu. Potem czeka na Ciebie.',
      sound: 'Same efekty, bez muzyki: buczenie świetlówek, kroki po wykładzinie, betonie, metalu i wodzie, krople, rury i odległe drzwi.',
      // Shown over the picture until the visitor starts: [heading, text], the warning first.
      info: { label: 'Informacje i ostrzeżenie', close: 'Rozumiem, wchodzę', parts: [
        ['Uwaga', 'Może zaskoczyć i zestresować: gasnące i migające światło, nagłe zakłócenia obrazu, niepokojące dźwięki i postać w ciemności. Nie włączaj przy padaczce fotogennej. Jeśli poczujesz się źle, zatrzymaj animację lub zamknij stronę.'],
        ['Co to jest', 'Spacer po labiryncie pustych pokoi, który nie ma końca.'],
        ['Jak chodzić', 'Przesuń palcem albo dotknij z wybranej strony. Przed kamerą machnij dłonią. Ściana prowadzi na inny poziom, a dotknięcie środka gasi światło.'],
        ['Dla kogo', 'Dla fanów grozy i gier. Nie dla małych dzieci ani osób wrażliwych na straszne sceny.']] }
    },
    en: {
      name: 'Backrooms', line: 'Empty rooms without end. Swipe to walk on.',
      about: 'A maze with no end and no exit: the yellow office, a garage, pipe tunnels, pools, a hotel and a red corridor. Every walk is different, because the rooms appear as you go. It suits games, escape rooms, films, Halloween and 404 pages.',
      move: 'Swipe up to walk ahead, down to turn back, and sideways to take a turn. With a mouse, hold the button and drag. In front of the camera, wave your hand that way. A wall takes you to another level.', tap: 'A tap at the side, top or bottom is a step that way. A tap in the middle puts out the lights, and sometimes somebody is standing down the hall.', idle: 'The camera wanders by itself only until your first move. After that it waits for you.',
      sound: 'Effects only, no music: humming lamps, footsteps on carpet, concrete, metal and water, drips, pipes and distant doors.',
      info: { label: 'Info and warning', close: 'I understand, let me in', parts: [
        ['Warning', 'This may startle or stress you: failing and flickering lights, sudden picture glitches, unsettling sounds and a figure in the dark. Do not use it if you have photosensitive epilepsy. If you feel unwell, press Pause or close the page.'],
        ['What it is', 'A walk through a maze of empty rooms that never ends.'],
        ['How to walk', 'Swipe, or tap the side you want to go. In front of the camera, wave your hand. A wall leads to another level, and a tap in the middle puts out the lights.'],
        ['Who it is for', 'Fans of horror and games. Not for young children or anyone sensitive to scary scenes.']] }
    }
  }
];

export const ui = {
  pl: {
    lang: 'pl', other: 'en', otherLabel: 'English', otherShort: 'EN',
    title: 'SI Space: darmowe interaktywne animacje na stronę WWW', locale: 'pl_PL',
    titleTail: 'darmowa animacja na stronę WWW', metaTail: 'Darmowa interaktywna animacja z dźwiękiem na stronę: jeden plik JavaScript, licencja MIT.', shareAlt: 'interaktywna animacja z SI Space', homeAlt: 'Mozaika kolorowych animacji z SI Space',
    description: 'Czterdzieści dwie darmowe, interaktywne animacje z dźwiękiem na stronę WWW. Reagują na mysz i dotyk. Jeden plik JavaScript, licencja MIT.',
    skip: 'Przejdź do treści', all: 'Wszystkie wizualizacje',
    h1: 'Neonowe tła, które reagują na każdy ruch',
    intro: 'Czterdzieści dwie animacje z dźwiękiem do Twojej strony. Włącz dźwięk, porusz kursorem albo dotknij ekranu.',
    cta: 'Zobacz wizualizacje', pause: 'Zatrzymaj animacje', resume: 'Wznów animacje', pauseOne: 'Zatrzymaj', resumeOne: 'Wznów',
    pauseShort: 'Stop', resumeShort: 'Start', handShort: 'Ręka', addShort: 'Kod', down: 'Opis i kod',
    what: 'Co to jest', whatText: 'Zestaw gotowych wizualizacji rysowanych na żywo w przeglądarce. To nie są filmy, więc każdy odwiedzający widzi trochę inny obraz i sam na niego wpływa.',
    who: 'Dla kogo', whoText: 'Dla właścicieli stron, projektantów i agencji, którzy chcą mocnego pierwszego ekranu na stronie firmy, wydarzenia, produktu albo kampanii.',
    why: 'Po co', whyText: 'Ruch przyciąga wzrok, a reakcja na dłoń zatrzymuje na dłużej. Każda wizualizacja to jeden plik bez dodatkowych bibliotek, więc strona nie musi pobierać ciężkiego wideo.',
    pick: 'Wybierz wizualizację', open: 'Otwórz',
    download: 'Pobierz', downloadHtml: 'Pobierz stronę HTML', downloadJs: 'Pobierz skrypt JS', addLink: 'Jak dodać do strony',
    sound: 'Dźwięk', soundOn: 'Włącz dźwięk', soundOff: 'Wyłącz dźwięk',
    handOn: 'Steruj ręką', handOff: 'Wyłącz kamerę', hand: 'Dłoń przed kamerą',
    fingers: 'Pięć palców', hold: 'Przytrzymanie, szczypnięcie wszystkimi palcami lub pięść',
    handMany: 'Włącz „Steruj ręką” u góry strony i pokaż dłoń. Każdy podniesiony palec działa jak palec na ekranie. Zaciśnij pięść, żeby wszystko zebrać, i otwórz dłoń, żeby puścić. Zetknięcie kciuka z palcem wskazującym to kliknięcie. Obraz z kamery jest analizowany tylko w Twojej przeglądarce. Nigdzie go nie wysyłamy ani nie zapisujemy.',
    handManyOn: 'Podnieś od jednego do pięciu palców. Zaciśnij pięść i otwórz dłoń.',
    handText: 'Włącz „Steruj ręką” na górze strony. Dłoń zastępuje kursor, a złączenie kciuka z palcem wskazującym to kliknięcie. Obraz z kamery jest analizowany tylko w Twojej przeglądarce, nigdzie nie jest wysyłany ani zapisywany.',
    handSay: {
      ask: 'Pozwól przeglądarce użyć kamery. Obraz nie opuszcza Twojego urządzenia.', load: 'Wczytuję rozpoznawanie dłoni. Za pierwszym razem to około 22 MB.', show: 'Pokaż dłoń do kamery.',
      on: 'Poruszaj dłonią. Złącz kciuk z palcem wskazującym, żeby kliknąć.', denied: 'Kamera jest zablokowana. Zezwól na nią w ustawieniach strony obok adresu i spróbuj ponownie.', none: 'Nie widzę kamery albo używa jej inny program.',
      fail: 'Nie udało się uruchomić rozpoznawania dłoni w tej przeglądarce.', ended: 'Kamera została wyłączona.',
    },
    reacts: 'Jak reaguje', move: 'Ruch myszy lub palca', tap: 'Kliknięcie lub dotknięcie', idle: 'Gdy nikt nie dotyka',
    colours: 'Dopasuj kolory', coloursText: 'Zmianę od razu widać na górze strony i w kodzie do wklejenia. Pobrana strona HTML też będzie miała Twoje kolory.',
    colour: 'Kolor', background: 'Tło', reset: 'Przywróć kolory',
    add: 'Dodaj do swojej strony', step1: 'Pobierz skrypt i wgraj go na swój serwer.', step2: 'Wklej ten kod tam, gdzie ma być animacja. Popraw ścieżkę do pliku, jeśli leży w innym folderze.', step3: 'Ustaw wysokość elementu. Animacja sama wypełni całe miejsce. Jeśli nie chcesz przycisku dźwięku, usuń z kodu data-sound.',
    copy: 'Kopiuj kod', copied: 'Skopiowano', copyFail: 'Zaznacz kod i skopiuj go ręcznie',
    frame: 'Twój kreator stron nie przyjmuje skryptów? Pobierz stronę HTML, wgraj ją na serwer i osadź w ramce:',
    notes: 'Dźwięk jest zawsze wyłączony, dopóki odwiedzający sam go nie włączy. Animacja zatrzymuje się, gdy nie widać jej na ekranie. U osób, które w systemie ograniczyły ruch, pokazuje nieruchomy obraz i porusza się tylko w odpowiedzi na dotyk. Tekst i przyciski możesz umieścić nad animacją, nadal będą działać.',
    licence: 'Wizualizacja jest darmowa, także na stronach firmowych i w projektach dla klientów. Zostaw tylko informację o autorze na początku pliku.', licenceLink: 'Licencja MIT',
    order: 'Zamów własną wizualizację', orderText: 'Zrobimy animację tylko dla Twojej marki: w Twoich kolorach, z Twoim logo i dźwiękiem, na stronę główną, premierę produktu albo wydarzenie. Możemy też wstawić ją na Twoją stronę.',
    orderButton: 'Napisz do nas', orderMail: 'Albo wyślij wiadomość na adres', orderSubject: 'Własna wizualizacja', mail: 'info@silabsdigital.com',
    questions: 'Pytania i odpowiedzi', code: 'Kod na GitHubie',
    faq: [
      ['Czym jest SI Space?', 'SI Space to zestaw 42 darmowych, interaktywnych animacji na strony WWW, przygotowany przez SI Labs Digital. Każda reaguje na mysz, dotyk i kliknięcie, ma własny dźwięk i jest jednym plikiem JavaScript bez dodatkowych bibliotek.'],
      ['Jak dodać interaktywną animację do strony?', 'Pobierz plik JavaScript wybranej animacji, wgraj go na swój serwer i wklej dwie linie HTML tam, gdzie ma się pojawić. Gotowy kod jest na stronie każdej wizualizacji. Możesz też pobrać stronę HTML i osadzić ją w ramce iframe.'],
      ['Czy mogę użyć tych animacji na stronie firmowej?', 'Tak. Animacje są darmowe na licencji MIT, także na stronach firmowych i w projektach dla klientów. Trzeba tylko zostawić informację o autorze i licencji na początku pliku.'],
      ['Czy działają w WordPressie i innych kreatorach stron?', 'Tak, jeśli możesz wgrać plik i wkleić własny HTML. W WordPressie służy do tego blok „Własny HTML”. Gdy kreator blokuje skrypty, użyj wersji w ramce iframe.'],
      ['Czy animacja spowolni moją stronę?', 'Skrypt waży zwykle od 13 do 23 kB po kompresji i nie pobiera nic więcej. Sześć scen z żywiołami ma w środku nagrany głos i waży do 105 kB. Animacja zatrzymuje się, gdy nie widać jej na ekranie, a na wolniejszych urządzeniach sama obniża rozdzielczość.'],
      ['Czy animacje działają na telefonie?', 'Tak, na telefonach i tabletach reagują na dotyk. Dźwięk jest wyłączony, dopóki odwiedzający go nie włączy, a osoby, które ograniczyły ruch w systemie, widzą spokojniejszą wersję.'],
      ['Czy mogę zamówić animację dla swojej marki?', 'Tak. SI Labs Digital projektuje animacje na zamówienie: w Twoich kolorach, z Twoim logo i dźwiękiem. Napisz na info@silabsdigital.com.'],
    ],
    others: 'Zobacz pozostałe', by: 'Projekt SI Labs Digital', noCanvas: 'Ta wizualizacja wymaga włączonego JavaScriptu.',
  },
  en: {
    lang: 'en', other: 'pl', otherLabel: 'Polski', otherShort: 'PL',
    title: 'SI Space: free interactive animations for websites', locale: 'en_GB',
    titleTail: 'free interactive website animation', metaTail: 'A free interactive website animation with sound: one JavaScript file, MIT licence.', shareAlt: 'interactive animation from SI Space', homeAlt: 'A mosaic of colourful animations from SI Space',
    description: 'Forty-two free interactive animations with sound for websites. They react to mouse and touch. One JavaScript file each, no dependencies, MIT licence.',
    skip: 'Skip to content', all: 'All visualisations',
    h1: 'Neon backgrounds that react to every move',
    intro: 'Forty-two animations with sound for your website. Turn the sound on, then move the cursor or touch the screen.',
    cta: 'See the visualisations', pause: 'Pause animations', resume: 'Resume animations', pauseOne: 'Pause', resumeOne: 'Resume',
    pauseShort: 'Pause', resumeShort: 'Play', handShort: 'Hand', addShort: 'Code', down: 'Description and code',
    what: 'What it is', whatText: 'A set of ready-made visualisations drawn live in the browser. They are not videos, so every visitor sees a slightly different picture and can change it.',
    who: 'Who it is for', whoText: 'For site owners, designers and agencies who want a strong first screen for a company, an event, a product or a campaign.',
    why: 'Why use it', whyText: 'Movement catches the eye, and a response to your hand makes people stay. Each visualisation is one file with no extra libraries, so your page does not have to load a heavy video.',
    pick: 'Choose a visualisation', open: 'Open',
    download: 'Download', downloadHtml: 'Download HTML page', downloadJs: 'Download JS script', addLink: 'How to add it',
    sound: 'Sound', soundOn: 'Turn sound on', soundOff: 'Turn sound off',
    handOn: 'Control by hand', handOff: 'Turn camera off', hand: 'Hand in front of the camera',
    fingers: 'Five fingers', hold: 'Holding still, pinching all fingers together or a fist',
    handMany: 'Press “Control by hand” at the top of the page and show your hand. Each raised finger works like a finger on the screen. Make a fist to gather everything and open your hand to let go. Touching your thumb with your index finger is a click. The camera picture is analysed only in your browser. It is never sent or saved.',
    handManyOn: 'Raise one to five fingers. Make a fist, then open your hand.',
    handText: 'Press “Control by hand” at the top of the page. Your hand replaces the cursor, and touching your thumb with your index finger is a click. The camera picture is analysed only in your browser. It is never sent or saved.',
    handSay: {
      ask: 'Allow the browser to use your camera. The picture never leaves your device.', load: 'Loading hand recognition. The first time it is about 22 MB.', show: 'Show your hand to the camera.',
      on: 'Move your hand. Touch thumb and index finger together to click.', denied: 'The camera is blocked. Allow it in the site settings next to the address and try again.', none: 'No camera found, or another program is using it.',
      fail: 'Hand recognition could not start in this browser.', ended: 'The camera was turned off.',
    },
    reacts: 'How it reacts', move: 'Moving the mouse or a finger', tap: 'A click or a tap', idle: 'When nobody touches it',
    colours: 'Match your colours', coloursText: 'Changes show at the top of this page and in the code below straight away. The HTML page you download will use your colours too.',
    colour: 'Colour', background: 'Background', reset: 'Reset colours',
    add: 'Add it to your website', step1: 'Download the script and upload it to your server.', step2: 'Paste this code where the animation should appear. Change the file path if it sits in another folder.', step3: 'Set the height of the element. The animation fills all of it. If you do not want the sound button, remove data-sound from the code.',
    copy: 'Copy code', copied: 'Copied', copyFail: 'Select the code and copy it by hand',
    frame: 'Does your site builder block scripts? Download the HTML page, upload it to your server and embed it in a frame:',
    notes: 'Sound is always off until the visitor turns it on. The animation stops when it is off screen. For people who have reduced motion turned on, it shows a still picture and moves only in response to touch. You can place text and buttons over it and they will keep working.',
    licence: 'This visualisation is free, also on company websites and in client projects. Just keep the author notice at the top of the file.', licenceLink: 'MIT licence',
    order: 'Order your own visualisation', orderText: 'We will make an animation just for your brand: your colours, your logo and your sound, for a home page, a product launch or an event. We can also add it to your website.',
    orderButton: 'Write to us', orderMail: 'Or send a message to', orderSubject: 'Custom visualisation', mail: 'info@silabsdigital.com',
    questions: 'Questions and answers', code: 'Code on GitHub',
    faq: [
      ['What is SI Space?', 'SI Space is a set of 42 free interactive animations for websites, made by SI Labs Digital. Each one reacts to mouse, touch and clicks, has its own sound and is a single JavaScript file with no extra libraries.'],
      ['How do I add an interactive animation to my website?', 'Download the JavaScript file of the animation you like, upload it to your server and paste two lines of HTML where it should appear. The code is ready on the page of each visualisation. You can also download an HTML page and embed it in an iframe.'],
      ['Can I use these animations on a commercial website?', 'Yes. They are free under the MIT licence, also on company websites and in client projects. You only need to keep the author and licence notice at the top of the file.'],
      ['Do they work with WordPress and other site builders?', 'Yes, if you can upload a file and paste your own HTML. In WordPress, use the Custom HTML block. If your builder blocks scripts, use the iframe version.'],
      ['Will an animation slow my website down?', 'The script is usually 13 to 23 kB when compressed and loads nothing else. The six forces of nature carry a recorded voice and weigh up to 105 kB. The animation stops when it is off screen, and it lowers its own resolution on slower devices.'],
      ['Do the animations work on phones?', 'Yes, they react to touch on phones and tablets. Sound stays off until the visitor turns it on, and people who have reduced motion turned on see a calmer version.'],
      ['Can I order an animation for my brand?', 'Yes. SI Labs Digital designs custom animations with your colours, your logo and your sound. Write to info@silabsdigital.com.'],
    ],
    others: 'See the others', by: 'Made by SI Labs Digital', noCanvas: 'This visualisation needs JavaScript turned on.',
  }
};
