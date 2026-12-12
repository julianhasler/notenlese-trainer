# Roadmap – Notenlese-Trainer

Pro Session eine Phase. Jede Phase endet mit grünem `npm test`, `npm run typecheck`, `npm run lint` und abgehakten Checkboxen. Unter jeder Phase steht ein Start-Prompt zum Kopieren in Claude Code.

Tipp: Für Phase 1, 3 und 7 zuerst den Plan-Modus nutzen (Shift+Tab), Plan prüfen, dann umsetzen lassen.

---

## Phase 0 – Projekt aufsetzen

- [x] Vite + React + TypeScript (strict) im Repo-Root
- [x] Vitest, ESLint, Prettier konfiguriert; Skripte `dev`, `test`, `typecheck`, `lint`
- [x] Abhängigkeiten: `vexflow`, `opensheetmusicdisplay`, `tone` (aktuelle stabile Versionen)
- [x] Ordnerstruktur gemäss CLAUDE.md, je eine leere `index.ts`
- [x] ESLint-Regel oder Test, die verhindert, dass `src/core` aus `audio/`, `notation/` oder `react` importiert
- [x] App-Shell mit Navigation zu vier leeren Modulseiten
- [x] Git-Repo initialisiert, erster Commit

> Lies CLAUDE.md und docs/SPEC.md. Setze Phase 0 aus docs/ROADMAP.md um. Prüfe die aktuellen stabilen Versionen von vexflow, opensheetmusicdisplay und tone, bevor du sie installierst. Am Ende alle Checks laufen lassen und die Checkboxen abhaken.

---

## Phase 1 – Core-Modell und Rhythmus-Logik (ohne UI)

- [x] `core/model`: Pitch, Ticks/PPQ, RhythmEvent, Measure, Exercise, `midiNumber`, `frequency`, `diatonicIndex`
- [x] `formatGerman()` inkl. H/B, Kreuz- und b-Namen (Tests für B, Bb, Eb, Ab, F#, C#)
- [x] `createRng(seed)`
- [x] Rhythmus-Zellen aller 8 Stufen als Daten (SPEC §4)
- [x] Generator: Stufe, Taktanzahl, Seed → Exercise; neues Konzept mindestens einmal; Takt-Invariante
- [x] Soll-Onsets aus Exercise + BPM
- [x] Trefferfenster-Funktion
- [x] Monotones Matching per DP (SPEC §4) mit Tests: perfekte Taps, alles leicht zu früh, Extra-Taps, fehlende Taps, Überkreuz-Fall, den Greedy falsch löst
- [x] Scoring: Treffer, Genauigkeit, falsche Taps, mittlere absolute und vorzeichenbehaftete Abweichung, genau/ok pro Note
- [x] Property-Test: 1000 generierte Übungen pro Stufe erfüllen die Takt-Invariante

> Lies CLAUDE.md und SPEC §2, §4, §10. Setze Phase 1 um, nur `src/core`, keine UI. Schreib zuerst die Tests, dann die Implementierung. Für das Matching: monotones Alignment per DP, kein Greedy.

---

## Phase 2 – Audio, Eingabe, Kalibrierung

- [x] `audio/`: Tone.js-Start nach Nutzergeste, Metronom über Transport (betonte Eins), einfacher Synth für Töne
- [x] Clock-Konvertierung DOM-Zeitstempel → AudioContext-Zeit über `getOutputTimestamp()` mit Fallback (SPEC §3)
- [x] `input/`: Tap per `pointerdown` und Leertaste, `repeat`- und Fokusprüfung, Zeitstempel auf Audio-Uhr
- [x] Kalibrierungsscreen (SPEC §3): Median, Plausibilitätsgrenze, Speichern
- [x] Reine Hilfsfunktionen (Offset-Berechnung, Umrechnung) in `core/` bzw. getestet
- [ ] Manueller Test mit Kabel- und Bluetooth-Kopfhörer dokumentiert (kurze Notiz in docs/)

> Lies CLAUDE.md und SPEC §3. Setze Phase 2 um. Die Umrechnungs- und Kalibrierungsmathematik als reine, getestete Funktionen. Prüfe die Tone.js-API (Transport, Draw, Kontextzugriff) gegen die aktuelle Doku statt aus dem Gedächtnis.

---

## Phase 3 – Notation mit VexFlow

- [x] `notation/`: Exercise → SVG via VexFlow 5 (Schlüssel, Taktart, Balken automatisch nach Zählzeiten, Pausen, Punktierungen, Triolen, Haltebögen)
- [x] Hell-/Dunkelmodus (Farben über CSS-Variablen)
- [x] API zum Einfärben einzelner Noten (genau / ok / verpasst) und Marker für falsche Taps
- [x] Cursor-Position pro Soll-Onset abrufbar (x-Koordinate)
- [x] Demo-Seite, die je Stufe 5 generierte Übungen rendert, zur Sichtkontrolle
- [x] Einzelnoten- und Intervall-Darstellung (für Tonhöhe/Intervalle), inkl. Bassschlüssel und Hilfslinien

> Lies CLAUDE.md, SPEC §2, §4 und §10 (Punkt 4). Setze Phase 3 um. Prüfe die VexFlow-5-API (Fonts laden, Beam.generateBeams, Tuplet, StaveTie) gegen die aktuelle Doku. Baue die Demo-Seite und mach Screenshots jeder Stufe zur Kontrolle.

---

## Phase 4 – Rhythmus-Modul komplett

- [x] Stufenauswahl mit Beschreibung und Merksatz
- [x] Tempo-Regler, Taktanzahl, Start/Stop, Einzählen aus der Audio-Uhr, Cursor über `Tone.Draw`
- [x] „Vorspielen“-Funktion
- [x] Auswertung mit Einfärbung, Klartext zur Tendenz („im Schnitt 30 ms zu früh“)
- [x] Erstbenutzung führt zur Kalibrierung
- [x] Persistenz: Einstellungen und Fortschritt (SPEC §8), Empfehlung nächste Stufe

> Lies CLAUDE.md und SPEC §4, §8. Setze Phase 4 um und verwende ausschliesslich die Core-Funktionen aus Phase 1 und die Schichten aus Phase 2/3.

---

## Phase 5 – Tonhöhen-Modul

- [x] Notenpools der 6 Stufen in `core/pitch` (getestet)
- [x] SRS in `core/srs` (SPEC §7, getestet), persistent
- [x] UI: Note rendern, Ton abspielen, 7 Buttons, Tastatur mit B-Einstellung, Hilfe-Option
- [x] Feedback-Timing, Statistik, Merksätze

> Lies CLAUDE.md und SPEC §5, §7, §8. Setze Phase 5 um.

---

## Phase 6 – Intervall-Modul

- [x] `core/interval`: allgemeine Berechnung (SPEC §6) inkl. aller Pflicht-Testfälle
- [x] Antwortsets je Stufe
- [x] UI: harmonisch/melodisch, auf-/absteigend, „Nochmal hören“, Gehörtraining mit Aufdecken, Streak
- [x] Notennamen erst im Feedback
- [x] SRS für Intervalle

> Lies CLAUDE.md und SPEC §6, §7. Setze Phase 6 um.

---

## Phase 7 – MusicXML-Import

- [x] Upload `.musicxml`/`.xml`/`.mxl`, Rendern mit OSMD, Fehlermeldungen
- [x] Part-/Stimmenauswahl
- [x] Soll-Onsets über OSMD-Cursor extrahieren (API gegen Doku verifizieren), Pausen und Haltebögen korrekt
- [x] Modus „Anhören“ mit synchronem Cursor
- [x] Modus „Mitklopfen“ mit den Core-Matching-Funktionen
- [x] Taktbereich wählen und loopen
- [x] 2–3 eigene, gemeinfreie Beispielstücke im Repo
- [x] Prüfen, ob OSMD und VexFlow 5 im Bundle kollidieren

> Lies CLAUDE.md und SPEC §9. Plane Phase 7 zuerst im Plan-Modus. Recherchiere die OSMD-Cursor- und Lade-API in der aktuellen Doku und im OSMD-Repo, bevor du Code schreibst.

---

## Phase 8 – Fortschritt, Feinschliff, Deployment

- [x] Fortschrittsübersicht pro Modul und Stufe
- [x] Einstellungen-Seite (Kalibrierung, Notennamen, Ton, Oktavformat, Export/Reset der Daten)
- [x] Barrierefreiheit: Tastatur überall, Fokuszustände, Feedback nicht nur über Farbe
- [ ] Responsiv ab 360 px, Touch getestet
- [x] Deployment als statische Seite: GitHub Pages, https://julianhasler.github.io/notenlese-trainer/ (Workflow .github/workflows/deploy.yml)

---

## Phase 9 – Lesen und Theorie

- [x] Grosses System lesen (Akkorde Stufe 7, Lesen Stufe 5)
- [x] Blitz-Takt (Lesen Stufen 1, 2, 5)
- [x] Fehler finden (Lesen Stufe 4)
- [x] Tonarten an Vorzeichen erkennen (Tonarten Stufen 1–4)
- [x] Muster erkennen (Lesen Stufe 3)
- [x] Schwierigere Rhythmen: 6/8, Überbindungen, gemischt (Rhythmus Stufen 9–11)
- [ ] Fragen zu echten Stücken (Stücke, Modus „Fragen“)
- [x] Tonleitern und Kirchentonarten (Tonarten Stufen 5–7)
- [x] Alle Septakkorde (Akkorde Stufe 6)
- [x] Stufen mit römischen Ziffern (Harmonik Stufen 1–3)
- [x] Kadenzen (Harmonik Stufen 4–5)
- [x] Harmoniefremde Töne (Harmonik Stufe 7)
- [x] Generalbass (Harmonik Stufe 6)
- [x] Neue Module Lesen, Tonarten, Harmonik mit Farbe, Icon, Startseiten-Karte; Tab-Leiste auf dem Handy scrollbar

---

## Später

- Rhythmus Stufe 9 (6/8) und 10 (Haltebögen über Taktstrich)
- Tonhöhe Stufe 7–8 (Vorzeichen, Tonarten)
- Kombinierte Übung: Tonhöhe + Rhythmus vom Blatt
- Web-MIDI-Eingabe (Tonhöhe + Timing), Mikrofon-Onset-Erkennung
- Rhythmus-Diktat (App spielt vor, Nutzer notiert)
- PWA / Offline, später evtl. Mobile via Capacitor
