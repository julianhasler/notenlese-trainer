# Music Coach

Web-App zum Lernen von Notenlesen mit Rhythmus, auf Deutsch und Englisch. Module: Rhythmus, Tonhöhe, Lesen, Intervalle, Akkorde, Tonarten, Harmonik und Stücke (MusicXML-Import mit echtem Repertoire).

Es gibt drei Chat-Prototypen (einzelne HTML-Widgets). Sie sind **keine Codebasis**, nur Ideenquelle. Alles, was daraus übernommen werden soll, steht in `docs/SPEC.md`. Code aus den Prototypen nicht 1:1 kopieren.

## Dokumente – zuerst lesen

- `docs/SPEC.md` – fachliche Spezifikation: Datenmodell, Timing, Stufen, Algorithmen, bekannte Fehler der Prototypen. Vor Arbeit an einem Modul den passenden Abschnitt lesen.
- `docs/ROADMAP.md` – Phasen mit Abnahmekriterien. Pro Session eine Phase. Nach Abschluss die Checkboxen dort abhaken.

## Stack

- Vite + React + TypeScript (strict)
- Vitest für Unit-Tests
- VexFlow 5 für generierte Übungen (Notation)
- OpenSheetMusicDisplay (OSMD) für MusicXML-Import
- Tone.js für Audio und Scheduling (Transport)
- Persistenz: localStorage, versioniertes Schema (siehe SPEC §8)

Keine weiteren Abhängigkeiten ohne Rückfrage.

## Befehle

- `npm run dev` – Entwicklungsserver
- `npm test` – Vitest
- `npm run typecheck` – `tsc --noEmit`
- `npm run lint` – ESLint

Vor jedem „fertig“: `npm test`, `npm run typecheck` und `npm run lint` müssen grün sein.

## Architektur

```
src/
  core/        reine Logik, kein DOM, kein Audio – vollständig getestet
    model/     Pitch, Duration (Ticks), Note, Measure, Exercise
    rhythm/    Zellen, Generator, Matching, Scoring
    pitch/     Notenpools, Formatierung (deutsche Namen)
    interval/  Intervallberechnung, Antwortsets
    srs/       Spaced Repetition
  audio/       Tone.js-Wrapper: Metronom, Synth, Clock-Konvertierung, Kalibrierung
  input/       Tap-/Tastatur-Eingabe mit Zeitstempeln
  notation/    VexFlow-Renderer (Exercise -> SVG), Hervorhebung, Cursor
  modules/     rhythm/, pitch/, intervals/, musicxml/ – UI pro Modul
  storage/     localStorage mit Schema-Version und Migration
  app/         Shell, Navigation, Einstellungen, Fortschrittsübersicht
```

`core/` darf nichts aus `audio/`, `notation/` oder React importieren.

## Harte Regeln

1. **Eine Uhr.** Alle musikalischen Zeiten (geplante Klicks, Soll-Onsets, Taps) leben auf der AudioContext-Uhr in Sekunden. Taps werden über `getOutputTimestamp()` umgerechnet (SPEC §3). Nie `performance.now()` mit Audio-Zeiten mischen.
2. **Keine Gleitkomma-Notendauern.** Dauern sind ganzzahlige Ticks, Viertel = 480 (PPQ). Triolen-Achtel = 160.
3. **Notation nie von Hand zeichnen.** Immer VexFlow bzw. OSMD. Balken, Haltebögen, Triolenklammern und Pausen müssen korrekt sein – die App lehrt Notenlesen.
4. **Intern englische Tonnamen** (`C D E F G A B` + `alter`, wie MusicXML). Anzeige ausschliesslich über `formatNote(p, lang)`: deutsch (H, B, Fis, Es …) via `formatGerman()`, englisch (B, B♭, F♯, E♭ …) via `formatEnglish()`.
5. **Audio erst nach Nutzergeste.** `Tone.start()` aus einem Klick-/Tasten-Handler.
6. **Core zuerst testen.** Neue Logik in `core/` kommt mit Tests, bevor UI darauf aufbaut.

## Konventionen

- UI zweisprachig: Deutsch (Schweizer Schreibweise, ss statt ß) und Englisch (US, sentence case). UI-Texte in `src/app/i18n/de.ts` und `en.ts` (gleiche Schlüssel), Zugriff über `useT()`/`useLang()`. In `core/` statische Texte als `Localized` (`{ de, en }`), erzeugte Texte über einen `lang`-Parameter. Code, Identifier und Commits Englisch.
- Funktionale, reine Funktionen in `core/`; React-Komponenten dünn halten.
- Keine globalen `keydown`-Listener ohne Prüfung von `event.repeat` und fokussierten Eingabefeldern.
- Zufall über injizierbaren Seed (`createRng(seed)`), damit Generatoren testbar sind.
