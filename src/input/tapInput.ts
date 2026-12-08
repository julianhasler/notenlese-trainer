import { useEffect, useRef } from 'react';

/** True if a text-like field has focus (then keyboard shortcuts must not fire). */
export function isTypingTarget(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const type = (el as HTMLInputElement).type;
    return !['button', 'checkbox', 'radio', 'range', 'submit', 'reset'].includes(type);
  }
  return (el as HTMLElement).isContentEditable;
}

/**
 * Keyboard listener with the mandatory checks: ignores event.repeat and focused input fields.
 * `handler` receives the event; return true to preventDefault.
 */
export function useGuardedKeydown(
  handler: (e: KeyboardEvent) => boolean | void,
  active = true,
): void {
  const ref = useRef(handler);
  useEffect(() => {
    ref.current = handler;
  });
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (isTypingTarget(document.activeElement)) return;
      if (ref.current(e) === true) e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active]);
}

/**
 * Space bar tap (keydown) with repeat/focus checks. The callback gets event.timeStamp
 * (performance clock); conversion to audio time happens in audio/clock.
 * Space on a focused button is swallowed so it does not also "click" it.
 */
export function useSpaceTap(onTap: (eventTimeStamp: number) => void, active: boolean): void {
  useGuardedKeydown((e) => {
    if (e.code !== 'Space' && e.key !== ' ') return;
    onTap(e.timeStamp);
    return true;
  }, active);
}
