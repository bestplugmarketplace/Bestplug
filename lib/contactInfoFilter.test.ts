import { describe, it, expect } from 'vitest';
import { checkMessageForContactInfo } from './contactInfoFilter';

// This filter is the actual teeth behind the platform rule shown to
// dispute-chat users ("communication outside the platform is strictly
// prohibited") - if it silently stops blocking something, that's a real
// scam vector re-opening, not just a UX regression. These are the same
// cases manually verified when the filter was first built (16/16
// correct), now locked in as a real regression test.
describe('checkMessageForContactInfo', () => {
  const shouldBlock = [
    'email me at john@gmail.com',
    'add me on whatsapp',
    "here's my number 0803 123 4567",
    'check out t.me/scammer',
    'visit facebook.com/myprofile',
    'my whatsapp is +234 803 123 4567',
    'contact me on telegram',
    'www.google.com',
    'reach me directly',
  ];

  const shouldAllow = [
    "The account you sent me doesn't work, please help",
    'I tried logging in but it says wrong password',
    'Can you check the email verification status',
    'This item was delivered broken',
    'I already paid for this, please resolve',
    "The 2FA code isn't working",
    'I have not received my product yet',
  ];

  it.each(shouldBlock)('blocks: "%s"', (message) => {
    expect(checkMessageForContactInfo(message).blocked).toBe(true);
  });

  it.each(shouldAllow)('allows: "%s"', (message) => {
    expect(checkMessageForContactInfo(message).blocked).toBe(false);
  });
});
