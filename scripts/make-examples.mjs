// Generates the bundled example pieces (public domain melodies, own arrangements) as MusicXML.
// Usage: node scripts/make-examples.mjs
import { writeFileSync, mkdirSync } from 'node:fs';

const DIV = 4; // divisions per quarter (sixteenth = 1)
const TYPES = { 16: ['whole', 0], 12: ['half', 1], 8: ['half', 0], 6: ['quarter', 1], 4: ['quarter', 0], 3: ['eighth', 1], 2: ['eighth', 0], 1: ['16th', 0] };

/** token: "C4:4" note (duration in sixteenths), "r:4" rest, "C4:4~" tie start, "~C4:4" tie stop, "Bb4", "F#4". */
function note(tok) {
  let tieStart = false;
  let tieStop = false;
  if (tok.startsWith('~')) {
    tieStop = true;
    tok = tok.slice(1);
  }
  if (tok.endsWith('~')) {
    tieStart = true;
    tok = tok.slice(0, -1);
  }
  const [p, d] = tok.split(':');
  const dur = Number(d);
  const [type, dots] = TYPES[dur];
  const dotXml = dots ? '<dot/>' : '';
  if (p === 'r') return `<note><rest/><duration>${dur}</duration><voice>1</voice><type>${type}</type>${dotXml}</note>`;
  const m = /^([A-G])(#|b)?(\d)$/.exec(p);
  const alter = m[2] === '#' ? '<alter>1</alter>' : m[2] === 'b' ? '<alter>-1</alter>' : '';
  const ties = `${tieStop ? '<tie type="stop"/>' : ''}${tieStart ? '<tie type="start"/>' : ''}`;
  const tied = `${tieStop ? '<tied type="stop"/>' : ''}${tieStart ? '<tied type="start"/>' : ''}`;
  return `<note><pitch><step>${m[1]}</step>${alter}<octave>${m[3]}</octave></pitch><duration>${dur}</duration>${ties}<voice>1</voice><type>${type}</type>${dotXml}${tied ? `<notations>${tied}</notations>` : ''}</note>`;
}

function score({ title, composer, beats, tempo, fifths = 0, measures }) {
  const ms = measures
    .map((bar, i) => {
      const attrs =
        i === 0
          ? `<attributes><divisions>${DIV}</divisions><key><fifths>${fifths}</fifths></key><time><beats>${beats}</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes><direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${tempo}</per-minute></metronome></direction-type><sound tempo="${tempo}"/></direction>`
          : '';
      const end = i === measures.length - 1 ? '<barline location="right"><bar-style>light-heavy</bar-style></barline>' : '';
      return `<measure number="${i + 1}">${attrs}${bar.trim().split(/\s+/).map(note).join('')}${end}</measure>`;
    })
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="4.0">
<work><work-title>${title}</work-title></work>
<identification><creator type="composer">${composer}</creator><rights>Gemeinfrei</rights></identification>
<part-list><score-part id="P1"><part-name>Melodie</part-name></score-part></part-list>
<part id="P1">
${ms}
</part>
</score-partwise>
`;
}

const pieces = {
  'alle-meine-entchen.musicxml': score({
    title: 'Alle meine Entchen',
    composer: 'Volkslied',
    beats: 4,
    tempo: 92,
    measures: ['C4:4 D4:4 E4:4 F4:4', 'G4:8 G4:8', 'A4:4 A4:4 A4:4 A4:4', 'G4:16', 'A4:4 A4:4 A4:4 A4:4', 'G4:16', 'F4:4 F4:4 F4:4 F4:4', 'E4:8 E4:8', 'D4:4 D4:4 D4:4 D4:4', 'C4:16'],
  }),
  'ode-an-die-freude.musicxml': score({
    title: 'Ode an die Freude',
    composer: 'Ludwig van Beethoven',
    beats: 4,
    tempo: 96,
    measures: ['E4:4 E4:4 F4:4 G4:4', 'G4:4 F4:4 E4:4 D4:4', 'C4:4 C4:4 D4:4 E4:4', 'E4:6 D4:2 D4:8', 'E4:4 E4:4 F4:4 G4:4', 'G4:4 F4:4 E4:4 D4:4', 'C4:4 C4:4 D4:4 E4:4', 'D4:6 C4:2 C4:8'],
  }),
  'menuett-rhythmus.musicxml': score({
    title: 'Kleine Rhythmusübung im 3/4-Takt',
    composer: 'Notenlese-Trainer',
    beats: 3,
    tempo: 100,
    measures: ['G4:4 E4:2 F4:2 G4:4', 'A4:8~ ~A4:4', 'r:4 C5:2 B4:2 A4:2 G4:2', 'F4:6 E4:2 D4:4', 'E4:4 r:2 G4:2 C5:4', 'B4:3 A4:1 G4:8', 'C5:4 G4:4 E4:4', 'C4:12'],
  }),
};

mkdirSync('public/examples', { recursive: true });
for (const [file, xml] of Object.entries(pieces)) writeFileSync(`public/examples/${file}`, xml);
console.log('written', Object.keys(pieces).join(', '));
