import { describe, expect, it, vi } from 'vitest';
import { createQueryEmbedder } from '../src/search/queryEmbedder';

const fresh = () => false;
const tick = () => new Promise((r) => setTimeout(r, 1));

describe('createQueryEmbedder', () => {
  it('runs one inference at a time', async () => {
    let running = 0;
    let most = 0;
    const embed = createQueryEmbedder(async () => {
      most = Math.max(most, ++running);
      await tick();
      running--;
      return new Float32Array(1);
    });
    await Promise.all(['a', 'b', 'c', 'd'].map((q) => embed(q, fresh)));
    expect(most).toBe(1);
  });

  it('skips queries that became stale while waiting', async () => {
    const run = vi.fn(async () => {
      await tick();
      return new Float32Array(1);
    });
    const embed = createQueryEmbedder(run);
    let latest = 0;
    const type = (q: string) => {
      const id = ++latest;
      return embed(q, () => id !== latest);
    };
    const results = await Promise.all([type('k'), type('kl'), type('kle'), type('klej')]);
    expect(run.mock.calls).toEqual([['klej']]);
    expect(results.map((r) => r != null)).toEqual([false, false, false, true]);
  });

  it('caches vectors and recovers after a failed inference', async () => {
    const run = vi.fn(async () => new Float32Array(1)).mockRejectedValueOnce(new Error('device lost'));
    const embed = createQueryEmbedder(run);
    await expect(embed('klej', fresh)).rejects.toThrow('device lost');
    expect(await embed('klej', fresh)).not.toBeNull();
    expect(await embed(' KLEJ ', fresh)).toMatchObject({ ms: 0 });
    expect(run).toHaveBeenCalledTimes(2);
  });
});
