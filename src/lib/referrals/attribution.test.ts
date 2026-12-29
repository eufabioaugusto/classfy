import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { captureReferral, clearReferralClaim, resolveReferralClaim, referralShareUrl, REFERRAL_WINDOW_MS } from './attribution';
describe('referral attribution', () => {
  const valid = async (code: string) => code !== 'UNKNOWN';
  const visit = (code: string) => captureReferral('https://classfy.com.br/?ref=' + code, valid)!.claim;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(1000);
    localStorage.clear();
    clearReferralClaim();
  });
  afterEach(() => vi.useRealTimers());

  it('ignores an unknown creator and keeps the first valid click until its original expiry', async () => {
    expect(await visit('UNKNOWN')).toBeNull();
    await visit('FIRST');
    vi.setSystemTime(2000);
    expect(await visit('SECOND')).toEqual({ code: 'FIRST', expires: 1000 + REFERRAL_WINDOW_MS });
    vi.setSystemTime(1000 + REFERRAL_WINDOW_MS);
    expect((await visit('SECOND'))?.code).toBe('SECOND');
  });

  it('revalidates old storage and replaces a missing creator', async () => {
    localStorage.setItem('referral_code', 'UNKNOWN');
    localStorage.setItem('referral_expires', String(1000 + REFERRAL_WINDOW_MS));
    expect((await visit('FIRST'))?.code).toBe('FIRST');
    expect(localStorage.getItem('referral_code')).toBe('FIRST');
  });

  it('keeps click order and waits for pending validation during checkout', async () => {
    const first = visit('FIRST');
    const second = visit('SECOND');
    const checkout = resolveReferralClaim(valid);
    expect((await first)?.code).toBe('FIRST');
    expect((await second)?.code).toBe('FIRST');
    expect((await checkout)?.code).toBe('FIRST');
  });

  it('does not reserve the first touch on a failed request', async () => {
    const failed = captureReferral('https://classfy.com.br/?ref=UNKNOWN', async () => { throw new Error('offline'); });
    await expect(failed!.claim).rejects.toThrow('offline');
    expect((await visit('FIRST'))?.code).toBe('FIRST');
  });

  it('preserves mode, unrelated query, and authentication hash', async () => {
    const capture = captureReferral('https://classfy.com.br/?mode=explore&ref=ABC123&next=course#access_token=preserve', valid);
    expect(capture?.cleanPath).toBe('/?mode=explore&next=course#access_token=preserve');
    expect((await capture!.claim)?.code).toBe('ABC123');
  });

  it('rejects malformed, expired and excessively long-lived claims', async () => {
    expect(await visit('%3Cscript%3E')).toBeNull();
    await visit('ABC123');
    vi.setSystemTime(1000 + REFERRAL_WINDOW_MS);
    expect(await resolveReferralClaim(valid)).toBeNull();
    localStorage.setItem('referral_expires', String(1000 + REFERRAL_WINDOW_MS * 3));
    expect(await resolveReferralClaim(valid)).toBeNull();
  });
  it('uses a public production URL even in a local preview', () => {
    expect(referralShareUrl('ABC123')).toBe('https://classfy.com.br/?ref=ABC123');
    expect(referralShareUrl('bad?next=evil')).toBe('');
  });
  it('does not reset attribution on a visit without a referral', async () => {
    await visit('ABC123');
    expect(captureReferral('https://classfy.com.br/?mode=explore', valid)).toBeNull();
    expect((await resolveReferralClaim(valid))?.code).toBe('ABC123');
  });
});
