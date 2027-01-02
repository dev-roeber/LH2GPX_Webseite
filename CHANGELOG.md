# Änderungen

Technisches Protokoll aller Versionen. Die kurze Fassung für Besucher steht in `releases.json` und auf der Seite „Neuigkeiten“.
Ablauf und Nummern: [docs/VERSIONEN.md](docs/VERSIONEN.md). Die Nummern 1.1.0 bis 2.53.1 wurden am 02.01.2027 nachträglich vergeben.

## 2.56.0 · 02.01.2027 · Geräte verbinden und abgleichen, neu gebaut

- Website (`devices.js`, aus `my-data.js` herausgelöst): Die Ansicht „Geräte und Abgleich“ wartet am Server und zeigt die Anfrage der App sofort. Prüfzahl, Schalter für Abgleich und Live-Empfang beim Bestätigen, Ablehnen, Restzeit, Gerätekarten mit Modell und letztem Abgleich. Im Hintergrund ruht die Abfrage.
- Server: `GET /devices?wait=…&have=…`, `GET` und `DELETE /sync/settings` als Stand des Geräts für die Apps, `confirm` mit Auswahl oder Ablehnung, `claim` mit `platform`, `model`, `check`, `expires_in` und Grund bei 409. Alles nur ergänzt, iOS 2.0 und 2.1 koppeln unverändert.
- Migration 040: `platform`, `model`, `paired_at`, `device_seen` (letzter Abgleich), `claim_device`, `device_state`, Signale bei Änderungen. Codes gelten 5 Minuten, nach dem Scan erneut 5 Minuten.
- `/pair#CODE` aus der Kamera-App führt auf `pair.html` mit „In der App öffnen“ statt auf die Fehlerseite.
- Datenschutz: Betriebssystem, Modell und Zeitpunkte ergänzt. Neue Prüfungen: `tests/pairing.cjs`, `backend/tests/test_pairing.py`.

## 2.55.0 · 02.01.2027 · Kalender auf der Karte ausgebaut

- Kalender (`daybar.js`): Schnellwahl, ganzer Monat, ganzes Jahr, Zeitraum aus zwei Tagen, Übersicht aller Jahre und Monate, Wischen, Pfeiltasten, Markierung für heute und die aktuelle Auswahl. Ersetzt das Feld `input type=month`.
- Farbstufen je Tag fest bis 5, 15, 40 km und mehr, gleich in iOS und Android.
- Die Tagesleiste nennt den Zeitraum, den die Karte ohne gewählten Tag zeigt („30 Tage“, „Dez 2026“, „2026“), statt immer „Alle“.
- Neue Browserprüfung `tests/calendar.cjs`.

## 2.54.0 · 02.01.2027 · Live-Modus neu gebaut, Versionen und Neuigkeiten

- Live-Modus (`live.js`, `livetrack.js`): drei Größen (klein, Karte, ganz groß), auf dem Handy startet er klein. Folgen mit Norden oben oder in Fahrtrichtung, „Nur Karte“, Bildschirm bleibt an.
- Live-Modus: ganze laufende Aufnahme mit Tempo, Strecke, Dauer, Höhe und Aufstieg, Verlauf zum Ziehen und Abspielen, „Steht seit“, Genauigkeitskreis, Auswahl des Geräts und letzte Standorte der anderen Geräte.
- Behoben: Die Live-Karte wurde bei jedem Verbindungswechsel (alle fünf Minuten) leer, baute sich bei jedem Punkt neu auf, vergaß den Rückblick und lief nach einem Seitenwechsel nicht weiter. Auf dem Handy verdeckte die Anzeige den eigenen Standort.
- Neu: Karte ohne WebGL (`flatmap.js`, lädt nur bei Bedarf): OpenStreetMap-Kacheln und eigene Wege auf einer 2D-Fläche, mit Verschieben, Zoomen, Auswählen und Tastatur.
- Jahres- und Monatsbericht: Ohne Daten steht dort ein Knopf zum letzten Bericht mit Daten.
- Server: `/api/v1/live/stream` liefert zusätzlich `details.track` und `details.others` (höchstens 24 Stunden alt, nie aus Privatzonen). Nur ergänzt, die Apps sind nicht betroffen.
- Versionierung: `releases.json` ist die eine Quelle. `scripts/version.cjs` trägt die Nummer überall ein und schreibt die Seiten `neuigkeiten.html` und `whats-new.html`. Die Prüfungen schlagen fehl, wenn sich Website oder Backend ohne neue Version ändern. `/api/v1/health` nennt die Version, jede Version auf `main` bekommt einen Tag und ein GitHub-Release.

## 2.53.1 · 02.01.2027 · iPhone-App im App Store verlinkt

- Startseite (Deutsch und Englisch) führt zur App im App Store. Die Antwort „Gibt es eine App?“ stimmt wieder, auch in den strukturierten Daten.

## 2.53.0 · 01.01.2027 · Runde 8: GPS-Zittern, Pausen auf der Karte, schnellere Statistik

- Behoben: Liegt das Gerät still, zählte das Zittern des GPS als Strecke. Wer mindestens drei Minuten im Umkreis von 25 m bleibt, legt jetzt 0 m zurück. Gilt für alle Wege, auch alte, im Webkonto (Migration 039, `points.still`) und im Browser (`Engine.rests`). Punkte, Zeiten und Aufstieg bleiben unverändert, langsames Gehen zählt weiter.
- Neu: Am gewählten Weg steht, wo du mindestens fünf Minuten gestanden hast und wie lange. Im Höhenprofil sind diese Pausen zarte Streifen. Abschaltbar unter Kartenstil → Wege → „Pausen“.
- Server, Statistik: Regionen werden je Jahr gemerkt statt jedes Mal über alle Jahre gerechnet, gemerkte Jahre gelten bis zur nächsten Änderung der Wege (`stats.py`).
- Statistik auf dem Handy: „Jahresbericht“ und „Monatsbericht“ waren abgeschnitten.
- Tests: `webkonto.cjs` wartet, bis vorläufige Kacheln nachgeladen sind.

## 2.52.0 · 01.01.2027 · Runde 7: ruhige 3D-Kamera, Jahresbericht, schnellere Häuser und Luftbilder

- Behoben: Zwischen Hochhäusern (Tokio, Oldenburg) kippte die 3D-Kamera in die Draufsicht. `camguard.js` prüft Häuser jetzt nur noch am Standort der Kamera, hebt sie höchstens leicht an, zoomt danach heraus und gleitet statt zu springen. Flacher als 38° Neigung wird der Blick nie.
- Behoben: Bei ruhigem Wetter brach das Zeichnen des 3D-Himmels mit einem Fehler ab, der Himmel blieb stehen (`wxfx.js`).
- Behoben: Eine gewählte Wetter-Vorschau konnte vom gerade noch ladenden echten Wetter überschrieben werden (`mapx.js`).
- Neu: Jahresbericht (`yearly.js`, `#jahr=2026`) mit 3D-Gebirge, Vergleich zum Vorjahr, Rekorden, Reisen, neuen Orten, Ländern und Karte. Erreichbar über Übersicht, Statistik, Monatsbericht und Schnellsuche, druckbar und auf Englisch.
- Monatsbericht: Rekorde des Monats.
- 3D-Häuser werden in Häppchen von wenigen Millisekunden vorbereitet, die Karte läuft beim Nachladen weiter (`lod2.js`). Die Berechnung selbst ist etwa fünfmal so schnell.
- Server, Luftbilder: Bilder kommen in Blöcken zu 2 × 2 vom Landesamt, die neueste Anfrage zuerst, Auffrischungen zuletzt (`ground.py`).
- Server, Wetter: Ist der Dienst für den Kp-Index nicht erreichbar, wartet das Wetter nicht mehr auf ihn. Der Wert wird je Monat geholt und nachgetragen (`weather.py`).

## 2.51.1 · 01.01.2027 · Neues Logo und App-Symbol

- Logo, Browser-Tab, Startbildschirm-Symbol und alle Vorschaubilder zeigen das neue Motiv der Apps: Nadel mit Berglandschaft und orangem Weg. Dateien: `mark.svg`, `app-180.png`, `app-192.png`, `app-512.png`, `app-maskable-512.png`. Erzeugt im iOS-Repo mit `scripts/icon/web.py`.

## 2.51.0 · 31.12.2026 · Silvesterfeuerwerk auf der 3D-Karte

- Neu: Am 31. Dezember und 1. Januar steigen Raketen über der 3D-Karte auf (`fireworks.js`), auch beim Ansehen eines Wegs von diesen Tagen. Kugeln, Goldregen, Palmen, Ringe, Knistersterne, Herzen und Batterien stehen fest im Raum, mit Leuchtspur, Rauch und Lichtschein am Boden; Berge verdecken sie. Dazu die neue Jahreszahl, um Mitternacht Countdown und Finale.
- Wird nur an diesen Tagen geladen. Abschaltbar unter Kartenstil → Wetter („Feuerwerk“), aus bei „Bewegung reduzieren“, weniger Raketen auf langsamen Geräten. Zum Testen: localStorage `lh2gpx-fire=force`.

## 2.50.1 · 31.12.2026 · 3D-Karte: Wald ohne Löcher, Teiche blau, Nacht heller

- Behoben: Der Wald endete an einer harten Kante oder hatte ein Loch. Bäume werden jetzt mit der Entfernung gleichmäßig lockerer, und die Tempobremse dünnt die ganze Ansicht aus. Sie hielt die 30 Bilder je Sekunde im Stromsparmodus des iPhones für Ruckeln.
- Behoben: Senkrechte Streifen quer durchs Bild. Amtliche und weltweite Geländehöhen stießen dort rund 10 m versetzt aneinander, dahinter versanken Bäume und Häuser (`terrain.js`).
- Teiche und Seen auf Luftbildern sind wieder als Wasser erkennbar (`lake3d`).
- Bäume und Häuser sind nachts heller.
- Straßennamen stehen in 3D aufrecht zum Betrachter und wiederholen sich seltener.

## 2.50.0 · 30.12.2026 · 3D-Karte: Bäume, Fassaden, Dächer weltweit, Luftbild wieder sichtbar

- Behoben: Luftbild, Wald und Wellen lagen in 3D unter der später geladenen Grundkarte und waren meist unsichtbar (`ground()` in `mapx.js`). Außerhalb Niedersachsens liefert der Luftbilddienst Weiß, das bleibt jetzt durchsichtig (`dop20://`). Auf scharfen Bildschirmen kommen Luftbilder in doppelter Auflösung.
- Neu: 3D-Bäume in Wäldern, Parks und Gärten (`nature3d.js`), mit Jahreszeit (im Winter kahle Äste), Schnee und Schatten. Flächen aus OpenStreetMap, der einzelne Baum ist frei gewählt. Eigene Wege, Straßen, Häuser und Wasser bleiben frei.
- Neu: Häuser weltweit mit passender Dachform (`town.js`), gezeichnet wie die amtlichen Gebäude (`lod2.js`). Fenster, Putz, Ziegel und Traufschatten, nachts Licht in den Fenstern, in der Ferne Dunst. Umriss und Höhe bleiben unverändert.
- Glatte Kanten (Kantenglättung), Struktur auf Wiesen und Äckern, weniger Kleinsymbole (Papierkörbe, Bänke).
- Tempobremse: Ruckelt die Karte beim Bewegen, zeichnet sie weniger ferne Bäume und zuletzt glatte Wände. Handys bekommen von Anfang an weniger. Abschaltbar unter Kartenstil → 3D („Fenster und Fassaden“, „Bäume“).
- Tagesleiste: Der erste und letzte Tag wird nicht mehr abgeblendet.

## 2.49.2 · 30.12.2026 · 3D-Himmel: kein Streifen mehr am Horizont

- Behoben: Bei Regen und flachem Blick lag zwischen Himmel und Boden ein körniger Streifen mit harter Kante. Regenfahnen werden mit der Entfernung weicher, ferner Boden verschwindet im selben Dunst wie der Himmel.
- Bei bedecktem Himmel leuchtet der Horizont nicht mehr weiß, die Wolken gehen ohne Kante in den Dunst über.
- Das feine Raster in den Wolken ist weicher.

## 2.49.1 · 30.12.2026 · Server beschleunigt Karte und Konto

- Geländehöhen kommen vom eigenen Server statt aus den USA, mit der Quelle als Rückfall. Der Browser behält sie 30 Tage.
- Luftbilder (LGLN, 20 cm) speichert der Server zwischen, höchstens 20 GB. Ältere als ein Tag zeigt er sofort und holt sie im Hintergrund neu. Oldenburg, Ammerland und Wesermarsch lädt er vorab.
- Kacheln der eigenen Wege: Der Server merkt sich fertige Kacheln je Zeitraum, schickt sie gepackt und nur, wenn sich ihr Inhalt geändert hat. Nach einer Änderung wartet die Karte nur auf die gezeigten Jahre. Der Browser hält sie nur im Arbeitsspeicher.
- Behoben: Während einer Aufzeichnung konnte das Nachladen der neuesten Wege auf der Karte nach dem ersten Versuch stehen bleiben.
- Datenbank: Vorübersetzung (JIT) aus, mehr Arbeitsspeicher und Rechenzeit. Ein Jahr zu berechnen dauert etwa ein Viertel der Zeit.

## 2.49.0 · 30.12.2026 · Landingpage überarbeitet

- Auftakt: Anflug aus dem All aufs Stilfser Joch, echtes Gelände unter Satellitenbild. Die Kapitel stehen auf breiten Bildschirmen ohne Kasten abwechselnd links und rechts und führen zur passenden Funktion der App.
- „Das ist die echte App“ zeigt jetzt alle Seiten: Übersicht, Karte, Tage, Reisen, Statistik, Monatsbericht und 3D. Acht Kacheln mit Bildern aus der laufenden App öffnen die gezeigte Funktion im Fenster.
- Schritte und Datei-Test stehen nebeneinander, der Aufruf zum Ausprobieren am Ende. Die englische Startseite zeigt dieselben Kacheln.
- Titel, Beschreibungen, strukturierte Daten, Überschriften, vorhandene Texte und Links sind unverändert.
- Aktuell halten: `node scripts/landing-shots.cjs` erneuert die Kachelbilder. `check.cjs` schlägt fehl, wenn eine Seite der App auf der Landingpage fehlt.
- Geräte ohne Grafikkarte oder mit niedriger Bildrate sehen den leichteren Auftakt in Oldenburg, damit die Seite sofort bedienbar ist.

## 2.48.1 · 30.12.2026 · Lebensfilm: Video geht nicht mehr verloren, Film wie im Kino

- Behoben: Das fertige Video lag nur im Arbeitsspeicher und war nach einem Neuladen des Tabs weg. Jetzt sichert der Film alle zwei Sekunden Film auf dem Gerät. Nach einem Neuladen bietet die Seite „Fortsetzen“ oder „Öffnen“ an.
- Das letzte Video bleibt auf dem Gerät und liegt unter „Video“ bereit, bis du es löschst oder dich abmeldest.
- Auf dem Handy steht „Sichern oder teilen“ vorn, auf dem iPhone mit Hinweis auf „Video sichern“. Klappt das Teilen nicht, wird die Datei geladen.
- Das Erstellen verkraftet Wechsel in den Hintergrund und Ausfälle der Grafik. Braucht deutlich weniger Arbeitsspeicher. Neu: 60 Bilder je Sekunde auf schnellen Geräten.
- Vorspann mit Sonnenaufgang hinter der Erde, ziehende Wolken, Tag und Nacht auf dem Globus, Auf- und Abblende.
- Die Kamera gleitet durch jede Reise, vom ersten zum letzten Tag. Dazu Kilometer und Dauer der Reise.
- Abspann im Querformat mit Laufschrift aller Reisen.

## 2.48.0 · 30.12.2026 · Lebensfilm in 3D mit Musik, keine Reise fehlt mehr

- Behoben: Bei vielen Jahren blieb im Film für keine Reise Zeit, und Tage mit lückenhaften Punkten oder nur Aufenthalten fehlten ganz. Fernreisen (ab 300 km) kommen jetzt immer vor, der Film wird dafür bei Bedarf länger. Sehr lange Aufenthalte und einzelne Tage weit weg zählen auch.
- Behoben: An- und Abreisetage zogen den Ausschnitt einer Fernreise auf den Atlantik. Jetzt zeigt er das Ziel.
- Berge und Täler wachsen beim Anflug aus der Karte, die Lichtspuren liegen auf dem Gelände.
- Flüge und andere Sprünge ohne Aufzeichnung ziehen als gestrichelter Bogen über die Erde, Orte leuchten als Punkte.
- Titel je Reise mit Land, Entfernung und Datum, Fotos der Reise als Abzüge, große Jahreszahl beim Jahreswechsel, Sternenhimmel mit Milchstraße.
- Abspann mit Lichtsäulen an den besuchten Orten, Ortsnamen, weitester Reise und längstem Tag.
- Musik, die aus dem Film berechnet wird (ohne fremde Aufnahme), auch im gespeicherten Video. Abschaltbar.
- „Film anpassen“: Länge, Reisen selbst wählen, Musik, Fotos, Gelände, Bild speichern.

## 2.47.0 · 30.12.2026 · Regenradar weltweit, Niederschlagsarten, Regen auf alten Reisen

- Regenradar für die ganze Erde: Deutschland (DWD) und Europa (OPERA) wie bisher, neu das Radar der USA samt Alaska, Hawaii, Karibik und Guam (NOAA MRMS). Überall sonst schätzt ein Satellit den Regen (NOAA), die Leiste sagt dann „geschätzt“.
- Niederschlagsarten in eigenen Farben mit Legende: Regen, Schneeregen, Schnee, gefrierender Regen, Graupel und Hagel. In Deutschland und den USA vom Radar bestimmt, sonst aus dem Wettermodell GFS.
- Vorhersage überall: eine Stunde aus der Zugrichtung, danach bis zu 6 Stunden aus dem Wettermodell.
- Alte Wege zeigen den Regen von damals, halbstündlich, weltweit, zurück bis Juni 2000 (NASA GPM IMERG, über den eigenen Server).
- Alle Quellen sind kostenlos und brauchen keinen Schlüssel.
- Behoben: rötliche Kästchen („gefrierender Regen“, wo es nur regnet) auf dem iPhone. Safari verändert ausgelesene Bildpunkte absichtlich leicht, die Radarbilder werden jetzt direkt aus der Datei gelesen. Übergänge zwischen Niederschlagsarten laufen weich ineinander.

## 2.46.0 · 30.12.2026 · Plastisches Wetter und Wetter-Vorschau in 3D

- 3D-Karte: Wolken sind räumlich, mit Licht und Schatten je nach Sonnenstand, Wolkenschatten auf dem Boden, Regen- und Schneeschleiern, Nebel in den Tälern, Blitzen zwischen den Bergen, Regenbogen und 758 echten Sternen samt Milchstraße. Auf langsamen Geräten schaltet es sich selbst zurück, abschaltbar unter Kartenstil › Wetter „Plastische Wolken“.
- Wetter-Vorschau: „3 Tage in 3D vorspulen“ spielt die nächsten 72 Stunden am Ort der Kartenmitte ab, mit Temperatur, Regen, Tag und Nacht als Leiste zum Schieben. Tagesstunden erscheinen auch abends hell, Nachtstunden dunkel; das gilt auch für den Sonnenlauf.
- Wetterkarte: Ausblick auf die nächsten Tage und Sonnenbogen mit Auf- und Untergang.
- Steilerer Blick in 3D bis 82°.
- Behoben: ferne Wolken flimmerten; bei sehr flachem Blick stand ein heller Streifen am Horizont. Ist in 3D fest eine helle Tageszeit gewählt, bleibt die Karte auch abends hell.

## 2.45.0 · 30.12.2026 · Echte Sonne im Relief, Globus bei Tag und Nacht, Rekorde in 3D

- 3D-Reliefs: neues Licht „Echte Uhrzeit“ (Vorgabe). Die Sonne steht wie zur Aufnahmezeit am Ort des Wegs, beim Abspielen wandern Schatten und Himmelsfarbe mit. Ohne Uhrzeit oder bei Wegen über mehr als anderthalb Tage bleibt es bei Tageslicht. Eine gespeicherte Lichtwahl gilt weiter.
- 3D-Reliefs: Alle anderen eigenen Wege der Gegend leuchten warm auf dem Gelände, je öfter, desto heller. Abschaltbar unter „Ansicht“. Gespeicherte Bilder enthalten sie bewusst nicht.
- Reisen-Globus: Tag und Nacht wie gerade jetzt, Lichter auf der Nachtseite. Der Rundflug fliegt alle Reisen der Reihe nach ab.
- Statistik › Rekorde: Vitrine mit dem Tag des gewählten Rekords als echtes Gelände.
- Schnellsuche: Rundflug und Rekorde.
- Behoben: sichtbare Kante am Rand des Globus, grobe Dreiecke statt runder Landpunkte, Monatsbalken passen auf dem Handy ohne Wischen ins Bild.

## 2.44.0 · 30.12.2026 · Orte im 3D-Gelände, Zeitspirale, Münzen, Monatsbericht in 3D

- 3D-Reliefs: Ortsnamen, Flüsse, Seen, Gipfel sowie Gemeinde-, Landes- und Staatsgrenzen liegen dezent auf dem Gelände (OpenStreetMap über OpenFreeMap, dieselben Kacheln wie das Wasser). Abschaltbar unter „Ansicht“. Gespeicherte Bilder enthalten die Schilder, kleine Vorschauen zeigen Start, Ziel und bis zu vier Namen.
- Karte: Jeder gezeigte Weg trägt Start und Ziel, auch in Demo und geteilten Links. Abschaltbar unter „Darstellung“. Enden, die weniger als 60 m auseinanderliegen, teilen sich ein Zeichen.
- Statistik: Zeitspirale (alle Jahre als 3D-Spirale, ein Strahl je Tag) und 13 Münzen für Meilensteine. Antippen öffnet den Tag, an dem eine Marke erreicht war.
- Monatsbericht: beginnt mit einem 3D-Kalender, Wochen hintereinander.
- „Mehr“: ein Bereich zur Zeit statt einer sehr langen Seite, „Alles“ zeigt weiterhin alles. Die Suche öffnet den passenden Bereich.
- Behoben: leerer dunkler Kreis neben dem Wetter auf dem Handy, verdeckte Knöpfe und Schilder auf der 3D-Seite, schief sitzendes Kontobild, abgeschnittene Zeitraum-Leiste neben der Karte.
- Backend: Fragen Webseite und App dieselbe Jahresstatistik gleichzeitig ab, wird sie nur noch einmal berechnet.

## 2.43.1 · 30.12.2026 · Karte beginnt mit dem heutigen Tag

- Angemeldet zeigt die Karte beim ersten Laden den heutigen Tag, ohne Daten von heute den letzten Tag mit Daten.
- Behoben: Sobald ältere Jahre nachgeladen waren, sprang die Karte vom gewählten Tag auf die letzten 30 Tage.

## 2.43.0 · 30.12.2026 · Statistik in Bereichen, Reisen mit echtem Gelände

- Statistik: Überblick, Verlauf, Muster, Rekorde, Reisen, Monate und Vergleich sind jetzt eigene Bereiche statt einer sehr langen Seite. „Alles“ zeigt weiterhin die ganze Seite, gedruckt wird immer alles.
- Reisen: Die Karten zeigen das echte 3D-Gelände der Reise statt nur einer Skizze (nacheinander gezeichnet, höchstens ein zusätzlicher WebGL-Kontext). Auf dem Handy stehen Bild und Text nebeneinander, die Liste ist deutlich kürzer.
- Übersicht: Das 3D-Gebirge lässt sich zwischen Strecke, Aufstieg und Zeit umschalten. Die letzte Reise erscheint als Relief.
- Große Reliefs (3D-Seite, Tag, Großansicht): Die Kamera hält den Weg aus jeder Richtung im Bild.
- Behoben: Auf der 3D-Seite fehlte das Symbol für „Start“. Ohne erkannte Reise war die Reisen-Seite fast leer. Jahresauswahl der Statistik brach auf dem Handy in eine eigene Zeile um.

## 2.42.0 · 30.12.2026 · Übersicht als Startseite, Wege in 3D ganz im Bild

- Neu: Seite „Übersicht“ (Navigation „Start“). Die letzten zwölf Monate stehen als 3D-Gebirge da, jeder Gipfel ist ein Tag. Darunter letzter Tag als Relief, letzte sieben Tage im Vergleich, Jahresziel, Rückblick, nächster Meilenstein, letzte Reise und Monatsbericht. Angemeldete sehen sie beim Öffnen zuerst, abschaltbar unter „Mehr“ › Darstellung.
- Behoben: In den Bergen lag ein Weg auf der geneigten Karte teils außerhalb des Bildes oder die Kamera stand zu nah am Hang. Der Ausschnitt wird jetzt nach dem Laden des Geländes nachgerückt.
- Reisen-Globus: Bei nahen Zielen bleibt mehr Umgebung sichtbar.
- Statistik: Die einzelnen Tage eines Monats sind eingeklappt.
- Kopfzeile passt zwischen 841 und 1.260 px Breite, Jahresauswahl auf sehr schmalen Handys lesbar, Text auf dem Kartenrelief besser lesbar, Dateiauswahl im Stil der Seite.

## 2.41.0 · 29.12.2026 · Reisen auf dem Globus, aufgeräumte Karte

- Neu: „Reisen“ beginnt mit einem 3D-Globus. Bögen führen vom häufigsten Ort zu jedem Ziel, Antippen öffnet die Reise. Die Karten darunter zeigen den Weg räumlich, lassen sich nach Jahr filtern und sortieren.
- Neu: Jede Reise zeigt ihre Lage auf dem Globus, ihr Bild wächst beim Öffnen aus der Karte heraus.
- Karte: Wetter, Regenradar und Warnung stehen in einer Zeile statt in drei. Auf dem Handy sind sie kurz gefasst, Antippen öffnet sie ganz.
- Laufende Vorgänge wie der Webkonto-Abgleich schweben unten über der Seite. Vorher schoben sie die Seite, und die Karte war unten abgeschnitten.
- Startseite: Die Kapitelkarten verdecken die Kapitelleiste nicht mehr. Kleine Karten haben Zoomknöpfe im Stil der Seite.
- Behoben: Ein Reise-Treffer der Schnellsuche öffnete die Übersicht statt der Reise.
- Weltkarte des Globus: Natural Earth (gemeinfrei), `dist/globe.json`.

## 2.40.0 · 29.12.2026 · Neues Level: Schnellsuche, Höhenlinien, feinere 3D-Reliefs

- Neu: Schnellsuche (Lupe oben, Strg+K oder „/“). Sie findet Funktionen, Einstellungen, Orte und Tage, auch über ein Datum oder einen Zeitraum.
- Neu: Bewegte Höhenlinien als Hintergrund. Sie ruhen auf der Karte, auf schwachen Geräten und bei reduzierter Bewegung.
- 3D-Reliefs: feinere Oberfläche mit Wald und Fels, Schnee nur nach echter Höhe und Breite, leuchtender Weg mit wandernden Lichtpunkten, das Gelände wächst beim Aufbau.
- Geordnet: Filter in „Tage“ sind einklappbar, der Monatsbericht steht im Kopf der Statistik, Radar und Warnung teilen sich auf dem Handy eine Zeile. Alle Funktionen bleiben erhalten.
- Behoben: Zahlen brachen mitten in der Ziffernfolge um, beim Laden erschien kurz die falsche Seite, Radar und Wetter überlappten auf dem Handy.
- Behoben (Backend): Ein fehlerhaftes Konto hielt das Anpassen der Wege an Straßen für alle folgenden Konten auf, und einzelne aufgezeichnete Punkte gingen dabei verloren.

## 2.39.1 · 29.12.2026 · Fehlerprotokoll aufgeräumt, Karte wartet nicht mehr auf die Aufzeichnung

- Behoben: Lief eine Live-Aufzeichnung, blieb die Karte des großen Kontos beim Öffnen rund fünf Sekunden ohne Wege. Sie zeigt die Wege jetzt nach höchstens einer Sekunde Wartezeit und trägt die neuesten Punkte von selbst nach. Löschen, Ausblenden und Privatzonen wirken weiterhin sofort.
- Wetter und Polarlicht-Index werden gleichzeitig statt nacheinander abgerufen.
- Fehlerprotokoll: Automatische Prüfbrowser melden nichts mehr, harmlose Größenmeldungen des Browsers auch nicht. Statt „Unbekannter Grund“ stehen dort eigene Gruppen für fremde Skripte, nicht geladene Dateien, Abbrüche ohne Fehlertext und doppelt vergebene Namen durch Erweiterungen.

## 2.39.0 · 29.12.2026 · Ratgeber und Konverter auf Englisch

- Drei englische Seiten mit eigenen Texten und Adressen: `google-timeline-to-gpx.html` (Konverter), `export-google-timeline.html` und `gps-heatmap-map.html`. Sie stehen in der Sitemap und sind mit den deutschen Seiten verknüpft.
- Der Konverter spricht auf der englischen Seite Englisch, zeigt auch Meilen und schreibt englische Namen in die Datei.
- Die englische Startseite hat dieselbe Kopf- und Fußzeile und verlinkt die neuen Seiten.

## 2.38.0 · 29.12.2026 · App auf Deutsch und Englisch

- Karte, Tage, Statistik, Reisen, Import, Konto und die Bilder, Filme und PDFs daraus gibt es auf Englisch. Die Sprache richtet sich im Konto nach dem Browser und lässt sich umstellen.
- Auf Deutsch bleiben Verwaltung, Ratgeber, Impressum und Datenschutz sowie Ortsnamen aus dem Ortsverzeichnis.

## 2.37.0 · 29.12.2026 · Kartenwerkzeuge: Vergleichen, Messen, Bild, Steilheit, Freiflug, Wissen zum Ort

- Der Stern in der Kartenleiste öffnet den neuen Reiter „Werkzeuge“. Die neuen Werkzeuge laden erst beim Öffnen.
- Vergleichsregler: zwei Kartenstile oder zwei Jahre liegen übereinander, der Regler in der Mitte teilt sie. Er ersetzt die geteilte Karte.
- Messen: Punkte antippen, dazu Entfernung, Höhenunterschied und Höhenprofil.
- Kartenbild: der Ausschnitt samt 3D als Bild, mit Quellenangabe und ohne Bedienknöpfe.
- Steilheit: vier Stufen ab 15 Grad auf der großen Karte. Das Höhenmodell hat rund 30 Meter Auflösung und ersetzt keinen Lawinenlagebericht.
- Freiflug: mit Tastatur oder Gamepad durch die 3D-Karte. Ein einzelner Fehler beim Bewegen der Karte hält den Flug nicht mehr an.
- Farben für Farbsehschwäche: zweite Farbreihe für Wege, Tempo und Regenradar, einstellbar.
- Wissen zum Ort: Kurzinfo aus der Wikipedia, Abruf nur nach Klick.
- Behoben: Die Auswahl per Lasso ließ nach dem Beenden einen Tastendruck-Abfänger zurück.
- Behoben: Schließt sich ein Fenster und öffnet sich sofort das nächste, bleibt es nicht mehr leer.
- Behoben: Beim Messen blieben nach zwei schnellen Tipps Entfernung und Höhenprofil leer.

## 2.36.0 · 29.12.2026 · Wege an Straßen anpassen

- Auto-, Rad- und Fußwege liegen auf der Karte auf der wahrscheinlichsten Straße, auch in der Wiedergabe und im Kameraflug. Für Deutschland, die Niederlande, Dänemark, Schweden und Norwegen. Kilometer, Statistik, Export und Originalpunkte bleiben, wie sie gemessen wurden. Wo keine Straße passt, bleibt der Weg wie aufgezeichnet.
- Das rechnet der eigene Server mit einer Kopie des OpenStreetMap-Straßennetzes. Standorte gehen dafür an niemanden. Abschalten: „Mehr“ › Einstellungen › „Wege an Straßen anpassen“.

## 2.35.0 · 29.12.2026 · GPS-Ausreißer, Tage je Land, Monatsbericht

- GPS-Ausreißer sind ausgeblendet: Messpunkte, die für kurze Zeit weit neben dem Weg liegen und nur mit unmöglichem Tempo erreichbar wären. Karte, Statistik, Teilen und Export einzelner Wege rechnen ohne sie. Gespeichert bleiben sie, der App-Abgleich liefert weiter alle Punkte. Unter „Mehr“ lässt es sich ausschalten.
- Die Statistik zeigt „Tage je Land“, für ein Jahr nach Monaten, für alle Daten nach Jahren. Ein Grenztag zählt für beide Länder, überflogene Länder zählen nicht.
- Neuer Monatsbericht in der Statistik: Vergleich mit Vormonat und Vorjahr, Tage, Karte, Rekorde, neue Orte, Reisen und Länder.

## 2.34.2 · 29.12.2026 · Schnellere Prüfungen, Bildvergleich der Karte

- Höhenfeld, Zeitachse und Positionsknöpfe verdecken auf dem Handy die Quellenangabe der Karte nicht mehr, auch wenn sie mit Wetterdaten mehrere Zeilen hat.
- Die Bedienfelder der Karte werden bei jeder Änderung in sieben Bildschirmgrößen, flach und in 3D, automatisch mit geprüften Bildern verglichen.
- Prüfungen laufen je Stand nur noch einmal und nebeneinander: gut 7 statt fast 30 Minuten.
- Eine fehlgeschlagene Prüfung auf main meldet der Server einmal statt alle zwei Minuten.

## 2.34.1 · 29.12.2026 · Feinschliff: Handy quer, Tablet, Pfeile und Globus

- Auf dem quer gehaltenen Handy liegt nichts mehr übereinander: Die Navigation steht in der Kopfzeile, die Karte nutzt die ganze Breite.
- Auf Tablets und in schmalen Fenstern sind „Importieren“ und die Knöpfe der Zeitachse nicht mehr abgeschnitten.
- Die Richtungspfeile auf dem Weg sind sauber gezeichnet, der Kompass bleibt in 3D lesbar, die Zahlen im Höhenprofil heben sich von der Linie ab.
- Der Globus steht mittig und beschriftet Länder und Orte deutsch, ebenso das Jahr in 3D.
- Das Regenradar nennt keine Zugrichtung mehr, wenn sie sich nicht sicher bestimmen lässt.
- Nach dem Aus- und Einschalten speichert „Karten ohne Internet“ auch schon gesehene Kartenteile wieder.
- Unvollständige Wetterdaten vergangener Tage holt der Server nach einer Stunde neu, nicht erst nach 30 Tagen.

## 2.34.0 · 29.12.2026 · Konverter im Browser und ausgebaute Ratgeber

- „JSON zu GPX“ ist jetzt ein echter Konverter: Google-Zeitachse (JSON, Takeout-ZIP) oder GPX wählen, Zeitraum eingrenzen, als GPX, KML oder GeoJSON speichern. Ohne Anmeldung, die Datei bleibt im Browser. Grenze: 1,5 Millionen Punkte.
- Die drei Ratgeber haben Bilder, Tabellen, Lösungen für typische Probleme und häufige Fragen. Der Exportweg auf dem iPhone ist an die aktuelle Google-Hilfe angepasst.
- Ratgeber, Datenschutz und Impressum teilen sich Kopf- und Fußzeile. Ratgeber, Demo, 3D-Streckenlabor und die englische Seite haben eigene Vorschaubilder.

## 2.33.1 · 29.12.2026 · Suchmaschinen: technische Korrekturen

- Konto und Verwaltung sind nicht mehr in `robots.txt` gesperrt. Erst dadurch kann Google ihr `noindex` lesen.
- Strukturierte Daten nennen den Seitennamen und als Plattform nur noch „Web“, solange die iPhone-App nicht erschienen ist.
- Demo und 3D-Streckenlabor springen beim Laden kaum noch und verlinken Datenschutz und Impressum. Die Demo hat nur noch eine Hauptüberschrift.
- Fehlerhafter und widersprüchlicher Text auf der Heatmap-Seite berichtigt.
- Ein Test prüft Titel, Beschreibungen, Hauptüberschriften, strukturierte Daten und gesperrte Seiten.

## 2.33.0 · 29.12.2026 · Regenradar für Europa, Karten ohne Internet, Schnee auf der Karte

- Das Regenradar zeigt jetzt auch außerhalb Deutschlands den Regen der letzten drei Stunden, von Island bis Griechenland, soweit die Länder ihre Messungen freigeben (Italien nur zum Teil). Eine Vorhersage gibt es weiter nur in Deutschland. Quelle: EUMETNET OPERA, CC BY 4.0. Der eigene Server holt und verteilt die Bilder.
- Zuletzt angesehene Kartenteile bleiben auf dem Gerät und sind auch ohne Internet da. Abmelden löscht sie, unter „Kartenstil“ lässt es sich ausschalten.
- Liegt am angezeigten Ort Schnee, werden Wiesen, Wälder und Ortsflächen der hellen Karte weiß.
- Die Quelle des Regenradars steht jetzt auch in der Quellenangabe auf der Karte.
- Im langsamen Netz wartet das Wetter in 3D bis zu 30 Sekunden auf die Antwort, statt nach 15 Sekunden für eine Minute aufzugeben.

## 2.32.0 · 29.12.2026 · Große Konten: alle Wege genau, farbig und sofort da

- Der Server bereitet die Wege großer Konten fertig auf, sobald sich etwas ändert. Die Karte zeigt sie dadurch auch beim ersten Öffnen schnell.
- „Aktivität“ und „Nach Tag“ färben jetzt auch bei großen Konten jeden Weg in voller Genauigkeit.
- Wege ohne eigene Angabe bekommen ihre Farbe aus der Google-Aktivität zur selben Zeit, sonst aus dem Tempo. Bisher hatten sie alle dieselbe.
- Schnelle Fahrten erscheinen auch in Kartenausschnitten, in denen kein Messpunkt liegt.
- Das Wetter vergangener Tage bleibt auf dem Server gespeichert (Ort auf etwa 1 km gerundet, ohne Bezug zum Konto). Gleichzeitige Anfragen teilen sich einen Abruf.

## 2.31.2 · 29.12.2026 · Feinschliff der gesamten Karte

- Fehlende Kartenteile holt die Karte nach einer Störung von selbst nach, statt dauerhaft Lücken zu zeigen. Eine Meldung kommt erst, wenn auch der zweite Versuch scheitert.
- Serverkacheln für sehr viele Wege: Linien laufen lückenlos über Kachelgrenzen, und es gibt keine erfundenen geraden Striche mehr, wo ein Weg den Ausschnitt verlässt und wiederkommt, pausiert oder ausgeblendet ist. Auch Wege mit sehr vielen kurzen Stücken passen jetzt bei jedem Zoom in eine Kachel.
- Bei großen Konten zeigt die Karte nur noch die Wege des gewählten Zeitraums. Nach einem Import sind keine veralteten Kacheln mehr zu sehen, auch nicht in der Heatmap.
- Der gewählte Weg liegt immer über parallelen anderen Wegen. In der Heatmap verdecken keine Ortsnadeln mehr das Bild.
- Tageswetter richtet sich nach dem Kalendertag vor Ort im Browser statt nach UTC. „-0“ gibt es nicht mehr.
- Nachtkarte: Wälder und Parks behalten auch mit Jahreszeiten und Schnee ihre dunklen Farben. Landesgrenzen blenden beim Herauszoomen weich aus.
- 3D: Wettereffekte verdecken die Zoomknöpfe und die Quellenangabe nicht mehr.
- Live: „Folgen“ behält deine Zoomstufe und endet, sobald du die Karte verschiebst.

## 2.31.1 · 28.12.2026 · Orte, Grenzen und Wasser klar erkennbar

- Ortsnamen, Landes- und Ländergrenzen, Flüsse und Ufer liegen jetzt über Geländeschatten, Regenradar, Warnflächen und Abdunklung, aber unter den Wegen. Sie sind größer, kräftiger und auf hellen wie dunklen Karten gleich aufgebaut.
- Die Nachtkarte trennt Land und Wasser deutlich: Wasser ist blau statt fast schwarz.
- Nacht, Regen, Schnee, Nebel und Gewitter dunkeln die Karte nur noch begrenzt ab und lassen ihr mehr Farbe.
- Die Geländeschattierung wird beim Herauszoomen schwächer und deckt die Karte nicht mehr zu.
- Satellit zeigt jetzt auch Orte und Grenzen. In Straßenkarte und Topografie stehen die Ortsnamen in 3D aufrecht über dem Gelände.

## 2.31.0 · 28.12.2026 · Wetter folgt dem Kartenausschnitt

- Wetteranzeige, Regen, Schnee, Nebel, Wind und Tageslicht zeigen in 3D jetzt immer das aktuelle Wetter in der Kartenmitte. Verschiebst du die Karte an einen anderen Ort oder suchst einen, wechselt das Wetter mit, etwa von Regen auf Schnee.
- Spielst du einen Weg ab oder verschiebst die Zeitachse, siehst du weiter das Wetter von damals. Verlässt die Karte den Weg, gilt wieder das aktuelle.
- Der Knopf „Wetter“ in der Werkzeugleiste geht jetzt auch ohne ausgewählten Weg.
- Antwortet der Wetterdienst an einem Ort nicht, versucht es die Karte am nächsten Ort sofort wieder und am selben Ort nach einer Minute.
- Verschiebst du die Zeitachse, bleibt das Wetter von damals stehen, auch wenn sich die Karte dabei neu zeichnet.
- „Meine Position“ kommt in 3D jetzt immer an. Bisher konnte der Neuaufbau von Gelände und Licht den Kartenflug abbrechen.
- Sprünge zu einem Abschnitt, etwa unter „Mehr“, bleiben nicht mehr auf halbem Weg stehen, wenn oben gerade eine Statusleiste verschwindet.

## 2.30.0 · 28.12.2026 · Amtliche Wetterwarnungen

- Die Karte färbt Gebiete, für die der Deutsche Wetterdienst gerade warnt: Gelb, Orange, Rot und Dunkelrot nach Warnstufe, Hitze und UV in Violett. Vorabinformationen, spätere und nur in Höhenlagen geltende Warnungen sind blasser. Beim Hineinzoomen bleibt fast nur der Rand, damit Karte und Weg lesbar bleiben.
- Eine Zeile unter Wetter und Regenradar nennt die wichtigste Warnung am eigenen Ort oder in der Kartenmitte. Ein Tipp zeigt alle Warnungen dort mit Zeitraum, Höhenlage, Text und Verhaltenshinweisen. Die Zeile erscheint nur, wenn im Ausschnitt gewarnt wird, und lässt sich einklappen.
- Fällt der Wetterdienst aus, steht das da, statt „keine Warnung“ vorzutäuschen.
- Abschaltbar unter Kartenstil → Wetter. Deckt Deutschland, Küste und Binnenseen ab.
- Behoben: Fiel die Hauptkarte aus, lag die Ersatzkarte über dem Regenradar.
- Datenschutzseite: Abruf von Regenradar und Warnungen beim Deutschen Wetterdienst ergänzt.

## 2.29.0 · 28.12.2026 · Regenradar mit Vorhersage

- Das Regenradar zeigt jetzt immer den Regen von jetzt. Bisher blieb es auf der Uhrzeit des gewählten Wegs stehen. Nur wer die Zeitachse abspielt oder verschiebt, sieht den Regen von damals (bis etwa drei Tage zurück).
- Neu: Vorhersage für zwei Stunden, Klartext für den Ort („Leichter Regen in etwa 15 Min“), Verlauf als Balken mit Regler, Zugrichtung und Tempo des Regens, gemessene Blitze mit Entfernung.
- Der Film zeigt vier Stunden und schiebt den Regen zwischen zwei Messungen in Zugrichtung weiter, statt zu springen. Die Kanten der Regengebiete sind weich.
- Weniger Datenverkehr: ein Bild von wenigen kB je Zeitpunkt statt vieler Kartenkacheln. Schwenken in der Umgebung lädt nichts nach.
- Unter Kartenstil → Wetter: Deckkraft und Blitze einstellbar. Die Leiste lässt sich einklappen.
- Fällt der Wetterdienst aus, steht das da, und das Radar versucht es nach einer Minute erneut.

## 2.28.1 · 28.12.2026 · Karte aufgeräumt

- Alles auf der Karte lässt sich einklappen: Werkzeugleiste, Tagesleiste, Wetter, die Knöpfe rechts und die Live-Anzeige haben jetzt einen Minus-Knopf. Übrig bleibt ein runder Knopf mit Symbol. Die Wahl bleibt auf dem Gerät gespeichert.
- „Meine Position“ holt in 3D auch das Wetter und das Tageslicht von hier und jetzt. Beim nächsten Weg, Tag oder Zeitpunkt gilt wieder das Wetter des Wegs.
- Behoben: In 3D lag der Kompass hinter dem Positionsknopf, und bei minimierter Zeitachse verdeckte die Höhenanzeige die Legende. Das Info-Symbol für die Kartenquellen sitzt wieder mittig und ist im dunklen Design hell.
- Behoben: Die Beispieljahre konnten beim Anmelden doppelt geladen werden und einen Fehler auslösen.

## 2.28.0 · 28.12.2026 · Echte Gewässer im 3D-Relief

- 3D-Reliefs zeigen Meer, Flüsse und Seen aus OpenStreetMap statt sie aus der Höhe zu raten. Marsch unter 0 m wie die Wesermarsch bleibt Land, dafür erscheinen auch Seen und Flüsse über dem Meeresspiegel. Die Daten kommen aus denselben OpenFreeMap-Kacheln wie die Karte.
- Sind die Kacheln nicht erreichbar, gilt wie bisher: Nur große zusammenhängende Flächen auf oder unter 0 m sind Wasser.
- Behoben: Auf der 3D-Seite war das Höhenprofil von Wegen ohne eigene Höhen falsch, wenn das Gelände feiner als 97 Punkte aufgelöst war.

## 2.27.1 · 28.12.2026 · Fehlerrunde nach dem Ausbau

- Behoben: Der Lebensfilm brach ab, wenn zwischen zwei Jahren ein Jahr ganz ohne Wege lag.
- Behoben: Verschwand die Fortschrittsleiste genau beim Klicken, rutschte die Seite, und der Klick ging verloren (etwa beim Speichern des Jahresziels). Sie wartet jetzt bis zum Loslassen.
- Behoben: 3D-Reliefs zeigten an flachen Küsten wie Dubai Wasserflecken an Land. Wasser ist jetzt nur noch, was als große Fläche auf oder unter 0 m liegt.
- Behoben: Im Reisebuch stand die Höhenquelle manchmal doppelt.

## 2.27.0 · 28.12.2026 · Reisebuch zum Drucken

- Jede erkannte Reise wird auf Wunsch ein PDF: Titelseite mit 3D-Relief, Überblick mit Weg und Strecke je Tag, danach je Reisetag Relief, Zahlen, Höhenprofil, Wetter, Orte und Fotos. Zu finden auf der Seite einer Reise unter „Reisebuch (PDF)“.
- Titel, Widmung, Format (A4 oder 21 × 21 cm) und Zahl der Fotos sind wählbar.
- Das Buch entsteht im Browser und wird nirgends hochgeladen. Text bleibt echter Text, Bilder haben rund 200 dpi.

## 2.26.0 · 28.12.2026 · Lebensfilm über alle Jahre

- Neuer „Lebensfilm“ in der Statistik und auf dem Globus: Alle Wege aller Jahre wachsen als Lichtspuren über die Erde, jedes Jahr in eigener Farbe. Die Kamera zeigt je Jahr die gewohnte Umgebung und fliegt zu den weitesten Reisen. Kilometer, Tage und eine Lebenslinie mit einem Balken je Monat laufen mit.
- Als Video speicherbar: kurz, mittel oder lang, hochkant, quer oder quadratisch, 720p oder 1080p. Der Film entsteht auf dem Gerät und wird nicht hochgeladen.
- Über GPS-Lücken wird keine Linie gezogen, Privatzonen bleiben verborgen. Bei reduzierter Bewegung zeigt der Film ein Standbild je Kapitel. Ohne Konto läuft er mit den Beispieljahren.

## 2.25.0 · 28.12.2026 · Heute vor einem Jahr

- Beim Öffnen der Karte zeigt eine kleine 3D-Szene, wo du am gleichen Datum in einem früheren Jahr warst: mit dem Wetter von damals und einem Foto des Tages. Gibt es mehrere Jahre, wählst du zwischen ihnen. Gibt es das Datum nicht, kommt ein Tag bis zu drei Tage daneben („Um diese Zeit vor einem Jahr“).
- „Ansehen“ öffnet den Tag, „Film“ fliegt den längsten Weg ab. Danach oder nach dem Schließen ist der Rückblick für heute erledigt. Abschalten unter „Mehr“ → „Darstellung“.
- Privatzonen bleiben verborgen, denn die Wege kommen schon bereinigt vom Server.
- Behoben: Nach einer Veröffentlichung übernahm die neue Version im Speicher des Browsers selten erst sehr spät.

## 2.24.0 · 28.12.2026 · Geteilte Links als Flug, Beispieljahre für Gäste

- Geteilte Strecken öffnen als Flug: Anflug vom Globus, echtes Gelände, Satellitenbild in den Bergen, Höhenprofil zum Ziehen, vier Kameras, Großansicht. Schon verschickte Links profitieren sofort. Ohne WebGL erscheint die Strecke als Zeichnung.
- Beim Teilen wählbar: das Wetter des Tages. Der Server fragt es einmal ab und speichert es im Link. Werte und Licht sind grob gerundet, Uhrzeiten stehen nicht im Link.
- Ohne Konto zeigt die App zwei erfundene Beispieljahre auf echten Wegen statt einer einzigen Runde: Karte, Tage, Reisen, Statistik und 3D-Seite.

## 2.23.3 · 28.12.2026 · Schneller Start, ruhiger Betrieb

- Schneller Start bei jedem Besuch: Statt rund 65 Dateien fragt der Browser nur noch nach der Seite, der Version und dem Karten-Worker. Alles andere kommt aus dem Speicher, eine neue Version ist trotzdem beim ersten Aufruf da.
- Behoben: Ein Aufruf ohne Netz mit Adresse wie `/#karte` startete nicht.
- Fehlerprotokoll nennt den Grund: Geräte ohne 3D-Grafik (`NoWebGL`), abgebrochene Verbindungen und voller Browserspeicher sind eigene Gruppen statt „UnknownError“. Fehlertexte werden weiterhin nie übertragen.
- Veröffentlichung ohne Fehlalarm: `deploy/ci-wait.sh` überspringt die Runde, solange die Tests laufen. Fehlgeschlagene Tests bleiben ein Fehler.
- Bibliotheken werden jeden Montag gegen die Schwachstellen-Datenbank OSV geprüft (`scripts/audit-libraries.cjs`, `.github/workflows/audit.yml`), auch MapLibre und mediabunny in `dist/`.

## 2.23.2 · 28.12.2026 · Zweite Prüfung: Import, Anmeldung, Ausfälle

- Import liest jetzt auch Dateien mit BOM oder in UTF-16, GPX ohne Zeitzone (gilt laut Standard als UTC), einzelne GeoJSON-Features sowie Exporte aus Dawarich, Overland und OwnTracks. Sekunden statt Millisekunden landen nicht mehr im Jahr 1970.
- Eine leere oder unsinnige Höhe kostet nicht mehr den ganzen Punkt. Eine beschädigte Datei in einem ZIP bricht nicht mehr den ganzen Import ab, und beschädigte Dateien melden „beschädigt“ statt „interner Fehler“.
- Unmögliche Zeiten (Jahr 0001, 1970 ohne Satellitenzeit, Zukunft) werden übersprungen, auch bei Punkten vom Gerät. Vorher zeigte ein einziger solcher Punkt das ganze Konto als Beispieldaten, und „Wann war ich hier?“ brach ab.
- Kurze Ausfälle des Webkontos, etwa während eines Releases, werden überbrückt. Dauert es länger, steht „Webkonto nicht erreichbar“ mit „Erneut laden“ da, statt still Beispieldaten zu zeigen. Ein kaputtes Jahr reißt die anderen nicht mehr mit.
- Zeitraum ohne Weg: Das Relief zeigt den eigenen längsten Weg mit Datum statt der Beispielroute. Ein leeres Webkonto wird nicht mehr zur Anmeldung aufgefordert.
- Konto und Verwaltung nennen den Grund eines Fehlers (falsches Passwort, zu viele Versuche) statt nur einer Nummer.
- Passwort ändern: Falsche Versuche mit dem alten Passwort werden gebremst. Kaputte Passkey-Antworten und ungültige Zeichen ergeben eine klare Absage statt eines Serverfehlers.
- Reisen mit vielen Daten: Die Seite blockiert nur noch rund 0,1 s statt 2 s.

## 2.23.1 · 28.12.2026 · Prüfung von Website und Backend

- Ohne WebGL 2 (alte Geräte, abgeschaltete Grafikbeschleunigung) startete die ganze Seite nicht. Jetzt fehlt nur die Karte, mit einem Hinweis. Liste, Tage, Reisen, Statistik, Import und Export laufen weiter, ebenso die Demo-Seite und geteilte Strecken.
- Statistik über alle Jahre: Die Datenbank berechnete Entfernungen und Privatzonen je Punkt viermal, und jeder neue Live-Punkt verwarf das Ergebnis aller Jahre. Jetzt wird einmal gerechnet, und abgeschlossene Jahre sowie Lieblingsorte bleiben im Speicher.
- „Jahr in 3D“ und „Nochmal abspielen“ bei geteilten Strecken: Knöpfe vor dem Laden der Karte werfen keinen Fehler mehr. Ist der Kartendienst nicht erreichbar, steht das im Bild.

## 2.23.0 · 23.12.2026 · Ortssuche auf der Karte

- Neues Werkzeug „Ort suchen“ in der Kartenleiste: 82.000 Städte, Berge, Pässe, Inseln, Flughäfen und Sehenswürdigkeiten weltweit (`dist/places.json`, erzeugt mit `tools/places.py` aus GeoNames), dazu eigene Orte und Koordinaten. Das geht auch ohne Konto.
- Mit Konto auch Adressen: in Deutschland über den eigenen Photon-Dienst, weltweit über Photon von komoot. Dorthin geht nur der Suchtext, und nur wenn die eigenen Quellen nicht reichen.
- Vom Treffer direkt zu „Wann war ich hier?“.
- Behoben: „Wann war ich hier?“ bekam live keine Antwort, weil der Kopf `X-Web1` fehlte.
- Einmalig nach dem Release: `bash deploy/enable-places.sh` (ohne sudo) startet die Verbindung zum Photon-Container.

## 2.22.2 · 23.12.2026 · Fehler aus der Vollanalyse

- Geteilte Strecken zeigen den Tag in der Zeitzone des Besitzers statt in UTC.
- Import- und Export-Dienst beenden sich bei einem Release sofort. Ein laufender Import geht danach direkt weiter, statt bis zu 10 Minuten zu warten.
- Der Wechsel von Textseiten zu Anmeldung, App und 3D-Seite meldet keinen Fehler mehr im Hintergrund.
- Der Hinweis auf einen ungültigen Teilen-Link steht am Computer wieder mittig.
- Klicks gehen nicht mehr verloren, wenn ältere Jahre genau in diesem Moment nachladen.

## 2.22.1 · 23.12.2026 · Dokumentation nach PR 175 bis 180

- README, Roadmap, Betriebsnachweis und Atlas-Status beschreiben den Live-Stand `7988379` mit Schema 32. Offen vermerkt: Freischaltung der Fehlerseite, Prüfung mit echtem Konto und echten Geräten. Keine Änderung an der App.

## 2.22.0 · 22.12.2026 · „Wann war ich hier?“, schnellere Privatzonen, robuste Importe

- Karte: neues Werkzeug „Wann war ich hier?“. Eine Stelle antippen zeigt alle Tage, an denen du dort warst, neueste zuerst, mit Uhrzeit und Dauer. Gesucht wird über alle Jahre und Originalpunkte. Ein Eintrag öffnet den Tag. Orte in Privatzonen bleiben ausgenommen.
- Privatzonen werden beim Speichern markiert statt bei jeder Abfrage neu berechnet (Migration 032). Mit einer Zone und 240.000 Punkten sinkt die Abfrage lokal von 824 auf 124 ms.
- Importe werden in Blöcken von 50.000 Punkten gespeichert. Bricht der Server ab, geht es beim letzten fertigen Block weiter.
- Admin-Cockpit: letzte Tages-, Wochen- und laufende Sicherung mit Alter. Bleibt eine aus, erscheint ein Hinweis.

## 2.21.0 · 22.12.2026 · Reisen, Zwischenspeicher, Warnungen

- Neue Seite „Reisen“ (`#reisen`, erreichbar über Tage und Statistik): Mehrtägige Reisen werden erkannt. Jede hat eine eigene Adresse mit Karte, Tagesliste, Wetter, Fotos, Film und Video.
- Jahre, Jahresdaten und Statistik bleiben im Speicher der API, bis sich ihre Daten ändern. Neue Live-Punkte erneuern nur das betroffene Jahr (Migration 031: `year_versions`, `map_version.base`).
- Migration 031 entfernt den doppelten Index `points_time` (gleich wie `point_time`, nie benutzt).
- API-Protokoll: Route, Methode und Fehlerursache je Anfrage, ab 2 Sekunden als langsam markiert. Datenbankfehler und Lesezugriffe über 5 Sekunden stehen im Fehler-Monitor. Adressen und Koordinaten werden weiterhin nicht protokolliert.
- Cockpit meldet neue Fehler seit dem letzten Besuch. Verwalter sehen auch auf der Karte einen Punkt am Konto.
- Eigene Fehlerseite (`404.html`, aktiv nach `sudo bash deploy/enable-404.sh`) und eigene Seitentitel für Karte, Tage, Reisen, Statistik und Mehr.

## 2.20.1 · 22.12.2026 · Anmeldung und Downloads abgesichert

- Behoben: Die Anmeldesperre vergaß falsche Passwörter nach spätestens 5 Sekunden und griff bei langsamen Versuchen nie. Fehlversuche zählen jetzt, bis eine Stunde lang keiner mehr dazukommt.
- Passwörter werden außerhalb des Hauptablaufs geprüft. Eine Anmeldung hält andere Anfragen nicht mehr auf. Die Antwortzeit verrät nicht, ob ein Konto existiert.
- Kontoexport und Gesamtabgleich: höchstens 2 gleichzeitig je Konto und 4 insgesamt. Nimmt der Empfänger 60 Sekunden lang nichts an, wird der Download beendet und die Datenbankverbindung frei.

## 2.20.0 · 22.12.2026 · Reisen vergleichen

- Statistik: neuer Bereich „Reisen vergleichen“. Zwei mehrtägige Reisen stehen Tag für Tag nebeneinander, mit Strecke, Aufstieg und Zeit in Bewegung, je Tag oder aufsummiert.
- Reisen mit Übernachtung werden erkannt und vorgeschlagen. Jeder andere Zeitraum bis 120 Tage geht auch.
- Beide Wege erscheinen im selben Maßstab. Tage ohne Aufzeichnung bleiben „keine Daten“. Alles wird im Browser gerechnet.

## 2.19.2 · 22.12.2026 · Dokumentation auf dem geprüften Stand

- README, Roadmap, Betriebsnachweis und die Atlas-Dokumente beschreiben jetzt den Live-Stand `a93d08d` mit Schema 30. Überholte Angaben (Browser-Import, lokale Sicherung, fehlender Branch-Schutz, „DGM1 nicht aktiv“) sind korrigiert oder als historisch gekennzeichnet. Keine Änderung an der App.

## 2.19.1 · 22.12.2026 · Passwort zurücksetzen vorbereitet

- Backend und Anmeldeseite können ein vergessenes Passwort per E-Mail-Link neu setzen: 30 Minuten gültig, einmal nutzbar, danach überall abgemeldet. Ohne Mail-Zugang bleibt alles aus und unsichtbar (`docs/MAIL.md`). Keine Datenbankänderung.

## 2.19.0 · 22.12.2026 · Anmeldeseite in 3D

- Neue Anmeldeseite: Hinter der Karte steht das echte Stilfser Joch bei Nacht. Ein Licht fährt die Passstraße hinauf, je weiter das Formular ausgefüllt ist. Nach der Anmeldung geht die Sonne auf.
- Szene drehen, Gelände antippen für die Höhe, Animation anhalten. Bei reduzierter Bewegung und auf schwachen Geräten ein Standbild. Es werden keine fremden Kacheln geladen.
- Der Browser schlägt vorhandene Passkeys direkt im E-Mail-Feld vor. Nach dem Registrieren kann man sofort einen Passkey einrichten.
- Prüfung der E-Mail beim Tippen, Stärkeanzeige fürs Passwort, Hinweis bei Feststelltaste, zuletzt genutzter Anmeldeweg, verständliche Meldungen ohne Netz.
- „Passwort vergessen?“ zeigt die Wege, die heute funktionieren. `login.html?mode=register` öffnet direkt die Registrierung.
- Behoben: Bei falschem Passwort stand nur „http_error“ in der Karte. Jetzt sagt sie, was los ist.
- Behoben: `next=` akzeptierte Adressen mit Backslash oder Tabulator, die auf fremde Seiten führen konnten.

## 2.18.0 · 22.12.2026 · Admin-Cockpit · Datenverkehr

- Neuer Bereich „Datenverkehr“: aktuelle Rate mit 3D-Ring der letzten 60 Minuten, Heute, Gestern, 7 Tage, 30 Tage, Monate, Gesamt und jeder einzelne Tag über Kalender oder Datumsfeld.
- 3D-Verlauf je Stunde oder Tag, Aufteilung nach Art, 3D-Landschaft über 26 Wochen, Wertetabelle, CSV-Export und Kachel in der Übersicht.
- Gemessen wird am öffentlichen Webserver (tatsächlich übertragene Bytes), gespeichert nur als Summe je Stunde und Art (Migration 030). Keine Adressen, Konten oder einzelnen Seitenaufrufe. Zeiten ohne Messung heißen „keine Daten“.
- Freischaltung auf dem Server einmalig mit `sudo bash deploy/enable-traffic.sh`, nach Migration 030 und Backend-Release.

## 2.17.0 · 22.12.2026 · Landingpage zeigt die echte App

- Neues Fenster mit den wirklichen Ansichten der App: Karte, Tage, Statistik und 3D-Relief, gefüllt mit zwei erfundenen Beispieljahren auf echten Wegen mit echter Geländehöhe. Kameraflug, Heatmap, „Höhe & Schnitt“, Verlauf, Wegevergleich und „Jahr in 3D“ laufen direkt darin. Neue Funktionen der App erscheinen dort von selbst.
- Eigene Datei testen (JSON, ZIP, GPX) mit dem Leser des echten Imports, ohne Hochladen. Beispielwoche als GPX, KML oder GeoJSON herunterladen.
- Endpunktschutz mit Regler und 3D-Vorschau.
- Kartenkapitel sind bedienbar: Tag der Wiedergabe, Wetter der Altstadt, Luftbild gegen Karte, Sonne über dem Wurmberg. Außerhalb des Bildes ruht die Kartenbühne.
- Entfernt: gezeichnete Attrappen und erfundene Zahlen. Behoben: „Cookie-Einstellungen“ auf der Landingpage zeigte nichts an.

## 2.16.0 · 22.12.2026 · Statistik, Tage, 3D-Seite und Reliefs

- **3D-Reliefs überall:** Berge werfen Schatten, fünf Oberflächen (Natur, Luftbild, Höhenstufen, Hangneigung, Papier), Spur nach Tempo, Höhe oder Steigung gefärbt, Überhöhung bis „naturgetreu“, Schilder für Start, Ziel, Gipfel und Kilometer, Großansicht und Bild speichern. Jede Option ist erklärt und gilt für alle Reliefs auf dem Gerät. Luftbilder laden erst, wenn sie gewählt sind.
- **Tage:** Monatskalender mit Spuren, Schnellauswahl, 3D-Ring über 24 Stunden, Tagesband, Einordnung („so weit wie …“), Chronik mit Lücken, Höhe und Tempo gekoppelt mit dem Relief, derselbe Tag in anderen Jahren.
- **Statistik:** 3D-Jahresring, Kennzahlen mit Verlauf, Jahresziel mit Hochrechnung, Meilensteine, 3D-Wochenuhr, Rekorde, Jahreskurven.
- **3D-Seite:** eigene Wege und ganze Tage aus dem Webkonto direkt wählen und sortieren, Verlauf für Höhe, Tempo und Steigung, Steigungsklassen, besondere Stellen zum Anspringen, Kinofahrt, Bild speichern.
- 3D-Seite auf dem Handy: „Ansicht“ öffnet direkt unter dem Relief, Änderungen sind sofort zu sehen.
- Behoben: Kamen ältere Jahre nach, schloss die Tageseite offene Einstellungen und setzte das Relief zurück.
- Behoben: Der Abstieg zählte bei Wegen aus dem Webkonto jedes Messrauschen mit. Er passt jetzt zum geglätteten Aufstieg.
- Behoben: „3D pausiert“ blieb nach dem Wechsel der Tour über dem Gelände stehen. Tage im Aktivitätskalender sind groß genug zum Antippen.

## 2.15.2 · 22.12.2026 · Feld „3D-Gelände“ auf der Karte

- Das Feld steht jetzt links über dem Player statt mitten auf der Karte und lässt sich mit einem Tipp auf eine schmale Zeile mit der Höhe verkleinern.
- Auf dem Handy startet es verkleinert, am Computer aufgeklappt. Die Wahl bleibt auf dem Gerät gespeichert.

## 2.15.1 · 22.12.2026 · Atlas 2.0 · Ladereihenfolge der 3D-Karte

- Bei langsamer Verbindung konnte die 3D-Ansicht starten, bevor der Baustein für die Schatten geladen war. Die Karte blieb dann flach. Behoben.
- „Kartenstil“ öffnete seit dem letzten Stand nicht mehr. Behoben, der Schalter „Amtliches Gelände“ gilt jetzt für alle Gebiete.
- Amtliches Gelände und Dächer für Oldenburg, Wesermarsch und Ammerland sind freigeschaltet.

## 2.15.0 · 22.12.2026 · Atlas 2.0 · A01/A02 Oldenburg, Wesermarsch und Ammerland

- Die 3D-Karte kann amtliches Gelände (1 m) und echte Dachformen stückweise vom eigenen Server laden, nur für den gezeigten Ausschnitt.
- Im Flachland blieben amtliche Häuser unsichtbar, wenn das Gelände fast auf 0 m liegt. Behoben.

## 2.14.0 · 22.12.2026 · Atlas 2.0 · A04 Landeseite auf demselben Kameramotor

- Anflug aus dem All und alle Kamerafahrten der Landeseite laufen ruhiger, mit Vorausblick und ohne Ruck beim Start.
- Handy: Messwert und Quellen verdecken die Überschrift im ersten Kapitel nicht mehr.

## 2.13.1 · 22.12.2026 · Atlas 2.0 · Restpunkte A01, A02, A05, A07, A10

- „Höhe & Schnitt“ erklärt, warum GPS-Höhen im Ganzen zu hoch oder zu tief liegen können.
- Gebäude zeigen ihre Farbe aus OpenStreetMap, wo eine eingetragen ist.
- Berge verdecken Regen und Schnee.
- Bei 200 % und 400 % Zoom überdeckt die Höhenanzeige den Player nicht mehr, die Statistik passt in die Breite.
- Animationen der Karte, des Jahresrückblicks und der Tour ruhen in Hintergrund-Tabs und setzen danach ohne Sprung fort.

## 2.13.0 · 22.12.2026 · Atlas 2.0 · A06 Wege vergleichen

- Statistik: zwei Wege nebeneinander, mit Höhe, Tempo oder Zeit über der Strecke und einer Tabelle der Unterschiede.
- Jede Stelle im Vergleich lässt sich auf der Karte abspielen, jeder Zeitraum im Verlauf auf der Karte öffnen.

## 2.12.0 · 22.12.2026 · Atlas 2.0 · A04 Anflug vom Globus

- Der Kameraflug beginnt im Weltall und fliegt bis zum Start deines Wegs. Abschaltbar, jederzeit unterbrechbar, bei reduzierter Bewegung aus.
- Im Film wählbar: „Mit Anflug vom Globus beginnen“.

## 2.11.0 · 22.12.2026 · Atlas 2.0 · A03 Schlagschatten

- Berge und Häuser werfen in der 3D-Karte Schatten passend zum Sonnenstand, auch ferne Berge außerhalb des Bildes.
- Amtliche Häuser liegen im Schatten von Nachbarhäusern und Hängen.
- Hausdächer bleiben bei tiefer Sonne erkennbar statt fast schwarz.

## 2.10.0 · 22.12.2026 · „Mehr“ und Admin-Cockpit in 3D

- „Mehr“: drehbare 3D-Landschaft der aktiven Tage je Monat und Jahr, Speicherturm, Endpunktschutz mit 3D-Vorschau, Daten-Check mit Empfehlungen, Quellen, Bereichsleiste mit Suche und neu geordnete Einstellungen.
- Admin-Cockpit: Systemkern mit Ampel und benannten Hinweisen, 3D-Säulen für Aktivität, Füllstände und Tagesrhythmus, Messwerte mit Verlauf, Befehle über Strg/Cmd + K, Filter für Sitzungen, Fehler und Audit, Audit als Zeitleiste mit Nachladen.
- Behoben: Speicher-Ring auf „Mehr“ war winzig, Fehlermeldungen im Admin sahen aus wie Erfolge, gesperrte Konten waren schlecht lesbar.

## 2.9.0 · 22.12.2026 · Atlas 2.0 · A09 Fotos und Wetter im Film

- Eigene Fotos vom Weg erscheinen im Film dort, wo sie aufgenommen wurden. Fotos in Privatzonen bleiben außen vor.
- Regen, Schnee und Wolken laufen im Takt der Filmbilder und ruckeln oder rasen nicht mehr.

## 2.8.0 · 22.12.2026 · Atlas 2.0 · A08 Landingpage

- Zwei neue Kapitel: Statistik mit antippbarer Beispielwoche und der Harz aus amtlicher Vermessung.
- Bewegung lässt sich anhalten, Kapitel lassen sich einzeln weiterschalten.
- Behoben: Die Kamera kam nach einem Kapitelwechsel manchmal nicht am Ziel an. Auf dem iPhone verdeckte die Karte des Kapitels die Leiste, Messwert und Quellenangaben.

## 2.7.0 · 22.12.2026 · Atlas 2.0 · A09 Wiedergabe und Film

- Kameraflug zeigt Strecke, Tempo, Höhe und Uhrzeit. Lange Aufenthalte laufen im Zeitraffer, das lässt sich abschalten.
- Video in Quer, Hochkant oder Quadrat, 720p oder 1080p, mit Überblick, Messwerten, Restzeit und Vorschau. Speichern oder direkt teilen.
- Behoben: Die abgespielte Linie verband Teilstücke über GPS-Lücken. Im Video fehlten der Marker und seit A07 Regen, Schnee und Wolken.
- Die Wiedergabe steht in Hintergrund-Tabs still und läuft danach an derselben Stelle weiter.

## 2.6.0 · 22.12.2026 · Atlas 2.0 · A06 Statistiken

- Neuer „Verlauf“ in der Statistik: Strecke, Bewegungszeit, Aufstieg, Höchsttempo, Aufenthalte und erfasste Tage nach Tag, Woche, Monat oder Jahr.
- Zeitraum mit zwei Reglern wählen, mit dem Vorjahr vergleichen, als Tabelle lesen, als CSV sichern, Tage direkt öffnen.
- 3D-Kalender: jede Säule ein Tag, drehbar, mit Wert zum Antippen.

## 2.5.0 · 22.12.2026 · Atlas 2.0 · A07 Wetterwelt

- Regen, Schnee und Wolken stehen jetzt in der Landschaft und drehen sich mit der Karte.
- Jeder Wettereffekt lässt sich einzeln abschalten, „Wetter bewegen“ hält alles an.
- Regenradar zeigt Uhrzeit und Farbskala und spielt die letzten zwei Stunden ab.
- Fehlende Wetterwerte erscheinen als unbekannt statt als 0. Die Quelle nennt Vorhersage, letzte Tage oder Archiv samt Abrufzeit.
- Behoben: Bei Ausfall oder offline blieb das Wetter vom vorigen Ort stehen. Der Zustimmungstext behauptete, Open-Meteo sehe deine IP-Adresse. Das stimmt nicht, unser Server fragt an.

## 2.4.0 · 22.12.2026 · Atlas 2.0 · A04 Kamerafahrt

- „Flug“ hat jetzt Pause, Regler, Tempo und vier Kameras. Greifst du selbst in die Karte, hält die Fahrt an und springt nicht zurück.
- „Kamera merken“ speichert eigene Kamerapunkte je Weg im Browser. Das Video nutzt dieselbe Fahrt.
- Bei GPS-Lücken wartet die Kamera und schneidet um, statt eine Strecke zu erfinden.
- Behoben: Während das Gelände lädt, kippt die Kamera nicht mehr in die Senkrechte.

## 2.3.0 · 22.12.2026 · Atlas 2.0 · A03 Licht und Schatten

- Die Tageszeit in der 3D-Karte kennt jetzt auch „Jetzt“, „Morgen“ und eine freie Uhrzeit mit angezeigter Zeitzone.
- Amtliche Gebäude werfen Schatten, passend zum Sonnenstand. Sie sind angenähert und lassen sich abschwächen oder ausschalten. Beim Sonnenlauf wandern sie mit.

## 2.2.0 · 22.12.2026 · Atlas 2.0 · A02 Gebäude (Pilot Harz)

- In Braunlage und Umgebung stehen 707 Gebäude mit ihren amtlichen Dachformen (LoD2, LGLN, CC BY 4.0) auf dem 1-m-Gelände. Antippen zeigt Dachform, Höhe und Bodenhöhe.
- Behoben: Bei verstärkten Höhen hob der Kameraschutz die Kamera doppelt an.

## 2.1.0 · 22.12.2026 · Atlas 2.0 · A05 Bewegung, zweiter Teil

- Auswahlfelder (Zeitraum, Tour, Kartenstil, Konto, Verwaltung) gleiten zur neuen Auswahl. Zustand und Fokus stimmen sofort.
- Hell/Dunkel wechselt auf allen Seiten mit Umschalter als Kreis vom Knopf aus. Textseiten blenden beim Wechsel weich über.
- Kennzahlen zählen nur noch vom zuletzt gezeigten echten Wert zum neuen. Vorher liefen sie bei jedem Anzeigen von 0 hoch.

## 2.0.0 · 22.12.2026 · Atlas 2.0 · A01 Gelände (Pilot Harz)

- Rund um Wurmberg und Braunlage nutzt die 3D-Karte amtliche 1-m-Höhendaten (DGM1, LGLN, CC BY 4.0). Überall sonst bleibt das weltweite Modell.
- Neu in der 3D-Karte: „Höhe & Schnitt“ zeigt die Geländehöhe am Punkt, den Querschnitt zwischen zwei Punkten und die GPS-Höhe des gewählten Wegs neben dem Gelände.
- Neu im Kartenstil: vier Szenen (Relief, Stadt, Hybrid, Topografie), Überhöhung 0 bis 3× und „Naturgetreu“.
- Behoben: Die Schummerung fehlte in der 3D-Karte, weil MapLibre ihre Quelle still verworfen hat. Die Höhenanzeige zeigte die verstärkte statt der echten Höhe.

## 1.2.1 · 21.12.2026 · Mobile 3D-Karte: HUD und Wetter ohne Überdeckung

- Das 3D-Höhenfeld und der Wetterstatus erhalten auf schmalen Displays getrennte Seitenbereiche. Das Höhenfeld beginnt unter Zoom-/Standortsteuerung; lange Wettertexte bleiben in ihrer Spur.
- Browser-Regression prüft Überlappungen zwischen Wetter, 3D-HUD und Standortsteuerung bei 320, 360, 390, 430 und 560 px.
- **PR #142** ist nach grünen Web-, Lighthouse-, Mobile-, API- und PostGIS-Pflichtchecks auf `main` gemergt (`a58c679022a566c9e46d922a0e6df24b2199fa23`). Chromium und WebKit liefen im abschließenden CI grün.
- **Live:** `/var/www/lh2gpx/current` zeigt auf `releases/a58c679022a566c9e46d922a0e6df24b2199fa23`; `https://lh2gpx.devroeber.de/` antwortet mit HTTP 200. Der Publisher hat die statischen Dateien verglichen; `mapx.css` und `sw.js` wurden zusätzlich direkt gegen den Release bytegenau abgeglichen.
- **iOS-CI** `50874828472` erfolgreich: Linux-Logiktests, optimierter Release-Build, iPhone-Simulator-Build und Simulator-Tests. Kein TestFlight-Upload.
- **Android** `50874828190` erfolgreich: Unit-Tests, Debug-APK und Lint; `LH2GPX-debug.apk` (18.122.241 Bytes), SHA-256 `b8aca5e34de025ad969cee224a80ee752b2eba4335d06732ee99ea318286a383`, mit `apksigner` geprüft.

## 1.2.0 · 21.12.2026 · 3D-Karte: Höhenstatus, Kamera-Quick-Control und Terrain-Schalter

- Die aktive 3D-Karte zeigt in einem kompakten Glas-HUD die am Kartenmittelpunkt abgefragte Geländehöhe, die Perspektivenneigung und – wenn bekannt – die regionale oder globale Höhenquelle. Ein Tap wechselt direkt zwischen Kameraperspektiven.
- „Echtes Gelände“ steuert nun MapLibre-Terrain, Schummerung und DEM-Kacheln. Gebäude und LGLN-Luftbilder bleiben separat steuerbar.
- Der Backend-ETag für MVT ist kontogebunden und berücksichtigt bei benutzerdefinierten Zeiträumen Start und Ende, passend zum nutzerbezogenen Server-Cache-Schlüssel.
- Die serverseitige Trackabfrage liest jetzt MVT-Pufferpunkte über Tilegrenzen hinweg ein, damit Linien an benachbarten Kacheln nicht vor der Clip-Zone abgeschnitten werden.
- Dies ist ein Teilstand. Geräte-/GPU-Abnahme, Verfügbarkeit/Lizenzen regionaler DGM-/LoD2-Daten und messbare Grafikbudgets bleiben offen.
- **PR #140** ist auf `main` gemergt (`3213ccb77dccd93862415f26df8194775e87f541`) und produktiv: Web-Release und API-Image tragen exakt diesen SHA. API-Readiness, statischer Publisher-Abgleich und isolierter Smoke-Test vor/nach Aktivierung bestanden; Web-, Browser-, Lighthouse-, API- und PostGIS-CI grün.
- Nachbuilds: iOS-CI `50864092599` erfolgreich (Release-/Simulator-Build und Tests; kein TestFlight-Upload). Android `50864092739` erfolgreich; signaturgeprüftes Debug-APK `LH2GPX-debug.apk`, SHA-256 geprüft.
- Vollständiger Bestands- und Ausbauaudit: [docs/MAP-3D-AUDIT.md](docs/MAP-3D-AUDIT.md).

## 1.1.2 · 21.12.2026 · R04/R05/R09/R10 abgeglichen; PR #135/#136/#138 produktiv

- `ROADMAP.md` trennt aktuelle Teilumsetzungen von noch ausstehenden Geräte-, Lizenz-, Betriebs- und Zugänglichkeitsabnahmen.
- Admin-Übersicht ergänzt um punktuelle Datenbank-Antwortzeit, Anzahl/maximale Verbindungen und Serverlast der letzten Minute. Die Werte enthalten keine Nutzer- oder Standortdaten.
- Mobile Landingpage zeigt jetzt auch den interaktiven Beispiel-Tourstatus in einer animierten Glaskarte; die hochfrequenten Zahlenupdates werden Screenreadern nicht als Live-Meldungen vorgelesen.
- Einheitliche, kurze Lift-/Press-Rückmeldung für aktive gemeinsame UI-Buttons ergänzt; deaktivierte und reduzierte Bewegungszustände bleiben davon ausgenommen.
- Produktionsstatus, Alarmierung und reale Geräteprüfungen bleiben ausdrücklich offen.
- PR #135 (`63f4afb`), #136 (`615fe90`) und #138 (`f3c60ca`) sind gemergt. Release `f3c60caa0029641f8dc1f8252688f9e0dc5970a0` ist auf Web1 live; statischer Publisher-Abgleich, API-Readiness und isolierter Import-/Export-Smoke sind erfolgreich. Main-Web- und Backend-CI sind grün.
- PR #136 verschiebt die Mobile-Kartenattribution an den unteren Bühnenrand, damit sie die Tourstatuskarte nicht überlagert. Reale Geräteabnahmen bleiben offen.
- PR #138 entfernt die Transform-Animation gemeinsamer Buttons, nachdem WebKit den Login-Button im Browser-Smoke wiederholt als instabil eingestuft hat. Hover-Schatten und die gedrückte Helligkeitsrückmeldung bleiben erhalten; Chromium- und WebKit-Smokes sind im PR- und Main-CI grün.
- Native Buildtrigger nach dem Website-Release: iOS-CI `50847306694` erfolgreich (Release-/Simulator-Build und Tests, kein TestFlight-Upload); Android `50847312935` erfolgreich, APK-Artefakt `LH2GPX-debug` verfügbar.

## 1.1.1 · 21.12.2026 · O01–O04 Teilumsetzung und produktiver Release (PR #126, #127)

- Produktiver Code `acd4200`: GPS-Qualitätsdiagnostik v2, getrennte Original-/abgeleitete Ansicht, Importstatus/Bestandsvergleich und mehrere Wiederanlauf-Identitäten, strikter optionaler Sync-Konflikt, gzip und lesende Importjob-API. SQL 028/029 produktiv. Karten-Bounds-Fix inkl. Pole/Datumsgrenze.
- GA4-Consent-Regrant korrigiert; frühere Eventabdeckung bewusst auf drei erlaubte Ereignisse reduziert, echte GA4-Netzwerk-/Property-Abnahme offen. Inhaltsbasierter SW-Cache.
- 10/10 PR-Checks, Main-CI beider Workflows, 37 lokale Tests und isolierter Smoke-Test grün. Vollständige Paket-/Geräte-/Importlastabnahme bleibt offen. [Details](docs/O01-O04.md).

## 1.1.0 · 21.12.2026 · Datadog Stufe 2 APM, Mobile-Perf, R05 3D-Kartenwelt & DSGVO-GA4-Tracking (PRs #116–#119)

- **Datadog Stufe 2 Backend-APM & Mobile-Perf (`PR #116`, `62c388c`):** Zero-PII-APM-Modul (`backend/app/apm.py`, `backend/tests/test_apm.py`, `backend/lh2gpx-web1-api.container`) für FastAPI (nur statische Routen-Templates) und PostGIS (nur `<VERB> <web1.object>`) über `/var/run/datadog/apm.socket` (`service:lh2gpx-web1`). Mobile-Landingpage-Perf dauerhaft stabilisiert (`maplibre-gl.css` & Demo-Skripte in `#appScripts`, Mobile-Hero-Blur/Backdrop-Filter entfernt + `content-visibility: auto`, lokal 0 ms TBT).
- **R05 3D-Kartenwelt (`PR #117`, `2de75ff`):** Strukturierte regionale DGM1-/LoD2-/DOP20-Abdeckungs- & Lizenz-Registry (`dist/region.js`, `dist/mapx.js` inkl. Live-Anzeige im 3D-Stildialog) sowie lokaler Gebäude-/Terrain-Kamera-Kollisionsschutz (`dist/camguard.js` mit 35-m-BBox-Index, 5-Punkt-Strahl, `terrain.exaggeration` & `featureHeight`).
- **DSGVO-konformes GA4-Voll-Tracking (`PR #118`, `0bfcf94` & `PR #119`, `b7a2a8c`):** Opt-in-Consent-Banner (`dist/analytics.js`, `dist/components.css`) ohne `unsafe-inline`, dauerhaft `ad_storage=denied` und Widerruf über *Cookie-Einstellungen* / `datenschutz.html`. Nach Einwilligung direktes GA4 (`G-DVM9JLWJQ1`) mit 9 Custom-Events (`lh_page_view`, `lh_scroll_depth`, `lh_story_chapter`, `lh_cta_click`, `lh_funnel_step`, `lh_outbound_click`, `lh_faq_open`, `lh_engaged_time`, `lh_web_vitals`) auf allen 9 öffentlichen Seiten (strikt ohne GPS-/Kontodaten, nicht auf Login/Konto/Admin/Freigaben). Caddy-CSP (`deploy/subdomain.caddy`) erweitert.

## 1.0.0 · 20.12.2026 · Phase 1 & 2, R06/R09/R10, SEO-Paket & Versionierung (PRs #111–#115)

- **Phase 1 Hardening (`PR #111`, `b926bff`):** Signierte OIDC-Validierung, Browserbindung, Schutz des letzten Anmeldewegs, private Share-Vorschau, Tages-/Zeitraumfilter, optionaler Passwortschutz, Privatzonen-Sync für Freigaben sowie PostGIS-Restore-Test im CI.
- **Phase 2 (`PR #112`, `73b15b7`, Migration `027.sql`):** Wiederaufnehmbarer Server-Import mit Pause/Fortsetzen (`?retry=1`), W3/W4-Geräteabgleich mit paginierter Foto-Privatzonen-Invalidierung und getrennten Live-/Sync-Freigaben, erweitertes Live-Tracking (`/api/v1/live/stream?details=true&slot=1..3`), versionierte Statistik-Caches, gekachelte Server-Heatmap ab 100.000 Punkten (`/api/v1/map/tiles/{z}/{x}/{y}`) sowie leichte mobile Landingpage (`boot.js`) + Mobile-Lighthouse-Budget (`lighthouserc.mobile.cjs`).
- **R06 / R09 / R10 (`PR #113`, `4c596dc`):** Live-Systemmetriken (`runtime`: DB-Größe, aktive Import-/Export-Queues, Uptime, Disk) in `/api/v1/admin/overview` & Admin-Cockpit, historischer Live-Player in `dist/live.js` (Play/Pause, Tempo 1×/2×/5×, Zeit-Scrubber), zentrale deutsche API-Fehlercodes (`LH2GPXKit.errText`) in `login.js`/`account.js`/`admin.js` sowie 320-px-Login-Fix + Test in `tests/smoke.cjs`.
- **R11 SEO-Paket (`PR #114`, `5d4b61d`):** `FAQPage`-JSON-LD & `hreflang` auf `index.html`, `noindex, nofollow` auf internen Seiten, sprechende Titles/`<h1>` auf `demo.html`/`tour.html`, neue Themen-Landingpages (`google-zeitachse-exportieren.html`, `json-zu-gpx.html`, `gps-heatmap-3d.html`, `en.html`), aktualisierte `sitemap.txt` und verzögertes Desktop-App-Laden in `boot.js`.
- **R12 Betrieb & Versionierung:** Branch-Protection auf `main` (alle 5 CI-Checks verpflichtend) + `delete_branch_on_merge`, Cleanup von 81 auf 2 Remote-Branches, Datadog HTTP-Uptime-Checks (`lh2gpx-web1-ready`, `lh2gpx-public-auth`) sowie sichtbare Versionierung (`v1.0.0`) im Footer, Admin-Cockpit, Impressum und `package.json`.

## 20.12.2026 · High-End Admin-, Konto- & Speicher-Cockpit, In-Flow-Ladeleiste & Feinschliff (`ec1e6bd` – `e796d18`)

- **Admin-Cockpit v2 & Migration 026 (`backend/db/026.sql`, `admin.sql`, `dist/admin.html/css/js`):** 5-Tab-Cockpit (Übersicht mit Echtzeit-KPIs, Speicher-Donut & 7-Tage-Aktivität, Konten & Kontingente inkl. Detail-Sheet/Anlegen/Sperren/Löschen, systemweite Sitzungen, Fehler-Monitor `web1.errors`, Sicherheits-Audit-Log mit Export), iOS-Safe-Area-Header isoliert von `web.css`, resilientes Laden via `Promise.allSettled`, `shares.expires_at`-Fix inkl. PostGIS-Regressionstest `admin.sql`.
- **Konto- & Speicher-Cockpit (`dist/account.html/css/js`, `dist/my-data.js/css`):** 5-Tab-Kontozentrale mit Live-Sicherheits-Score-Ring (`0–100 %`), Multi-Segment-Speicherverteilung, Passkey-/OIDC-Verwaltung, Passwort-Stärke-Meter, Browser-Sitzungen & Tracker-Geräten, DSGVO-Export und 2-stufigem Lösch-Dialog (`LÖSCHEN`); In-App-Speicher-Cockpit in `#mehr` mit SVG-Donut, semantischem `<progress>`, Multi-Segment-Balken und 2×2-Aktionskacheln.
- **Ladeleiste, Landingpage OIDC & `ui.js`-Fix (`dist/kit.js`, `components.css`, `index.html`, `landing.js/css`, `ui.js`):** Kompakte, aufklappbare In-Flow-Statusleiste `.ui-activity-dock` direkt unter `<header>` ohne Überlappung; Google-/Apple-Schnellanmeldung im Hero und Abschluss-Banner der Landingpage; `ui.js`-Fix für `accountDialog` (`features`-Fallback, richtige Avatar-Initiale & Direktlinks).
- **Feinschliff, PWA & Caching (`dist/datenschutz.html`, `impressum.html`, `login.html/css/js`, `demo.html`, `tour.html`, `share.html`, `freigaben.html`, `report.js`, `sw.js`, `deploy/subdomain.caddy`):** Einheitliches „Gelände“-Design inkl. Theme-Umschalter (`theme-sync.js`) auf allen Nebenseiten, vollständige 37-Dateien-Whitelist in `report.js` (`ui-33`), WebKit-WAAPI-Fix in `login.js`, OpenGraph/Canonical für `demo.html`/`tour.html`, PWA-Icons (`192`/`512`) + `web.webmanifest`, Service Worker `lh2gpx-web-20261220-w8` sowie 7-Tage-Caddy-Caching (`defer @static_assets`) für Fonts, Bilder und Vendor-Libs.

## 20.12.2026 · Einheitliche DB-Kontoverwaltung (`18f824b`, `cabdc43`, `61ed0bb`)

- **Datenbank (Migration 025):** `web1.accounts` um Profilfelder (`email`, `email_verified`, `display_name`, `role`, `disabled`, dynamische `quota_bytes`, `created_at`, `last_login_at`) erweitert; neue Tabellen `web1.auth_identities` (`password`, `google`, `apple`, `passkey`), `web1.auth_challenges` und `web1.audit_log` (ohne GPS-/Standortdaten); `web1.sessions` um `id`, `created_at`, `last_seen_at`, `user_agent` und gekürzten `ip_hint` (`/24` bzw. `/48`) erweitert.
- **Auth, Passkeys, OIDC & Rate-Limits (`backend/app/auth_core.py`, `auth_routes.py`, `webauthn.py`, `ratelimit.py`):** E-Mail/Passwort (`scrypt`), WebAuthn-Passkeys (ES256/RS256), Google-OIDC (PKCE S256, live aktiviert) und Apple-OIDC (ES256-JWT + `form_post` via `urllib.parse.parse_qs`, live aktiviert & im Browser bestätigt), IP- und kontobezogene Rate-Limits sowie exponentielle Fehlversuchs-Sperre (`FailureLockout`).
- **Einheitliche UI (`dist/login.html`, `account.html`, `admin.html`, `my-data.js`, `datenschutz.html`):** Passkey-Login, Registrierung/Anmeldung-Umschalter, Kontoprofil mit Passkey-/OIDC-/Passwort-/Sitzungsverwaltung, Admin-Ansicht (`admin.html`) für Rollen, Sperren, Kontingente und Audit-Log sowie aktualisierte Datenschutzerklärung.
- **Betrieb & Routing (`deploy/subdomain.caddy`, `backend/lh2gpx-web1-api.container`, `deploy/web1-release.sh`):** `/auth/*` und `/api/v1/{account,admin}/*` auf das einheitliche API-Backend (`127.0.0.1:18761`) umgestellt; `~/.config/lh2gpx-auth` read-only als `/run/lh2gpx-auth` im API-Container gemountet; Container auf `61ed0bb`, DB auf Migration 25, Frontend auf `cabdc43`.

## 19.–20.12.2026 · bis `5026836`

- `1fe8b1e` ergänzt die Fotokarte und den Abgleich von Privatzonen und Einstellungen.
- `dab6e53` zeigt Fortschritt für Import, Export, Fotos und Webkonto.
- `85ddae4` ändert die Live-Abfrage und den Privatzonenhinweis.
- `5026836` korrigiert unter anderem Anfragelimits, Speicherverbrauch, gleichzeitige Einstellungsänderungen, Live-Anzeige und mobile Bedienung. [Prüfstand](deploy/WEB1.md).

## Qualität, 3D-Korrekturen, Gäste ohne 401 & SEO · 19.12.2026 (`332fddc`, `af08587`, PRs 106–109)

- **3D-Wald hangfolgend (`dist/mapx.js`):** `wood3d` von `fill-extrusion` auf hangfolgendes `fill` umgestellt — keine schwebenden Platten mehr in Bergregionen; Jahreszeiten-, Schnee- und Nachtfarben bleiben erhalten. Beim Abschalten von 3D/Effekten werden alle 3D-Ebenen inkl. Wellen sauber entfernt.
- **Höhenkachel-Abbruch (`dist/mapx.js`, `dist/demo-world.js`):** `demterrain` und `lpdem` beachten jetzt MapLibres `abortController` und brechen verworfene Kachel-Downloads und Canvas-/PNG-Rekodierungen sofort mit `AbortError` ab (kompatibel mit bestehender `img-src`-CSP).
- **Gäste ohne unnötige 401-Fehler (`dist/ui.js`, `dist/cloud.js`, `dist/landing.js`, `dist/mapx.js`, `deploy/auth/lh2gpx_auth.py`):** `/auth/providers` meldet zusätzlich `signed_in`; Gäste lösen beim Laden von `/` und `/#karte` keine 401-Abrufe mehr auf `/auth/me`, `/api/v1/auth/me`, `/api/v1/records` oder `/api/v1/photos` aus (4× → 0×).
- **Karten-Warnung behoben (`dist/showmap.js`, `dist/mapx.js`):** fehlendes `wood-pattern` aus dem externen OpenFreeMap-`dark`-Stil wird bereits bei `style.load` bereinigt (0 Warnungen).
- **Backend Höhenabfrage (`backend/app/elevation.py`, `backend/app/terrain.py`):** GeoTIFF-Cache auf unveränderliche, threadsichere `array('f')`-Daten umgestellt; globales `Semaphore(1)` in `terrain.py` entkoppelt (`elevation_lock = Semaphore(4)`, `terrain_lock = Semaphore(2)` nur für CPU-Arbeit, kein Lock während HTTP-Netzwerkabrufen). Backend `332fddc` aktiv, Frontend `af08587` aktiv, Cache `fix2`.
- **SEO & Rechtliches (PRs 106–109):** Google-Search-Console-Verifikation, CSP-Vorlage um DWD/LGLN abgeglichen, Impressum und Verantwortlicher in der Datenschutzerklärung, `sitemap.txt`/`robots.txt` und Tippfehler im Export-Quadlet korrigiert.

## Karte · Nacht, Jahreszeiten, Himmel und Radar · 19.12.2026 (PR 103)

- **Nachtkarte:** „Modern“ wird nach Sonnenuntergang (Sonne unter −6°) von selbst zur dunklen Karte (Kartenstil → Karte).
- **Jahreszeiten:** Wiesen und Wälder (auch der 3D-Wald) färben sich nach dem Monat des Wegs; Südhalbkugel versetzt.
- **Wolkendecke:** echte Bedeckung (gesamt und tief) als Wolkenband am Horizont der geneigten Karte, zieht mit dem Wind.
- **Sonnenlauf:** Tag des Wegs im Zeitraffer (24 s) vom Morgengrauen bis in die Nacht, mit Uhr und Farbstimmung (Kartenstil → 3D).
- **Wetterwechsel:** Himmel gleitet weich zum neuen Wetter; Wetterleiste über der Zeitachse zeigt den Verlauf während des Wegs.
- **Mond und Polarlicht:** echte Mondphase und -stand, Mondlicht; Polarlicht aus dem Kp-Index (GFZ Potsdam, CC BY 4.0, über `/api/v1/weather/day` als `kp`), Vorschau „Polarlicht“.
- **Regenradar:** DWD Open Data (WMS `dwd:Niederschlagsradar`, 5 min, etwa die letzten 3,5 Tage), synchron zur Wiedergabe, sonst aktuell. CSP per `deploy/apply-csp-dwd.sh` (angewendet 19.12.). Backend 40071dd aktiv, Cache sky3.

## Landingpage 3 · alle Kapitel filmreif, neue Strecken-Darstellung · 19.12.2026 (PR 102)

- Demo-Woche Oldenburg liegt auf echten Rad- und Fußwegen (`scripts/build-demo-week.cjs`, FOSSGIS/OSRM, © OpenStreetMap ODbL → `dist/demo-week-routes.js`, 6 kB), gilt auch für die Demo-Seite.
- Strecken (ShowMap, auch Demo und geteilte Links): dunkle Kontur, Farbe, Glanzstreif, Richtungspfeile, Start/Ziel-Punkte, hervorgehobene Auswahl mit Leuchtsaum, Breiten nach Zoom, Namen optional entlang der Linie (`ShowMap.names`).
- Strecke bleibt bei Regen, Schnee und Nebel sichtbar: eigene Ebene über dem Wetter (`ShowMap.ink`, Stärke je nach Wetterlage) und das Wetter wird um die Spitze ausgespart.
- Alle Kapitel wie das Wetterkapitel: Verfolgerkamera (Start: Radtour, Wiedergabe: Montag, 3D-Stadt: Spaziergang im Schauer mit Regenbogen), Heatmap bei Sternennacht, Luftbild in der Sonne, Tagesnamen auf der Karte.

## Karte · Kartenstil verständlich, Effekte „Alle“, Anflug · 19.12.2026 (PR 100)

Der 3D-Tab im Kartenstil ist neu gegliedert (3D-Knopf oben, dann Ansicht und Leistung, Gelände, Gebäude und Natur, Licht und Himmel, Kameraflug), jede Option mit kurzer Erklärung. Wetter-Optionen gebündelt im Wetter-Tab. Effekte stehen standardmäßig auf „Alle“. Beim ersten Laden fliegt die Karte zum heutigen Tag (sonst zum neuesten), im Live-Modus zum ersten Live-Punkt. Cache ux1.

## Karte · Kein Neuladen, Wasser, Stadtlichter · 19.12.2026 (PR 98)

Die Grundkarte wird nicht mehr bei jedem Neuzeichnen neu geladen (behebt das Neuladen der Karte, weniger Speicher auf iOS). Der 3D-Wald verschwindet beim Ausschalten von 3D. Neu: Wasser mit Wellen und Glanz, Lichter bei Nacht.

## Landingpage · Weltreise durch alle Wetterlagen · 19.12.2026 (PR 97)

Neues Kapitel „06 · Wetter“ auf der Kartenbühne: Die Kamera fliegt über den Globus zu neun Orten (Sylt Sturm, Amalfiküste Sonne, Stilfser Joch Schneesturm, Dubai Hitze, Tokio Regen bei Nacht, Golden Gate Nebel, Miami Gewitter, Island Regenbogen, Tromsø Polarnacht) und fährt dort eine Demo-Strecke auf echten Straßen ab, mit WxFx-Wetter, Himmel und Licht passend zum Ort. Natur-Orte mit Satellitenbild (EOxCloudless) und Gelände, Städte mit 3D-Gebäuden. Orte per Knopf wählbar. Strecken einmalig vorberechnet (`scripts/build-demo-world.cjs`, OSRM/FOSSGIS, Daten © OpenStreetMap, ODbL) als `dist/demo-world.json`, keine neuen Kartendienste, keine CSP-Änderung. Stufe 1 ohne Gelände, Stufe 0 Standbild, reduzierte Bewegung ohne Flug und Fahrt.

## Karte · Fehler behoben, 3D realistischer · 19.12.2026 (PR 96)

MP4-Export enthält jetzt Wettereffekte und Farbstimmung. Die Windrose dreht mit der Karte. LGLN-Luftbilder samt Quellenvermerk nur noch, wenn der Ausschnitt Niedersachsen berührt (aktualisiert nach dem Verschieben). Wolkenschatten und Nebel sind am Boden verankert statt am Bildschirm. Die Nacht-Vorschau setzt Licht und Himmel richtig. Ohne Wetter-Freigabe zeigt ein Chip „Echtes Wetter zum Weg, tippen“. Realismus: Schummerung aus mehreren Richtungen, 3D-Wald aus OpenFreeMap-Landbedeckung (wood/forest, abschaltbar, nur Gerätestufe „Alle“), beleuchtete Fenster bei Nacht.

## Phase 3 · Wetter in 3D und 3D als Standard · 19.12.2026 (PRs 93, 94)

Die 3D-Karte zeigt jedes echte Wetter zur Zeit und am Ort des Wegs (Open-Meteo über `/api/v1/weather/day`). Alle WMO-Wettercodes haben eigene Effekte (`dist/wxfx.js`): Niesel, Regen, Starkregen, Schauerzellen, Eisregen mit Glitzern, Hagel, Schneegriesel, Schneefall, Schneesturm, Nebel, Raureif, Gewitter mit Blitzen, Sturm und Orkan mit Laub und Böen, sichtbarer Wind, Wolkenschatten, Sonnenstrahlen, Regenbogen, Sterne, Hitzeflimmern und Frost. Die Karte färbt sich passend ein (Filter auf dem Karten-Canvas), Gebäude und Gelände zeigen Schnee oder Nässe. Wetterkarte mit Windrose, Beaufort, Böen, Sicht, Luftdruck, Wolkenstockwerken und Tagesverlauf, Hinweis bei Sturmböen und Gewitter. 21 Vorschau-Lagen unter Kartenstil → 3D → Wetterlage, dazu Stärke und Blitze abschaltbar. Werte werden zwischen Stunden weich überblendet. Backend liefert zusätzlich Böen, Regen, Schneefall, Schneedecke, Wolken in drei Höhen, Luftdruck und Sicht (Release afc3ef4). Die 3D-Karte ist jetzt standardmäßig an (automatisierte Browser bleiben flach).
## Landingpage 2.0 · Kartenbühne mit Scroll-Kapiteln · 19.12.2026 (PRs 91, 92)

Die Startseite für Gäste ist jetzt eine echte Karte als Bühne: Start im Weltall auf dem MapLibre-Globus, Anflug nach Oldenburg in die 3D-Stadt, Wiedergabe mit Leuchtschweif. Sechs Kapitel steuern beim Scrollen Kamera und Ebenen (Import, Wiedergabe, Heatmap, 3D-Stadt, LGLN-Luftbilder, Reisen als Bögen auf dem Globus). Darunter Formate-Laufband, Bento-Raster, 3 Schritte, iPhone, Datenschutz, CTA-Band, FAQ. Stufe 0 bzw. ohne WebGL 2: Standbild `lp-poster.webp`; reduzierte Bewegung: keine Flüge, kein Autoplay. SEO: Open-Graph-Bild `og.png` (PNG, weil der Publisher nur feste Dateitypen ausliefert, kein jpg/xml), Twitter-Card, JSON-LD, Canonical, `robots.txt`. `ShowMap.create` kennt `{dark}`. Cache lp2b.

## Karte · Tagesleiste und Kalender · 19.12.2026 (PR 90)

Über der Karte liegt eine seitlich wischbare Leiste mit allen Tagen mit Daten (Wochentag, Datum, Strecke, Monatstrenner). Antippen zeigt den Tag, „Alle“ den gewählten Zeitraum. Das Kalendersymbol öffnet einen Monatskalender: nur Tage mit Daten sind wählbar, Pfeile springen zum nächsten Monat mit Daten, Monatsauswahl zum direkten Sprung. Pfeiltasten wechseln den Tag. Cache p3-8-days1.

## Phase 3 · 3D und Animation, Teil 1 · 19.12.2026 (PRs 85–89)

- Geräte-Stufen (`dist/tier.js`: Auto/Alle/Reduziert/Flach), Himmel, Nebel und Schummerung nach Sonnenstand, Globus (`atlas.js`) als MapLibre-Globus, Wiedergabe als Kometenschweif (MapLibre `line-gradient` statt deck.gl), Kameraflug mit MP4-Export (`dist/flight.js`, mediabunny MPL-2.0) (PR 85).
- „Modern“ (OpenFreeMap) als Standardkarte, 3D-Einstellungen ausgebaut, echtes Wetter im 3D-Modus nach Einwilligung (PR 86).
- View Transitions für Seiten, Kartenstil-Tabs, Landing → App und Design-Wechsel (PR 87).
- LGLN-DOP20-Luftbilder in Niedersachsen im 3D-Modus (CC BY 4.0, CSP per `deploy/apply-csp-lgln.sh`) (PR 88).
- „Jahr in 3D“ im Jahresrückblick mit MP4-Export, Privatzonen ausgeblendet (`dist/year3d.js`) (PR 89).

## Landingpage für Gäste · 18.12.2026 (PRs 82, 84)

`/` zeigt Gästen eine Landingpage mit 3D-Karte der Demo-Woche, angemeldeten Konten direkt die App (`gate.js`, `/auth/me`). Abschnitte Zeitachse, Touren in 3D, 3 Schritte, iPhone-App, Datenschutz, FAQ, Pro-Hinweis. Smoke-Test für den Landing-Klick stabilisiert (PR 84).

## Phase 2 Rest und App-Fotos · 18.12.2026 (PRs 74, 75, 78–81)

App-Fotos auf der Karte am Aufnahmeort, Ebene schaltbar (PR 74). Karte per Tastatur und Screenreader bedienbar und beschrieben (PR 75). Gäste sehen keine Konto-Werkzeuge (Import, Export, Sicherung, Tracker) (PR 78). MapLibre 6.22 als ES-Modul mit eigenem Worker (PR 79). Alle Ansichten auf `ui-*`-Komponenten, Ladeskelette für Webkonto-Statistik und Freigaben (PRs 80, 81).

## Phase 1 · Timeline-Fixtures und Ortsnamen · 18.12.2026 (PR 77)

Realistische Testdateien für alle drei Google-Formate (Android `Timeline.json` mit `semanticSegments`/`rawSignals`/`userLocationProfile`, iOS `location-history.json` mit `geo:` und Minuten-Offsets, Takeout `Records.json` mit E7-Überlauf und negativen Koordinaten). Lieblingsorte ohne Namen bekommen Namen vom selbst gehosteten Photon (Migration 023 `web1.geonames`, Timer `geonames.sh`), z. B. „Zuhause · Lappan, Oldenburg“.

## P0 · Live-Tracking · 18.12.2026 (PR 73)

Migration 022: PostgreSQL LISTEN/NOTIFY statt 2-Sekunden-Polling im Normalbetrieb, ein separater Listener pro API-Prozess, kontogebundene Wakeups ohne GPS- oder rohe Konto-ID im Notify-Payload. SSE-Snapshots dedupliziert, Heartbeat mit Auth- und Privatzonenprüfung, begrenzte Verbindungen, Fallback und Browser-Reconnect mit Backoff. Cache ui-33. Geräte- und Langzeitabnahme separat.

## P0 · Kontoweite GPS-Deduplizierung · 18.12.2026 (PR 72)

Exakte GPS-Punkte werden bei Import, Live und Sync kontoweit atomar dedupliziert. Migration 021 erhält weitere Dateireferenzen beim Löschen des ursprünglichen Imports; Quoten und Sync-Feed berücksichtigen physische Punkte. Referenzzahl pro Konto begrenzt, fehlgeschlagene Übernahme lässt Vorschau unverändert. Kein rückwirkendes Löschen von Bestandsdaten. Details: `docs/P0-PACKAGES.md`.

## Phase 4 · Fehler-Monitoring · 18.12.2026 (PR 70)

Backend- und Browserfehler werden als technische Kategorien und zugelassene Codepositionen pro Fingerabdruck aggregiert. Keine rohen Fehlermeldungen, Stacktraces, konkreten Request-Pfade, Standortdaten oder Nutzerkennungen speichern. Browser sendet maximal fünf Meldungen je Seite, API begrenzt auf 20 je zehn Minuten und IP im Prozessspeicher. Migration 020, Cache ui-32. Öffentliche Caddy-Freigabe und Produktivabnahme separat.

## Nachträge · 18.12.2026 (PRs 51–55, 66, 67, 69)

Phase 2: Design-Tokens aus „Gelände“ und Komponenten-Basis (#51), Barrierefreiheit mit axe im CI, Skip-Links und Fokusführung (#53), Gast-Einstieg unter Meine Daten (#54), Lighthouse-Budget im CI (#55). Nach der Anmeldung verschwindet die Gast-Karte und Webkonto-Daten laden sofort (#66). App-Sync: höheres Limit für den ersten Abgleich (#67). PITR-Korrektur: `web1-hba.conf` bleibt lesbar (444), sonst startet Postgres nicht (#69).

## Phase 4 · Point-in-Time-Recovery · 18.12.2026

Postgres archiviert WAL zstd-komprimiert (`archive_mode=on`, `archive_timeout=900`), `backend/ops/pitr.sh` schiebt sie alle 5 Minuten age-verschlüsselt auf die Storage Box, macht sonntags eine Basissicherung (`pg_basebackup`), räumt auf (5 Basen, Dumps 30 Tage) und kann in einem isolierten Wegwerf-Container wiederherstellen und prüfen. `web1-hba.conf` erlaubt lokale Replikation für `postgres`. Einrichtung: `deploy/enable-pitr.sh install|start` (ohne sudo).

## Phase-0-Reste · Wetter über den Server, Google-Linien · 18.12.2026 (PR 65)

Wetter für 3D-Ansichten kommt über `/api/v1/weather/day` (gerundet auf ~1 km, gemeinsamer Cache, Archivtage 30 Tage, sonst 1 h; 60 Abrufe/min je IP); Open-Meteo sieht nur noch den Server. Datenschutzerklärung: Abschnitte zu Wetter, Höhen- und Kartenkacheln sowie Fotos. Gestrichelte Google-Fahrten (ohne GPS-Punkte) sind jetzt unter „Kartenstil → Wege“ schaltbar, standardmäßig aus, mit Erklärung in der Legende. Null-sichere Ausdrücke für Heatmap, 3D-Säulen und Tempo-Farbe. Caddy-Route `weather/day` (sudo). Cache ui-31.

## Phase 1e · Import-Checkpoints · 18.12.2026 (PR 63)

Die Server-Prüfung speichert Punkte in Batches von 100 000 mit Checkpoint (Migration 019, `imports.checkpoint`). Bricht ein Import ab (Neustart, Zeitlimit, Absturz), setzt der nächste Versuch nach dem letzten Batch fort; das Zeitlimit von 540 s gilt pro Batch statt für den ganzen Import. Grenze von 4 auf 10 Mio. Punkte erhöht, bis zu 6 Versuche. Der Fortschritt beim Speichern steht jetzt in der Datenbank statt im Speicher des API-Prozesses (mehrere API-Worker möglich).

## Phase 1d · Lieblingsorte und Verkehrsmittel · 18.12.2026 (PR 62)

Die Server-Statistik (`/stats/{year}`, auch „Alle Daten“) liefert `places`: Aufenthalte, die innerhalb von etwa 120 m liegen, werden zu Lieblingsorten zusammengefasst (Name, Besuche, Stunden, erster und letzter Tag, ohne Privatzonen). Die Statistik zeigt die wichtigsten Orte. GPS- und Tracker-Strecken ohne Google-Aktivität bekommen ein Verkehrsmittel aus der mittleren Geschwindigkeit (zu Fuß, Rad, Auto, Flug). Cache ui-28.

## Statistik „Alle Daten“ · 18.12.2026

Die Jahresauswahl der Statistik hat oben die Option „Alle Daten“: Summen, Rekorde und Serien über alle Jahre, Balken pro Jahr statt pro Monat. `/api/v1/stats/0000` liefert dieselbe Auswertung über alle Jahre (mit `years`), ohne neue Caddy-Route. Cache ui-27.

## iOS-App-Sync · Backend · 18.12.2026 (PR 58)

Neue Schnittstelle `/api/v1/sync/*` für die iOS-App (Vertrag in `docs/SYNC-API.md`): Änderungsfeed mit Löschmarkern und Cursor, idempotenter Upload von Strecken (fortsetzbar) und Fotos mit Aufnahmeort, Privatzonen, Einstellungen, Jahresstatistik. Zugriff nur mit Geräte-Token und nachdem der Abgleich für das Gerät auf der Website erlaubt wurde (neuer Schalter „App-Abgleich erlauben“). Migration 018. Caddy-Routen per `sudo bash deploy/enable-sync.sh`. Cache ui-27.

## Phase 1c · Fotos im Webkonto · 18.12.2026 (PR 56)

Tagesfotos liegen für Kontonutzer im Webkonto statt im Browser: Upload verkleinert auf max. 1600 px (ohne Metadaten), Zuordnung zu Tag und Strecke per EXIF-Zeit und GPS wie bisher, Anzeige und Entfernen pro Tag, Übertragung alter Browser-Fotos mit einem Klick. Migration 017 (`photos.day/name/taken/track/dist`), Kontoexport enthält die Felder. Caddy-Routen für `/photos` (sudo). Cache ui-25.

## Phase 1b · Statistik auf dem Server · 18.12.2026 (PR 52)

`/api/v1/stats/{year}?tz=` rechnet pro lokalem Tag (wie Karte und Tage, mit Privatzonen): Summe, Aufstieg, aktive Tage, Monate, ISO-Wochen, Wochentage, längster und steilster Tag, längste und aktuelle Serie, Quellen, Aktivitäten, Regionen. Der geteilte Jahresrückblick nutzt dieselbe Engine in der Zeitzone des Nutzers (vorher UTC). Statistik zeigt eine Webkonto-Auswertung. Caddy-Route für `/stats` (sudo). Cache webkonto-11.

## Phase 1a · Formate und Export · 18.12.2026 (PR 50)

Import im Webkonto jetzt auch für KML/KMZ (gx:Track, Orte), TCX, FIT (Garmin, Wahoo, Coros), GeoJSON und gz-Dateien; ZIP-Exporte von Strava und Apple Health (Workout-Routen) mit bis zu 20 000 Dateien. Export als GPX, KML oder GeoJSON pro Zeitraum. Neue Abhängigkeit `fitdecode`. Cache webkonto-10.

## Phase 0 Stabilität · 18.12.2026 (PR 49)

Desktop-Karte blieb leer (`mapBase is not defined`, App startete vor `mapx.js`), jetzt Start nach `DOMContentLoaded` plus Smoke-Test im CI. Rate-Limits pro echter Client-IP statt einer gemeinsamen Proxy-Adresse, Freigabe-Limiter räumt auf, Tracker-Ingest pro Gerät begrenzt, gebündelt und ohne doppelte Punkte. Datenbank-Verbindungspool (`psycopg-pool`). Jahresgrenzen in lokaler Zeitzone, Jahresliste ohne Privatzonen-Punkte, `/tracks` mit Paging. Ladefehler älterer Jahre werden angezeigt. HSTS in Caddy. Teilen-Knopf in Karte und Tage, Importieren auf schmalen Handys nur als Symbol. Toter Code entfernt, Cache webkonto-9. Plan und Stand: [ROADMAP.md](ROADMAP.md).

## Nur noch Webkonto · 18.12.2026 (PRs 38–47, live ab 85900f6)

Die App liest Karte, Zeitachse, Tage und Statistik nur noch aus dem Webkonto; Gäste sehen Demodaten. Importe gehen direkt auf den Server: fortsetzbarer Upload, automatisches Speichern nach der Prüfung, Live-Fortschritt für Hochladen, Prüfen und Speichern mit Prozent, Rate und Restzeit (Migration 016). Kontoweite Duplikaterkennung, Tracker-Pakete mit < 10 min Abstand werden zu einer Strecke verbunden, GPS-Aufnahme im Browser speichert ins Webkonto. Exakte Server-Statistik mit Tagesgrenze in der eigenen Zeitzone, Speicher nach Quelle, Dateinamen im Importverlauf (Migration 015). Serverseitige Vereinfachung korrigiert, Privatzonen trennen Strecken, neuestes Jahr lädt zuerst. Demo-Tour (`demo.html`) und widerrufbare Teil-Links (`share.html`, `freigaben.html`, Migration 014). Zeitachse minimierbar, Legende einklappbar. Caddy gibt die Webkonto-Lese-API frei.

## Karte neu gestaltet · 17.12.2026

Neue Kartenstile „Modern“ und „Nacht“ (OpenFreeMap, Vektor), Hybrid mit scharfer deutscher Beschriftung. 3D-Modus mit Gebäuden, Geländeüberhöhung, Neigung, Licht nach Sonnenstand und Himmel. Wege mit Leuchten, Richtungspfeilen, Start/Ziel, Färbung nach Tempo/Höhe/Zeit und Wiedergabe-Fortschritt. Heatmap mit Paletten, Radius, Intensität, Legende und 3D-Hexsäulen. Wetterkarte statt Browser-Dialog, folgt der Zeitachse; Tageswetter mit Stundenverlauf. Kartenstil-Seite in Tabs. Zeitachse startet eingeklappt. Braucht CSP-Freigabe für tiles.openfreemap.org (deploy/apply-csp-openfreemap.sh).

## Einfachere Sprache

Die Geräteübersicht zeigt, ob das Konto Standorte empfangen darf. Eine eigene Rückfrage erklärt die Speicherung. Kürzere Hilfen zu Anmeldung, Speicher, Karte, Aufnahme, Import und Export.

## Tracker-Zugang · 17.12.2026

Erneute Anmeldung mit ausdrücklicher Webkonto-Verknüpfung, Rückkehr zur Kopplung, Abmeldung und Widerruf. Browser-Test mit simulierten Antworten. Caddy-Freischaltung und echter Gerätetest separat.

## Meine Daten · 17.12.2026

Neue Sammlungsübersicht mit Filtern, Importverlauf, Speicherstatus, Exportauswahl und separatem Löschbereich. Kopplungsdialog inkl. Einmalcode und Ablaufanzeige implementiert. Geräte-API öffentlich noch gesperrt. Browser-Test mit simuliertem Code, keine native Abnahme.

## Karten-Zeitachse · in Entwicklung

Einklappbare Steuerung, Marker verfolgen, Distanzbalken bei fehlenden Höhen und korrigierter Fortschritt. Explizite Höhenergänzung vorbereitet, öffentliche API noch nicht verfügbar.

## 0.6.0-beta.5 (seit 17.12.2026 live)
- 3D-Streckenlabor neu im Gelände-Design und in die Seite integriert: eigener „3D“-Tab in der Navigation, gleicher Kopf wie die App, Seitenkarte mit Kennzahlen und Stopps, Player mit Höhenprofil, Vollbild.
- Eine gemeinsame 3D-Engine für alle 3D-Ansichten (Liste, Player, Labor), interaktiv per Ziehen, Pinch, Mausrad und Tastatur.
- Echtes Gelände: 3D-Ansichten laden, wenn online, Höhendaten (Terrarium-Kacheln über AWS) passend zum Standort; ohne Netz bleibt das stilisierte Relief. Abschaltbar unter Kartenstil.
- Wetter in 3D: Für Strecken mit Zeitstempel wird das Wetter zur Mitte des Wegs (Open-Meteo, gerundete Koordinaten) als Regen, Schnee, Nebel, Wolken oder Gewitter dargestellt, mit Hinweis-Chip. Abschaltbar unter Kartenstil.
- Mobil deutlich größere Karte, kompakterer Player; Zeitraum-Leiste zeigt auf Touchgeräten nicht mehr zwei aktive Knöpfe.
- „Mehr“: kurze Erklärung unter jeder Option, deutsche Auswahlwerte (Hell/Dunkel/Wie Gerät, Ortszeit), Importverlauf mit einzeiligem Datum.
- Echtes Gelände wird im selben WebGL-Kontext getauscht statt in einer zweiten Canvas (verhinderte in Safari/WebKit den Verlust der Hauptkarte durch das Kontextlimit).
- 3D-Szenen pausieren hinter offenen Dialogen und zeichnen Vorschauen mit höchstens ~30 Bildern/s (Import wurde sonst ausgebremst); Live-Anzeige baut ihre Knöpfe nicht mehr bei jedem Update neu.

## 0.6.0-beta.4 (seit 17.12.2026 live, zusammen mit beta.5)
- 3D-Streckenlabor: Die aus dem Player übergebene eigene Strecke bleibt erhalten. Neuladen oder späteres Öffnen von `tour.html?track=local` zeigt weiter „Meine Tour“ statt der Beispielroute (vorher nach einmaligem Lesen gelöscht und nur 60 s gültig). „Vergessen“ löscht sie. Kopf mit LH2GPX-Marke.

## 0.6.0-beta.3 (seit 17.12.2026 live)
- Live-Modus: „Live“-Knopf auf der Karte zeigt die neuesten Standort-Updates mit pulsierendem Punkt, Spur der letzten 600 Positionen und Anzeige (Stand, Tempo, Genauigkeit, Punkte), Folgen ein/aus.
- Austauschbare Quellen über `Live.register`: dieses Gerät (Browser-Standort), Server-Feed (nur gleiche Herkunft, Standard `live/latest.json`, alle 15 s; vorbereitet für GPS-Tracker-App oder Dawarich-Proxy), Simulation.

## 0.6.0-beta.2 (seit 17.12.2026 live)
- 3D-Relief auf iPhone repariert: Shader ohne undefiniertes GLSL-Verhalten (schwarze Fläche auf Apple-GPUs), eigene Vertex-Arrays, Aufräumen entfernter Szenen, Kontextverlust abgefangen, höchstens vier aktive WebGL-Kontexte.
- Neues Diorama: schwebender Geländeblock mit Erdschichten, Bodenschatten, Höhenlinien und Raster, leuchtende Spur mit Lichthof, Lichtsäulen an Start und Ziel, Schwebeteilchen, Kamera-Einflug, per Ziehen drehbar.
- Zeitraum-Auswahl für Karte und Liste: 7/30/90 Tage, 1 Jahr, Alle, eigener Zeitraum mit Von/Bis und Jahresauswahl; Auswahl bleibt gespeichert.
- Liste: deutsche Bezeichnungen für Aktivitäten und Orte (Zu Fuß, Auto, Zuhause, Aufenthalt …), passende Symbole, Zeitspannen statt Startzeit, Tagesköpfe, Aufenthaltsdauer, Zeitachsenpfade unter 20 m ausgeblendet (auf der Karte sichtbar). Tage-Liste mit Routen-Silhouette.
- Zeiten standardmäßig in Gerätezeit (einmalige Umstellung bestehender Einstellungen; UTC bleibt unter „Mehr“ wählbar).
- Kartenstil-Sheet: Vorschaukarten mit aktivem Haken, Schalter für Höhenlinien (offline gesperrt), Heatmap-Gewichtung als Segmente, Datenschutzhinweis gebündelt.
- Eigene Checkboxen und Schalter, ruhiger Fokusrahmen (Sheet fokussiert sich selbst statt des Schließen-Knopfs), Tab-Leiste verdeckt den letzten Listeneintrag nicht mehr.

## 0.6.0-beta.1 (seit 17.12.2026 live)
- Komplettes Redesign nach dem Designsystem „Gelände“ aus LH2GPX 2.0 (iOS): neue Farb-/Typo-Tokens für Hell und Dunkel, deckende Kartenbedienung, Glas-Navigation (mobil schwebende Tab-Leiste), Konto-, Theme- und Sichtschutz-Knöpfe im Kopf.
- 3D: WebGL-Reliefs der eigenen Strecken (Einstieg, Seitenleiste, Tagesansicht, Wrapped) mit animierter Streckenspur; echte 3D-Karte mit Neigung, Drehung, Gelände (Terrarium/AWS) und Schummerung per „3D“-Schalter; bisheriger Globus heißt „Globus“.
- Bewegung: Seitenwechsel per View Transitions, Zahlen zählen hoch, gestaffelte Listen und Diagramme, Licht auf Karten. Reduzierte Bewegung und die Einstellung „Kartenanimationen“ schalten alles ab.
- Mobile Karte: Höhenprofil/Zeitachse im Dark Mode sichtbar (Fortschritt markiert), Attribution klappt ein und weicht dem Player aus, Standort/Aufnahme in rechter Spalte, Einpassen misst die Bedienelemente, „–“ statt „0 m“ ohne Höhendaten, Player-Uhrzeit in Gerätezeit, Tab-Leiste im Dark Mode korrekt.
- Anmeldung: neue Login-Seite (E-Mail und Passwort; Google und Apple vorbereitet) und eigenständiger Anmeldedienst `deploy/auth` mit Freischaltungen pro Konto. Basisfunktionen bleiben ohne Konto frei. Noch nicht auf dem Server eingerichtet.

## 0.5.1-beta.1 (Beta, seit 16.12.2026 live auf lh2gpx.devroeber.de)
- Dokumentation: geprüfter Betriebsstand und am Code geprüfte offene Punkte im README ergänzt; keine Änderung an `dist/`.
- WebKit-Import: Originaldateien werden vor der Prüfung in 4-MiB-Binärblöcken gespeichert, damit File-Objekte die Datenbank nicht blockieren.
- Importabschluss: sofort sichtbarer Status, gebündelte IndexedDB-Operationen, transaktionsinterne Journalprüfung, Wiederholung bei Tab-Sperre, Rückabwicklung bei Fehlern.
- Intervallindex, räumlicher Aufenthaltsindex, inkrementelle GPS-Linien, GPU-Reliefmesh mit CPU-Fallback, Wrapped als PNG und browserabhängiges Video.
- Deployment-Vorlagen auf tatsächliches Webroot /var/www/lh2gpx korrigiert; CI-geprüfter atomarer Server-Publisher mit Rollback und Timer, seit 16.12.2026 auf devroeber in Betrieb.

## 0.5.0-beta.1 (Beta, 16.12.2026 von 19:23 bis 20:10 MEZ live auf lh2gpx.devroeber.de)
- Eigenständige Weboberfläche: alte native Produktpräsentation samt Werbung entfernt; 3D-Streckenlabor als separate Seite, historische Links leiten weiter.
- WebGL-Globus, animierte Statistikvisualisierungen, Kalender, Aktivitätsdiagramm, Dark Mode, Kartenfilter.
- Strengere JSON-Validierung, Privatzonen-Segmentprüfung, Zeitintervall-Quellpriorität, Tagesgrenzen, GPS-Web-Lock.
- Sammlungssicherung und Wiederherstellung, optional verschlüsselt, weitere Exportformate.
- Datenbankindizes, Vorschaugeometrien, Syntax-, Kern- und Browserprüfungen, CI.
- Grenzen: keine vollständige aktive Datenbankverschlüsselung, kein weltweites 3D-Terrain mit Texturen, keine vollständige Geräteabnahme oder Veröffentlichung.

## Tracker und Speicher · in Entwicklung

Konto-Stream statt voreingestellter JSON-Datei. Gesonderte Empfangsfreigabe. Speicherübersicht mit Serverkontingent, Geräteplätzen, Browserdetails und Aktualisierung.

## Webkonto-Importe
Vorschau vor dem Speichern, Export und Löschung im Webkonto. Speicherbedarf wird nach dem Speichern korrigiert. Migration 012 erforderlich.

## Web1-Betrieb
Einheitlicher Container-Release, versionierte Caddy-Regeln und Freigabeskripte, isolierter Test für GPX und Tracker. Keine Änderungen an dist.
