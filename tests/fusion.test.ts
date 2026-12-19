import { describe, expect, it } from 'vitest';
import { fuse } from '../src/search/fusion';

const lex = [
  { id: 'a', score: 10 },
  { id: 'b', score: 5 },
];
const vec = [
  { id: 'b', score: 0.9 },
  { id: 'c', score: 0.8 },
];

describe('fuse (Reciprocal Rank Fusion)', () => {
  it('ranks an item found by both lists above items found by one', () => {
    const out = fuse(lex, vec, { mode: 'hybrid', vectorWeight: 0.5 });
    expect(out.map((o) => o.id)).toEqual(['b', 'a', 'c']);
    expect(out[0].lexical?.rank).toBe(2);
    expect(out[0].vector?.rank).toBe(1);
  });

  it('weight 0 behaves like lexical only, weight 1 like semantic only', () => {
    expect(fuse(lex, vec, { mode: 'hybrid', vectorWeight: 0 }).map((o) => o.id)).toEqual(['a', 'b']);
    expect(fuse(lex, vec, { mode: 'hybrid', vectorWeight: 1 }).map((o) => o.id)).toEqual(['b', 'c']);
  });

  it('single modes keep their own score and ignore the other list', () => {
    expect(fuse(lex, vec, { mode: 'lexical', vectorWeight: 0.5 }).map((o) => [o.id, o.score])).toEqual([
      ['a', 10],
      ['b', 5],
    ]);
    expect(fuse(lex, vec, { mode: 'semantic', vectorWeight: 0.5 }).map((o) => o.id)).toEqual(['b', 'c']);
  });

  it('pins exact SKU hits to the top', () => {
    const out = fuse(lex, vec, { mode: 'hybrid', vectorWeight: 0.5, pinned: ['c'] });
    expect(out[0].id).toBe('c');
  });

  it('scales a lexical hit by its confidence', () => {
    const weak = [{ id: 'a', score: 10, confidence: 0.1 }];
    const out = fuse(weak, [{ id: 'c', score: 0.5 }], { mode: 'hybrid', vectorWeight: 0.5 });
    expect(out.map((o) => o.id)).toEqual(['c', 'a']);
  });

  it('breaks ties deterministically by id', () => {
    const out = fuse(
      [
        { id: 'z', score: 1 },
        { id: 'y', score: 1 },
      ],
      [
        { id: 'y', score: 1 },
        { id: 'z', score: 1 },
      ],
      { mode: 'hybrid', vectorWeight: 0.5 },
    );
    expect(out.map((o) => o.id)).toEqual(['y', 'z']);
  });
});
