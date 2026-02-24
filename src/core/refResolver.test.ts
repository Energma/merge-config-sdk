import { describe, it, expect } from 'vitest';
import { resolveRefs } from './refResolver';

describe('resolveRefs', () => {
  it('resolves a simple $ref', () => {
    const config = {
      env: { apiUrl: 'http://api.dev' },
      service: { url: '$env.apiUrl' },
    };
    const result = resolveRefs(config);
    expect(result.service.url).toBe('http://api.dev');
  });

  it('resolves $ref concatenated with literal text', () => {
    const config = {
      env: { apiUrl: 'http://api.dev' },
      service: { listingsUrl: '$env.apiUrl/listings/v2' },
    };
    const result = resolveRefs(config);
    expect(result.service.listingsUrl).toBe('http://api.dev/listings/v2');
  });

  it('resolves deeply nested $ref', () => {
    const config = {
      a: { b: { c: 'value' } },
      x: { y: '$a.b.c' },
    };
    const result = resolveRefs(config);
    expect(result.x.y).toBe('value');
  });

  it('leaves non-$ref strings untouched', () => {
    const config = { name: 'hello world', count: 42 };
    const result = resolveRefs(config);
    expect(result).toEqual({ name: 'hello world', count: 42 });
  });

  it('throws on circular reference', () => {
    const config = {
      a: '$b',
      b: '$a',
    };
    expect(() => resolveRefs(config)).toThrow(/circular/i);
  });

  it('throws on unresolved reference in strict mode', () => {
    const config = { url: '$missing.key' };
    expect(() => resolveRefs(config, { strict: true })).toThrow(/unresolved/i);
  });

  it('keeps unresolved reference as-is in lenient mode', () => {
    const config = { url: '$missing.key' };
    const result = resolveRefs(config, { strict: false });
    expect(result.url).toBe('$missing.key');
  });

  it('resolves multiple $refs in different branches', () => {
    const config = {
      shared: { host: 'db.prod' },
      serviceA: { dbHost: '$shared.host' },
      serviceB: { dbHost: '$shared.host' },
    };
    const result = resolveRefs(config);
    expect(result.serviceA.dbHost).toBe('db.prod');
    expect(result.serviceB.dbHost).toBe('db.prod');
  });

  it('resolves $ref inside arrays', () => {
    const config = {
      defaults: { region: 'us-east-1' },
      regions: ['$defaults.region', 'eu-west-1'],
    };
    const result = resolveRefs(config);
    expect(result.regions).toEqual(['us-east-1', 'eu-west-1']);
  });

  it('does not resolve $ref in non-string values', () => {
    const config = { a: 42, b: true, c: null, d: { nested: 'ok' } };
    const result = resolveRefs(config);
    expect(result).toEqual({ a: 42, b: true, c: null, d: { nested: 'ok' } });
  });
});
