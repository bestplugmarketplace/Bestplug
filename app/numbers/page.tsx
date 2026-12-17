'use client';
import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Navbar from '@/components/Navbar';
import Sidebar from '@/components/Sidebar';
import BenotpServerGrid from '@/components/BenotpServerGrid';
import NumbersServerPicker from '@/components/NumbersServerPicker';
import NumbersHistory from '@/components/NumbersHistory';
import SearchableSelect from '@/components/SearchableSelect';
import type { BenotpPool } from '@/lib/benotp';
import { BENOTP_POOL_COLORS } from '@/lib/serverColors';

interface Country {
  id: string;
  name: string;
}

interface Service {
  service: string;
  name: string;
  price: number;
  priceNgn: number;
  count: number;
}

interface Order {
  id: string;
  phone: string;
  service: string;
  price: number;
  sms: string | null;
  statusCode?: number;
  startedAt?: number;
}

// A number's code window is 20 minutes; we cancel + refund 1 minute early.
const AUTO_CANCEL_MS = 19 * 60 * 1000;

function fmtClock(ms: number) {
  const t = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

export default function VirtualNumbersPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<'buy' | 'history'>('buy');
  // null = show the server picker first (USA Only / All Countries / History).
  const [group, setGroup] = useState<'usa' | 'all' | null>(null);
  const [provider, setProvider] = useState<'provider2' | 'provider1'>('provider1');
  const [walletBalance, setWalletBalance] = useState(0);
  const pollTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const smsPollActiveRef = useRef(true);

  // BenOTP is a separate, self-contained flow with its own state - it
  // doesn't share countries/services with TigerSMS. usa1/usa2 have a
  // browsable priced catalog; all1/all2 have an unpriced service-name
  // directory (for picking a real name instead of typing a raw code) plus
  // a per-service+country price check.
  const [benotpPool, setBenotpPool] = useState<BenotpPool>('usa1');
  const [benotpService, setBenotpService] = useState('');
  const [benotpCountry, setBenotpCountry] = useState('');
  const [benotpAreaCode, setBenotpAreaCode] = useState('');
  const [benotpCountries, setBenotpCountries] = useState<{ id: string; name: string }[]>([]);
  const [benotpCountriesLoading, setBenotpCountriesLoading] = useState(false);
  const [benotpCountriesError, setBenotpCountriesError] = useState('');
  const [benotpPools, setBenotpPools] = useState<{ poolId: string; poolName: string; price: number; stock: number; available: boolean }[]>([]);
  const [benotpPoolsLoading, setBenotpPoolsLoading] = useState(false);
  const [benotpSelectedPoolId, setBenotpSelectedPoolId] = useState('');
  const [benotpActiveActivations, setBenotpActiveActivations] = useState<{ balance: number; currency: string; activations: any[] } | null>(null);
  const [benotpActivationsLoading, setBenotpActivationsLoading] = useState(false);
  const [benotpCarrier, setBenotpCarrier] = useState('');
  // Live priced catalog for usa1/usa2.
  const [benotpServices, setBenotpServices] = useState<
    { service: string; name: string; priceNgn: number; available: boolean | null }[]
  >([]);
  const [benotpServicesLoading, setBenotpServicesLoading] = useState(false);
  const [benotpServicesError, setBenotpServicesError] = useState('');
  // Unpriced service-name directory for all1/all2 (getServices there is
  // just an ID->name lookup, not a priced list - see lib/benotp.ts).
  const [benotpDirectory, setBenotpDirectory] = useState<{ service: string; name: string }[]>([]);
  const [benotpDirectoryLoading, setBenotpDirectoryLoading] = useState(false);
  const [benotpQuote, setBenotpQuote] = useState<{ priceNgn: number; count: number } | null>(null);
  const [benotpQuoteLoading, setBenotpQuoteLoading] = useState(false);
  const [benotpBuying, setBenotpBuying] = useState(false);
  const [benotpCancelling, setBenotpCancelling] = useState(false);
  const [benotpError, setBenotpError] = useState('');
  const [benotpSuccess, setBenotpSuccess] = useState('');
  const [benotpOrder, setBenotpOrder] = useState<Order | null>(null);
  const benotpPollTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const benotpPollActiveRef = useRef(true);
  // Popup when a code drops, and a live clock for the auto-cancel countdown.
  const [codePopup, setCodePopup] = useState<{ code: string; phone: string; service: string } | null>(null);
  const [codeCopied, setCodeCopied] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const autoCancelRef = useRef<() => void>(() => {});

  // Stop polling if the component unmounts (e.g. user navigates away)
  useEffect(() => {
    smsPollActiveRef.current = true;
    benotpPollActiveRef.current = true;
    return () => {
      smsPollActiveRef.current = false;
      benotpPollActiveRef.current = false;
      if (pollTimeoutRef.current) clearTimeout(pollTimeoutRef.current);
      if (benotpPollTimeoutRef.current) clearTimeout(benotpPollTimeoutRef.current);
    };
  }, []);


  // Countdown tick + auto-cancel at the 19-minute mark while waiting for a code.
  const waitingId = benotpOrder && !benotpOrder.sms ? benotpOrder.id : null;
  const waitingStart = benotpOrder?.startedAt;
  useEffect(() => {
    if (!waitingId || !waitingStart) return;
    setNowMs(Date.now());
    const tick = setInterval(() => setNowMs(Date.now()), 1000);
    const remaining = Math.max(0, waitingStart + AUTO_CANCEL_MS - Date.now());
    const fire = setTimeout(() => autoCancelRef.current(), remaining);
    return () => {
      clearInterval(tick);
      clearTimeout(fire);
    };
  }, [waitingId, waitingStart]);

  // Live BenOTP catalog for usa1/usa2 - reload whenever the chosen server
  // changes. all1/all2 don't get a bulk list here (see benotpQuote below).
  useEffect(() => {
    if (provider !== 'provider1' || (benotpPool !== 'usa1' && benotpPool !== 'usa2')) {
      setBenotpServices([]);
      return;
    }

    const loadBenotpServices = async () => {
      try {
        setBenotpServicesLoading(true);
        setBenotpServicesError('');
        setBenotpService('');

        const token = localStorage.getItem('token');
        const res = await fetch(`/api/numbers/provider1/services?pool=${benotpPool}`, token ? { headers: { Authorization: `Bearer ${token}` } } : undefined);
        const data = await res.json();

        if (data.success && Array.isArray(data.services)) {
          setBenotpServices(data.services);
        } else {
          setBenotpServicesError(data.error || 'Failed to load services');
          setBenotpServices([]);
        }
      } catch (err: any) {
        setBenotpServicesError('Network error: ' + err.message);
        setBenotpServices([]);
      } finally {
        setBenotpServicesLoading(false);
      }
    };

    loadBenotpServices();
  }, [provider, benotpPool]);

  // Unpriced service-name directory for all1/all2 - reload when the pool
  // or (for all2, which supports a country filter) country changes.
  useEffect(() => {
    if (provider !== 'provider1' || (benotpPool !== 'all1' && benotpPool !== 'all2')) {
      setBenotpDirectory([]);
      return;
    }

    const loadDirectory = async () => {
      try {
        setBenotpDirectoryLoading(true);
        const params = new URLSearchParams({ pool: benotpPool });
        if (benotpPool === 'all2' && benotpCountry.trim()) params.set('country', benotpCountry.trim());

        const res = await fetch(`/api/numbers/provider1/service-directory?${params.toString()}`);
        const data = await res.json();

        if (data.success && Array.isArray(data.services)) {
          setBenotpDirectory(data.services);
        } else {
          setBenotpDirectory([]);
        }
      } catch {
        setBenotpDirectory([]);
      } finally {
        setBenotpDirectoryLoading(false);
      }
    };

    loadDirectory();
  }, [provider, benotpPool, benotpPool === 'all2' ? benotpCountry : null]);

  useEffect(() => {
    if (provider !== 'provider1' || (benotpPool !== 'all1' && benotpPool !== 'all2')) {
      setBenotpCountries([]);
      return;
    }
    const loadBenotpCountries = async () => {
      try {
        setBenotpCountriesLoading(true);
        setBenotpCountriesError('');
        setBenotpCountry('');
        const res = await fetch(`/api/numbers/provider1/countries?pool=${benotpPool}`);
        const data = await res.json();
        if (data.success && Array.isArray(data.countries)) {
          setBenotpCountries(data.countries);
        } else {
          setBenotpCountriesError(data.error || 'Failed to load countries');
          setBenotpCountries([]);
        }
      } catch (err: any) {
        setBenotpCountriesError('Network error: ' + err.message);
        setBenotpCountries([]);
      } finally {
        setBenotpCountriesLoading(false);
      }
    };
    loadBenotpCountries();
  }, [provider, benotpPool]);

  useEffect(() => {
    if (provider !== 'provider1' || benotpPool !== 'all1' || !benotpService.trim() || !benotpCountry.trim()) {
      setBenotpPools([]);
      setBenotpSelectedPoolId('');
      return;
    }
    const loadBenotpPools = async () => {
      try {
        setBenotpPoolsLoading(true);
        setBenotpSelectedPoolId('');
        const params = new URLSearchParams({ service: benotpService.trim(), country: benotpCountry.trim() });
        if (benotpAreaCode.trim()) params.set('areacode', benotpAreaCode.trim());
        const res = await fetch(`/api/numbers/provider1/pools?${params.toString()}`);
        const data = await res.json();
        if (data.success && Array.isArray(data.pools)) {
          setBenotpPools(data.pools);
        } else {
          setBenotpPools([]);
        }
      } catch {
        setBenotpPools([]);
      } finally {
        setBenotpPoolsLoading(false);
      }
    };
    loadBenotpPools();
  }, [provider, benotpPool, benotpService, benotpCountry, benotpAreaCode]);

  useEffect(() => {
    if (provider !== 'provider1' || benotpPool !== 'all2') {
      setBenotpActiveActivations(null);
      return;
    }
    const loadActiveActivations = async () => {
      try {
        setBenotpActivationsLoading(true);
        const res = await fetch('/api/numbers/provider1/activations');
        const data = await res.json();
        if (data.success) {
          setBenotpActiveActivations({ balance: data.balance, currency: data.currency, activations: data.activations });
        } else {
          setBenotpActiveActivations(null);
        }
      } catch {
        setBenotpActiveActivations(null);
      } finally {
        setBenotpActivationsLoading(false);
      }
    };
    loadActiveActivations();
  }, [provider, benotpPool]);

  // all1/all2 have no *priced* bulk catalog - price is looked up per
  // service+country pair once the customer has entered both. Debounced
  // slightly so we don't fire a request on every keystroke.
  useEffect(() => {
    setBenotpQuote(null);
    if ((benotpPool !== 'all1' && benotpPool !== 'all2') || !benotpService.trim() || !benotpCountry.trim()) return;

    const handle = setTimeout(async () => {
      try {
        setBenotpQuoteLoading(true);
        const params = new URLSearchParams({
          pool: benotpPool,
          service: benotpService.trim(),
          country: benotpCountry.trim(),
        });
        if (benotpAreaCode.trim()) params.set('areaCode', benotpAreaCode.trim());

        const priceToken = localStorage.getItem('token');
        const res = await fetch(`/api/numbers/provider1/price?${params.toString()}`, priceToken ? { headers: { Authorization: `Bearer ${priceToken}` } } : undefined);
        const data = await res.json();

        if (data.success) {
          setBenotpQuote({ priceNgn: data.priceNgn, count: data.count });
        } else {
          setBenotpQuote(null);
        }
      } catch {
        setBenotpQuote(null);
      } finally {
        setBenotpQuoteLoading(false);
      }
    }, 500);

    return () => clearTimeout(handle);
  }, [benotpPool, benotpService, benotpCountry, benotpAreaCode]);


  const handleBenotpBuy = async () => {
    if (!benotpService.trim()) {
      setBenotpError('Please select a service');
      return;
    }
    const token = localStorage.getItem('token');
    if (!token) {
      setBenotpError('Please login first');
      router.push('/login');
      return;
    }

    try {
      setBenotpBuying(true);
      setBenotpError('');
      setBenotpSuccess('');

      const res = await fetch('/api/numbers/provider1/buy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          pool: benotpPool,
          service: benotpService.trim(),
          country: benotpCountry.trim() || undefined,
          areaCode: benotpAreaCode.trim() || undefined,
          carrier: benotpCarrier.trim() || undefined,
          poolId: benotpPool === 'all1' ? (benotpSelectedPoolId || undefined) : undefined,
        }),
      });
      const data = await res.json();

      if (data.success) {
        setBenotpOrder({
          id: data.orderId,
          phone: data.phoneNumber,
          service: benotpService.trim(),
          price: data.price,
          sms: null,
          startedAt: Date.now(),
        });
        setWalletBalance(data.newBalance);
        setBenotpSuccess('Number acquired! Waiting for SMS...');
        benotpCheckSmsStatus(data.orderId);
      } else {
        setBenotpError(data.error || 'Failed to buy number');
      }
    } catch (err: any) {
      setBenotpError('Network error: ' + err.message);
    } finally {
      setBenotpBuying(false);
    }
  };

  const handleBenotpCancel = async () => {
    if (!benotpOrder) return;
    const token = localStorage.getItem('token');
    if (!token) {
      setBenotpError('Please login first');
      router.push('/login');
      return;
    }

    try {
      setBenotpCancelling(true);
      setBenotpError('');

      const res = await fetch('/api/numbers/provider1/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ activationId: benotpOrder.id }),
      });
      const data = await res.json();

      if (data.success) {
        if (benotpPollTimeoutRef.current) clearTimeout(benotpPollTimeoutRef.current);
        benotpPollActiveRef.current = false;
        setWalletBalance((prev) => prev + (data.refunded || 0));
        setBenotpSuccess('Number cancelled and refunded to your wallet.');
        setBenotpOrder(null);
      } else {
        setBenotpError(data.error || 'Failed to cancel number');
      }
    } catch (err: any) {
      setBenotpError('Network error: ' + err.message);
    } finally {
      setBenotpCancelling(false);
    }
  };

  // Runs one minute before the window ends if no code has dropped. The server
  // re-checks with the provider first, so a code that arrived at the last
  // second is shown instead of being cancelled.
  const handleBenotpAutoCancel = async () => {
    const order = benotpOrder;
    if (!order || order.sms) return;
    const token = localStorage.getItem('token');
    if (!token) return;
    try {
      const res = await fetch('/api/numbers/provider1/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ activationId: order.id, auto: true }),
      });
      const data = await res.json();
      if (benotpPollTimeoutRef.current) clearTimeout(benotpPollTimeoutRef.current);
      if (data.success) {
        benotpPollActiveRef.current = false;
        setWalletBalance((prev) => prev + (data.refunded || 0));
        setBenotpSuccess(`No code arrived in time, so your number was cancelled and ₦${Number(data.refunded || 0).toLocaleString()} was refunded to your wallet.`);
        setBenotpOrder(null);
      } else if (data.codeReceived && data.sms) {
        setBenotpOrder((prev) => (prev ? { ...prev, sms: data.sms } : null));
        setBenotpSuccess('SMS received!');
        setCodePopup({ code: data.sms, phone: order.phone, service: order.service });
      } else {
        setBenotpError(data.error || 'Could not auto-cancel. Please tap Cancel & Refund.');
      }
    } catch (err: any) {
      setBenotpError('Network error while auto-cancelling. Please tap Cancel & Refund.');
    }
  };
  autoCancelRef.current = handleBenotpAutoCancel;

  const benotpCheckSmsStatus = async (activationId: string, attempt: number = 1) => {
    const MAX_ATTEMPTS = 380; // ~19 min at 3s per check, matching the auto-cancel point

    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`/api/numbers/provider1/status?id=${activationId}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = await res.json();

      if (!benotpPollActiveRef.current) return;

      if (data.success) {
        if (data.status === 'completed' && data.sms) {
          setBenotpOrder((prev) => (prev ? { ...prev, sms: data.sms } : null));
          setBenotpSuccess('SMS received!');
          setCodePopup((prev) => prev || { code: data.sms, phone: data.phone || '', service: '' });
          try { navigator.vibrate?.(200); } catch {}
        } else if (data.status === 'pending') {
          if (attempt < MAX_ATTEMPTS) {
            benotpPollTimeoutRef.current = setTimeout(
              () => benotpCheckSmsStatus(activationId, attempt + 1),
              3000
            );
          } else {
            setBenotpError('Timed out waiting for SMS. You can try requesting a new number.');
          }
        } else if (data.status === 'cancelled') {
          setBenotpError('Activation was cancelled or number was released');
        }
      }
    } catch (err: any) {
      console.error('BenOTP SMS check error:', err);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="flex flex-col md:flex-row max-w-7xl mx-auto">
      <Sidebar />
      <main className="flex-1 min-w-0 p-4 md:p-8">
      <div className="max-w-2xl">
        {/* Title */}
        <div className="flex items-start gap-3 mb-6">
          <span className="w-11 h-11 rounded-xl bg-[color-mix(in_srgb,var(--primary)_15%,transparent)] flex items-center justify-center text-xl shrink-0">💬</span>
          <div>
            <h1 className="text-2xl md:text-3xl font-extrabold text-gray-800">SMS OTP Verification</h1>
            <p className="text-sm text-gray-500">Choose a verification server below or check your past SMS codes &amp; refunds.</p>
          </div>
        </div>

        {(activeTab === 'history' || group || benotpOrder) && (
          <button
            onClick={() => {
              setActiveTab('buy');
              if (!benotpOrder) setGroup(null);
            }}
            className="text-sm font-semibold text-gray-500 hover:text-gray-800 mb-4"
          >
            ← All servers
          </button>
        )}

        {activeTab === 'history' && <NumbersHistory />}

        {activeTab === 'buy' && !group && !benotpOrder && (
          <NumbersServerPicker
            onPick={(g) => {
              setGroup(g);
              const pool = g === 'usa' ? 'usa1' : 'all1';
              setBenotpPool(pool);
              setBenotpService('');
              setBenotpCountry('');
              setBenotpAreaCode('');
              setBenotpQuote(null);
            }}
            onHistory={() => setActiveTab('history')}
          />
        )}

        {activeTab === 'buy' && (group || benotpOrder) && (
        <>
        {provider === 'provider1' && (
        <div style={{ ['--server-accent' as any]: BENOTP_POOL_COLORS[benotpPool] }}>
        {benotpError && (
          <div className="bg-red-900 border border-red-700 text-red-100 p-4 rounded-lg mb-4 flex items-start gap-3">
            <span className="text-xl">⚠️</span>
            <div>
              <p className="font-semibold">Error</p>
              <p className="text-sm mt-1">{benotpError}</p>
            </div>
          </div>
        )}

        {benotpSuccess && (
          <div className="bg-green-900 border border-green-700 text-green-100 p-4 rounded-lg mb-4 flex items-start gap-3">
            <span className="text-xl">✅</span>
            <div>
              <p className="font-semibold">Success</p>
              <p className="text-sm mt-1">{benotpSuccess}</p>
            </div>
          </div>
        )}

        {!benotpOrder ? (
          <div className="bg-gray-800 border border-gray-700 p-6 rounded-xl shadow-xl">
            <div className="mb-6">
              <label className="block text-sm font-semibold text-gray-300 mb-2">1. Choose a Server</label>
              <BenotpServerGrid
                group={group || undefined}
                selected={benotpPool}
                onSelect={(p) => {
                  setBenotpPool(p);
                  setBenotpService('');
                  setBenotpCountry('');
                  setBenotpAreaCode('');
                  setBenotpQuote(null);
                }}
              />
            </div>

            {(benotpPool === 'usa1' || benotpPool === 'usa2') ? (
              <div className="mb-4">
                <label className="block text-sm font-semibold text-gray-300 mb-2">
                  2. Service {benotpServicesLoading && <span className="text-gray-500">(loading prices...)</span>}
                </label>
                {benotpServicesError && (
                  <p className="text-sm text-red-400 mb-2">{benotpServicesError}</p>
                )}
                <SearchableSelect
                  value={benotpService}
                  onChange={setBenotpService}
                  loading={benotpServicesLoading}
                  loadingText="Loading services..."
                  placeholder="Select a service"
                  emptyText="No services available"
                  options={benotpServices.map((s) => ({
                    value: s.service,
                    label: `${s.name} - ₦${s.priceNgn.toLocaleString()}${s.available === false ? ' (out of stock)' : ''}`,
                    disabled: s.available === false,
                  }))}
                />
              </div>
            ) : (
              <div className="mb-4">
                <label className="block text-sm font-semibold text-gray-300 mb-2">
                  2. Service {benotpDirectoryLoading && <span className="text-gray-500">(loading service list...)</span>}
                </label>
                <SearchableSelect
                  value={benotpService}
                  onChange={setBenotpService}
                  loading={benotpDirectoryLoading}
                  loadingText="Loading services..."
                  placeholder="Select a service"
                  emptyText="No services available"
                  options={benotpDirectory.map((s) => ({ value: s.service, label: s.name }))}
                />
                <p className="text-xs text-gray-500 mt-2">
                  This pool doesn&apos;t show live prices for every service up front - pick one, enter a
                  country below, and the exact price will show once it&apos;s available.
                </p>
              </div>
            )}

            {(benotpPool === 'all1' || benotpPool === 'all2') && (
                <div className="mb-4">
                  <label className="block text-sm font-semibold text-gray-300 mb-2">
                    Country {benotpCountriesLoading && <span className="text-gray-500">(loading countries...)</span>}
                  </label>
                  {benotpCountriesError && (
                    <p className="text-sm text-red-400 mb-2">{benotpCountriesError}</p>
                  )}
                  <SearchableSelect
                    value={benotpCountry}
                    onChange={setBenotpCountry}
                    loading={benotpCountriesLoading}
                    loadingText="Loading countries..."
                    placeholder="Select a country"
                    emptyText="No countries available"
                    options={benotpCountries.map((c) => ({ value: c.id, label: c.name }))}
                  />
                </div>
              )}

              {benotpPool === 'all1' && benotpService.trim() && benotpCountry.trim() && (
                <div className="mb-4">
                  <label className="block text-sm font-semibold text-gray-300 mb-2">
                    Pool {benotpPoolsLoading && <span className="text-gray-500">(loading pools...)</span>}
                  </label>
                  <SearchableSelect
                    value={benotpSelectedPoolId}
                    onChange={setBenotpSelectedPoolId}
                    loading={benotpPoolsLoading}
                    loadingText="Loading pools..."
                    placeholder="Select a pool"
                    emptyText="No pools available"
                    options={benotpPools.map((p) => ({
                      value: p.poolId,
                      label: `${p.poolName} - ₦${p.price.toLocaleString()} (${p.stock} in stock)${!p.available ? ' (unavailable)' : ''}`,
                      disabled: !p.available,
                    }))}
                  />
                </div>
              )}

              {benotpPool === 'all2' && benotpActiveActivations && (
                <div className="mb-4 p-3 rounded-lg bg-gray-700 border border-gray-600 text-sm flex items-center justify-between">
                  <span className="text-gray-400">
                    Active activations: <span className="text-white font-semibold">{benotpActiveActivations.activations.length}</span>
                  </span>
                  <span className="text-gray-400">
                    Balance: <span className="text-white font-semibold">{benotpActiveActivations.balance.toLocaleString()} {benotpActiveActivations.currency}</span>
                  </span>
                </div>
              )}

            {(benotpPool === 'all1' || benotpPool === 'all2') && benotpService.trim() && benotpCountry.trim() && (
              <div className="mb-4 p-3 rounded-lg bg-gray-700 border border-gray-600 text-sm">
                {benotpQuoteLoading ? (
                  <span className="text-gray-400">Checking live price...</span>
                ) : benotpQuote ? (
                  <span className="text-white font-semibold">
                    ₦{benotpQuote.priceNgn.toLocaleString()} · {benotpQuote.count} available
                  </span>
                ) : (
                  <span className="text-gray-400">No live price for this service/country combo yet</span>
                )}
              </div>
            )}

            {(benotpPool === 'usa1' || benotpPool === 'usa2') && (
              <div className="grid grid-cols-2 gap-3 mb-4">
                <div>
                  <label className="block text-sm font-semibold text-gray-300 mb-2">Carrier (optional)</label>
                  <input
                    type="text"
                    value={benotpCarrier}
                    onChange={(e) => setBenotpCarrier(e.target.value)}
                    className="w-full p-3 bg-gray-700 border border-gray-600 text-white rounded-lg focus:ring-2 focus:ring-[var(--server-accent)] outline-none transition"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-300 mb-2">Area Code (optional)</label>
                  <input
                    type="text"
                    value={benotpAreaCode}
                    onChange={(e) => setBenotpAreaCode(e.target.value)}
                    className="w-full p-3 bg-gray-700 border border-gray-600 text-white rounded-lg focus:ring-2 focus:ring-[var(--server-accent)] outline-none transition"
                  />
                </div>
              </div>
            )}

            <button
              onClick={handleBenotpBuy}
              disabled={
                !benotpService.trim() ||
                benotpBuying ||
                ((benotpPool === 'all1' || benotpPool === 'all2') && !benotpCountry.trim())
              }
              className="w-full bg-[var(--server-accent)] hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold py-3 px-4 rounded-lg transition-all duration-200 flex items-center justify-center gap-2"
            >
              {benotpBuying ? (
                <>
                  <span className="animate-spin">⏳</span>
                  Processing...
                </>
              ) : (
                '📱 Get Number'
              )}
            </button>
          </div>
        ) : (
          <div className="bg-gray-800 border border-gray-700 p-6 rounded-xl shadow-xl">
            <h2 className="text-2xl font-bold text-white mb-4">📞 Your Number</h2>

            <div className="bg-gray-700 p-4 rounded-lg mb-4">
              <p className="text-gray-400 text-sm mb-1">Phone Number</p>
              <p className="text-3xl font-mono font-bold text-[var(--server-accent)] break-all">{benotpOrder.phone}</p>
            </div>

            <div className="grid grid-cols-2 gap-4 mb-4">
              <div className="bg-gray-700 p-3 rounded-lg">
                <p className="text-gray-400 text-xs mb-1">Service</p>
                <p className="text-white font-semibold">{benotpOrder.service}</p>
              </div>
              <div className="bg-gray-700 p-3 rounded-lg">
                <p className="text-gray-400 text-xs mb-1">Price</p>
                <p className="text-white font-semibold">₦{benotpOrder.price.toFixed(2)}</p>
              </div>
            </div>

            {benotpOrder.sms ? (
              <div className="bg-green-900 border border-green-700 p-4 rounded-lg mb-4">
                <p className="text-gray-300 text-sm mb-1">SMS Code</p>
                <p className="text-2xl font-mono font-bold text-green-400">{benotpOrder.sms}</p>
              </div>
            ) : (
              <div className="bg-blue-900 border border-blue-700 p-4 rounded-lg mb-4">
                <div className="flex items-center gap-2">
                  <span className="animate-spin">⏳</span>
                  <p className="text-blue-200">Waiting for SMS code...</p>
                </div>
                {benotpOrder.startedAt && (
                  <p className="text-blue-300 text-xs mt-2">
                    No code in <span className="font-mono font-semibold">{fmtClock(benotpOrder.startedAt + AUTO_CANCEL_MS - nowMs)}</span>? We cancel and refund you automatically.
                  </p>
                )}
              </div>
            )}

            {!benotpOrder.sms && (
              <button
                onClick={handleBenotpCancel}
                disabled={benotpCancelling}
                className="w-full bg-red-900 hover:bg-red-800 disabled:opacity-50 disabled:cursor-not-allowed border border-red-700 text-red-100 font-semibold py-2 px-4 rounded-lg transition-colors mb-3"
              >
                {benotpCancelling ? 'Cancelling...' : 'Cancel & Refund'}
              </button>
            )}

            <button
              onClick={() => {
                if (benotpPollTimeoutRef.current) clearTimeout(benotpPollTimeoutRef.current);
                setBenotpOrder(null);
                setBenotpSuccess('');
                setBenotpError('');
              }}
              className="w-full bg-gray-700 hover:bg-gray-600 text-white font-semibold py-2 px-4 rounded-lg transition-colors"
            >
              Get Another Number
            </button>
          </div>
        )}
        </div>
        )}
        </>
        )}
      </div>
      </main>
      </div>

      {codePopup && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="SMS code received"
          onClick={() => setCodePopup(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-gray-800 border border-gray-700 p-6 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-4xl mb-2">✅</p>
            <h2 className="text-xl font-bold text-white mb-1">Code received!</h2>
            <p className="text-sm text-gray-400 mb-4 break-all">{codePopup.phone || benotpOrder?.phone}</p>
            <div className="rounded-xl bg-gray-700 py-4 px-3 mb-4">
              <p className="text-4xl font-mono font-bold tracking-widest text-green-400 break-all">{codePopup.code}</p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(codePopup.code);
                    setCodeCopied(true);
                    setTimeout(() => setCodeCopied(false), 2000);
                  } catch {}
                }}
                className="flex-1 bg-[var(--primary)] hover:opacity-90 text-white font-semibold py-3 rounded-lg transition-opacity"
              >
                {codeCopied ? 'Copied ✓' : 'Copy code'}
              </button>
              <button
                onClick={() => setCodePopup(null)}
                className="flex-1 bg-gray-700 hover:bg-gray-600 text-white font-semibold py-3 rounded-lg transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
