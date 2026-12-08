import { OpenSheetMusicDisplay } from 'opensheetmusicdisplay';
import type { ScoreEntry } from '../../core/rhythm/musicxml';

export type VoiceOption = {
  id: string;
  label: string;
  instrumentIndex: number;
  staffIndex: number;
};

export type ExtractedScore = {
  entries: ScoreEntry[];
  /** Per cursor step (in playback order of the first pass): whole-note timestamp and measure. */
  steps: { wholeNotes: number; measure: number }[];
  measureCount: number;
  /** Measure start timestamps in whole notes. */
  measureStarts: number[];
  beatsPerMeasure: number;
  totalWholeNotes: number;
};

export function createOsmd(container: HTMLElement): OpenSheetMusicDisplay {
  return new OpenSheetMusicDisplay(container, {
    backend: 'svg',
    autoResize: true,
    drawTitle: true,
    drawComposer: true,
    drawPartNames: true,
    followCursor: true,
    disableCursor: false,
  });
}

/** Loads a file: .mxl as Blob (zip, read by OSMD), .xml/.musicxml as text. */
export async function loadFile(osmd: OpenSheetMusicDisplay, file: File): Promise<void> {
  const name = file.name.toLowerCase();
  if (!/\.(musicxml|xml|mxl)$/.test(name))
    throw new Error('Unbekanntes Format. Erlaubt sind .musicxml, .xml und .mxl.');
  const content: string | Blob = name.endsWith('.mxl') ? file : await file.text();
  await osmd.load(content, file.name);
}

export function voiceOptions(osmd: OpenSheetMusicDisplay): VoiceOption[] {
  const out: VoiceOption[] = [];
  osmd.Sheet.Instruments.forEach((inst, ii) => {
    const staves = inst.Staves;
    staves.forEach((_, si) => {
      const name = inst.Name || `Stimme ${ii + 1}`;
      let label = name;
      if (staves.length === 2) label = `${name} – ${si === 0 ? 'rechte Hand' : 'linke Hand'}`;
      else if (staves.length > 2) label = `${name} – System ${si + 1}`;
      out.push({ id: `${ii}:${si}`, label, instrumentIndex: ii, staffIndex: si });
    });
  });
  return out;
}

/**
 * Walks the score with the OSMD cursor iterator (first pass only, repeats are not unrolled)
 * and collects the notes of the chosen staff.
 */
export function extract(osmd: OpenSheetMusicDisplay, voice: VoiceOption): ExtractedScore {
  const staff = osmd.Sheet.Instruments[voice.instrumentIndex]?.Staves[voice.staffIndex];
  if (!staff) throw new Error('Stimme nicht gefunden.');
  const cursor = osmd.cursor;
  cursor.reset();
  const it = cursor.Iterator.clone();
  const entries: ScoreEntry[] = [];
  const steps: { wholeNotes: number; measure: number }[] = [];
  let last = -1;
  let guard = 0;
  while (!it.EndReached && guard++ < 100000) {
    const ts = it.currentTimeStamp.RealValue;
    if (ts < last - 1e-9) break; // a repeat jumped back: stop after the first pass
    last = ts;
    const measure = it.CurrentMeasureIndex;
    steps.push({ wholeNotes: ts, measure });
    for (const ve of it.CurrentVoiceEntries) {
      if (ve.ParentSourceStaffEntry?.ParentStaff !== staff) continue;
      for (const note of ve.Notes) {
        const tie = note.NoteTie;
        const isRest = note.isRest();
        entries.push({
          wholeNotes: ts,
          measure,
          isRest,
          tiedFromPrevious: !!tie && tie.StartNote !== note,
          freqs: isRest || !note.Pitch ? [] : [note.Pitch.Frequency],
          lengthWholeNotes: note.Length.RealValue,
        });
      }
    }
    it.moveToNext();
  }
  const measures = osmd.Sheet.SourceMeasures;
  const measureStarts = measures.map((m) => m.AbsoluteTimestamp.RealValue);
  const lastMeasure = measures[measures.length - 1];
  const totalWholeNotes = lastMeasure
    ? lastMeasure.AbsoluteTimestamp.RealValue + lastMeasure.Duration.RealValue
    : 0;
  const first = measures[0];
  const beatsPerMeasure = first ? Math.max(1, Math.round(first.Duration.RealValue * 4)) : 4;
  return {
    entries,
    steps,
    measureCount: measures.length,
    measureStarts,
    beatsPerMeasure,
    totalWholeNotes,
  };
}

export function fileTempo(osmd: OpenSheetMusicDisplay): number | null {
  const t = osmd.Sheet.DefaultStartTempoInBpm;
  return t && t > 0 ? Math.round(t) : null;
}
