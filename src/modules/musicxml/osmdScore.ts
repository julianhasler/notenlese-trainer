import {
  KeyEnum,
  KeyInstruction,
  OpenSheetMusicDisplay,
  Pitch as OsmdPitch,
  RhythmInstruction,
} from 'opensheetmusicdisplay';
import { midiNumber } from '../../core/model/pitch';
import type { Alter, Pitch, Step, TimeSignature } from '../../core/model/types';
import type { ScoreEntry } from '../../core/rhythm/musicxml';
import type { PieceFacts, ScoreSlice } from '../../core/theory';
import type { Dict } from '../../app/i18n/de';

type Texts = Dict['pieces'];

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
export async function loadFile(osmd: OpenSheetMusicDisplay, file: File, t: Texts): Promise<void> {
  const name = file.name.toLowerCase();
  if (!/\.(musicxml|xml|mxl)$/.test(name)) throw new Error(t.unknownFormat);
  const content: string | Blob = name.endsWith('.mxl') ? file : await file.text();
  await osmd.load(content, file.name);
}

export function voiceOptions(osmd: OpenSheetMusicDisplay, t: Texts): VoiceOption[] {
  const out: VoiceOption[] = [];
  osmd.Sheet.Instruments.forEach((inst, ii) => {
    const staves = inst.Staves;
    staves.forEach((_, si) => {
      const name = inst.Name || `${t.voice} ${ii + 1}`;
      let label = name;
      if (staves.length === 2) label = `${name}, ${si === 0 ? t.rightHand : t.leftHand}`;
      else if (staves.length > 2) label = `${name}, ${t.staff(si + 1)}`;
      out.push({ id: `${ii}:${si}`, label, instrumentIndex: ii, staffIndex: si });
    });
  });
  return out;
}

/**
 * Walks the score with the OSMD cursor iterator (first pass only, repeats are not unrolled)
 * and collects the notes of the chosen staff.
 */
export function extract(osmd: OpenSheetMusicDisplay, voice: VoiceOption, t: Texts): ExtractedScore {
  const staff = osmd.Sheet.Instruments[voice.instrumentIndex]?.Staves[voice.staffIndex];
  if (!staff) throw new Error(t.voiceMissing);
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

const STEP_OF: Record<number, Step> = { 0: 'C', 2: 'D', 4: 'E', 5: 'F', 7: 'G', 9: 'A', 11: 'B' };

function toPitch(p: OsmdPitch): Pitch | null {
  const step = STEP_OF[p.FundamentalNote];
  const alter = p.AccidentalHalfTones;
  if (!step || !Number.isInteger(alter) || alter < -1 || alter > 1) return null;
  return { step, alter: alter as Alter, octave: p.Octave + OsmdPitch.OctaveXmlDifference };
}

/**
 * Key, time and the sounding notes per cursor step (all parts, held notes included), first
 * pass only. Step numbers count iterator moves from the start, see moveCursorTo.
 */
export function extractSlices(osmd: OpenSheetMusicDisplay): PieceFacts {
  const first = osmd.Sheet.SourceMeasures[0];
  const instructions =
    first?.FirstInstructionsStaffEntries.flatMap((e) => e?.Instructions ?? []) ?? [];
  const keyIns = instructions.find((i) => i instanceof KeyInstruction);
  const timeIns = instructions.find((i) => i instanceof RhythmInstruction);
  const modeEnum = keyIns?.Mode;
  const mode =
    modeEnum === KeyEnum.major || modeEnum === KeyEnum.ionian
      ? 'major'
      : modeEnum === KeyEnum.minor || modeEnum === KeyEnum.aeolian
        ? 'minor'
        : null;
  const unit = timeIns?.Rhythm.Denominator;
  const time: TimeSignature | null =
    timeIns && !timeIns.SynthesizedFromNoTimeSignature && (unit === 4 || unit === 8)
      ? { beats: timeIns.Rhythm.Numerator, beatUnit: unit }
      : null;

  const cursor = osmd.cursor;
  cursor.reset();
  const it = cursor.Iterator.clone();
  const slices: ScoreSlice[] = [];
  let sounding: { pitch: Pitch; end: number }[] = [];
  let last = -1;
  for (let step = 0; !it.EndReached && step < 100000; step++) {
    const ts = it.currentTimeStamp.RealValue;
    if (ts < last - 1e-9) break; // a repeat jumped back: stop after the first pass
    last = ts;
    sounding = sounding.filter((n) => n.end > ts + 1e-9);
    for (const ve of it.CurrentVoiceEntries) {
      if (ve.IsGrace) continue;
      for (const note of ve.Notes) {
        const pitch = !note.isRest() && note.Pitch ? toPitch(note.Pitch) : null;
        if (pitch) sounding.push({ pitch, end: ts + note.Length.RealValue });
      }
    }
    if (sounding.length) {
      slices.push({ step, measure: it.CurrentMeasureIndex, pitches: sounding.map((n) => n.pitch) });
    }
    it.moveToNext();
  }
  const lastPitches = slices[slices.length - 1]?.pitches ?? [];
  const bass = lastPitches.reduce<Pitch | null>(
    (a, b) => (!a || midiNumber(b) < midiNumber(a) ? b : a),
    null,
  );
  return {
    fifths: keyIns ? keyIns.Key : null,
    mode,
    finalBass: bass && { step: bass.step, alter: bass.alter },
    time,
    slices,
  };
}

/** Puts the visible cursor on a step counted like extractSlices (plain iterator moves). */
export function moveCursorTo(osmd: OpenSheetMusicDisplay, step: number): void {
  const cursor = osmd.cursor;
  cursor.reset();
  for (let k = 0; k < step && !cursor.Iterator.EndReached; k++) cursor.Iterator.moveToNext();
  cursor.show();
  cursor.update();
}
