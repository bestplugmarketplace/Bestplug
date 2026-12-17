const FEATURES = [
  '200+ countries supported',
  'Instant delivery',
  'Auto-refund on failure',
  'Fund via card or bank transfer',
  '24/7 WhatsApp support',
  'One wallet for everything',
  'Climb the leaderboard in the Hall of Champions',
];

export default function Ticker() {
  const items = [...FEATURES, ...FEATURES];

  return (
    <div className="bg-[var(--primary)] py-1.5 overflow-hidden" aria-label="Announcements">
      <div className="flex animate-marquee whitespace-nowrap">
        {items.map((item, idx) => (
          <span key={idx} className="text-white text-xs font-semibold mx-5 flex items-center gap-2">
            <span className="text-white/70">●</span>
            {item}
          </span>
        ))}
      </div>
    </div>
  );
}
