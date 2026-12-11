import type { ReactNode } from 'react';

export function LevelPicker({
  levels,
  value,
  onChange,
  recommended,
}: {
  levels: readonly { level: number; title: string }[];
  value: number;
  onChange: (level: number) => void;
  recommended?: number;
}) {
  return (
    <div className="levels" role="radiogroup" aria-label="Stufe wählen">
      {levels.map((l) => (
        <button
          key={l.level}
          type="button"
          role="radio"
          aria-checked={l.level === value}
          className={`level ${l.level === value ? 'is-active' : ''}`}
          onClick={() => onChange(l.level)}
          title={l.title}
        >
          <span className="level-num">{l.level}</span>
          <span className="level-title">{l.title}</span>
          {recommended === l.level && l.level !== value && (
            <span className="level-tag">empfohlen</span>
          )}
        </button>
      ))}
    </div>
  );
}

export function ConceptCard({
  level,
  title,
  concept,
  mnemonic,
}: {
  level: number;
  title: string;
  concept: string;
  mnemonic?: string;
}) {
  return (
    <section className="concept" aria-label={`Stufe ${level}: neues Konzept`}>
      <h2>{title}</h2>
      <p>{concept}</p>
      {mnemonic && (
        <p className="mnemonic">
          <span className="mn-label">Merksatz</span>
          {mnemonic}
        </p>
      )}
    </section>
  );
}

export function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: ReactNode;
  tone?: 'good' | 'bad' | 'accent';
}) {
  return (
    <div className={`stat${tone ? ` stat-${tone}` : ''}`}>
      <span className="stat-value">{value}</span>
      <span className="stat-label">{label}</span>
    </div>
  );
}

export function Toggle({
  label,
  checked,
  onChange,
  hint,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  hint?: string;
}) {
  return (
    <label className="toggle">
      <span className="toggle-text">
        {label}
        {hint && <small>{hint}</small>}
      </span>
      <input
        type="checkbox"
        role="switch"
        className="switch"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  );
}

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          className={o.value === value ? 'is-active' : ''}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  tint,
  icon: Icon,
}: {
  title: string;
  subtitle?: string;
  tint: string;
  icon: () => React.JSX.Element;
}) {
  return (
    <header className="page-head">
      <span className={`app-tile app-tile-lg tint-${tint}`} aria-hidden="true">
        <Icon />
      </span>
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="page-sub">{subtitle}</p>}
      </div>
    </header>
  );
}

/** One dot per question of the round: answered right, wrong, or still open. */
export function RoundDots({ results, length }: { results: boolean[]; length: number }) {
  return (
    <div
      className="round-dots"
      aria-label={`Frage ${Math.min(results.length + 1, length)} von ${length}`}
    >
      {Array.from({ length }, (_, i) => (
        <span
          key={i}
          className={`round-dot${i < results.length ? (results[i] ? ' is-right' : ' is-wrong') : ''}`}
        />
      ))}
    </div>
  );
}

const VERDICT_TEXT = {
  mastered: {
    title: 'Stark, diese Stufe sitzt.',
    text: 'Mach weiter mit der nächsten Stufe oder festige sie mit einer weiteren Runde.',
  },
  good: { title: 'Gut gemacht.', text: 'Noch eine Runde, dann sitzt es.' },
  practice: {
    title: 'Dranbleiben.',
    text: 'Lies das Konzept oben nochmals durch und starte eine neue Runde.',
  },
} as const;

export function RoundSummary({
  right,
  length,
  verdict,
  detail,
  onAgain,
  onNextLevel,
}: {
  right: number;
  length: number;
  verdict: keyof typeof VERDICT_TEXT;
  detail?: ReactNode;
  onAgain: () => void;
  onNextLevel?: () => void;
}) {
  const t = VERDICT_TEXT[verdict];
  return (
    <div className={`round-summary is-${verdict}`} role="status">
      <p className="round-score">
        {right}
        <span> von {length}</span>
      </p>
      <h3>{t.title}</h3>
      <p className="muted">{t.text}</p>
      {detail && <p className="muted small">{detail}</p>}
      <div className="row">
        {onNextLevel && verdict === 'mastered' && (
          <button type="button" className="btn btn-primary" onClick={onNextLevel}>
            Nächste Stufe
          </button>
        )}
        <button
          type="button"
          className={`btn${onNextLevel && verdict === 'mastered' ? '' : ' btn-primary'}`}
          onClick={onAgain}
          autoFocus
        >
          Neue Runde
        </button>
      </div>
    </div>
  );
}
