import { describe, expect, it } from 'vitest';
import { STORAGE_KEY, defaultData, load, migrate, save } from './storage';

function memoryStore() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    raw: m,
  };
}

describe('storage', () => {
  it('round-trips', () => {
    const s = memoryStore();
    const d = defaultData();
    d.settings.calibrationOffsetMs = 42;
    d.srs['pitch:treble:E4'] = { w: 3, lastSeen: 1 };
    save(d, s);
    expect(load(s)).toEqual(d);
  });
  it('loads old data without a language and keeps progress', () => {
    const s = memoryStore();
    const old = defaultData();
    old.progress.pitch = { 1: { attempts: 3, last20: [1, 0.5, 1] } };
    s.setItem(STORAGE_KEY, JSON.stringify(old));
    const d = load(s);
    expect(d.settings.language).toBeUndefined();
    expect(d.progress.pitch?.[1]?.attempts).toBe(3);
  });
  it('keeps a chosen language', () => {
    const s = memoryStore();
    const d = defaultData();
    d.settings.language = 'en';
    save(d, s);
    expect(load(s).settings.language).toBe('en');
  });
  it('falls back to defaults on broken JSON', () => {
    const s = memoryStore();
    s.setItem(STORAGE_KEY, '{oops');
    expect(load(s)).toEqual(defaultData());
  });
  it('fills missing settings from defaults', () => {
    const m = migrate({ schemaVersion: 1, settings: { bpm: { rhythm: 100 } } });
    expect(m.settings.bpm).toEqual({ rhythm: 100, musicxml: 80 });
    expect(m.settings.englishNoteNames).toBe(false);
  });
  it('throwing storage does not crash', () => {
    const bad = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
      removeItem: () => {},
    };
    expect(load(bad)).toEqual(defaultData());
    expect(() => save(defaultData(), bad)).not.toThrow();
  });
});
