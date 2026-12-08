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
