import Link from 'next/link';

// Plain-language summary of what the Refund Policy page already promises
// (and what the platform does automatically). Keep this in step with
// app/refund-policy/page.tsx - never promise more than that page does.
export default function HomeGuarantee() {
  const items = [
    {
      icon: '↩️',
      title: 'Failed order? Automatic refund',
      text: 'If an order can’t be delivered after your wallet is charged, the full amount goes straight back to your wallet. No ticket needed.',
    },
    {
      icon: '📞',
      title: 'Numbers: no code, no charge',
      text: 'If a number doesn’t get its code in time, we cancel it just before the window ends and refund your wallet automatically.',
    },
    {
      icon: '🛡️',
      title: 'Wrong or faulty account? Tell us',
      text: 'If an account doesn’t work as described, open a ticket with your order ID. Each listing shows its own replacement terms.',
    },
  ];

  return (
    <section id="guarantee" className="py-16 bg-gradient-to-br from-primary-50 to-white">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <h2 className="text-3xl md:text-4xl font-bold text-gray-800 mb-2 text-center">Buy with confidence</h2>
        <p className="text-gray-600 text-center mb-10">What happens when something goes wrong.</p>
        <div className="grid md:grid-cols-3 gap-4">
          {items.map((i) => (
            <div key={i.title} className="card p-5">
              <p className="text-3xl mb-2">{i.icon}</p>
              <h3 className="font-bold text-gray-800 mb-1">{i.title}</h3>
              <p className="text-sm text-gray-600">{i.text}</p>
            </div>
          ))}
        </div>
        <p className="text-center text-sm text-gray-500 mt-6">
          Read the full <Link href="/refund-policy" className="text-[var(--primary)] font-semibold">Refund Policy</Link>.
        </p>
      </div>
    </section>
  );
}
