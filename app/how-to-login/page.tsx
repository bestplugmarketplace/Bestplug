import Link from 'next/link';
import Navbar from '@/components/Navbar';
import Sidebar from '@/components/Sidebar';

export const metadata = {
  title: 'How to log in to purchased accounts',
  description: 'Step-by-step guide and safety tips for logging in to accounts and logs you bought.',
};

const STEPS = [
  {
    icon: '🔑',
    title: '1. Get your details',
    body: 'Open My Orders, expand your order and tap "Copy All" (or copy each line). Accounts usually come as username, password, email, email password and sometimes a 2FA key. Each product page lists exactly what you get.',
  },
  {
    icon: '🛡️',
    title: '2. Use the 2FA key if one is included',
    body: 'If a 2FA key or backup code was delivered, add it to an authenticator app (such as Google Authenticator) to generate your login codes. Never share the key with anyone.',
  },
  {
    icon: '⚠️',
    title: '3. Don’t change anything straight away',
    body: 'Avoid changing the email, password or username during the first 24–48 hours. Sudden changes right after login are a common reason platforms flag an account.',
  },
  {
    icon: '🌐',
    title: '4. Use a clean, steady connection',
    body: 'Log in from one device and browser, on a normal connection (mobile data or home Wi-Fi). Don’t jump between VPNs or locations. A private/incognito window is fine for the first login.',
  },
  {
    icon: '🌱',
    title: '5. Act like a normal user at first',
    body: 'Browse, follow a few accounts, like some posts and add a profile photo before doing anything heavy. Mass-posting or mass-following immediately can get an account restricted.',
  },
  {
    icon: '🎫',
    title: '6. Something wrong?',
    body: 'Don’t keep retrying. Open My Orders, tap "Report Issue" on that order, or open a support ticket with your order number and a screenshot of the error.',
  },
];

export default function HowToLoginPage() {
  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="flex flex-col md:flex-row max-w-7xl mx-auto">
        <Sidebar />
        <main className="flex-1 min-w-0 p-4 md:p-8 max-w-3xl">
          <div className="mb-6">
            <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded bg-green-100 text-green-700 mb-2">GUIDE</span>
            <h1 className="text-2xl md:text-4xl font-bold text-gray-800">How to log in to purchased accounts</h1>
            <p className="text-sm text-gray-500 mt-2">
              Follow these steps to log in safely and keep your account healthy. Rules differ between platforms and
              products, so always check the instructions on your product page too.
            </p>
          </div>

          <div className="space-y-3 mb-8">
            {STEPS.map((s) => (
              <div key={s.title} className="card p-4 flex items-start gap-3">
                <span className="w-10 h-10 shrink-0 rounded-xl bg-[color-mix(in_srgb,var(--primary)_16%,transparent)] flex items-center justify-center text-xl">
                  {s.icon}
                </span>
                <div>
                  <h2 className="text-sm font-bold text-gray-800 mb-1">{s.title}</h2>
                  <p className="text-xs md:text-sm text-gray-500 leading-relaxed">{s.body}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-3">
            <Link href="/orders" className="btn-primary text-sm py-2 px-5">Go to My Orders</Link>
            <Link href="/support" className="btn-secondary text-sm py-2 px-5">Contact Support</Link>
          </div>
        </main>
      </div>
    </div>
  );
}
