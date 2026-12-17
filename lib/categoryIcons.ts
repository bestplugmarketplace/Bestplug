// Simple emoji glyphs per main category - avoids pulling in real platform
// logos (trademark/licensing risk) while still giving each tile a quick
// visual anchor, same idea as accszone's category icons.
export const CATEGORY_ICONS: Record<string, string> = {
  Facebook: '📘',
  Instagram: '📷',
  Twitter: '🐦',
  'Twitter/X': '🐦',
  X: '🐦',
  TikTok: '🎵',
  Gmail: '📧',
  Google: '📧',
  Threads: '🧵',
  'Truth Social': '📢',
  Roblox: '🎮',
  Discord: '🎧',
  Snapchat: '👻',
  LinkedIn: '💼',
  Reddit: '👽',
  Telegram: '✈️',
  YouTube: '▶️',
  Pinterest: '📌',
  Tinder: '❤️',
  Yahoo: '🟣',
  Outlook: '📨',
  Twitch: '🎥',
  Yandex: '🔍',
  Yelp: '⭐',
  Walmart: '🛒',
  Other: '📦',
};

export function iconFor(name: string) {
  const key = Object.keys(CATEGORY_ICONS).find((k) => name.toLowerCase().includes(k.toLowerCase()));
  return key ? CATEGORY_ICONS[key] : '📦';
}

