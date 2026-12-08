import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { load, reset as resetStorage, save, type AppData, type Settings } from '../storage/storage';

type Store = {
  data: AppData;
  update(fn: (d: AppData) => AppData): void;
  setSettings(patch: Partial<Settings>): void;
  resetAll(): void;
  replaceAll(d: AppData): void;
};

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData>(() => load());

  useEffect(() => {
    save(data);
  }, [data]);

  useEffect(() => {
    const t = data.settings.theme;
    if (t === 'system') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', t);
  }, [data.settings.theme]);

  const update = useCallback((fn: (d: AppData) => AppData) => setData((d) => fn(d)), []);
  const setSettings = useCallback(
    (patch: Partial<Settings>) => setData((d) => ({ ...d, settings: { ...d.settings, ...patch } })),
    [],
  );
  const resetAll = useCallback(() => setData(resetStorage()), []);
  const replaceAll = useCallback((d: AppData) => setData(d), []);

  const value = useMemo(
    () => ({ data, update, setSettings, resetAll, replaceAll }),
    [data, update, setSettings, resetAll, replaceAll],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('StoreProvider missing');
  return s;
}
