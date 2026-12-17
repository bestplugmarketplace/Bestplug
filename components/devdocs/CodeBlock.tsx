import CopyButton from './CopyButton';

export default function CodeBlock({ code, label }: { code: string; label?: string }) {
  return (
    <div className="rounded-lg bg-gray-900 overflow-hidden">
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-white/10">
        <span className="text-[11px] text-gray-400">{label || ''}</span>
        <CopyButton text={code} />
      </div>
      <pre className="text-gray-100 text-xs p-3 overflow-x-auto leading-relaxed">{code}</pre>
    </div>
  );
}
