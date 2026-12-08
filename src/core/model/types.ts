/** Note names are English internally, as in MusicXML. German display only via formatGerman(). */
export type Step = 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B';
export type Alter = -1 | 0 | 1;
/** C4 = middle C (eingestrichenes c). */
export type Pitch = { step: Step; alter: Alter; octave: number };

/** Ticks per quarter note. Durations are always integer ticks. */
export const PPQ = 480;
export type Ticks = number;

export const DUR = {
  whole: 1920,
  half: 960,
  dottedQuarter: 720,
  quarter: 480,
  dottedEighth: 360,
  eighth: 240,
  tripletEighth: 160,
  sixteenth: 120,
  dottedHalf: 1440,
} as const;

export type NoteEvent = {
  kind: 'note';
  duration: Ticks;
  tiedFromPrevious?: boolean;
  pitch?: Pitch;
};
export type RestEvent = { kind: 'rest'; duration: Ticks };
export type RhythmEvent = NoteEvent | RestEvent;

export type TimeSignature = { beats: number; beatUnit: 4 | 8 };
export type TupletSpan = { startIndex: number; count: 3; notesOccupied: 2 };
export type Measure = { events: RhythmEvent[]; tuplets?: TupletSpan[] };
export type Clef = 'treble' | 'bass';
export type Exercise = {
  timeSignature: TimeSignature;
  measures: Measure[];
  clef?: Clef;
  /** Cell ids per measure, used for SRS and repetition checks. Optional metadata. */
  cellIds?: string[][];
};

export const STEPS: readonly Step[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
