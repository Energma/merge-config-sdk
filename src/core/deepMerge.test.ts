import { describe, it, expect } from 'vitest';
import { deepMerge } from './deepMerge';

describe('deepMerge', () => {
  it('merges flat objects', () => {
    const target = { a: 1, b: 2 };
    const source = { b: 3, c: 4 };
    expect(deepMerge(target, source)).toEqual({ a: 1, b: 3, c: 4 });
  });

  it('merges nested objects recursively', () => {
    const target = { a: { x: 1, y: 2 }, b: 1 };
    const source = { a: { y: 3, z: 4 } };
    expect(deepMerge(target, source)).toEqual({ a: { x: 1, y: 3, z: 4 }, b: 1 });
  });

  it('does not mutate originals', () => {
    const target = { a: { x: 1 } };
    const source = { a: { y: 2 } };
    const result = deepMerge(target, source);
    expect(result).not.toBe(target);
    expect(result.a).not.toBe(target.a);
    expect(target).toEqual({ a: { x: 1 } });
  });

  it('replaces arrays by default', () => {
    const target = { items: [1, 2, 3] };
    const source = { items: [4, 5] };
    expect(deepMerge(target, source)).toEqual({ items: [4, 5] });
  });

  it('concatenates arrays with concat strategy', () => {
    const target = { items: [1, 2] };
    const source = { items: [3, 4] };
    expect(deepMerge(target, source, { arrayStrategy: 'concat' })).toEqual({
      items: [1, 2, 3, 4],
    });
  });

  it('unions arrays with union strategy', () => {
    const target = { items: [1, 2, 3] };
    const source = { items: [2, 3, 4] };
    expect(deepMerge(target, source, { arrayStrategy: 'union' })).toEqual({
      items: [1, 2, 3, 4],
    });
  });

  it('removes keys when source value is null', () => {
    const target = { a: 1, b: 2, c: 3 };
    const source = { b: null };
    const result = deepMerge(target, source);
    expect(result).toEqual({ a: 1, c: 3 });
    expect('b' in result).toBe(false);
  });

  it('handles deeply nested null removal', () => {
    const target = { a: { b: { c: 1, d: 2 } } };
    const source = { a: { b: { c: null } } };
    expect(deepMerge(target, source)).toEqual({ a: { b: { d: 2 } } });
  });

  it('source primitives override target', () => {
    const target = { a: 'hello', b: 42 };
    const source = { a: 'world', b: 0 };
    expect(deepMerge(target, source)).toEqual({ a: 'world', b: 0 });
  });

  it('source object replaces target primitive', () => {
    const target = { a: 'string' };
    const source = { a: { nested: true } };
    expect(deepMerge(target, source)).toEqual({ a: { nested: true } });
  });

  it('source primitive replaces target object', () => {
    const target = { a: { nested: true } };
    const source = { a: 'flat' };
    expect(deepMerge(target, source)).toEqual({ a: 'flat' });
  });

  it('handles empty objects', () => {
    expect(deepMerge({}, { a: 1 })).toEqual({ a: 1 });
    expect(deepMerge({ a: 1 }, {})).toEqual({ a: 1 });
    expect(deepMerge({}, {})).toEqual({});
  });

  it('merges multiple sources via variadic call', () => {
    const a = { x: 1 };
    const b = { y: 2 };
    const c = { z: 3, x: 10 };
    expect(deepMerge(a, b, c)).toEqual({ x: 10, y: 2, z: 3 });
  });
});
