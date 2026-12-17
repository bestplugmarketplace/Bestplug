'use client';

// First screen of /numbers: pick a server family, or open SMS history.

interface Props {
  onPick: (group: 'usa' | 'all') => void;
  onHistory: () => void;
}

const Arrow = ({ cls }: { cls: string }) => (
  <span className={`w-9 h-9 rounded-full flex items-center justify-center text-white ${cls}`} aria-hidden="true">
    <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  </span>
);

function Card({
  onClick, icon, iconCls, badge, badgeCls, dot, title, chip, text, extra, cta, ctaCls, arrowCls,
}: {
  onClick: () => void; icon: string; iconCls: string; badge: string; badgeCls: string; dot?: boolean; title: string;
  chip?: string; text: string; extra?: React.ReactNode; cta: string; ctaCls: string; arrowCls: string;
}) {
  return (
    <button onClick={onClick} className="w-full text-left card rounded-3xl p-5 border border-gray-200 hover:shadow-lg active:scale-[0.99] transition-all">
      <div className="flex items-start justify-between gap-3">
        <span className={`w-14 h-14 rounded-2xl flex items-center justify-center text-2xl shadow-md ${iconCls}`}>{icon}</span>
        <span className="flex items-center gap-2">
          <span className={`text-[10px] font-bold tracking-wide px-2.5 py-1 rounded-full ${badgeCls}`}>{badge}</span>
          {dot && <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px] shadow-emerald-400" />}
        </span>
      </div>
      <div className="flex items-center justify-between gap-2 mt-4">
        <h3 className="text-xl font-extrabold text-gray-800">{title}</h3>
        {chip && <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-violet-100 text-violet-700">{chip}</span>}
      </div>
      <p className="text-sm text-gray-500 mt-1.5">{text}</p>
      {extra}
      <div className="flex items-center justify-between mt-4 pt-4 border-t border-gray-100">
        <span className={`text-sm font-bold ${ctaCls}`}>{cta}</span>
        <Arrow cls={arrowCls} />
      </div>
    </button>
  );
}

export default function NumbersServerPicker({ onPick, onHistory }: Props) {
  return (
    <div className="space-y-4 mb-8">
      <Card
        onClick={() => onPick('usa')}
        icon="⭐"
        iconCls="bg-gradient-to-br from-rose-500 to-red-600 text-white"
        badge="HIGH SUCCESS"
        badgeCls="bg-rose-100 text-rose-600"
        dot
        title="🇺🇸 USA Only"
        text="Real private USA numbers with top delivery rates for strict US apps, WhatsApp, Google & fintech verification."
        cta="Select server"
        ctaCls="text-rose-500"
        arrowCls="bg-rose-500"
      />
      <Card
        onClick={() => onPick('all')}
        icon="🌐"
        iconCls="bg-gradient-to-br from-violet-500 to-purple-600 text-white"
        badge="⚡ FASTEST"
        badgeCls="bg-violet-100 text-violet-700"
        dot
        title="All Countries"
        chip="150+ Countries"
        text="Fast global routes across UK, Nigeria, USA, Canada, Asia & Europe with live stock and prices."
        extra={<p className="text-base mt-2 tracking-wider">🇬🇧 🇳🇬 🇺🇸 🇨🇦 🇮🇩 <span className="text-xs text-gray-400 tracking-normal">+150 more</span></p>}
        cta="Select server"
        ctaCls="text-violet-600"
        arrowCls="bg-violet-500"
      />
      <Card
        onClick={onHistory}
        icon="🕘"
        iconCls="bg-gradient-to-br from-sky-400 to-blue-600 text-white"
        badge="ALL RECEIPTS"
        badgeCls="bg-sky-100 text-sky-700"
        title="SMS History"
        text="See every number you've bought, copy received codes, and track automatic refunds."
        cta="Open SMS History"
        ctaCls="text-sky-600"
        arrowCls="bg-sky-500"
      />
      <p className="text-xs text-gray-500 flex items-start gap-2 px-1">
        <span>🛡</span>
        <span>Zero-risk guarantee: if no SMS arrives before your number&apos;s timer runs out (or you cancel first), your wallet is refunded automatically.</span>
      </p>
    </div>
  );
}
