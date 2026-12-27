import { describe, expect, it } from 'vitest';
import { retryRequest } from './retryRequest.js';

describe('initial API retry behavior', () => {
  it('retries transient cold-start failures before resolving', async () => {
    let attempts = 0;
    const result = await retryRequest(async () => {
      attempts += 1;
      if (attempts < 3) throw new Error('server waking');
      return 'ready';
    }, { delays: [0, 0] });

    expect(result).toBe('ready');
    expect(attempts).toBe(3);
  });

  it('does not retry a client error', async () => {
    const error = new Error('not found');
    error.response = { status: 404 };
    let attempts = 0;

    await expect(retryRequest(async () => {
      attempts += 1;
      throw error;
    }, { delays: [0, 0] })).rejects.toBe(error);
    expect(attempts).toBe(1);
  });

  it('stops retrying when the caller aborts', async () => {
    const controller = new AbortController();
    let attempts = 0;
    const pending = retryRequest(async () => {
      attempts += 1;
      throw new Error('server waking');
    }, { delays: [100], signal: controller.signal });
    globalThis.setTimeout(() => controller.abort(), 0);

    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(attempts).toBe(1);
  });
});
