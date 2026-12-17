import { describe, it, expect } from 'vitest';
import { cleanProviderText, cleanProviderName } from './providerText';

describe('cleanProviderText', () => {
  it('removes links, brand lines and refund policy but keeps useful info', () => {
    const out = cleanProviderText(
      'Account format: Username---Password---Email\nAlternative purchase link:\nhttps://hstora.com/zh/product/5132-x\nnotice; you need to understand how to use this.\n🔥 Refund policy: verification must be completed'
    );
    expect(out).toBe('Account format: Username---Password---Email\nnotice; you need to understand how to use this.');
  });
  it('removes contact details and off-platform invitations', () => {
    const out = cleanProviderText('Great accounts\nJoin our Telegram channel for updates\nEmail me at seller@gmail.com\nCall +234 801 234 5678\nVisit shop.example.com today');
    expect(out).toBe('Great accounts');
  });
  it('returns null when nothing is left', () => {
    expect(cleanProviderText('https://hstora.com')).toBeNull();
    expect(cleanProviderText(null)).toBeNull();
  });
});

describe('cleanProviderName', () => {
  it('strips brands and links but keeps the product title', () => {
    expect(cleanProviderName('HStora - Twitter No Shadow Ban 2FA')).toBe('Twitter No Shadow Ban 2FA');
    expect(cleanProviderName('Instagram Followers | t.me/seller')).toBe('Instagram Followers');
    expect(cleanProviderName('Instagram Followers [hstora.com]')).toBe('Instagram Followers');
  });
  it('uses the fallback when everything is removed', () => {
    expect(cleanProviderName('HStora', 'Product')).toBe('Product');
  });
});

describe('provider descriptions sent as HTML', () => {
  it('turns HTML into plain lines and never leaves tags or entities', () => {
    const out = cleanProviderText(
      '<p><span style="font-weight:600">Due to recent updates</span></p>📌 Format:<br>user:pass<br>Clean &amp; Secure<ul><li><p>Check within 1 hour</p></li></ul>',
    );
    expect(out).toBe('Due to recent updates\n📌 Format:\nuser:pass\nClean & Secure\n\n• Check within 1 hour');
  });

  it('drops only the offending line of a one-line HTML description', () => {
    const out = cleanProviderText(
      '<p>Fresh accounts with 2FA</p><p>Buy more at <a href="https://hstora.com/x">our store</a></p><p>Format: user:pass</p>',
    );
    expect(out).toBe('Fresh accounts with 2FA\n\nFormat: user:pass');
  });

  it('keeps mail-provider names but still removes real addresses and links', () => {
    expect(
      cleanProviderText('Registered on gmail.com\nFormat: login:pass:@outlook.com\nWrite to seller@gmail.com\nhttps://gmail.com/x'),
    ).toBe('Registered on gmail.com\nFormat: login:pass:@outlook.com');
  });
});
