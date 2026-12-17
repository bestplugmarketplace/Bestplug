'use client';
import { useState, useEffect } from 'react';
import { formatNaira } from '@/lib/money';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import Sidebar from '@/components/Sidebar';
import PanelPrepaidCard from '@/components/PanelPrepaidCard';
import PanelGatewayCard from '@/components/PanelGatewayCard';

interface PanelOwner {
  enabled: boolean;
  status: 'pending' | 'approved' | 'rejected';
  rejectionReason?: string;
  slug: string;
  displayName: string;
  logoUrl?: string;
  accentColor?: string;
  contactLink?: string;
  markups: { numbers: number; smm: number; catalog: number; accounts: number; logs: number };
  walletBalance: number;
  customDomain?: string;
  customDomainStatus?: 'none' | 'requested' | 'quoted' | 'paid' | 'connected' | 'rejected';
  customDomainFee?: number;
  customDomainNote?: string;
}

const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

export default function PanelPage() {
  const [panelOwner, setPanelOwner] = useState<PanelOwner | null>(null);
  const [customerCount, setCustomerCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  const [msgType, setMsgType] = useState<'success' | 'error'>('success');

  // Application form
  const [slug, setSlug] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [accentColor, setAccentColor] = useState('#16a34a');
  const [applying, setApplying] = useState(false);
  const [fee, setFee] = useState<number | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [agree, setAgree] = useState(false);

  // Settings form (once approved)
  const [editName, setEditName] = useState('');
  const [editLogoUrl, setEditLogoUrl] = useState<string | null>(null);
  const [editColor, setEditColor] = useState('#16a34a');
  const [editContactLink, setEditContactLink] = useState('');
  const [editNumbersMarkup, setEditNumbersMarkup] = useState('15');
  const [editSmmMarkup, setEditSmmMarkup] = useState('15');
  const [editCatalogMarkup, setEditCatalogMarkup] = useState('15');
  const [editAccountsMarkup, setEditAccountsMarkup] = useState('15');
  const [editLogsMarkup, setEditLogsMarkup] = useState('15');
  const [editPremiumMarkup, setEditPremiumMarkup] = useState('15');
  const [saving, setSaving] = useState(false);

  const [domainInput, setDomainInput] = useState('');
  const [requestingDomain, setRequestingDomain] = useState(false);
  const [payingDomain, setPayingDomain] = useState(false);

  const [wAmount, setWAmount] = useState('');
  const [wBank, setWBank] = useState('');
  const [wAccount, setWAccount] = useState('');
  const [wName, setWName] = useState('');
  const [withdrawing, setWithdrawing] = useState(false);

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    setWithdrawing(true);
    setMsg('');
    try {
      const res = await fetch('/api/panel/withdraw', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ amount: wAmount, bankName: wBank, accountNumber: wAccount, accountName: wName }),
      });
      const data = await res.json();
      if (data.success) {
        setMsg('Withdrawal requested - funds are held until it is processed.');
        setMsgType('success');
        setWAmount('');
        load();
      } else {
        setMsg(data.error || 'Withdrawal failed');
        setMsgType('error');
      }
    } catch (err: any) {
      setMsg('Network error: ' + err.message);
      setMsgType('error');
    }
    setWithdrawing(false);
  };

  const handleRequestDomain = async () => {
    if (!domainInput.trim()) return;
    setRequestingDomain(true);
    setMsg('');
    try {
      const res = await fetch('/api/panel/domain/request', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ domain: domainInput.trim() }),
      });
      const data = await res.json();
      if (data.success) {
        setMsg('Domain request submitted - we\'ll review and quote you a fee based on the domain.');
        setMsgType('success');
        setDomainInput('');
        load();
      } else {
        setMsg(data.error || 'Failed to submit request');
        setMsgType('error');
      }
    } catch (err: any) {
      setMsg('Network error: ' + err.message);
      setMsgType('error');
    }
    setRequestingDomain(false);
  };

  const handlePayDomainFee = async () => {
    if (!window.confirm(`Pay ₦${panelOwner?.customDomainFee?.toLocaleString()} to proceed with your domain setup?`)) return;
    setPayingDomain(true);
    setMsg('');
    try {
      const res = await fetch('/api/panel/domain/pay', { method: 'POST', headers: authHeaders() });
      const data = await res.json();
      if (data.success) {
        setMsg('Payment received - we\'ll be in touch to complete the setup.');
        setMsgType('success');
        load();
      } else {
        setMsg(data.error || 'Payment failed');
        setMsgType('error');
      }
    } catch (err: any) {
      setMsg('Network error: ' + err.message);
      setMsgType('error');
    }
    setPayingDomain(false);
  };

  const authHeaders = () => {
    const token = localStorage.getItem('token');
    return token ? { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } : {};
  };

  const load = async () => {
    setLoading(true);
    const res = await fetch('/api/panel/settings', { headers: authHeaders() });
    const data = await res.json();
    if (data.success) {
      setPanelOwner(data.panelOwner);
      if (!data.panelOwner) {
        Promise.all([
          fetch('/api/panel/fee').then((r) => r.json()).catch(() => null),
          fetch('/api/wallet/balance', { headers: authHeaders() }).then((r) => r.json()).catch(() => null),
        ]).then(([f, b]) => {
          if (f?.success) setFee(f.fee);
          if (typeof b?.balance === 'number') setBalance(b.balance);
        });
      }
      setCustomerCount(data.customerCount || 0);
      if (data.panelOwner) {
        setEditName(data.panelOwner.displayName);
        setEditLogoUrl(data.panelOwner.logoUrl || null);
        setEditColor(data.panelOwner.accentColor || '#16a34a');
        setEditContactLink(data.panelOwner.contactLink || '');
        setEditNumbersMarkup(String(data.panelOwner.markups.numbers ?? 15));
        setEditSmmMarkup(String(data.panelOwner.markups.smm ?? 15));
        // Existing panel owners approved before this feature won't have
        // these 3 saved yet - fall back to the same 15% default the
        // schema itself uses, rather than showing a blank/broken field.
        setEditCatalogMarkup(String(data.panelOwner.markups.catalog ?? 15));
        setEditAccountsMarkup(String(data.panelOwner.markups.accounts ?? 15));
        setEditLogsMarkup(String(data.panelOwner.markups.logs ?? 15));
        setEditPremiumMarkup(String(data.panelOwner.markups.premium ?? 15));
      }
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const readFileAsDataUri = (file: File, onSuccess: (dataUri: string) => void) => {
    if (!file.type.startsWith('image/')) {
      setMsg('Please select an image file.');
      setMsgType('error');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setMsg('Logo must be under 2MB.');
      setMsgType('error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => onSuccess(reader.result as string);
    reader.readAsDataURL(file);
  };

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    setApplying(true);
    setMsg('');
    try {
      const res = await fetch('/api/panel/apply', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ slug, displayName, logoUrl, accentColor }),
      });
      const data = await res.json();
      if (data.success) {
        setMsg('🎉 Your panel is live! Set your prices and connect your domain below.');
        setMsgType('success');
        load();
      } else {
        setMsg(data.error || 'Failed to apply');
        setMsgType('error');
      }
    } catch (err: any) {
      setMsg('Network error: ' + err.message);
      setMsgType('error');
    }
    setApplying(false);
  };

  const handleSaveSettings = async () => {
    setSaving(true);
    setMsg('');
    try {
      const res = await fetch('/api/panel/settings', {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify({
          displayName: editName,
          logoUrl: editLogoUrl,
          accentColor: editColor,
          contactLink: editContactLink,
          markups: {
            numbers: editNumbersMarkup,
            smm: editSmmMarkup,
            catalog: editCatalogMarkup,
            accounts: editAccountsMarkup,
            logs: editLogsMarkup,
            premium: editPremiumMarkup,
          },
        }),
      });
      const data = await res.json();
      if (data.success) {
        setMsg('Settings saved.');
        setMsgType('success');
        load();
      } else {
        setMsg(data.error || 'Failed to save');
        setMsgType('error');
      }
    } catch (err: any) {
      setMsg('Network error: ' + err.message);
      setMsgType('error');
    }
    setSaving(false);
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="flex flex-col md:flex-row max-w-7xl mx-auto">
        <Sidebar />
        <main className="flex-1 p-4 md:p-8 max-w-2xl mx-auto w-full">
          {loading || panelOwner ? (
            <>
              <h1 className="text-2xl md:text-4xl font-bold text-gray-800 mb-2">Child Panel</h1>
              <p className="text-sm text-gray-500 mb-6">
                Your own branded store: your logo, colors and prices on everything we sell. You earn the difference
                between your price and ours on every sale.
              </p>
            </>
          ) : (
            <>
              <h1 className="text-2xl md:text-4xl font-bold text-gray-800 mb-2">Become a Reseller</h1>
              <p className="text-sm text-gray-500 mb-6">
                Start your own digital services business with our white-label reseller program.
              </p>
            </>
          )}

          {msg && (
            <div className={`mb-4 p-3 rounded-lg text-sm ${msgType === 'success' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
              {msg}
            </div>
          )}

          {loading ? (
            <p className="text-center text-gray-500 py-10">Loading...</p>
          ) : !panelOwner ? (
            <div className="space-y-5">
              <div className="card p-5">
                <h2 className="font-bold text-gray-800 mb-4">What You Get</h2>
                <ul className="space-y-3.5">
                  {[
                    ['Your Own Branded Website', 'Custom domain, logo and colors'],
                    ['Wholesale Pricing', 'Buy at our base price, sell at yours'],
                    ['All Services Included', 'SMM, logs, numbers, and Premium & Coins'],
                    ['Free SSL Certificate', 'Secure https on your domain, set up for you'],
                    ['Set Your Own Prices', 'Control your profit on every category or item'],
                    ['Withdraw Your Earnings', 'Profit lands in your panel wallet, paid to your bank'],
                  ].map(([t, d]) => (
                    <li key={t} className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-full bg-green-100 text-green-600 flex items-center justify-center text-xs font-bold shrink-0">✓</span>
                      <div>
                        <p className="text-sm font-semibold text-gray-800">{t}</p>
                        <p className="text-xs text-gray-500">{d}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="card p-5 bg-[color-mix(in_srgb,var(--primary)_8%,transparent)] border border-[color-mix(in_srgb,var(--primary)_25%,transparent)]">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-bold text-gray-800 leading-tight">One-Time<br />Activation Fee</p>
                    <p className="text-xs text-gray-500 mt-1">Taken from your wallet balance</p>
                  </div>
                  <p className="text-2xl md:text-3xl font-extrabold text-[var(--primary)] whitespace-nowrap">
                    {fee === null ? '…' : fee === 0 ? 'FREE' : `₦${fee.toLocaleString()}`}
                  </p>
                </div>
                <div className="flex items-center justify-between mt-4 pt-3 border-t border-gray-200 text-sm">
                  <span className="text-gray-600">
                    Your balance:{' '}
                    <b className={balance !== null && fee !== null && balance < fee ? 'text-red-600' : 'text-gray-800'}>
                      {balance === null ? '…' : formatNaira(balance)}
                    </b>
                  </span>
                  <Link href="/fund" className="font-semibold text-[var(--primary)] hover:underline">Add Funds</Link>
                </div>
              </div>

              <form onSubmit={handleApply} className="card p-5 space-y-4">
                <h2 className="font-bold text-gray-800">Application Form</h2>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">Business Name *</label>
                  <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="e.g. Social Boost Services" className="input-field text-sm" required />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">Panel ID *</label>
                  <input
                    value={slug}
                    onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                    placeholder="e.g. socialboost"
                    className="input-field text-sm"
                    required
                  />
                  <p className="text-[11px] text-gray-400 mt-1">3–30 letters, numbers or hyphens. Only you see this.</p>
                </div>
                <div className="flex items-center gap-3 flex-wrap">
                  {logoUrl && <img src={logoUrl} alt="Logo preview" className="h-12 w-12 object-cover rounded-lg border border-gray-200" />}
                  <label className="text-xs text-gray-600 hover:text-[var(--primary)] cursor-pointer inline-flex items-center gap-1 border border-gray-200 rounded-lg px-3 py-2">
                    📷 {logoUrl ? 'Change logo' : 'Add logo (optional)'}
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => {
                      const file = e.target.files?.[0]; e.target.value = '';
                      if (file) readFileAsDataUri(file, setLogoUrl);
                    }} />
                  </label>
                  <label className="text-xs text-gray-600 flex items-center gap-2">
                    Brand color
                    <input type="color" value={accentColor} onChange={(e) => setAccentColor(e.target.value)} className="w-8 h-8 border-0" />
                  </label>
                </div>
                <label className="flex items-start gap-2.5 text-xs text-gray-600">
                  <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 w-4 h-4 accent-[var(--primary)]" />
                  <span>
                    I agree to the <Link href="/terms" className="text-[var(--primary)] hover:underline">Terms of Service</Link>
                    {fee ? <> and understand that the activation fee of <b>₦{fee.toLocaleString()}</b> will be deducted from my wallet balance.</> : '.'}
                  </span>
                </label>
                <button
                  type="submit"
                  disabled={applying || !agree || fee === null || (balance !== null && balance < fee)}
                  className="btn-primary w-full disabled:opacity-50"
                >
                  {applying ? 'Activating…' : fee ? `Pay ₦${fee.toLocaleString()} & Activate` : 'Activate My Panel'}
                </button>
                {balance !== null && fee !== null && balance < fee && (
                  <p className="text-xs text-red-600">
                    Insufficient balance. Please <Link href="/fund" className="underline font-semibold">add funds</Link> first
                    (you need ₦{(fee - balance).toLocaleString()} more).
                  </p>
                )}
                <p className="text-[11px] text-gray-400">Your panel goes live immediately after payment.</p>
              </form>
            </div>
          ) : (
            <>
              {panelOwner.status === 'pending' && (
                <div className="card p-4 mb-6 bg-amber-50 border border-amber-200">
                  <p className="text-sm text-amber-800 font-semibold">⏳ Your panel application is pending admin review.</p>
                </div>
              )}
              {panelOwner.status === 'rejected' && (
                <div className="card p-4 mb-6 bg-red-50 border border-red-200">
                  <p className="text-sm text-red-800 font-semibold">✕ Application not approved.</p>
                  {panelOwner.rejectionReason && <p className="text-xs text-red-700 mt-1">{panelOwner.rejectionReason}</p>}
                </div>
              )}
              {panelOwner.status === 'approved' && panelOwner.customDomainStatus === 'connected' && (
                <div className="card p-4 mb-6 bg-green-50 border border-green-200">
                  <p className="text-sm text-green-800 font-semibold mb-1">✓ Your panel is live!</p>
                  <a href={`https://${panelOwner.customDomain}`} target="_blank" rel="noopener noreferrer" className="text-xs text-green-700 underline break-all">
                    {panelOwner.customDomain}
                  </a>
                </div>
              )}
              {panelOwner.status === 'approved' && panelOwner.customDomainStatus !== 'connected' && (
                <div className="card p-4 mb-6 bg-amber-50 border border-amber-200">
                  <p className="text-sm text-amber-800 font-semibold mb-1">⚠️ Almost there - connect your own domain to go live</p>
                  <p className="text-xs text-amber-700">
                    Your panel is approved, but customers can only see and use it on your own domain (like
                    yourstore.com) - not on ours. Request a domain below to get started.
                  </p>
                </div>
              )}

              {panelOwner.status === 'approved' && (
                <Link
                  href="/panel/guide"
                  className="flex items-center justify-between card p-4 mb-6 hover:shadow-md transition-shadow"
                >
                  <div>
                    <p className="text-sm font-semibold text-gray-800">📖 Running Your Panel</p>
                    <p className="text-xs text-gray-500">Domain renewal, withdrawing earnings, and what to check periodically</p>
                  </div>
                  <span className="text-[#16a34a] text-sm font-semibold shrink-0">Read guide →</span>
                </Link>
              )}

              {panelOwner.status === 'approved' && (
                <Link
                  href="/panel/pricing"
                  className="flex items-center justify-between card p-4 mb-6 hover:shadow-md transition-shadow"
                >
                  <div>
                    <p className="text-sm font-semibold text-gray-800">💲 Your Own Pricing</p>
                    <p className="text-xs text-gray-500">Set a final price on specific accounts/logs, no markup added on top</p>
                  </div>
                  <span className="text-[#16a34a] text-sm font-semibold shrink-0">Set prices →</span>
                </Link>
              )}

              <div className="grid grid-cols-2 gap-4 mb-6">
                <div className="card p-4">
                  <p className="text-xs text-gray-500 font-semibold mb-1">Panel Wallet</p>
                  <p className="text-xl font-bold text-gray-800">₦{panelOwner.walletBalance.toLocaleString()}</p>
                </div>
                <div className="card p-4">
                  <p className="text-xs text-gray-500 font-semibold mb-1">Your Customers</p>
                  <p className="text-xl font-bold text-gray-800">{customerCount}</p>
                </div>
              </div>

              {panelOwner.status === 'approved' && <PanelGatewayCard />}
              {panelOwner.status === 'approved' && <PanelPrepaidCard onChange={load} />}

              <div className="card p-5 mb-6">
                <h2 className="font-bold text-gray-800 mb-1">Request Withdrawal</h2>
                <p className="text-xs text-gray-500 mb-3">Minimum ₦10,000, held from your panel wallet immediately upon request.</p>
                <form onSubmit={handleWithdraw} className="grid grid-cols-2 gap-2">
                  <input type="number" placeholder="Amount" value={wAmount} onChange={(e) => setWAmount(e.target.value)} className="input-field text-sm" required />
                  <input type="text" placeholder="Bank name" value={wBank} onChange={(e) => setWBank(e.target.value)} className="input-field text-sm" required />
                  <input type="text" placeholder="Account number" value={wAccount} onChange={(e) => setWAccount(e.target.value)} className="input-field text-sm" required />
                  <input type="text" placeholder="Account name" value={wName} onChange={(e) => setWName(e.target.value)} className="input-field text-sm" required />
                  <button type="submit" disabled={withdrawing} className="btn-primary col-span-2 text-sm disabled:opacity-50">
                    {withdrawing ? 'Requesting...' : 'Request Withdrawal'}
                  </button>
                </form>
              </div>

              <div className="card p-5 space-y-3">
                <h2 className="font-bold text-gray-800 mb-1">Panel Settings</h2>
                <input value={editName} onChange={(e) => setEditName(e.target.value)} placeholder="Display name" className="input-field text-sm" />
                <div className="flex items-center gap-3">
                  {editLogoUrl && <img src={editLogoUrl} alt="Logo preview" className="h-12 w-12 object-cover rounded-lg border border-gray-200" />}
                  <label className="text-xs text-gray-500 hover:text-[var(--primary)] cursor-pointer inline-flex items-center gap-1 border border-gray-200 rounded-lg px-2 py-1.5">
                    📷 Change logo
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => {
                      const file = e.target.files?.[0]; e.target.value = '';
                      if (file) readFileAsDataUri(file, setEditLogoUrl);
                    }} />
                  </label>
                  <label className="text-xs text-gray-500 flex items-center gap-1">
                    Accent color
                    <input type="color" value={editColor} onChange={(e) => setEditColor(e.target.value)} className="w-8 h-8 border-0" />
                  </label>
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">
                    Your own contact link (optional - shown alongside our support chat, not instead of it)
                  </label>
                  <input
                    type="text"
                    value={editContactLink}
                    onChange={(e) => setEditContactLink(e.target.value)}
                    placeholder="https://wa.me/234..., mailto:you@..., or tel:+234..."
                    className="input-field text-sm"
                  />
                </div>
                <div className="flex gap-2">
                  <label className="flex-1 text-xs text-gray-500">
                    Numbers markup %
                    <input type="number" value={editNumbersMarkup} onChange={(e) => setEditNumbersMarkup(e.target.value)} className="input-field text-sm mt-1" min={0} max={200} />
                  </label>
                  <label className="flex-1 text-xs text-gray-500">
                    SMM markup %
                    <input type="number" value={editSmmMarkup} onChange={(e) => setEditSmmMarkup(e.target.value)} className="input-field text-sm mt-1" min={0} max={200} />
                  </label>
                </div>
                <div className="flex gap-2">
                  <label className="flex-1 text-xs text-gray-500">
                    Catalog markup %
                    <input type="number" value={editCatalogMarkup} onChange={(e) => setEditCatalogMarkup(e.target.value)} className="input-field text-sm mt-1" min={0} max={200} />
                  </label>
                  <label className="flex-1 text-xs text-gray-500">
                    Accounts markup %
                    <input type="number" value={editAccountsMarkup} onChange={(e) => setEditAccountsMarkup(e.target.value)} className="input-field text-sm mt-1" min={0} max={200} />
                  </label>
                </div>
                <div className="flex gap-2">
                  <label className="flex-1 text-xs text-gray-500">
                    Logs markup %
                    <input type="number" value={editLogsMarkup} onChange={(e) => setEditLogsMarkup(e.target.value)} className="input-field text-sm mt-1" min={0} max={200} />
                  </label>
                  <label className="flex-1 text-xs text-gray-500">
                    Premium &amp; Coins markup %
                    <input type="number" value={editPremiumMarkup} onChange={(e) => setEditPremiumMarkup(e.target.value)} className="input-field text-sm mt-1" min={0} max={200} />
                  </label>
                </div>
                <button onClick={handleSaveSettings} disabled={saving} className="btn-primary w-full disabled:opacity-50">
                  {saving ? 'Saving...' : 'Save Settings'}
                </button>
              </div>

              <div className="card p-5 mt-6">
                <h2 className="font-bold text-gray-800 mb-1">Custom Domain</h2>
                <p className="text-xs text-gray-500 mb-3">
                  Want your panel on your own domain (e.g. mystore.com) instead of our subdomain? Request one
                  below - we'll quote you a fee based on the domain and handle the setup for you.
                </p>

                {(!panelOwner.customDomainStatus || panelOwner.customDomainStatus === 'none' || panelOwner.customDomainStatus === 'rejected') && (
                  <>
                    {panelOwner.customDomainStatus === 'rejected' && (
                      <p className="text-xs text-red-600 bg-red-50 rounded-lg p-2 mb-2">
                        Previous request declined{panelOwner.customDomainNote ? `: ${panelOwner.customDomainNote}` : ''}
                      </p>
                    )}
                    <div className="flex gap-2">
                      <input
                        value={domainInput}
                        onChange={(e) => setDomainInput(e.target.value)}
                        placeholder="yourdomain.com"
                        className="input-field text-sm flex-1"
                      />
                      <button onClick={handleRequestDomain} disabled={requestingDomain} className="btn-primary text-sm px-4 disabled:opacity-50 shrink-0">
                        {requestingDomain ? 'Sending...' : 'Request'}
                      </button>
                    </div>
                  </>
                )}

                {panelOwner.customDomainStatus === 'requested' && (
                  <p className="text-sm text-amber-700 bg-amber-50 rounded-lg p-3">
                    ⏳ Request for <strong>{panelOwner.customDomain}</strong> is awaiting a fee quote from us.
                  </p>
                )}

                {panelOwner.customDomainStatus === 'quoted' && (
                  <div className="bg-blue-50 rounded-lg p-3">
                    <p className="text-sm text-blue-800 mb-1">
                      <strong>{panelOwner.customDomain}</strong> - quoted at ₦{panelOwner.customDomainFee?.toLocaleString()}
                    </p>
                    {panelOwner.customDomainNote && <p className="text-xs text-blue-700 mb-2">{panelOwner.customDomainNote}</p>}
                    <button onClick={handlePayDomainFee} disabled={payingDomain} className="btn-primary text-sm px-4 disabled:opacity-50">
                      {payingDomain ? 'Processing...' : `Pay ₦${panelOwner.customDomainFee?.toLocaleString()}`}
                    </button>
                  </div>
                )}

                {panelOwner.customDomainStatus === 'paid' && (
                  <p className="text-sm text-amber-700 bg-amber-50 rounded-lg p-3">
                    ✓ Paid - we'll be in touch shortly to finish connecting <strong>{panelOwner.customDomain}</strong>.
                  </p>
                )}

                {panelOwner.customDomainStatus === 'connected' && (
                  <p className="text-sm text-green-700 bg-green-50 rounded-lg p-3">
                    ✓ Live at <a href={`https://${panelOwner.customDomain}`} target="_blank" rel="noopener noreferrer" className="underline font-semibold">{panelOwner.customDomain}</a>
                  </p>
                )}
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
