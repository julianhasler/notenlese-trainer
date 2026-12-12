# Spezifikation – Music Coach

## 1. Ziel

Interaktive Lern-App für Notenlesen mit Fokus auf Rhythmus und Tonhöhe. Didaktisches Prinzip: Rhythmus und Tonhöhe zuerst getrennt üben, dann kombinieren. Jede Stufe führt genau ein neues Konzept ein. Fortschritt messbar, Schwächen werden gezielt wiederholt.

Zielgruppe: Anfänger bis fortgeschrittene Anfänger, die Noten vom Blatt lesen lernen wollen (Instrument egal).

## 2. Datenmodell (`core/model`)

```ts
type Step = 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B';   // englisch, wie MusicXML
type Pitch = { step: Step; alter: -1 | 0 | 1; octave: number }; // C4 = eingestrichenes c

const PPQ = 480;                       // Ticks pro Viertel
type Ticks = number;                    // immer Integer

type RhythmEvent =
  | { kind: 'note'; duration: Ticks; tiedFromPrevious?: boolean; pitch?: Pitch }
  | { kind: 'rest'; duration: Ticks };

type TimeSignature = { beats: number; beatUnit: 4 | 8 };
type Measure = { events: RhythmEvent[]; tuplets?: TupletSpan[] };
type TupletSpan = { startIndex: number; count: 3; notesOccupied: 2 };
type Exercise = { timeSignature: TimeSignature; measures: Measure[]; clef?: 'treble' | 'bass' };
```

Dauern: ganze 1920, halbe 960, punktierte Viertel 720, Viertel 480, punktierte Achtel 360, Achtel 240, Triolen-Achtel 160, Sechzehntel 120.

Invariante (mit Test): Summe der Ticks pro Takt = `beats * (4 / beatUnit) * PPQ`.

Hilfsfunktionen: `midiNumber(p)`, `frequency(p)` (A4 = 440 Hz), `diatonicIndex(p) = octave * 7 + stepIndex`, `formatGerman(p)`:
- B natürlich → „H“, B mit alter −1 → „B“
- Kreuz: Fis, Cis, Gis …; b: Es, As, Des, Ges, aber Bb → „B“, Eb → „Es“, Ab → „As“
- Optional mit Oktavangabe (C4 → „c¹“ oder „C4“, einstellbar)

## 3. Timing und Audio (`audio/`, `input/`)

### Eine Uhr
Alle musikalischen Zeitpunkte sind Sekunden auf `Tone.getContext().rawContext.currentTime` (AudioContext-Zeit). Geplante Klicks werden über den Tone.js-Transport mit Vorlaufzeit gescheduled, nie per `setTimeout`/`setInterval`.

### Tap-Zeitstempel umrechnen
Eingaben kommen als DOM-Events (`pointerdown`, `keydown`) mit `event.timeStamp` (Performance-Uhr). Umrechnung auf die Audio-Uhr beim Eintreffen:

```ts
const ts = audioContext.getOutputTimestamp(); // { contextTime, performanceTime }
const tapContextTime = ts.contextTime + (event.timeStamp - ts.performanceTime) / 1000;
```

`getOutputTimestamp` bezieht sich auf das, was gerade am Ausgang hörbar ist, und gleicht damit einen Teil der Ausgabelatenz aus. Danach wird zusätzlich die Nutzerkalibrierung abgezogen: `tapCorrected = tapContextTime - calibrationOffsetSec`.

Fallback, falls `getOutputTimestamp` fehlt: `currentTime + outputLatency` verwenden und im Kalibrierungsscreen darauf hinweisen.

### Kalibrierung
Eigener Screen, beim ersten Rhythmus-Start angeboten, jederzeit in den Einstellungen wiederholbar.
- 4 Takte Viertel-Klicks bei 90 BPM, Nutzer tippt mit
- Erste 4 Taps verwerfen (Einschwingen), Offset = Median der Abweichungen der übrigen
- Plausibilitätsgrenze: |Offset| ≤ 300 ms, sonst Fehlermeldung und Wiederholen
- Ergebnis in Einstellungen speichern. Hinweis, dass Bluetooth-Kopfhörer meist grössere Latenz haben und eine Neukalibrierung brauchen.

### Eingabe
- Tap-Button mit `pointerdown` (nicht `click`), Leertaste mit `keydown`
- `event.repeat` ignorieren, nicht auslösen, wenn ein Eingabefeld Fokus hat
- Kurzes akustisches Tap-Feedback (abschaltbar)

### Einzählen
Ein Takt Vorzähler (Anzahl Schläge = Taktart), erste Zählzeit betont. Countdown-Anzeige wird aus der Audio-Uhr abgeleitet (`Tone.Draw` oder rAF-Loop mit Vergleich gegen `currentTime`), nicht mit `setInterval`.

## 4. Rhythmus-Modul

### Zellen-Ansatz
Übungen werden aus **Zellen** zusammengesetzt. Eine Zelle ist ein kurzer, notationskorrekter Baustein, der eine oder zwei Zählzeiten füllt. So bleiben Balken und Gruppierung immer korrekt, und der Generator kann Takte frei kombinieren.

| Stufe | Neu eingeführt | Zellen (Dauer in Zählzeiten) | Takt |
|---|---|---|---|
| 1 | Viertel | `q` (1) | 4/4 |
| 2 | Halbe, Ganze | `h` (2, nur auf Zz 1 oder 3), `w` (4, ganzer Takt) | 4/4 |
| 3 | Achtel | `8 8` balkiert (1) | 4/4 |
| 4 | Pausen | Viertelpause (1), halbe Pause (2, Zz 1/3), `8 8r`, `8r 8` (1) | 4/4 |
| 5 | Punktierte Viertel | `q. 8` (2, Zz 1/3), `h.` + `q` (4) | 4/4 |
| 6 | Synkopen | `8 q 8` (2), `8r 8` + `q` (2), `8 q.` (2) | 4/4 |
| 7 | Sechzehntel | `16 16 16 16`, `8 16 16`, `16 16 8`, `8. 16` (je 1) | 4/4 |
| 8 | Triolen, 3/4 | Achteltriole (1), alle bisherigen Viertel-Zellen | 3/4 und 4/4 |

Erweiterung später: Stufe 9 mit 6/8 (Zählzeit = punktierte Viertel), Stufe 10 Haltebögen über Taktstrich.

Didaktische Regeln für den Generator:
- Jede Stufe darf alle Zellen der vorherigen Stufen verwenden.
- Pro Übung erscheint das neue Konzept der Stufe mindestens einmal (sonst neu würfeln).
- Keine Zelle überschreitet den Taktstrich.
- Standardlänge 2 Takte, einstellbar 1–4.
- Die letzten 5 Übungen werden nicht wiederholt (Vergleich über serialisierte Zellenfolge).
- Seedbarer Zufall für Tests.

### Soll-Onsets
Soll-Onsets = Startzeit jeder `note`, die keine Pause und nicht `tiedFromPrevious` ist. Umrechnung: `onsetSec = startTime + ticks / PPQ * (60 / bpm)` (bei 4/4 und 3/4; bei 6/8 Zählzeit beachten).

### Trefferfenster
- `shortestIoi` = kleinster Abstand zwischen zwei aufeinanderfolgenden Soll-Onsets (in Sekunden)
- `window = max(0.04, min(0.25 * beatSec, 0.5 * shortestIoi))`
- Bewertung pro Treffer: |Abweichung| ≤ 0.35 · window → „genau“, ≤ window → „ok“

### Matching
Zeitlich **monotones** Matching (Alignment): Taps und Soll-Onsets sind beide sortiert, ein Tap darf keiner früheren Note zugeordnet werden als der vorherige Tap. Per dynamischer Programmierung (O(n·m)):
1. maximiere die Anzahl Treffer innerhalb des Fensters,
2. bei Gleichstand minimiere die Summe der absoluten Abweichungen.

Nicht zugeordnete Taps = falsche Taps. Nicht getroffene Noten = verpasst.

### Auswertung
- Treffer / Soll-Onsets, Genauigkeit in %
- Falsche Taps
- Mittlere **absolute** Abweichung in ms
- Mittlere **vorzeichenbehaftete** Abweichung in ms mit Klartext („Du bist im Schnitt 28 ms zu früh“) – das ist das hilfreichste Feedback
- Noten im Notenbild einfärben: genau / ok / verpasst; falsche Taps als Marker unter dem System

### Ablauf
Tempo-Regler (40–160 BPM, pro Modul gespeichert) → Start → Einzählen → Cursor läuft synchron → Auswertung → „Nochmal“ / „Neue Übung“. Optional „Vorspielen“: App klopft den Rhythmus einmal vor.

## 5. Tonhöhen-Modul

| Stufe | Inhalt | Notenpool |
|---|---|---|
| 1 | Linien Violinschlüssel | E4 G4 B4 D5 F5 |
| 2 | Zwischenräume Violinschlüssel | F4 A4 C5 E5 |
| 3 | Linien + Zwischenräume | E4 bis F5 |
| 4 | + Hilfslinien und Randnoten | C4 bis C6 (C4, A5, C6 mit Hilfslinien; D4, G5, B5 ohne/am Rand) |
| 5 | Bassschlüssel | G2 bis A3 |
| 6 | Beide Schlüssel gemischt | Pools 3 + 5, plus C4 im Bassschlüssel (Hilfslinie oben) |

Erweiterung später: Stufe 7 Vorzeichen (♯/♭ einzeln), Stufe 8 Tonart-Vorzeichnung.

Merksätze im UI (Stufe 1–2 und 5), z. B. Linien Violinschlüssel von unten E-G-H-D-F.

Eingabe:
- Sieben Buttons in deutscher Benennung: C D E F G A H
- Tastatur: C D E F G A H direkt. Taste B standardmässig **inaktiv** (im Deutschen = Bb), in den Einstellungen umschaltbar auf „englische Benennung (B = H)“
- Option „Ton mitspielen“ (Standard an), Option „Hilfe“ (Buchstabe einblenden, zählt dann nicht für SRS)

Ablauf: Note anzeigen → Ton nach 200 ms → Antwort → Feedback (richtig: 700 ms, falsch: 1500 ms und richtige Lösung hervorheben) → nächste Note. Statistik: richtig, falsch, Quote, Ø Antwortzeit.

## 6. Intervall-Modul

### Berechnung (allgemein, funktioniert auch mit Vorzeichen)
```
number = |diatonicIndex(b) - diatonicIndex(a)| + 1
simple = ((number - 1) % 7) + 1         // für zusammengesetzte Intervalle
semis  = |midi(b) - midi(a)| mod 12 (Oktave: 12)
ref    = {1:0, 2:2, 3:4, 4:5, 5:7, 6:9, 7:11, 8:12}[simple bzw. 8]
diff   = semis - ref
reine Klasse (1,4,5,8):  diff 0 rein, -1 vermindert, +1 übermässig
grosse Klasse (2,3,6,7): diff 0 gross, -1 klein, -2 vermindert, +1 übermässig
```
Pflicht-Testfälle: C4–E4 grosse Terz, E4–G4 kleine Terz, F4–B4 übermässige Quarte, B4–F5 verminderte Quinte, E4–F4 kleine Sekunde, C4–C5 reine Oktave, D4–C5 kleine Septime.

### Stufen
| Stufe | Inhalt | Antworten |
|---|---|---|
| 1 | Sekunde bis Quinte, nur Zahl | 4 Buttons |
| 2 | Sekunde bis Oktave, nur Zahl | 7 Buttons |
| 3 | + Qualität, nur rein/gross | 7 Buttons |
| 4 | Alle Qualitäten | 13 Buttons, gruppiert nach Zahl |
| 5 | Gehörtraining (Noten verdeckt) | 7 Buttons, Noten nach Antwort aufdecken |

Notenpool: C4 bis A5, nur Stammtöne (Vorzeichen als spätere Stufe).

Darstellung: Notennamen **nicht** neben den Köpfen anzeigen (sonst wird gerechnet statt gelesen); erst im Feedback. Harmonisch = Köpfe übereinander (Sekunden versetzt, macht VexFlow), melodisch = nebeneinander. Melodisch aufsteigend/absteigend einstellbar. Button „Nochmal hören“. Streak-Zähler.

Eselsbrücke als einblendbare Hilfe: Prime gleicher Ton, Sekunde Nachbarton, Terz überspringt einen Ton (Linie–Linie oder Zwischenraum–Zwischenraum), Quarte zwei, Quinte drei (wieder Linie–Linie) usw.

## 7. Spaced Repetition (`core/srs`)

Item-Schlüssel: `pitch:treble:E4`, `pitch:bass:G2`, `interval:m3`, `rhythm:cell:8-q-8`.

```
weight initial = 2
richtig          -> max(0.5, w * 0.6)
richtig, langsam -> w * 0.9     (langsam = > 2 × Median der eigenen Antwortzeiten dieser Stufe)
falsch           -> min(8, w * 1.8)
mit Hilfe        -> unverändert
```
Auswahl: gewichteter Zufall über den Pool der Stufe, kein direktes Wiederholen desselben Items. Für Rhythmus: Zellen mit hohem Gewicht werden im Generator bevorzugt (Zelle zählt als „falsch“, wenn eine ihrer Noten verpasst oder nur „ok“ war).

Gewichte persistent speichern (§8).

## 8. Persistenz (`storage/`)

localStorage-Key `nlt:v1`, ein JSON-Objekt:

```ts
{
  schemaVersion: 1,
  settings: {
    calibrationOffsetMs: number | null,
    englishNoteNames: boolean,
    playSound: boolean,
    octaveFormat: 'scientific' | 'helmholtz',
    bpm: { rhythm: number, musicxml: number },
    language?: 'de' | 'en'   // fehlt = Browsersprache
  },
  progress: { [module: string]: { [level: number]: { attempts: number; last20: number[] /* Quote 0–1 */ } } },
  srs: { [itemKey: string]: { w: number; lastSeen: number } }
}
```
Lesen und Schreiben in try/catch, bei kaputtem JSON auf Default zurückfallen. Migrationsfunktion `migrate(old) -> current` ab Version 2.

Stufenfreigabe: Empfehlung „nächste Stufe“, wenn die letzten 10 Versuche ≥ 80 % hatten. Keine harte Sperre, alle Stufen sind wählbar.

## 9. MusicXML-Modul

- Datei-Upload: `.musicxml`, `.xml`, `.mxl`. Laden und Rendern mit OSMD (`osmd.load(...)`, dann `osmd.render()`); ob `.mxl` direkt als Blob/String geladen werden kann, gegen aktuelle OSMD-Doku prüfen.
- Auswahl von Stimme/Part (bei Klavier: rechte oder linke Hand).
- Soll-Onsets aus dem OSMD-Cursor ableiten: Cursor von Anfang bis Ende iterieren, je Position Zeitstempel (in ganzen Noten) und die Noten der gewählten Stimme sammeln. Pausen und übergebundene Folgenoten überspringen. **Exakte API-Namen gegen die OSMD-Doku verifizieren**, nicht raten.
- Tempo: Nutzer-BPM (Standard: Tempoangabe der Datei, falls vorhanden, sonst 80).
- Modi:
  1. **Anhören**: Tone.js spielt die Stimme, Cursor läuft mit.
  2. **Mitklopfen**: wie Rhythmus-Modul, gleiche Matching-/Scoring-Funktionen aus `core/rhythm` wiederverwenden.
  3. später **Vom-Blatt-Spielen** mit Web MIDI (Tonhöhe + Timing) oder Mikrofon.
- Cursor-Bewegung zeitlich über Tone.js scheduled (`Tone.Draw`), nicht per Timer.
- Abschnitt wählbar (Takt von–bis) und als Schleife übbar.
- Fehlerfälle mit verständlicher Meldung: unbekanntes Format, leere Stimme, nicht unterstützte Elemente.
- Mitgelieferte Beispielstücke: eigene, gemeinfreie, kurze Übungen (selbst in MuseScore erstellen und als MusicXML exportieren).

Hinweis: OSMD bringt intern eine eigene, gepatchte VexFlow-Version mit. Prüfen, dass das parallel zu VexFlow 5 im Bundle keine Konflikte gibt.

## 10. Bekannte Fehler der Prototypen – nicht wiederholen

1. Klicks auf der Audio-Uhr, Taps mit `performance.now()` gemessen → zwei Uhren, Drift. Lösung §3.
2. Keine Latenz-Kalibrierung → mit Bluetooth-Kopfhörern systematisch 150–250 ms „zu spät“.
3. Countdown und Cursorstart per `setInterval` statt aus der Audio-Uhr.
4. Noten als handgezeichnete SVG-Ellipsen: Achtel ohne Balken, Synkopen ohne Haltebögen, Behelfs-Pausenzeichen. Lösung: VexFlow.
5. Didaktische Reihenfolge verletzt: Punktierungs-Stufe enthielt schon Sechzehntel, bevor diese eingeführt waren.
6. Intervall-Quiz zeigte Notennamen neben den Köpfen → Aufgabe wird zur Rechenaufgabe.
7. Taste B pauschal als H gewertet → bei Vorzeichen falsch. Lösung: englische Namen intern, Mapping einstellbar.
8. Notendauern als Floats (1/3 für Triolen) → Rundungsfehler. Lösung: Ticks.
9. Globaler Leertasten-Listener ohne `repeat`-/Fokus-Prüfung.
10. Statistik und SRS-Gewichte gingen beim Neuladen verloren.
11. Feste Musterlisten mit 4–7 Takten pro Stufe → schnell auswendig gelernt. Lösung: Generator.
12. Audio-, Notensystem- und Statistik-Code dreifach kopiert. Lösung: gemeinsame Schichten.
13. Matching war „greedy, nächste freie Note“ und konnte zeitlich überkreuzt zuordnen. Lösung: monotones Alignment.

## 11. UI/UX-Grundsätze

- Ruhige, klare Oberfläche; Notenbild ist das Zentrum jeder Übung.
- Hell- und Dunkelmodus; Notation in beiden gut lesbar.
- Funktioniert auf Desktop und Tablet (Touch für Tap-Button), mindestens 360 px breit.
- Tastaturbedienung für alle Übungen; sichtbare Fokuszustände.
- Feedback nie nur über Farbe (zusätzlich Symbol oder Text).
- Jede Übung zeigt Stufe, Kurzbeschreibung des neuen Konzepts und einen Merksatz.
- Sprache Deutsch oder Englisch: beim ersten Besuch nach der Browsersprache (erste de*/en*-Sprache in `navigator.languages`, sonst Englisch), danach Wahl in den Einstellungen. Englisch: Tonnamen C D E F G A B mit ♯/♭, Taste B = B, Taste H inaktiv.

## 12. Lesen

Gemeinsame Quiz-Oberfläche (`modules/quiz/QuizModule`, Zustand in `quizState.ts`) für Lesen, Tonarten und Harmonik: Runden zu 10 Fragen, SRS pro `srsKey`, Fortschritt am Rundenende. Fragen kommen aus `core/theory` (`Question`: Notenbild, Anzeige `show`/`flash`/`hidden`, Antwort als Auswahl, Mehrfachauswahl oder Klick auf eine Note). Blitz-Fragen: Notenbild für `flashMs` sichtbar, danach ausgeblendet; erst dann erscheinen Frage und Knöpfe. Gehörfragen: Noten verdeckt bis zur Antwort, Audio spielt automatisch.

1. Blitz-Takt: ein 4/4-Takt im Violinschlüssel (C-, G- oder F-Dur, C4–G5), 3 s sichtbar → höchster, tiefster, erster, letzter Ton oder Anzahl Noten.
2. Blitz-Takt Bass: dasselbe im Bassschlüssel (E2–C4).
3. Muster erkennen: Tonleiterlauf, gebrochener Dreiklang, Alberti-Bass, Akkord oder Tonrepetition.
4. Fehler finden: zwei Takte, gespielt wird eine Note anders (Sekunde oder Terz) → Note anklicken.
5. Blitz-Takt beide Hände: grosses System, 4 s → höchster Ton rechts oder tiefster links.

## 13. Tonarten

1. Dur bis 3 Vorzeichen, 2. alle Dur-Tonarten: Vorzeichen → Tonart.
3. Moll-Tonarten: Vorzeichen plus Tonika-Dreiklang; die Paralleltonart ist immer eine Option.
4. Vorzeichen einer Tonart: Mehrfachauswahl der erhöhten/erniedrigten Töne, „Keine“ schliesst die Buchstaben aus.
5. Tonleitern: Dur, natürliches, harmonisches, melodisches Moll.
6. Kirchentonarten: die sieben Modi.
7. Tonleitern nach Gehör: verdeckt, nur gehört.

## 14. Harmonik

1. Stufen in Dur, 2. Stufen in Moll (harmonisches Moll, III als Durakkord), 3. Septakkorde als Stufen: Akkord in einer Tonart → römische Ziffer.
4. Kadenzen: 2–4 Akkorde im grossen System (Bass links, drei Stimmen rechts, keine Stimmkreuzung) → Ganz-, Plagal-, Halb- oder Trugschluss.
5. Kadenzen hören: wie 4, verdeckt.
6. Generalbass: Bass mit Ziffern (keine, 6, 6/4, 7, 6/5, 4/3, 4/2) → Akkord, leitereigen gedeutet.
7. Harmoniefremde Töne: genau ein fremder Ton über einem gehaltenen Akkord → anklicken, dann Durchgangston, Wechselnote oder Vorhalt.
