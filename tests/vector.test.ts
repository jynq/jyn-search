import { describe, expect, it } from 'vitest';
import { decodeVectors, encodeVectors, normalize, similarities } from '../src/search/vector';

describe('int8 vector store', () => {
  const dim = 8;
  const raw = [
    new Float32Array([1, 0, 0, 0, 0, 0, 0, 0]),
    new Float32Array([0.5, 0.5, 0.1, -0.2, 0, 0.3, 0, 0]),
    new Float32Array([-1, 2, -3, 4, -5, 6, -7, 8]),
  ];

  it('round-trips with small quantization error', () => {
    const store = decodeVectors(encodeVectors(raw, dim), dim);
    expect(store.count).toBe(3);
    raw.forEach((v, i) => {
      const n = normalize(v);
      for (let d = 0; d < dim; d++) expect(store.data[i * dim + d]).toBeCloseTo(n[d], 1);
    });
  });

  it('cosine similarity of a vector with itself is ~1', () => {
    const store = decodeVectors(encodeVectors(raw, dim), dim);
    const sims = similarities(store, normalize(raw[2]));
    expect(sims[2]).toBeCloseTo(1, 2);
    expect(sims[2]).toBeGreaterThan(sims[0]);
  });

  it('rejects vectors of the wrong dimension', () => {
    expect(() => encodeVectors([new Float32Array(3)], dim)).toThrow();
  });
});
