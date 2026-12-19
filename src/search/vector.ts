/**
 * Tiny in-memory vector store. At a few hundred products, brute force is faster
 * than building any approximate index (HNSW etc.), and it is exact.
 *
 * Binary format (little endian):
 *   Float32[count]        per-vector dequantization scale
 *   Int8[count * dim]     quantized, L2-normalized vectors
 * Int8 with a per-vector scale is ~4x smaller than Float32 with negligible ranking loss.
 */
export type VectorStore = {
  dim: number;
  count: number;
  /** Dequantized, row-major vectors. */
  data: Float32Array;
};

export function normalize(v: Float32Array): Float32Array {
  let n = 0;
  for (let i = 0; i < v.length; i++) n += v[i] * v[i];
  n = Math.sqrt(n) || 1;
  const out = new Float32Array(v.length);
  for (let i = 0; i < v.length; i++) out[i] = v[i] / n;
  return out;
}

export function encodeVectors(vectors: Float32Array[], dim: number): Uint8Array {
  const count = vectors.length;
  const buf = new ArrayBuffer(count * 4 + count * dim);
  const scales = new Float32Array(buf, 0, count);
  const q = new Int8Array(buf, count * 4, count * dim);
  vectors.forEach((raw, i) => {
    if (raw.length !== dim) throw new Error(`Vector ${i} has dim ${raw.length}, expected ${dim}`);
    const v = normalize(raw);
    let max = 0;
    for (const x of v) max = Math.max(max, Math.abs(x));
    const scale = max / 127 || 1;
    scales[i] = scale;
    for (let d = 0; d < dim; d++) q[i * dim + d] = Math.round(v[d] / scale);
  });
  return new Uint8Array(buf);
}

export function decodeVectors(bytes: ArrayBuffer | Uint8Array, dim: number): VectorStore {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const count = u8.byteLength / (4 + dim);
  if (!Number.isInteger(count)) throw new Error('Vector file size does not match the expected dimension');
  // Copy into an aligned buffer: a Uint8Array view may start at an unaligned offset.
  const aligned = u8.slice().buffer;
  const scales = new Float32Array(aligned, 0, count);
  const q = new Int8Array(aligned, count * 4, count * dim);
  const data = new Float32Array(count * dim);
  for (let i = 0; i < count; i++) {
    const s = scales[i];
    for (let d = 0; d < dim; d++) data[i * dim + d] = q[i * dim + d] * s;
  }
  return { dim, count, data };
}

/** Cosine similarity of the query against every stored vector (query must be normalized). */
export function similarities(store: VectorStore, query: Float32Array): Float32Array {
  const { dim, count, data } = store;
  const out = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    let dot = 0;
    const off = i * dim;
    for (let d = 0; d < dim; d++) dot += data[off + d] * query[d];
    out[i] = dot;
  }
  return out;
}
