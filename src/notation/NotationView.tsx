import { useT } from '../app/i18n';
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import type { Exercise } from '../core/model/types';
import type { NoteGrade } from '../core/rhythm/scoring';
import {
  notationReady,
  renderExercise,
  renderNotes,
  tickToPosition,
  type NotesRenderOptions,
  type RenderResult,
} from './render';

/** Re-render trigger on container width and colour-scheme changes. */
export function useWidthAndTheme(ref: React.RefObject<HTMLElement | null>): {
  width: number;
  themeKey: number;
  ready: boolean;
} {
  const [width, setWidth] = useState(0);
  const [themeKey, setThemeKey] = useState(0);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    void notationReady().then(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, []);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const w = Math.floor(entries[0]?.contentRect.width ?? 0);
      setWidth((prev) => (Math.abs(prev - w) > 4 ? w : prev));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const bump = () => setThemeKey((k) => k + 1);
    mq.addEventListener('change', bump);
    const mo = new MutationObserver(bump);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => {
      mq.removeEventListener('change', bump);
      mo.disconnect();
    };
  }, []);
  return { width, themeKey, ready };
}

export type ExerciseViewHandle = {
  /** Moves the cursor to an absolute tick (call from Tone.Draw callbacks). */
  setCursorTick(tick: number | null): void;
};

type ExerciseViewProps = {
  exercise: Exercise;
  grades?: (NoteGrade | undefined)[];
  wrongTapTicks?: number[];
  onRendered?: (r: RenderResult) => void;
  ariaLabel?: string;
};

export const ExerciseView = forwardRef<ExerciseViewHandle, ExerciseViewProps>(function ExerciseView(
  { exercise, grades, wrongTapTicks, onRendered, ariaLabel },
  ref,
) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<HTMLDivElement>(null);
  const cursorRef = useRef<HTMLDivElement>(null);
  const resultRef = useRef<RenderResult | null>(null);
  const { width, themeKey, ready } = useWidthAndTheme(wrapRef);
  const [error, setError] = useState<string | null>(null);
  const t = useT();

  useEffect(() => {
    if (!ready || !svgRef.current || width < 50) return;
    try {
      const r = renderExercise(svgRef.current, exercise, { width, grades, wrongTapTicks, ariaLabel });
      resultRef.current = r;
      setError(null);
      onRendered?.(r);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [exercise, grades, wrongTapTicks, width, themeKey, ready, onRendered, ariaLabel]);

  useImperativeHandle(ref, () => ({
    setCursorTick(tick) {
      const c = cursorRef.current;
      const r = resultRef.current;
      if (!c) return;
      if (tick === null || !r) {
        c.style.opacity = '0';
        return;
      }
      const p = tickToPosition(r.positions, tick);
      if (!p) return;
      c.style.opacity = '1';
      c.style.transform = `translate(${p.x - 1}px, ${p.y + 6}px)`;
      c.style.height = `${p.height - 10}px`;
    },
  }));

  return (
    <div className="notation" ref={wrapRef}>
      <div ref={svgRef} />
      <div className="cursor" ref={cursorRef} aria-hidden="true" />
      {error && (
        <p className="error">
          {t.common.notationError} {error}
        </p>
      )}
    </div>
  );
});

type NotesViewProps = Omit<NotesRenderOptions, 'width'> & { maxWidth?: number };

export function NotesView({ maxWidth = 320, ...opts }: NotesViewProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<HTMLDivElement>(null);
  const { width, themeKey, ready } = useWidthAndTheme(wrapRef);
  const key = JSON.stringify(opts);
  useEffect(() => {
    if (!ready || !svgRef.current || width < 50) return;
    renderNotes(svgRef.current, {
      ...(JSON.parse(key) as NotesRenderOptions),
      width: Math.min(width, maxWidth),
    });
  }, [key, width, themeKey, ready, maxWidth]);
  return (
    <div className="notation notes" ref={wrapRef}>
      <div ref={svgRef} />
    </div>
  );
}
