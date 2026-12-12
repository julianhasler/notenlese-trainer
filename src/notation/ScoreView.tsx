import { useT } from '../app/i18n';
import { useEffect, useRef, useState } from 'react';
import type { NoteRef, ScoreSpec } from '../core/theory/quiz';
import { useWidthAndTheme } from './NotationView';
import { renderScore, type ScoreHit } from './score';

type ScoreViewProps = {
  spec: ScoreSpec;
  colors?: Map<string, string>;
  ariaLabel: string;
  maxWidth?: number;
  onNoteClick?: (ref: NoteRef) => void;
  selected?: NoteRef | null;
};

export function ScoreView({ spec, colors, ariaLabel, maxWidth, onNoteClick, selected }: ScoreViewProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<HTMLDivElement>(null);
  const { width, themeKey, ready } = useWidthAndTheme(wrapRef);
  const [hits, setHits] = useState<ScoreHit[]>([]);
  const [error, setError] = useState<string | null>(null);
  const t = useT();
  // value keys, so callers may pass fresh objects on every render
  const specKey = JSON.stringify(spec);
  const colorKey = JSON.stringify(colors ? [...colors] : []);

  useEffect(() => {
    if (!ready || !svgRef.current || width < 50) return;
    try {
      const r = renderScore(svgRef.current, JSON.parse(specKey) as ScoreSpec, {
        width: Math.min(width, maxWidth ?? Infinity),
        colors: new Map(JSON.parse(colorKey) as [string, string][]),
        ariaLabel,
      });
      setHits(r.hits);
      setError(null);
    } catch (e) {
      setHits([]);
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [specKey, colorKey, ariaLabel, width, maxWidth, themeKey, ready]);

  return (
    <div className="notation score" ref={wrapRef}>
      <div className="score-inner">
        <div ref={svgRef} />
        {onNoteClick &&
          hits.map((h, i) => {
            const isSel =
              selected?.measure === h.measure && selected.staff === h.staff && selected.index === h.index;
            return (
              <button
                key={`${h.measure}:${h.staff}:${h.index}`}
                type="button"
                className={`score-hit${isSel ? ' selected' : ''}`}
                style={{ left: h.x - 4, top: h.y - 4, width: h.width + 8, height: h.height + 8 }}
                aria-label={`Note ${i + 1}`}
                aria-pressed={isSel}
                onClick={() => onNoteClick({ measure: h.measure, staff: h.staff, index: h.index })}
              />
            );
          })}
      </div>
      {error && (
        <p className="error">
          {t.common.notationError} {error}
        </p>
      )}
    </div>
  );
}
