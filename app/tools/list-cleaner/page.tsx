'use client';
import { useMemo, useState } from 'react';
import ToolShell from '@/components/ToolShell';
import { cleanList, splitList, detectSeparator, type CleanOptions } from '@/lib/listTools';

const SEP_CHOICES = [
  { v: ':', label: 'Colon  :' },
  { v: '|', label: 'Pipe  |' },
  { v: ',', label: 'Comma  ,' },
  { v: ';', label: 'Semicolon  ;' },
  { v: '\t', label: 'Tab' },
];
const lbl = 'block text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1.5';

export default function ListCleanerPage() {
  const [text, setText] = useState('');
  const [trim, setTrim] = useState(true);
  const [dedupe, setDedupe] = useState<CleanOptions['dedupe']>('line');
  const [sort, setSort] = useState<CleanOptions['sort']>('none');
  const [fromSep, setFromSep] = useState('auto');
  const [toSep, setToSep] = useState('');
  const [keepFields, setKeepFields] = useState('');
  const [splitSize, setSplitSize] = useState('');
  const [copied, setCopied] = useState('');

  const detected = useMemo(() => detectSeparator(text), [text]);
  const result = useMemo(
    () => cleanList(text, { trim, removeEmpty: true, dedupe, sort, fromSep: fromSep === 'auto' ? detected : fromSep, toSep, keepFields }),
    [text, trim, dedupe, sort, fromSep, detected, toSep, keepFields]
  );
  const parts = useMemo(() => {
    const n = parseInt(splitSize, 10);
    return n > 0 ? splitList(result.lines, n) : [result.lines];
  }, [result, splitSize]);

  const copy = async (key: string, lines: string[]) => {
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(key);
      setTimeout(() => setCopied(''), 2000);
    } catch {}
  };
  const download = (lines: string[], name: string) => {
    const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/plain' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <ToolShell title="Account List Cleaner" intro="Remove duplicates, sort, split and reformat a list of accounts. Free, and nothing you paste leaves your phone.">
      <div className="card p-4 md:p-6">
        <label htmlFor="in" className={lbl}>Paste your list, one account per line</label>
        <textarea id="in" value={text} onChange={(e) => setText(e.target.value)} rows={7} spellCheck={false} placeholder={'username:password:email\nusername2:password2:email2'} className="input-field font-mono text-sm" />

        <div className="grid sm:grid-cols-2 gap-4 mt-4">
          <div>
            <label htmlFor="dd" className={lbl}>Duplicates</label>
            <select id="dd" value={dedupe} onChange={(e) => setDedupe(e.target.value as any)} className="input-field">
              <option value="line">Remove identical lines</option>
              <option value="first">Remove same username (first field)</option>
              <option value="none">Keep duplicates</option>
            </select>
          </div>
          <div>
            <label htmlFor="so" className={lbl}>Sort</label>
            <select id="so" value={sort} onChange={(e) => setSort(e.target.value as any)} className="input-field">
              <option value="none">Keep my order</option>
              <option value="az">A to Z</option>
              <option value="za">Z to A</option>
            </select>
          </div>
          <div>
            <label htmlFor="fs" className={lbl}>Separator in my list</label>
            <select id="fs" value={fromSep} onChange={(e) => setFromSep(e.target.value)} className="input-field">
              <option value="auto">Detect automatically{text.trim() ? ` (found ${detected === '\t' ? 'Tab' : detected})` : ''}</option>
              {SEP_CHOICES.map((s) => <option key={s.v} value={s.v}>{s.label}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="ts" className={lbl}>Change separator to</label>
            <select id="ts" value={toSep} onChange={(e) => setToSep(e.target.value)} className="input-field">
              <option value="">Don&apos;t change</option>
              {SEP_CHOICES.map((s) => <option key={s.v} value={s.v}>{s.label}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="kf" className={lbl}>Keep only these fields (optional)</label>
            <input id="kf" value={keepFields} onChange={(e) => setKeepFields(e.target.value)} placeholder="e.g. 1,2 for username and password" inputMode="numeric" className="input-field" />
          </div>
          <div>
            <label htmlFor="sp" className={lbl}>Split into parts of (optional)</label>
            <input id="sp" value={splitSize} onChange={(e) => setSplitSize(e.target.value.replace(/\D/g, ''))} placeholder="e.g. 50 accounts per part" inputMode="numeric" className="input-field" />
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm text-gray-700 mt-4 cursor-pointer">
          <input type="checkbox" checked={trim} onChange={(e) => setTrim(e.target.checked)} />
          Remove extra spaces
        </label>
      </div>

      {result.total > 0 && (
        <div className="card p-4 md:p-6 mt-4">
          <p className="text-sm font-semibold text-gray-800 mb-3">
            {result.lines.length.toLocaleString()} account{result.lines.length === 1 ? '' : 's'} kept
            <span className="text-gray-500 font-normal"> · {result.removed.toLocaleString()} removed{parts.length > 1 ? ` · ${parts.length} parts` : ''}</span>
          </p>
          {parts.slice(0, 40).map((p, i) => (
            <div key={i} className="mb-4 last:mb-0">
              <div className="flex items-center justify-between gap-3 mb-1.5">
                <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">{parts.length > 1 ? `Part ${i + 1} · ${p.length}` : 'Result'}</span>
                <span className="flex gap-3 text-xs font-semibold text-[var(--primary)]">
                  <button onClick={() => copy(String(i), p)}>{copied === String(i) ? 'Copied ✓' : 'Copy'}</button>
                  <button onClick={() => download(p, parts.length > 1 ? `accounts-part-${i + 1}.txt` : 'accounts-clean.txt')}>Download</button>
                </span>
              </div>
              <textarea readOnly value={p.join('\n')} rows={Math.min(8, Math.max(3, p.length))} className="input-field font-mono text-sm" />
            </div>
          ))}
          {parts.length > 40 && <p className="text-xs text-gray-500">Showing the first 40 parts. Use a bigger part size to see the rest.</p>}
        </div>
      )}
    </ToolShell>
  );
}
