import { describe, it, expect } from 'vitest';
import { parseSchemaValue, parseSchema, validateAgainstSchema, loadSchema, loadSchemaDirectory } from './schemaValidator';
import { join } from 'node:path';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';

describe('schemaValidator', () => {
  describe('parseSchemaValue', () => {
    it('parses type without required', () => {
      expect(parseSchemaValue('string')).toEqual({ type: 'string', required: false });
      expect(parseSchemaValue('number')).toEqual({ type: 'number', required: false });
      expect(parseSchemaValue('boolean')).toEqual({ type: 'boolean', required: false });
    });

    it('parses type with required marker', () => {
      expect(parseSchemaValue('string!')).toEqual({ type: 'string', required: true });
      expect(parseSchemaValue('number!')).toEqual({ type: 'number', required: true });
      expect(parseSchemaValue('boolean!')).toEqual({ type: 'boolean', required: true });
    });

    it('throws on unknown type', () => {
      expect(() => parseSchemaValue('foo')).toThrow('Unknown schema type');
      expect(() => parseSchemaValue('integer')).toThrow('Unknown schema type');
    });
  });

  describe('parseSchema', () => {
    it('parses nested schema', () => {
      const raw = {
        a: { b: 'string!', c: 'number' },
        d: 'boolean!',
      };
      const result = parseSchema(raw);
      expect(result).toEqual({
        a: {
          b: { type: 'string', required: true },
          c: { type: 'number', required: false },
        },
        d: { type: 'boolean', required: true },
      });
    });
  });

  describe('validateAgainstSchema', () => {
    it('valid config passes', () => {
      const schema = parseSchema({ name: 'string!', count: 'number' });
      const config = { name: 'hello', count: 42 };
      const result = validateAgainstSchema(config, schema);
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('detects missing required field', () => {
      const schema = parseSchema({ name: 'string!', id: 'string!' });
      const config = { name: 'hello' };
      const result = validateAgainstSchema(config, schema);
      expect(result.valid).toBe(false);
      expect(result.errors).toHaveLength(1);
      expect(result.errors[0].path).toBe('id');
      expect(result.errors[0].message).toBe('required field missing');
    });

    it('detects wrong type', () => {
      const schema = parseSchema({ count: 'number' });
      const config = { count: 'not-a-number' };
      const result = validateAgainstSchema(config, schema);
      expect(result.valid).toBe(false);
      expect(result.errors[0].path).toBe('count');
      expect(result.errors[0].message).toBe('expected number, got string');
    });

    it('allows extra keys not in schema', () => {
      const schema = parseSchema({ name: 'string!' });
      const config = { name: 'hello', extra: true, another: 42 };
      const result = validateAgainstSchema(config, schema);
      expect(result.valid).toBe(true);
    });

    it('validates array type', () => {
      const schema = parseSchema({ tags: 'array' });
      expect(validateAgainstSchema({ tags: ['a', 'b'] }, schema).valid).toBe(true);
      expect(validateAgainstSchema({ tags: 'not-array' }, schema).valid).toBe(false);
    });

    it('validates nested objects', () => {
      const schema = parseSchema({
        config: { db: { host: 'string!', port: 'number!' } },
      });
      const config = { config: { db: { host: 'localhost', port: 5432 } } };
      expect(validateAgainstSchema(config, schema).valid).toBe(true);

      const bad = { config: { db: { host: 'localhost' } } };
      const result = validateAgainstSchema(bad, schema);
      expect(result.valid).toBe(false);
      expect(result.errors[0].path).toBe('config.db.port');
    });
  });

  describe('loadSchema', () => {
    it('returns null when no schema file exists', async () => {
      const tmpDir = await mkdtemp(join(tmpdir(), 'schema-test-'));
      try {
        const result = await loadSchema(tmpDir);
        expect(result).toBeNull();
      } finally {
        await rm(tmpDir, { recursive: true });
      }
    });

    it('loads schema from _schema.json (flat mode)', async () => {
      const tmpDir = await mkdtemp(join(tmpdir(), 'schema-test-'));
      try {
        await writeFile(
          join(tmpDir, '_schema.json'),
          JSON.stringify({ name: 'string!', enabled: 'boolean' }),
        );
        const result = await loadSchema(tmpDir);
        expect(result).toEqual({
          name: { type: 'string', required: true },
          enabled: { type: 'boolean', required: false },
        });
      } finally {
        await rm(tmpDir, { recursive: true });
      }
    });

    it('loads per-section schemas from schemas/ directory (structured mode)', async () => {
      const tmpDir = await mkdtemp(join(tmpdir(), 'schema-test-'));
      try {
        await mkdir(join(tmpDir, 'schemas'), { recursive: true });
        await writeFile(
          join(tmpDir, 'schemas', 'app.json'),
          JSON.stringify({ name: 'string!', version: 'string' }),
        );
        await writeFile(
          join(tmpDir, 'schemas', 'backend.json'),
          JSON.stringify({ port: 'number!', debug: 'boolean' }),
        );
        const result = await loadSchema(tmpDir);
        expect(result).toEqual({
          app: {
            name: { type: 'string', required: true },
            version: { type: 'string', required: false },
          },
          backend: {
            port: { type: 'number', required: true },
            debug: { type: 'boolean', required: false },
          },
        });
      } finally {
        await rm(tmpDir, { recursive: true });
      }
    });

    it('structured mode takes priority over flat _schema file', async () => {
      const tmpDir = await mkdtemp(join(tmpdir(), 'schema-test-'));
      try {
        // Both flat and structured exist
        await writeFile(
          join(tmpDir, '_schema.json'),
          JSON.stringify({ flat: 'string!' }),
        );
        await mkdir(join(tmpDir, 'schemas'), { recursive: true });
        await writeFile(
          join(tmpDir, 'schemas', 'section.json'),
          JSON.stringify({ structured: 'boolean!' }),
        );
        const result = await loadSchema(tmpDir);
        // Structured should win
        expect(result).toEqual({
          section: {
            structured: { type: 'boolean', required: true },
          },
        });
      } finally {
        await rm(tmpDir, { recursive: true });
      }
    });
  });

  describe('loadSchemaDirectory', () => {
    it('returns null when directory does not exist', async () => {
      const result = await loadSchemaDirectory('/nonexistent/path');
      expect(result).toBeNull();
    });

    it('returns null for empty directory', async () => {
      const tmpDir = await mkdtemp(join(tmpdir(), 'schema-dir-'));
      try {
        const result = await loadSchemaDirectory(tmpDir);
        expect(result).toBeNull();
      } finally {
        await rm(tmpDir, { recursive: true });
      }
    });

    it('loads multiple schema files and uses filenames as section keys', async () => {
      const tmpDir = await mkdtemp(join(tmpdir(), 'schema-dir-'));
      try {
        await writeFile(
          join(tmpDir, 'tenantConfig.json'),
          JSON.stringify({ id: 'string!', name: 'string!' }),
        );
        await writeFile(
          join(tmpDir, 'frontend.json'),
          JSON.stringify({ theme: 'string', debug: 'boolean' }),
        );
        const result = await loadSchemaDirectory(tmpDir);
        expect(result).toEqual({
          tenantConfig: {
            id: { type: 'string', required: true },
            name: { type: 'string', required: true },
          },
          frontend: {
            theme: { type: 'string', required: false },
            debug: { type: 'boolean', required: false },
          },
        });
      } finally {
        await rm(tmpDir, { recursive: true });
      }
    });

    it('ignores non-config files', async () => {
      const tmpDir = await mkdtemp(join(tmpdir(), 'schema-dir-'));
      try {
        await writeFile(join(tmpDir, 'app.json'), JSON.stringify({ name: 'string!' }));
        await writeFile(join(tmpDir, 'README.md'), '# Schemas');
        await writeFile(join(tmpDir, '.gitkeep'), '');
        const result = await loadSchemaDirectory(tmpDir);
        expect(Object.keys(result!)).toEqual(['app']);
      } finally {
        await rm(tmpDir, { recursive: true });
      }
    });
  });
});
