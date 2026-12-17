'use client';
import { useState, useEffect } from 'react';
import { formatNaira } from '@/lib/money';
import { DEPOSIT_BONUS_TIERS } from '@/lib/depositBonus';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import Sidebar from '@/components/Sidebar';
import PaystackFundCard from '@/components/PaystackFundCard';

const NEURAPAY_ENABLED = true;

function CopyValue({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard.writeText(value);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className="ml-2 px-2 py-0.5 text-xs rounded border border-gray-200 text-[var(--primary)] font-semibold"
    >
      {copied ? 'Copied' : 'Copy'}
    </button>
  );
}

export default function FundPage() {
  const [balance, setBalance] = useState(0);
  const [storeGateway, setStoreGateway] = useState(false);
  const [neurapayLoading, setNeurapayLoading] = useState(false);
  const [neurapayMsg, setNeurapayMsg] = useState('');
  const [neurapayMsgType, setNeurapayMsgType] = useState('');
  const [neurapayAccount, setNeurapayAccount] = useState<{ accountNumber: string; bankName: string; accountName: string } | null>(null);
  const [neurapayChecking, setNeurapayChecking] = useState(false);
  const [neurapayChannel, setNeurapayChannel] = useState<'paga' | 'palmpay'>('paga');
  const [identityType, setIdentityType] = useState<'BVN' | 'NIN' | ''>('');
  const [identityNumber, setIdentityNumber] = useState('');
  const [recentFunding, setRecentFunding] = useState<any[] | null>(null);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) {
      fetch('/api/wallet/balance', {
        headers: { 'Authorization': `Bearer ${token}` }
      })
        .then(res => res.json())
        .then(data => {
          if (typeof data.balance === 'number') setBalance(data.balance);
        })
        .catch(console.error);
    }
  }, []);

  // Silently checks whether the user ALREADY has a saved account for this
  // channel (no identity fields sent) - the backend returns it immediately
  // if it exists, without requiring/validating BVN/NIN again. Only if this
  // comes back empty do we need to show the PalmPay verification form.
  const checkExistingAccount = async (channel: 'paga' | 'palmpay') => {
    const token = localStorage.getItem('token');
    if (!token) return;
    try {
      const res = await fetch('/api/wallet/fund-neurapay', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ channel, checkOnly: true }),
      });
      const data = await res.json();
      if (data.success && data.account) {
        setNeurapayAccount(data.account);
      }
    } catch {
      // Silent - this is just a background check, not a user action.
    }
  };

  const handleNeurapayFund = async (channelOverride?: 'paga' | 'palmpay') => {
    const channel = channelOverride || neurapayChannel;
    if (channel === 'palmpay' && (!identityType || !/^\d{11}$/.test(identityNumber))) {
      setNeurapayMsgType('error');
      setNeurapayMsg('Select BVN or NIN and enter the 11-digit number.');
      return;
    }

    setNeurapayLoading(true);
    setNeurapayMsg('');

    const token = localStorage.getItem('token');
    if (!token) {
      setNeurapayMsgType('error');
      setNeurapayMsg('Please login to fund your wallet');
      setNeurapayLoading(false);
      return;
    }

    try {
      const res = await fetch('/api/wallet/fund-neurapay', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          channel,
          identityType: channel === 'palmpay' ? identityType : undefined,
          identityNumber: channel === 'palmpay' ? identityNumber : undefined,
        })
      });
      const data = await res.json();

      if (data.success && data.account) {
        setNeurapayAccount(data.account);
      } else {
        setNeurapayMsgType('error');
        setNeurapayMsg(data.error || 'Failed to generate a payment account');
      }
    } catch (error: any) {
      setNeurapayMsgType('error');
      setNeurapayMsg('Network error: ' + error.message);
    }
    setNeurapayLoading(false);
  };

  // This account is PERMANENT once generated (same number every visit),
  // so check for an existing one on page load instead of making the user
  // press a button every time - fund-neurapay just returns the saved one
  // if it already exists, with no NeuraPay API call.
  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) return;
    fetch('/api/wallet/transactions', { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.json())
      .then((d) => {
        if (d.success && Array.isArray(d.transactions)) {
          setRecentFunding(d.transactions.filter((t: any) => t.type === 'wallet_fund').slice(0, 5));
        } else setRecentFunding([]);
      })
      .catch(() => setRecentFunding([]));
  }, []);

  useEffect(() => {
    checkExistingAccount('paga');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refreshBalance = async () => {
    setNeurapayChecking(true);
    const token = localStorage.getItem('token');
    try {
      const res = await fetch('/api/wallet/balance', { headers: { Authorization: `Bearer ${token}` } });
      const data = await res.json();
      if (typeof data.balance === 'number') {
        setBalance(data.balance);
        setNeurapayMsgType('success');
        setNeurapayMsg('Balance refreshed.');
      }
    } catch (error: any) {
      setNeurapayMsgType('error');
      setNeurapayMsg('Network error: ' + error.message);
    }
    setNeurapayChecking(false);
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="flex flex-col md:flex-row max-w-7xl mx-auto">
        <Sidebar />
        <main className="flex-1 p-6 md:p-8">
          <Link href="/dashboard" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-[var(--primary)] mb-4 transition-colors">
            ← Back to Dashboard
          </Link>
          <div className="mb-8">
            <h1 className="text-3xl md:text-4xl font-bold text-gray-800 mb-2">Fund Wallet</h1>
            <p className="text-gray-600">Add funds to your wallet to make purchases</p>
          </div>

          <div className="max-w-2xl mb-6 p-6 rounded-2xl bg-gradient-to-br from-[var(--primary)] to-[var(--primary-dark)] text-white shadow-lg">
            <p className="text-xs font-semibold opacity-90 mb-1">Current Balance</p>
            <p className="text-4xl font-extrabold">{formatNaira(balance)}</p>
            <p className="text-xs opacity-90 mt-1">Available for spending</p>
          </div>

          {!storeGateway && (
            <div className="max-w-2xl mb-6 rounded-2xl border border-amber-300 bg-amber-50 p-4">
              <p className="font-bold text-amber-900">🎁 Deposit bonus - get extra credit</p>
              <p className="text-xs text-amber-800 mb-3">Added automatically to your wallet with every transfer.</p>
              <div className="grid grid-cols-4 gap-2 text-center">
                {[...DEPOSIT_BONUS_TIERS].reverse().map((t) => (
                  <div key={t.min} className="rounded-xl bg-white border border-amber-200 py-2">
                    <p className="text-lg font-extrabold text-amber-600">+{t.percent}%</p>
                    <p className="text-[10px] text-gray-600">₦{(t.min / 1000).toLocaleString()}k+</p>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-amber-800 mt-2">Example: send ₦100,000 and get ₦110,000 in your wallet. Not combined with the first-deposit welcome bonus.</p>
            </div>
          )}

          <PaystackFundCard onCredited={(b) => setBalance(b)} onAvailable={setStoreGateway} />

          <div className={`card p-6 md:p-8 max-w-2xl mb-6 ${storeGateway ? 'hidden' : ''}`}>

            {NEURAPAY_ENABLED && !storeGateway && (
              <div className="mt-3">
                <div className="flex rounded-lg border border-gray-200 overflow-hidden mb-3">
                  <button
                    type="button"
                    onClick={() => {
                      setNeurapayChannel('paga');
                      setNeurapayAccount(null);
                      checkExistingAccount('paga');
                    }}
                    className={`flex-1 py-2 text-sm font-semibold transition-colors ${
                      neurapayChannel === 'paga' ? 'bg-[var(--primary)] text-white' : 'bg-white text-gray-600'
                    }`}
                  >
                    Paga
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNeurapayChannel('palmpay');
                      setNeurapayAccount(null);
                      checkExistingAccount('palmpay');
                    }}
                    className={`flex-1 py-2 text-sm font-semibold transition-colors ${
                      neurapayChannel === 'palmpay' ? 'bg-[var(--primary)] text-white' : 'bg-white text-gray-600'
                    }`}
                  >
                    PalmPay
                  </button>
                </div>

                {neurapayChannel === 'palmpay' && !neurapayAccount && (
                  <div className="p-3 bg-gray-50 rounded-xl mb-3 space-y-2">
                    <p className="text-xs text-gray-500">
                      PalmPay requires identity verification. Select BVN or NIN and enter the corresponding 11-digit number - this is only needed once.
                    </p>
                    <div className="flex gap-2">
                      <select
                        value={identityType}
                        onChange={(e) => setIdentityType(e.target.value as 'BVN' | 'NIN' | '')}
                        aria-label="Identity document type"
                        className="px-3 py-2 rounded-lg border border-gray-200 text-sm"
                      >
                        <option value="">Select</option>
                        <option value="BVN">BVN</option>
                        <option value="NIN">NIN</option>
                      </select>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={11}
                        aria-label="Identity document number"
                        value={identityNumber}
                        onChange={(e) => setIdentityNumber(e.target.value.replace(/\D/g, ''))}
                        placeholder="11-digit BVN or NIN number"
                        className="flex-1 px-3 py-2 rounded-lg border border-gray-200 text-sm"
                      />
                    </div>
                    <button
                      onClick={() => handleNeurapayFund('palmpay')}
                      disabled={neurapayLoading}
                      className="btn-primary w-full disabled:opacity-50 mt-1"
                    >
                      {neurapayLoading ? 'Verifying...' : 'Verify & Generate PalmPay Account'}
                    </button>
                  </div>
                )}
              </div>
            )}

            {neurapayLoading && !neurapayAccount && neurapayChannel === 'paga' && (
              <p className="text-sm text-gray-500 mt-2">Loading your NeuraPay account...</p>
            )}

            {neurapayAccount && (
              <div className="mt-4 p-4 bg-gray-50 rounded-xl space-y-2">
                <p className="text-sm text-gray-600 mb-2">
                  This is your permanent {neurapayChannel === 'palmpay' ? 'PalmPay' : 'Paga'} account - transfer any amount to it any time, your wallet is credited automatically once received.
                </p>
                <div className="flex justify-between">
                  <span className="text-sm text-gray-500">Bank</span>
                  <span className="font-semibold text-gray-800">{neurapayAccount.bankName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm text-gray-500">Account Number</span>
                  <span className="font-semibold text-gray-800">
                    {neurapayAccount.accountNumber}
                    <CopyValue value={neurapayAccount.accountNumber} />
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm text-gray-500">Account Name</span>
                  <span className="font-semibold text-gray-800">{neurapayAccount.accountName}</span>
                </div>
                <button
                  onClick={refreshBalance}
                  disabled={neurapayChecking}
                  className="btn-primary w-full disabled:opacity-50 mt-2"
                >
                  {neurapayChecking ? 'Refreshing...' : 'Refresh Balance'}
                </button>
              </div>
            )}

            {neurapayMsg && (
              <div className={`mt-6 p-4 rounded-xl ${
                neurapayMsgType === 'success' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
              }`}>
                <p className="font-semibold">{neurapayMsg}</p>
              </div>
            )}
          </div>

          <div className="card p-5 max-w-2xl mb-6">
            <h3 className="text-sm font-bold text-gray-800 mb-3">Why add funds?</h3>
            <ul className="space-y-2 text-xs text-gray-500">
              <li>⚡ <span className="font-semibold text-gray-700">Automatic crediting</span> - your wallet is credited as soon as your transfer is received</li>
              <li>🔒 <span className="font-semibold text-gray-700">Permanent account</span> - the same account number every time, no new details to enter</li>
              <li>🧾 <span className="font-semibold text-gray-700">One wallet</span> - use it for numbers, boosting, accounts and app premium</li>
            </ul>
          </div>

          <div className="card p-5 max-w-2xl mb-8">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-gray-800">Payment History</h3>
              <Link href="/history" className="text-xs font-semibold text-[var(--primary)]">View all →</Link>
            </div>
            {recentFunding === null ? (
              <div className="h-12 rounded-lg bg-gray-100 animate-pulse" aria-busy="true" />
            ) : recentFunding.length === 0 ? (
              <p className="text-xs text-gray-500">No payments yet - your top-ups will show here.</p>
            ) : (
              <div className="space-y-2">
                {recentFunding.map((t: any) => (
                  <div key={t._id} className="flex items-center justify-between text-sm">
                    <div>
                      <p className="font-bold text-green-600">+₦{t.amount?.toLocaleString()}</p>
                      <p className="text-[11px] text-gray-400">{new Date(t.createdAt).toLocaleString()}</p>
                    </div>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-green-100 text-green-700">
                      {String(t.status || '').toUpperCase()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

        </main>
      </div>
    </div>
  );
}
