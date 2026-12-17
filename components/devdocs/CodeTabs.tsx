'use client';

import { LANGS, type Lang } from '@/lib/apiDocs';
import CopyButton from './CopyButton';
import { useLang } from './LangContext';

// samples: code for every language, computed on the server.
export default function CodeTabs({ samples }: { samples: Record<Lang, string> }) {
  const { lang, setLang } = useLang();
  const code = samples[lang];
  return (
    <div className="rounded-lg bg-gray-900 overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-2 py-1.5 border-b border-white/10">
        <div className="flex gap-1 overflow-x-auto no-scrollbar">
          {LANGS.map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => setLang(l.id)}
              className={`text-[11px] font-semibold px-2 py-1 rounded-md whitespace-nowrap ${
                lang === l.id ? 'bg-white/20 text-white' : 'text-gray-400 hover:text-gray-200'
              }`}
            >
              {l.label}
            </button>
          ))}
        </div>
        <CopyButton text={code} />
      </div>
      <pre className="text-gray-100 text-xs p-3 overflow-x-auto leading-relaxed">{code}</pre>
    </div>
  );
}
