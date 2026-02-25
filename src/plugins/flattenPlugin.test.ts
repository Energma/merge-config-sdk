import { describe, it, expect } from 'vitest';
import { flattenPlugin } from './flattenPlugin';

describe('flattenPlugin', () => {
  it('flattens nested config with default separator', () => {
    const plugin = flattenPlugin({});
    const config = { a: { b: { c: 'value' } }, d: 42 };
    const result = plugin.transform(config, { environment: 'dev', tenantName: 'test' });
    expect(result['a.b.c']).toBe('value');
    expect(result['d']).toBe(42);
  });

  it('uses custom separator', () => {
    const plugin = flattenPlugin({ separator: '__' });
    const config = { a: { b: 'value' } };
    const result = plugin.transform(config, { environment: 'dev', tenantName: 'test' });
    expect(result['a__b']).toBe('value');
  });

  it('uses prefix', () => {
    const plugin = flattenPlugin({ prefix: 'CONFIG', separator: '__' });
    const config = { a: { b: 'value' } };
    const result = plugin.transform(config, { environment: 'dev', tenantName: 'test' });
    expect(result['CONFIG__a__b']).toBe('value');
  });

  it('handles arrays as leaf values', () => {
    const plugin = flattenPlugin({});
    const config = { items: [1, 2, 3] };
    const result = plugin.transform(config, { environment: 'dev', tenantName: 'test' });
    expect(result['items']).toEqual([1, 2, 3]);
  });
});
