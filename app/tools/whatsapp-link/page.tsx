'use client';
import { useState } from 'react';
import ToolShell from '@/components/ToolShell';
import { waNumber, waLink } from '@/lib/listTools';

const lbl = 'block text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1.5';
const CODES = [
  ['234', 'Nigeria +234'], ['233', 'Ghana +233'], ['254', 'Kenya +254'], ['27', 'South Africa +27'],
  ['1', 'USA / Canada +1'], ['44', 'UK +44'], ['971', 'UAE +971'], ['91', 'India +91'],
];

export default function WhatsAppLinkPage() {
  const [cc, setCc] = useState('234');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [copied, setCopied] = useState(false);

  const digits = waNumber(phone, cc);
  const link = digits ? waLink(digits, message) : '';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  return (
    <ToolShell title="WhatsApp Link Maker" intro="Make a link that opens a WhatsApp chat with you, with a message already typed. Put it in your bio, status or adverts.">
      <div className="card p-4 md:p-6 space-y-4">
        <div className="grid grid-cols-[minmax(0,10rem)_1fr] gap-2">
          <div>
            <label htmlFor="cc" className={lbl}>Country</label>
            <select id="cc" value={cc} onChange={(e) => setCc(e.target.value)} className="input-field">
              {CODES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="ph" className={lbl}>WhatsApp number</label>
            <input id="ph" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0816 000 0000" inputMode="tel" autoComplete="tel" className="input-field" />
          </div>
        </div>
        <div>
          <label htmlFor="msg" className={lbl}>Message customers will send (optional)</label>
          <textarea id="msg" value={message} onChange={(e) => setMessage(e.target.value)} rows={3} placeholder="Hello, I want to make an order." className="input-field" />
        </div>
        {phone.trim() && !digits && <p className="text-xs font-semibold text-red-700">That doesn&apos;t look like a full phone number.</p>}
      </div>

      {link && (
        <div className="card p-4 md:p-6 mt-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1.5">Your link</p>
          <p className="font-mono text-sm text-gray-800 break-all mb-4">{link}</p>
          <div className="flex gap-2">
            <button onClick={copy} className="btn-primary flex-1">{copied ? 'Copied ✓' : 'Copy link'}</button>
            <a href={link} target="_blank" rel="noopener noreferrer" className="btn-secondary flex-1 text-center">Test it</a>
          </div>
          <p className="text-xs text-gray-500 mt-3">Opens a chat with +{digits}. Tap &ldquo;Test it&rdquo; to make sure it reaches the right number.</p>
        </div>
      )}
    </ToolShell>
  );
}
