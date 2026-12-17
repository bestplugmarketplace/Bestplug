'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Lang } from '@/lib/apiDocs';

const Ctx = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({ lang: 'curl', setLang: () => {} });

// One language choice for the whole page, remembered on this device.
export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>('curl');
  useEffect(() => {
    try {
      const saved = localStorage.getItem('devdocs-lang') as Lang | null;
      if (saved) setLangState(saved);
    } catch { /* ignore */ }
  }, []);
  const setLang = (l: Lang) => {
    setLangState(l);
    try { localStorage.setItem('devdocs-lang', l); } catch { /* ignore */ }
  };
  return <Ctx.Provider value={{ lang, setLang }}>{children}</Ctx.Provider>;
}

export const useLang = () => useContext(Ctx);
