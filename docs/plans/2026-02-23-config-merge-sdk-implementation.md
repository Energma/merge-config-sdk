# Config Merge SDK Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build `@homestory/config-merge-sdk` - a standalone, framework-agnostic TypeScript library + CLI for hierarchical multi-tenant config merging with $ref resolution, pluggable secret adapters, schema validation, and tenant scaffolding.

**Architecture:** Pure TypeScript library with zero required runtime dependencies for the core merge engine. Optional peer deps for YAML parsing (`yaml`), validation (`zod`), secrets (`@aws-sdk/client-ssm`), and CLI (`cac`). Built with Vite/Rollup producing dual ESM+CJS bundles. The library exposes a programmatic API (`buildConfig`, `createConfigBuilder`) and a CLI binary (`config-merge-sdk`).

**Tech Stack:** TypeScript 5.7+, Vite 6+, Rollup, Vitest, Zod (peer), yaml (optional), cac (CLI), @aws-sdk/client-ssm (optional peer)

**Design Doc:** `docs/plans/2026-02-23-config-sdk-design.md`

---

## Task 1: Project Scaffold & Build Pipeline

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vite.config.ts`
- Create: `vitest.config.ts`
- Create: `src/index.ts`
- Create: `.gitignore`

**Step 1: Initialize git repo**

```bash
cd /home/oblong/Client/config-merge-sdk
git init
```

**Step 2: Create package.json**

```json
{
  "name": "@homestory/config-merge-sdk",
  "version": "0.0.1",
  "description": "Framework-agnostic hierarchical config merge SDK with multi-tenant support, $ref resolution, pluggable adapters, and CLI scaffolding.",
  "type": "module",
  "main": "./dist/index.cjs",
  "module": "./dist/index.mjs",
  "types": "./dist/index.d.ts",
  "bin": {
    "config-merge-sdk": "./dist/cli.mjs"
  },
  "exports": {
    ".": {
      "import": "./dist/index.mjs",
      "require": "./dist/index.cjs",
      "types": "./dist/index.d.ts"
    },
    "./adapters": {
      "import": "./dist/adapters.mjs",
      "require": "./dist/adapters.cjs",
      "types": "./dist/adapters.d.ts"
    },
    "./plugins": {
      "import": "./dist/plugins.mjs",
      "require": "./dist/plugins.cjs",
      "types": "./dist/plugins.d.ts"
    }
  },
  "scripts": {
    "build": "vite build",
    "test": "vitest run",
    "test:watch": "vitest",
    "lint": "tsc --noEmit",
    "format": "prettier --write \"src/**/*.ts\""
  },
  "devDependencies": {
    "typescript": "^5.7.2",
    "vite": "^6.0.0",
    "vite-plugin-dts": "^4.3.0",
    "vitest": "^2.1.0",
    "prettier": "^3.4.0"
  },
  "peerDependencies": {
    "zod": "^3.23.0",
    "yaml": "^2.6.0",
    "@aws-sdk/client-ssm": "^3.700.0"
  },
  "peerDependenciesMeta": {
    "zod": { "optional": true },
    "yaml": { "optional": true },
    "@aws-sdk/client-ssm": { "optional": true }
  },
  "files": ["dist"],
  "license": "MIT",
  "engines": {
    "node": ">=20.0.0"
  }
}
```

**Step 3: Create tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "lib": ["ES2022"],
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true,
    "outDir": "./dist",
    "rootDir": "./src",
    "types": ["vitest/globals"]
  },
  "include": ["src/**/*.ts"],
  "exclude": ["node_modules", "dist", "**/*.test.ts"]
}
```

**Step 4: Create vite.config.ts**

```typescript
import { defineConfig } from 'vite';
import dts from 'vite-plugin-dts';
import { resolve } from 'path';

export default defineConfig({
  build: {
    lib: {
      entry: {
        index: resolve(__dirname, 'src/index.ts'),
        adapters: resolve(__dirname, 'src/adapters/index.ts'),
        plugins: resolve(__dirname, 'src/plugins/index.ts'),
        cli: resolve(__dirname, 'src/cli/index.ts'),
      },
      formats: ['es', 'cjs'],
      fileName: (format, entryName) => {
        const ext = format === 'es' ? 'mjs' : 'cjs';
        return `${entryName}.${ext}`;
      },
    },
    rollupOptions: {
      external: [
        'node:fs',
        'node:fs/promises',
        'node:path',
        'node:url',
        'zod',
        'yaml',
        '@aws-sdk/client-ssm',
        'cac',
      ],
    },
    outDir: 'dist',
    emptyOutDir: true,
  },
  plugins: [
    dts({
      rollupTypes: true,
      outDir: 'dist',
    }),
  ],
});
```

**Step 5: Create vitest.config.ts**

```typescript
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    include: ['src/**/*.test.ts'],
  },
});
```

**Step 6: Create .gitignore**

```
node_modules/
dist/
*.tgz
.DS_Store
```

**Step 7: Create src/index.ts (empty barrel)**

```typescript
// @homestory/config-merge-sdk
// Framework-agnostic hierarchical config merge SDK
export {};
```

**Step 8: Install dependencies**

```bash
cd /home/oblong/Client/config-merge-sdk
npm install
```

**Step 9: Verify build works**

Run: `npm run lint`
Expected: No errors (empty project)

**Step 10: Commit**

```bash
git add -A
git commit -m "chore: scaffold project with TS, Vite, Vitest"
```

---

## Task 2: Deep Merge Engine

**Files:**
- Create: `src/core/deepMerge.ts`
- Create: `src/core/deepMerge.test.ts`
- Create: `src/types/merge.types.ts`

**Step 1: Create types**

Create `src/types/merge.types.ts`:

```typescript
export type ArrayMergeStrategy = 'replace' | 'concat' | 'union';

export interface DeepMergeOptions {
  arrayStrategy?: ArrayMergeStrategy;
}
```

**Step 2: Write failing tests**

Create `src/core/deepMerge.test.ts`:

```typescript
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
```

**Step 3: Run tests to verify they fail**

Run: `npx vitest run src/core/deepMerge.test.ts`
Expected: FAIL - cannot find module `./deepMerge`

**Step 4: Implement deepMerge**

Create `src/core/deepMerge.ts`:

```typescript
import type { DeepMergeOptions } from '../types/merge.types';

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function mergeTwo(
  target: Record<string, unknown>,
  source: Record<string, unknown>,
  options: DeepMergeOptions = {},
): Record<string, unknown> {
  const { arrayStrategy = 'replace' } = options;
  const output: Record<string, unknown> = { ...target };

  for (const key of Object.keys(source)) {
    const sourceVal = source[key];
    const targetVal = output[key];

    // Null in source = delete key
    if (sourceVal === null || sourceVal === undefined) {
      delete output[key];
      continue;
    }

    // Both are plain objects -> recurse
    if (isPlainObject(targetVal) && isPlainObject(sourceVal)) {
      output[key] = mergeTwo(targetVal, sourceVal, options);
      continue;
    }

    // Both are arrays -> apply strategy
    if (Array.isArray(targetVal) && Array.isArray(sourceVal)) {
      switch (arrayStrategy) {
        case 'concat':
          output[key] = [...targetVal, ...sourceVal];
          break;
        case 'union':
          output[key] = [...new Set([...targetVal, ...sourceVal])];
          break;
        case 'replace':
        default:
          output[key] = [...sourceVal];
          break;
      }
      continue;
    }

    // Everything else: source wins
    output[key] = sourceVal;
  }

  return output;
}

export function deepMerge(
  target: Record<string, unknown>,
  ...sources: (Record<string, unknown> | DeepMergeOptions)[]
): Record<string, unknown> {
  // Detect if last argument is options
  let options: DeepMergeOptions = {};
  let mergeSources = sources as Record<string, unknown>[];

  const last = sources[sources.length - 1];
  if (last && ('arrayStrategy' in last)) {
    options = last as DeepMergeOptions;
    mergeSources = sources.slice(0, -1) as Record<string, unknown>[];
  }

  let result = target;
  for (const source of mergeSources) {
    result = mergeTwo(result, source, options);
  }
  return result;
}
```

**Step 5: Run tests to verify they pass**

Run: `npx vitest run src/core/deepMerge.test.ts`
Expected: All 13 tests PASS

**Step 6: Commit**

```bash
git add src/core/deepMerge.ts src/core/deepMerge.test.ts src/types/merge.types.ts
git commit -m "feat: add deep merge engine with array strategies and null removal"
```

---

## Task 3: File Loader (JSON + YAML)

**Files:**
- Create: `src/loader/fileLoader.ts`
- Create: `src/loader/fileLoader.test.ts`
- Create: `src/loader/directoryLoader.ts`
- Create: `src/loader/directoryLoader.test.ts`

**Step 1: Write failing tests for fileLoader**

Create `src/loader/fileLoader.test.ts`:

```typescript
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { loadFile } from './fileLoader';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const TMP = join(__dirname, '__test_fixtures_fileloader__');

beforeAll(() => {
  mkdirSync(TMP, { recursive: true });
  writeFileSync(join(TMP, 'config.json'), JSON.stringify({ name: 'test', port: 3000 }));
  writeFileSync(join(TMP, 'config.yaml'), 'name: test-yaml\nport: 4000\n');
  writeFileSync(join(TMP, 'config.yml'), 'name: test-yml\nitems:\n  - one\n  - two\n');
  writeFileSync(join(TMP, 'invalid.json'), '{ broken json');
});

afterAll(() => {
  rmSync(TMP, { recursive: true, force: true });
});

describe('loadFile', () => {
  it('loads a JSON file', async () => {
    const result = await loadFile(join(TMP, 'config.json'));
    expect(result).toEqual({ name: 'test', port: 3000 });
  });

  it('loads a YAML file', async () => {
    const result = await loadFile(join(TMP, 'config.yaml'));
    expect(result).toEqual({ name: 'test-yaml', port: 4000 });
  });

  it('loads a .yml file', async () => {
    const result = await loadFile(join(TMP, 'config.yml'));
    expect(result).toEqual({ name: 'test-yml', items: ['one', 'two'] });
  });

  it('throws on non-existent file', async () => {
    await expect(loadFile(join(TMP, 'nope.json'))).rejects.toThrow();
  });

  it('throws on invalid JSON', async () => {
    await expect(loadFile(join(TMP, 'invalid.json'))).rejects.toThrow();
  });

  it('throws on unsupported extension', async () => {
    writeFileSync(join(TMP, 'config.toml'), 'key = "val"');
    await expect(loadFile(join(TMP, 'config.toml'))).rejects.toThrow('Unsupported');
  });
});
```

**Step 2: Run tests to verify they fail**

Run: `npx vitest run src/loader/fileLoader.test.ts`
Expected: FAIL

**Step 3: Implement fileLoader**

Create `src/loader/fileLoader.ts`:

```typescript
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';

export async function loadFile(filePath: string): Promise<Record<string, unknown>> {
  const ext = extname(filePath).toLowerCase();
  const content = await readFile(filePath, 'utf-8');

  switch (ext) {
    case '.json': {
      try {
        return JSON.parse(content);
      } catch (e) {
        throw new Error(`Failed to parse JSON at ${filePath}: ${(e as Error).message}`);
      }
    }
    case '.yaml':
    case '.yml': {
      try {
        const yaml = await import('yaml');
        const parsed = yaml.parse(content);
        if (typeof parsed !== 'object' || parsed === null) {
          throw new Error(`YAML file did not produce an object: ${filePath}`);
        }
        return parsed;
      } catch (e) {
        if ((e as Error).message?.includes('Cannot find module')) {
          throw new Error(
            'YAML support requires the "yaml" package. Install it: npm install yaml',
          );
        }
        throw e;
      }
    }
    default:
      throw new Error(`Unsupported file extension "${ext}" at ${filePath}. Use .json, .yaml, or .yml`);
  }
}
```

**Step 4: Install yaml for tests**

```bash
cd /home/oblong/Client/config-merge-sdk
npm install yaml
```

**Step 5: Run fileLoader tests**

Run: `npx vitest run src/loader/fileLoader.test.ts`
Expected: All 6 tests PASS

**Step 6: Write failing tests for directoryLoader**

Create `src/loader/directoryLoader.test.ts`:

```typescript
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { loadDirectory } from './directoryLoader';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const TMP = join(__dirname, '__test_fixtures_dirloader__');

beforeAll(() => {
  // _base/
  mkdirSync(join(TMP, '_base'), { recursive: true });
  writeFileSync(join(TMP, '_base', 'tenantConfiguration.json'), JSON.stringify({ tenantName: 'base', flag: true }));
  writeFileSync(join(TMP, '_base', 'frontendConfiguration.json'), JSON.stringify({ nav: { logo: 'default.png' } }));

  // tenants/acme/
  mkdirSync(join(TMP, 'tenants', 'acme', 'environment'), { recursive: true });
  mkdirSync(join(TMP, 'tenants', 'acme', 'pages'), { recursive: true });
  writeFileSync(join(TMP, 'tenants', 'acme', 'tenantConfiguration.json'), JSON.stringify({ tenantName: 'Acme' }));
  writeFileSync(join(TMP, 'tenants', 'acme', 'frontendConfiguration.json'), JSON.stringify({ nav: { logo: 'acme.png' } }));
  writeFileSync(join(TMP, 'tenants', 'acme', 'environment', 'dev.json'), JSON.stringify({ apiUrl: 'http://dev.api' }));
  writeFileSync(join(TMP, 'tenants', 'acme', 'environment', 'prod.json'), JSON.stringify({ apiUrl: 'http://prod.api' }));
  writeFileSync(join(TMP, 'tenants', 'acme', 'pages', 'support.json'), JSON.stringify({ h1: 'Help' }));

  // tenants/beta/
  mkdirSync(join(TMP, 'tenants', 'beta'), { recursive: true });
  writeFileSync(join(TMP, 'tenants', 'beta', 'tenantConfiguration.json'), JSON.stringify({ tenantName: 'Beta' }));

  // env/
  mkdirSync(join(TMP, 'env'), { recursive: true });
  writeFileSync(join(TMP, 'env', 'dev.json'), JSON.stringify({ s3: 'dev-bucket' }));
  writeFileSync(join(TMP, 'env', 'prod.json'), JSON.stringify({ s3: 'prod-bucket' }));
});

afterAll(() => {
  rmSync(TMP, { recursive: true, force: true });
});

describe('loadDirectory', () => {
  it('loads all JSON files from a directory into a keyed object', async () => {
    const result = await loadDirectory(join(TMP, '_base'));
    expect(result).toEqual({
      tenantConfiguration: { tenantName: 'base', flag: true },
      frontendConfiguration: { nav: { logo: 'default.png' } },
    });
  });

  it('loads nested subdirectories as nested keys', async () => {
    const result = await loadDirectory(join(TMP, 'tenants', 'acme'));
    expect(result.tenantConfiguration).toEqual({ tenantName: 'Acme' });
    expect(result.frontendConfiguration).toEqual({ nav: { logo: 'acme.png' } });
    expect(result.pages).toEqual({ support: { h1: 'Help' } });
    expect(result.environment).toEqual({
      dev: { apiUrl: 'http://dev.api' },
      prod: { apiUrl: 'http://prod.api' },
    });
  });

  it('lists tenant directories', async () => {
    const { listSubdirectories } = await import('./directoryLoader');
    const dirs = await listSubdirectories(join(TMP, 'tenants'));
    expect(dirs.sort()).toEqual(['acme', 'beta']);
  });
});
```

**Step 7: Run tests to verify they fail**

Run: `npx vitest run src/loader/directoryLoader.test.ts`
Expected: FAIL

**Step 8: Implement directoryLoader**

Create `src/loader/directoryLoader.ts`:

```typescript
import { readdir, stat } from 'node:fs/promises';
import { join, basename, extname } from 'node:path';
import { loadFile } from './fileLoader';

const SUPPORTED_EXTENSIONS = new Set(['.json', '.yaml', '.yml']);

export async function loadDirectory(
  dirPath: string,
): Promise<Record<string, unknown>> {
  const entries = await readdir(dirPath);
  const result: Record<string, unknown> = {};

  for (const entry of entries) {
    const fullPath = join(dirPath, entry);
    const entryStat = await stat(fullPath);

    if (entryStat.isDirectory()) {
      result[entry] = await loadDirectory(fullPath);
    } else if (entryStat.isFile() && SUPPORTED_EXTENSIONS.has(extname(entry).toLowerCase())) {
      const key = basename(entry, extname(entry));
      result[key] = await loadFile(fullPath);
    }
  }

  return result;
}

export async function listSubdirectories(dirPath: string): Promise<string[]> {
  const entries = await readdir(dirPath);
  const dirs: string[] = [];

  for (const entry of entries) {
    const fullPath = join(dirPath, entry);
    const entryStat = await stat(fullPath);
    if (entryStat.isDirectory()) {
      dirs.push(entry);
    }
  }

  return dirs;
}
```

**Step 9: Run directoryLoader tests**

Run: `npx vitest run src/loader/directoryLoader.test.ts`
Expected: All 3 tests PASS

**Step 10: Commit**

```bash
git add src/loader/ src/types/
git commit -m "feat: add file and directory loaders with JSON + YAML support"
```

---

## Task 4: Reference Resolver ($ref)

**Files:**
- Create: `src/core/refResolver.ts`
- Create: `src/core/refResolver.test.ts`

**Step 1: Write failing tests**

Create `src/core/refResolver.test.ts`:

```typescript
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
```

**Step 2: Run tests to verify they fail**

Run: `npx vitest run src/core/refResolver.test.ts`
Expected: FAIL

**Step 3: Implement refResolver**

Create `src/core/refResolver.ts`:

```typescript
export interface RefResolverOptions {
  strict?: boolean; // default: true
}

function getByPath(obj: Record<string, unknown>, path: string): unknown {
  const parts = path.split('.');
  let current: unknown = obj;
  for (const part of parts) {
    if (current === null || current === undefined || typeof current !== 'object') {
      return undefined;
    }
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

// Matches $path.to.value potentially followed by literal text
// e.g. "$env.apiUrl" or "$env.apiUrl/listings"
const REF_PATTERN = /\$([a-zA-Z_][a-zA-Z0-9_.]*)/;

function isRefString(value: string): boolean {
  return REF_PATTERN.test(value);
}

function resolveString(
  value: string,
  root: Record<string, unknown>,
  strict: boolean,
  resolving: Set<string>,
): string {
  if (!isRefString(value)) return value;

  const match = value.match(REF_PATTERN);
  if (!match) return value;

  const refPath = match[1];

  if (resolving.has(refPath)) {
    throw new Error(`Circular reference detected: ${[...resolving, refPath].join(' -> ')}`);
  }

  const resolved = getByPath(root, refPath);

  if (resolved === undefined) {
    if (strict) {
      throw new Error(`Unresolved reference: $${refPath}`);
    }
    return value;
  }

  // If the entire string is just the ref, return the resolved value as string
  const refLiteral = `$${refPath}`;
  if (value === refLiteral) {
    // Resolve the target value first if it also contains refs
    const resolvedStr = typeof resolved === 'string' ? resolved : String(resolved);
    if (typeof resolved === 'string' && isRefString(resolved)) {
      resolving.add(refPath);
      const result = resolveString(resolved, root, strict, resolving);
      resolving.delete(refPath);
      return result;
    }
    return resolvedStr;
  }

  // Partial replacement: $env.apiUrl/listings -> http://api.dev/listings
  const resolvedStr = typeof resolved === 'string' ? resolved : String(resolved);
  let finalResolved = resolvedStr;
  if (typeof resolved === 'string' && isRefString(resolved)) {
    resolving.add(refPath);
    finalResolved = resolveString(resolved, root, strict, resolving);
    resolving.delete(refPath);
  }
  return value.replace(refLiteral, finalResolved);
}

function resolveValue(
  value: unknown,
  root: Record<string, unknown>,
  strict: boolean,
  resolving: Set<string>,
): unknown {
  if (typeof value === 'string') {
    return resolveString(value, root, strict, resolving);
  }
  if (Array.isArray(value)) {
    return value.map((item) => resolveValue(item, root, strict, resolving));
  }
  if (typeof value === 'object' && value !== null) {
    return resolveObject(value as Record<string, unknown>, root, strict, resolving);
  }
  return value;
}

function resolveObject(
  obj: Record<string, unknown>,
  root: Record<string, unknown>,
  strict: boolean,
  resolving: Set<string>,
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    result[key] = resolveValue(value, root, strict, resolving);
  }
  return result;
}

export function resolveRefs(
  config: Record<string, unknown>,
  options: RefResolverOptions = {},
): Record<string, unknown> {
  const { strict = true } = options;
  return resolveObject(config, config, strict, new Set());
}
```

**Step 4: Run tests to verify they pass**

Run: `npx vitest run src/core/refResolver.test.ts`
Expected: All 10 tests PASS

**Step 5: Commit**

```bash
git add src/core/refResolver.ts src/core/refResolver.test.ts
git commit -m "feat: add $ref resolver with circular detection and strict/lenient modes"
```

---

## Task 5: Config Builder (Main Pipeline)

**Files:**
- Create: `src/core/configBuilder.ts`
- Create: `src/core/configBuilder.test.ts`
- Create: `src/types/config.types.ts`
- Create: `src/types/adapter.types.ts`
- Create: `src/types/plugin.types.ts`

**Step 1: Create all type files**

Create `src/types/config.types.ts`:

```typescript
import type { ConfigAdapter } from './adapter.types';
import type { ConfigPlugin } from './plugin.types';
import type { DeepMergeOptions } from './merge.types';

export interface BuildConfigOptions {
  configDir: string;
  baseDir?: string;       // default: '_base'
  tenantsDir?: string;    // default: 'tenants'
  envDir?: string;        // default: 'env'
  environment: string;
  tenant?: string;        // build only this tenant
  output?: string;        // write to file path
  adapters?: ConfigAdapter[];
  plugins?: ConfigPlugin[];
  mergeOptions?: DeepMergeOptions;
  refOptions?: { strict?: boolean };
}

export type ConfigOutput = Record<string, Record<string, unknown>>;
```

Create `src/types/adapter.types.ts`:

```typescript
export interface AdapterContext {
  environment: string;
  tenantName: string;
}

export interface ConfigAdapter {
  name: string;
  priority: number;
  resolve(
    config: Record<string, unknown>,
    context: AdapterContext,
  ): Promise<Record<string, unknown>>;
}
```

Create `src/types/plugin.types.ts`:

```typescript
export interface PluginContext {
  environment: string;
  tenantName: string;
}

export interface ConfigPlugin {
  name: string;
  transform(
    config: Record<string, unknown>,
    context: PluginContext,
  ): Record<string, unknown>;
}
```

**Step 2: Write failing tests for configBuilder**

Create `src/core/configBuilder.test.ts`:

```typescript
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { buildConfig } from './configBuilder';
import { mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const TMP = join(__dirname, '__test_fixtures_builder__');

beforeAll(() => {
  // _base/
  mkdirSync(join(TMP, '_base'), { recursive: true });
  writeFileSync(
    join(TMP, '_base', 'tenantConfiguration.json'),
    JSON.stringify({ tenantName: 'base', extraFlags: ['default'] }),
  );
  writeFileSync(
    join(TMP, '_base', 'frontendConfiguration.json'),
    JSON.stringify({ nav: { logo: 'default.png', links: [] } }),
  );
  writeFileSync(
    join(TMP, '_base', 'backendConfiguration.json'),
    JSON.stringify({ featureFlags: { darkMode: false } }),
  );

  // env/
  mkdirSync(join(TMP, 'env'), { recursive: true });
  writeFileSync(join(TMP, 'env', 'dev.json'), JSON.stringify({ s3: 'dev-bucket', apiUrl: 'http://dev.api' }));
  writeFileSync(join(TMP, 'env', 'prod.json'), JSON.stringify({ s3: 'prod-bucket', apiUrl: 'http://prod.api' }));

  // tenants/acme/
  mkdirSync(join(TMP, 'tenants', 'acme', 'environment'), { recursive: true });
  writeFileSync(
    join(TMP, 'tenants', 'acme', 'tenantConfiguration.json'),
    JSON.stringify({ tenantName: 'Acme' }),
  );
  writeFileSync(
    join(TMP, 'tenants', 'acme', 'frontendConfiguration.json'),
    JSON.stringify({ nav: { logo: 'acme.png' } }),
  );
  writeFileSync(
    join(TMP, 'tenants', 'acme', 'environment', 'dev.json'),
    JSON.stringify({ debug: true }),
  );
  writeFileSync(
    join(TMP, 'tenants', 'acme', 'environment', 'prod.json'),
    JSON.stringify({ debug: false }),
  );

  // tenants/beta/
  mkdirSync(join(TMP, 'tenants', 'beta'), { recursive: true });
  writeFileSync(
    join(TMP, 'tenants', 'beta', 'tenantConfiguration.json'),
    JSON.stringify({ tenantName: 'Beta' }),
  );
});

afterAll(() => {
  rmSync(TMP, { recursive: true, force: true });
});

describe('buildConfig', () => {
  it('builds config for all tenants', async () => {
    const result = await buildConfig({
      configDir: TMP,
      environment: 'dev',
    });

    expect(Object.keys(result).sort()).toEqual(['acme', 'beta']);
  });

  it('merges base + tenant configs correctly', async () => {
    const result = await buildConfig({ configDir: TMP, environment: 'dev' });

    // Acme overrides logo, inherits everything else from base
    expect(result.acme.tenantConfiguration).toEqual({ tenantName: 'Acme', extraFlags: ['default'] });
    expect(result.acme.frontendConfiguration).toEqual({ nav: { logo: 'acme.png', links: [] } });
    expect(result.acme.backendConfiguration).toEqual({ featureFlags: { darkMode: false } });
  });

  it('applies tenant environment override', async () => {
    const result = await buildConfig({ configDir: TMP, environment: 'dev' });
    expect(result.acme.environment).toEqual({ dev: { debug: true }, prod: { debug: false } });
  });

  it('applies global environment config', async () => {
    const result = await buildConfig({ configDir: TMP, environment: 'dev' });
    // Global env is merged under the 'env' key
    expect(result.acme._env).toEqual({ s3: 'dev-bucket', apiUrl: 'http://dev.api' });
  });

  it('builds config for a single tenant', async () => {
    const result = await buildConfig({
      configDir: TMP,
      environment: 'dev',
      tenant: 'acme',
    });

    expect(Object.keys(result)).toEqual(['acme']);
  });

  it('writes output file when output path given', async () => {
    const outputPath = join(TMP, 'output.json');
    await buildConfig({
      configDir: TMP,
      environment: 'dev',
      output: outputPath,
    });
    expect(existsSync(outputPath)).toBe(true);
  });

  it('runs adapters in priority order', async () => {
    const calls: string[] = [];
    const result = await buildConfig({
      configDir: TMP,
      environment: 'dev',
      tenant: 'acme',
      adapters: [
        {
          name: 'second',
          priority: 10,
          resolve: async (config, ctx) => {
            calls.push('second');
            return { ...config, secondAdapter: true };
          },
        },
        {
          name: 'first',
          priority: 1,
          resolve: async (config, ctx) => {
            calls.push('first');
            return { ...config, firstAdapter: true };
          },
        },
      ],
    });

    expect(calls).toEqual(['first', 'second']);
    expect(result.acme.firstAdapter).toBe(true);
    expect(result.acme.secondAdapter).toBe(true);
  });

  it('runs plugins after adapters', async () => {
    const result = await buildConfig({
      configDir: TMP,
      environment: 'dev',
      tenant: 'acme',
      plugins: [
        {
          name: 'removeBackend',
          transform: (config) => {
            const { backendConfiguration, ...rest } = config;
            return rest;
          },
        },
      ],
    });

    expect(result.acme.backendConfiguration).toBeUndefined();
    expect(result.acme.tenantConfiguration).toBeDefined();
  });
});
```

**Step 3: Run tests to verify they fail**

Run: `npx vitest run src/core/configBuilder.test.ts`
Expected: FAIL

**Step 4: Implement configBuilder**

Create `src/core/configBuilder.ts`:

```typescript
import { join } from 'node:path';
import { writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { loadDirectory, listSubdirectories } from '../loader/directoryLoader';
import { deepMerge } from './deepMerge';
import { resolveRefs } from './refResolver';
import type { BuildConfigOptions, ConfigOutput } from '../types/config.types';
import type { ConfigAdapter } from '../types/adapter.types';
import { loadFile } from '../loader/fileLoader';

export async function buildConfig(options: BuildConfigOptions): Promise<ConfigOutput> {
  const {
    configDir,
    baseDir = '_base',
    tenantsDir = 'tenants',
    envDir = 'env',
    environment,
    tenant,
    output,
    adapters = [],
    plugins = [],
    mergeOptions = {},
    refOptions = {},
  } = options;

  // 1. Load base config
  const basePath = join(configDir, baseDir);
  const baseConfig = await loadDirectory(basePath);

  // 2. Load global environment config
  let envConfig: Record<string, unknown> = {};
  try {
    const envFilePath = join(configDir, envDir, `${environment}.json`);
    envConfig = await loadFile(envFilePath);
  } catch {
    // Try yaml
    try {
      const envFilePath = join(configDir, envDir, `${environment}.yaml`);
      envConfig = await loadFile(envFilePath);
    } catch {
      // No global env config for this environment - that's ok
    }
  }

  // 3. Discover tenant directories
  const tenantsPath = join(configDir, tenantsDir);
  let tenantNames = await listSubdirectories(tenantsPath);

  // Filter to single tenant if requested
  if (tenant) {
    tenantNames = tenantNames.filter((name) => name === tenant);
    if (tenantNames.length === 0) {
      throw new Error(`Tenant "${tenant}" not found in ${tenantsPath}`);
    }
  }

  // 4. Sort adapters by priority
  const sortedAdapters = [...adapters].sort((a, b) => a.priority - b.priority);

  // 5. Build each tenant
  const result: ConfigOutput = {};

  for (const tenantName of tenantNames) {
    const tenantPath = join(tenantsPath, tenantName);
    const tenantConfig = await loadDirectory(tenantPath);

    // Merge: base + tenant
    let merged = deepMerge(baseConfig, tenantConfig, mergeOptions);

    // Add global env
    merged._env = envConfig;

    // Resolve $refs
    merged = resolveRefs(merged, refOptions) as Record<string, unknown>;

    // Run adapters
    for (const adapter of sortedAdapters) {
      merged = await adapter.resolve(merged, { environment, tenantName });
    }

    // Run plugins
    for (const plugin of plugins) {
      merged = plugin.transform(merged, { environment, tenantName });
    }

    result[tenantName] = merged;
  }

  // 6. Write output if requested
  if (output) {
    await mkdir(dirname(output), { recursive: true });
    await writeFile(output, JSON.stringify(result, null, 2), 'utf-8');
  }

  return result;
}
```

**Step 5: Run tests to verify they pass**

Run: `npx vitest run src/core/configBuilder.test.ts`
Expected: All 7 tests PASS

**Step 6: Commit**

```bash
git add src/core/configBuilder.ts src/core/configBuilder.test.ts src/types/
git commit -m "feat: add config builder pipeline with merge, refs, adapters, plugins"
```

---

## Task 6: Builder Pattern API (createConfigBuilder)

**Files:**
- Create: `src/core/createConfigBuilder.ts`
- Create: `src/core/createConfigBuilder.test.ts`

**Step 1: Write failing tests**

Create `src/core/createConfigBuilder.test.ts`:

```typescript
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createConfigBuilder } from './createConfigBuilder';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const TMP = join(__dirname, '__test_fixtures_builder_pattern__');

beforeAll(() => {
  mkdirSync(join(TMP, '_base'), { recursive: true });
  writeFileSync(join(TMP, '_base', 'tenantConfiguration.json'), JSON.stringify({ tenantName: 'base' }));
  mkdirSync(join(TMP, 'tenants', 'acme'), { recursive: true });
  writeFileSync(join(TMP, 'tenants', 'acme', 'tenantConfiguration.json'), JSON.stringify({ tenantName: 'Acme' }));
  mkdirSync(join(TMP, 'env'), { recursive: true });
  writeFileSync(join(TMP, 'env', 'dev.json'), JSON.stringify({ bucket: 'dev' }));
});

afterAll(() => {
  rmSync(TMP, { recursive: true, force: true });
});

describe('createConfigBuilder', () => {
  it('builds config with fluent API', async () => {
    const config = await createConfigBuilder()
      .setConfigDir(TMP)
      .setEnvironment('dev')
      .build();

    expect(config.acme.tenantConfiguration).toEqual({ tenantName: 'Acme' });
  });

  it('chains adapters and plugins', async () => {
    const config = await createConfigBuilder()
      .setConfigDir(TMP)
      .setEnvironment('dev')
      .addAdapter({
        name: 'test',
        priority: 1,
        resolve: async (cfg) => ({ ...cfg, injected: true }),
      })
      .addPlugin({
        name: 'test',
        transform: (cfg) => {
          const { _env, ...rest } = cfg;
          return rest;
        },
      })
      .build();

    expect(config.acme.injected).toBe(true);
    expect(config.acme._env).toBeUndefined();
  });

  it('supports setTenant for single tenant build', async () => {
    const config = await createConfigBuilder()
      .setConfigDir(TMP)
      .setEnvironment('dev')
      .setTenant('acme')
      .build();

    expect(Object.keys(config)).toEqual(['acme']);
  });
});
```

**Step 2: Run tests to verify they fail**

Run: `npx vitest run src/core/createConfigBuilder.test.ts`
Expected: FAIL

**Step 3: Implement createConfigBuilder**

Create `src/core/createConfigBuilder.ts`:

```typescript
import { buildConfig } from './configBuilder';
import type { BuildConfigOptions, ConfigOutput } from '../types/config.types';
import type { ConfigAdapter } from '../types/adapter.types';
import type { ConfigPlugin } from '../types/plugin.types';
import type { DeepMergeOptions } from '../types/merge.types';

export class ConfigBuilder {
  private options: Partial<BuildConfigOptions> = {};
  private _adapters: ConfigAdapter[] = [];
  private _plugins: ConfigPlugin[] = [];

  setConfigDir(dir: string): this {
    this.options.configDir = dir;
    return this;
  }

  setBase(dir: string): this {
    this.options.baseDir = dir;
    return this;
  }

  setTenantsDir(dir: string): this {
    this.options.tenantsDir = dir;
    return this;
  }

  setEnvDir(dir: string): this {
    this.options.envDir = dir;
    return this;
  }

  setEnvironment(env: string): this {
    this.options.environment = env;
    return this;
  }

  setTenant(tenant: string): this {
    this.options.tenant = tenant;
    return this;
  }

  setOutput(path: string): this {
    this.options.output = path;
    return this;
  }

  setMergeOptions(opts: DeepMergeOptions): this {
    this.options.mergeOptions = opts;
    return this;
  }

  setRefOptions(opts: { strict?: boolean }): this {
    this.options.refOptions = opts;
    return this;
  }

  addAdapter(adapter: ConfigAdapter): this {
    this._adapters.push(adapter);
    return this;
  }

  addPlugin(plugin: ConfigPlugin): this {
    this._plugins.push(plugin);
    return this;
  }

  async build(): Promise<ConfigOutput> {
    if (!this.options.configDir) {
      throw new Error('configDir is required. Call .setConfigDir() first.');
    }
    if (!this.options.environment) {
      throw new Error('environment is required. Call .setEnvironment() first.');
    }

    return buildConfig({
      configDir: this.options.configDir,
      environment: this.options.environment,
      baseDir: this.options.baseDir,
      tenantsDir: this.options.tenantsDir,
      envDir: this.options.envDir,
      tenant: this.options.tenant,
      output: this.options.output,
      adapters: this._adapters,
      plugins: this._plugins,
      mergeOptions: this.options.mergeOptions,
      refOptions: this.options.refOptions,
    });
  }
}

export function createConfigBuilder(): ConfigBuilder {
  return new ConfigBuilder();
}
```

**Step 4: Run tests**

Run: `npx vitest run src/core/createConfigBuilder.test.ts`
Expected: All 3 tests PASS

**Step 5: Commit**

```bash
git add src/core/createConfigBuilder.ts src/core/createConfigBuilder.test.ts
git commit -m "feat: add fluent builder pattern API (createConfigBuilder)"
```

---

## Task 7: Built-in Plugins (Filter + Flatten)

**Files:**
- Create: `src/plugins/filterPlugin.ts`
- Create: `src/plugins/filterPlugin.test.ts`
- Create: `src/plugins/flattenPlugin.ts`
- Create: `src/plugins/flattenPlugin.test.ts`
- Create: `src/plugins/index.ts`

**Step 1: Write failing tests for filterPlugin**

Create `src/plugins/filterPlugin.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { filterPlugin } from './filterPlugin';

describe('filterPlugin', () => {
  const sampleConfig = {
    tenantConfiguration: { tenantName: 'Acme' },
    frontendConfiguration: { nav: { logo: 'acme.png' } },
    backendConfiguration: { featureFlags: { darkMode: true } },
    ssm: { host: 'smtp.aws.com', port: 587 },
  };

  it('includes only specified keys', () => {
    const plugin = filterPlugin({ include: ['tenantConfiguration', 'frontendConfiguration'] });
    const result = plugin.transform(sampleConfig, { environment: 'dev', tenantName: 'acme' });
    expect(Object.keys(result).sort()).toEqual(['frontendConfiguration', 'tenantConfiguration']);
    expect(result.tenantConfiguration).toEqual({ tenantName: 'Acme' });
  });

  it('excludes specified keys', () => {
    const plugin = filterPlugin({ exclude: ['ssm', 'backendConfiguration'] });
    const result = plugin.transform(sampleConfig, { environment: 'dev', tenantName: 'acme' });
    expect(Object.keys(result).sort()).toEqual(['frontendConfiguration', 'tenantConfiguration']);
  });

  it('returns empty object when all keys excluded', () => {
    const plugin = filterPlugin({ include: [] });
    const result = plugin.transform(sampleConfig, { environment: 'dev', tenantName: 'acme' });
    expect(result).toEqual({});
  });
});
```

**Step 2: Run tests to verify they fail**

Run: `npx vitest run src/plugins/filterPlugin.test.ts`
Expected: FAIL

**Step 3: Implement filterPlugin**

Create `src/plugins/filterPlugin.ts`:

```typescript
import type { ConfigPlugin, PluginContext } from '../types/plugin.types';

export interface FilterPluginOptions {
  include?: string[];
  exclude?: string[];
}

export function filterPlugin(options: FilterPluginOptions): ConfigPlugin {
  return {
    name: 'filter',
    transform(config: Record<string, unknown>, _context: PluginContext): Record<string, unknown> {
      const { include, exclude } = options;

      if (include) {
        const result: Record<string, unknown> = {};
        for (const key of include) {
          if (key in config) {
            result[key] = config[key];
          }
        }
        return result;
      }

      if (exclude) {
        const result: Record<string, unknown> = { ...config };
        for (const key of exclude) {
          delete result[key];
        }
        return result;
      }

      return config;
    },
  };
}
```

**Step 4: Run filterPlugin tests**

Run: `npx vitest run src/plugins/filterPlugin.test.ts`
Expected: All 3 tests PASS

**Step 5: Write failing tests for flattenPlugin**

Create `src/plugins/flattenPlugin.test.ts`:

```typescript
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
```

**Step 6: Implement flattenPlugin**

Create `src/plugins/flattenPlugin.ts`:

```typescript
import type { ConfigPlugin, PluginContext } from '../types/plugin.types';

export interface FlattenPluginOptions {
  separator?: string;
  prefix?: string;
}

export function flattenPlugin(options: FlattenPluginOptions = {}): ConfigPlugin {
  const { separator = '.', prefix } = options;

  function flatten(
    obj: Record<string, unknown>,
    parentKey: string = '',
    result: Record<string, unknown> = {},
  ): Record<string, unknown> {
    for (const [key, value] of Object.entries(obj)) {
      const newKey = parentKey ? `${parentKey}${separator}${key}` : key;

      if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
        flatten(value as Record<string, unknown>, newKey, result);
      } else {
        result[newKey] = value;
      }
    }
    return result;
  }

  return {
    name: 'flatten',
    transform(config: Record<string, unknown>, _context: PluginContext): Record<string, unknown> {
      const flattened = flatten(config, prefix ?? '');
      return flattened;
    },
  };
}
```

**Step 7: Run flattenPlugin tests**

Run: `npx vitest run src/plugins/flattenPlugin.test.ts`
Expected: All 4 tests PASS

**Step 8: Create plugins barrel export**

Create `src/plugins/index.ts`:

```typescript
export { filterPlugin } from './filterPlugin';
export type { FilterPluginOptions } from './filterPlugin';
export { flattenPlugin } from './flattenPlugin';
export type { FlattenPluginOptions } from './flattenPlugin';
```

**Step 9: Commit**

```bash
git add src/plugins/
git commit -m "feat: add filter and flatten plugins"
```

---

## Task 8: Built-in Adapters (Env + SSM + Custom)

**Files:**
- Create: `src/adapters/envAdapter.ts`
- Create: `src/adapters/envAdapter.test.ts`
- Create: `src/adapters/customAdapter.ts`
- Create: `src/adapters/customAdapter.test.ts`
- Create: `src/adapters/ssmAdapter.ts`
- Create: `src/adapters/ssmAdapter.test.ts`
- Create: `src/adapters/index.ts`

**Step 1: Write failing tests for envAdapter**

Create `src/adapters/envAdapter.test.ts`:

```typescript
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { envAdapter } from './envAdapter';

describe('envAdapter', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('reads env vars with prefix and merges into config', async () => {
    process.env.APP_DB_HOST = 'localhost';
    process.env.APP_DB_PORT = '5432';
    process.env.UNRELATED = 'ignore';

    const adapter = envAdapter({ prefix: 'APP_' });
    const result = await adapter.resolve(
      { existing: true },
      { environment: 'dev', tenantName: 'test' },
    );

    expect(result.existing).toBe(true);
    expect(result.DB_HOST).toBe('localhost');
    expect(result.DB_PORT).toBe('5432');
    expect(result.UNRELATED).toBeUndefined();
  });

  it('has correct name and priority', () => {
    const adapter = envAdapter({ prefix: 'APP_' });
    expect(adapter.name).toBe('env');
    expect(adapter.priority).toBe(5);
  });

  it('uses custom priority', () => {
    const adapter = envAdapter({ prefix: 'APP_', priority: 20 });
    expect(adapter.priority).toBe(20);
  });
});
```

**Step 2: Implement envAdapter**

Create `src/adapters/envAdapter.ts`:

```typescript
import type { ConfigAdapter, AdapterContext } from '../types/adapter.types';

export interface EnvAdapterOptions {
  prefix: string;
  priority?: number;
}

export function envAdapter(options: EnvAdapterOptions): ConfigAdapter {
  const { prefix, priority = 5 } = options;

  return {
    name: 'env',
    priority,
    async resolve(
      config: Record<string, unknown>,
      _context: AdapterContext,
    ): Promise<Record<string, unknown>> {
      const envOverrides: Record<string, unknown> = {};

      for (const [key, value] of Object.entries(process.env)) {
        if (key.startsWith(prefix) && value !== undefined) {
          const strippedKey = key.slice(prefix.length);
          envOverrides[strippedKey] = value;
        }
      }

      return { ...config, ...envOverrides };
    },
  };
}
```

**Step 3: Write failing tests for customAdapter**

Create `src/adapters/customAdapter.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { customAdapter } from './customAdapter';

describe('customAdapter', () => {
  it('calls the user-provided resolve function', async () => {
    const adapter = customAdapter({
      name: 'vault',
      priority: 10,
      resolve: async (config, ctx) => {
        return { ...config, secret: `${ctx.tenantName}-key` };
      },
    });

    const result = await adapter.resolve(
      { existing: true },
      { environment: 'dev', tenantName: 'acme' },
    );

    expect(result.existing).toBe(true);
    expect(result.secret).toBe('acme-key');
  });

  it('passes through name and priority', () => {
    const adapter = customAdapter({
      name: 'myAdapter',
      priority: 99,
      resolve: async (config) => config,
    });

    expect(adapter.name).toBe('myAdapter');
    expect(adapter.priority).toBe(99);
  });
});
```

**Step 4: Implement customAdapter**

Create `src/adapters/customAdapter.ts`:

```typescript
import type { ConfigAdapter, AdapterContext } from '../types/adapter.types';

export interface CustomAdapterOptions {
  name: string;
  priority: number;
  resolve: (
    config: Record<string, unknown>,
    context: AdapterContext,
  ) => Promise<Record<string, unknown>>;
}

export function customAdapter(options: CustomAdapterOptions): ConfigAdapter {
  return {
    name: options.name,
    priority: options.priority,
    resolve: options.resolve,
  };
}
```

**Step 5: Write tests for ssmAdapter (mocked)**

Create `src/adapters/ssmAdapter.test.ts`:

```typescript
import { describe, it, expect, vi } from 'vitest';
import { ssmAdapter } from './ssmAdapter';

// We don't test actual AWS calls - just the adapter structure and merge behavior
describe('ssmAdapter', () => {
  it('has correct name and default priority', () => {
    const adapter = ssmAdapter({ prefix: '/app/config' });
    expect(adapter.name).toBe('ssm');
    expect(adapter.priority).toBe(50);
  });

  it('accepts custom priority', () => {
    const adapter = ssmAdapter({ prefix: '/app', priority: 100 });
    expect(adapter.priority).toBe(100);
  });

  it('resolve returns config unchanged when AWS SDK is not available', async () => {
    const adapter = ssmAdapter({ prefix: '/app/config' });
    // In test env without AWS SDK configured, it should gracefully return config
    const config = { existing: true };
    const result = await adapter.resolve(config, { environment: 'dev', tenantName: 'test' });
    expect(result.existing).toBe(true);
  });
});
```

**Step 6: Implement ssmAdapter**

Create `src/adapters/ssmAdapter.ts`:

```typescript
import type { ConfigAdapter, AdapterContext } from '../types/adapter.types';

export interface SsmAdapterOptions {
  prefix: string;
  region?: string;
  priority?: number;
}

export function ssmAdapter(options: SsmAdapterOptions): ConfigAdapter {
  const { prefix, region = 'us-east-1', priority = 50 } = options;

  return {
    name: 'ssm',
    priority,
    async resolve(
      config: Record<string, unknown>,
      context: AdapterContext,
    ): Promise<Record<string, unknown>> {
      try {
        const { SSMClient, GetParametersByPathCommand } = await import('@aws-sdk/client-ssm');
        const client = new SSMClient({ region });

        const ssmPath = `${prefix}/${context.environment}/${context.tenantName}`;
        const command = new GetParametersByPathCommand({
          Path: ssmPath,
          Recursive: true,
          WithDecryption: true,
        });

        const response = await client.send(command);
        const ssmOverrides: Record<string, unknown> = {};

        if (response.Parameters) {
          for (const param of response.Parameters) {
            if (param.Name && param.Value) {
              // Strip prefix to get relative key: /app/dev/acme/db/host -> db.host
              const relativeKey = param.Name.replace(`${ssmPath}/`, '').replace(/\//g, '.');
              ssmOverrides[relativeKey] = param.Value;
            }
          }
        }

        return { ...config, ...ssmOverrides };
      } catch {
        // AWS SDK not available or SSM call failed - return config unchanged
        return config;
      }
    },
  };
}
```

**Step 7: Create adapters barrel export**

Create `src/adapters/index.ts`:

```typescript
export { envAdapter } from './envAdapter';
export type { EnvAdapterOptions } from './envAdapter';
export { customAdapter } from './customAdapter';
export type { CustomAdapterOptions } from './customAdapter';
export { ssmAdapter } from './ssmAdapter';
export type { SsmAdapterOptions } from './ssmAdapter';
```

**Step 8: Run all adapter tests**

Run: `npx vitest run src/adapters/`
Expected: All tests PASS

**Step 9: Commit**

```bash
git add src/adapters/
git commit -m "feat: add env, custom, and SSM adapters"
```

---

## Task 9: Public API (index.ts barrel exports)

**Files:**
- Modify: `src/index.ts`

**Step 1: Update src/index.ts**

```typescript
// Core
export { deepMerge } from './core/deepMerge';
export { resolveRefs } from './core/refResolver';
export { buildConfig } from './core/configBuilder';
export { createConfigBuilder } from './core/createConfigBuilder';

// Types
export type { DeepMergeOptions, ArrayMergeStrategy } from './types/merge.types';
export type { BuildConfigOptions, ConfigOutput } from './types/config.types';
export type { ConfigAdapter, AdapterContext } from './types/adapter.types';
export type { ConfigPlugin, PluginContext } from './types/plugin.types';
export type { RefResolverOptions } from './core/refResolver';

// Adapters (also available via @homestory/config-merge-sdk/adapters)
export { envAdapter } from './adapters/envAdapter';
export { customAdapter } from './adapters/customAdapter';
export { ssmAdapter } from './adapters/ssmAdapter';

// Plugins (also available via @homestory/config-merge-sdk/plugins)
export { filterPlugin } from './plugins/filterPlugin';
export { flattenPlugin } from './plugins/flattenPlugin';
```

**Step 2: Verify build compiles**

Run: `npx tsc --noEmit`
Expected: No errors

**Step 3: Commit**

```bash
git add src/index.ts
git commit -m "feat: add public API barrel exports"
```

---

## Task 10: CLI - Build + Validate + List Commands

**Files:**
- Create: `src/cli/index.ts`
- Create: `src/cli/commands/build.ts`
- Create: `src/cli/commands/validate.ts`
- Create: `src/cli/commands/list.ts`

**Step 1: Install CLI dependency**

```bash
cd /home/oblong/Client/config-merge-sdk
npm install cac
```

**Step 2: Create CLI entry**

Create `src/cli/index.ts`:

```typescript
#!/usr/bin/env node
import { cac } from 'cac';
import { registerBuildCommand } from './commands/build';
import { registerListCommand } from './commands/list';
import { registerInitCommand } from './commands/init';

const cli = cac('config-merge-sdk');

registerBuildCommand(cli);
registerListCommand(cli);
registerInitCommand(cli);

cli.help();
cli.version('0.0.1');

cli.parse();
```

**Step 3: Create build command**

Create `src/cli/commands/build.ts`:

```typescript
import type { CAC } from 'cac';
import { buildConfig } from '../../core/configBuilder';

export function registerBuildCommand(cli: CAC): void {
  cli
    .command('build', 'Build merged config for an environment')
    .option('--env <environment>', 'Target environment (required)')
    .option('--config <dir>', 'Config directory', { default: './configs' })
    .option('--output <path>', 'Output file path', { default: './full-app.config.json' })
    .option('--tenant <name>', 'Build only this tenant')
    .action(async (options) => {
      if (!options.env) {
        console.error('Error: --env is required');
        process.exit(1);
      }

      try {
        const result = await buildConfig({
          configDir: options.config,
          environment: options.env,
          output: options.output,
          tenant: options.tenant,
        });

        const tenantCount = Object.keys(result).length;
        console.log(`Built config for ${tenantCount} tenant(s) -> ${options.output}`);
      } catch (e) {
        console.error(`Build failed: ${(e as Error).message}`);
        process.exit(1);
      }
    });
}
```

**Step 4: Create list command**

Create `src/cli/commands/list.ts`:

```typescript
import type { CAC } from 'cac';
import { join } from 'node:path';
import { listSubdirectories } from '../../loader/directoryLoader';

export function registerListCommand(cli: CAC): void {
  cli
    .command('list tenants', 'List all tenant directories')
    .option('--config <dir>', 'Config directory', { default: './configs' })
    .option('--tenants-dir <dir>', 'Tenants subdirectory name', { default: 'tenants' })
    .action(async (options) => {
      try {
        const tenantsPath = join(options.config, options.tenantsDir);
        const tenants = await listSubdirectories(tenantsPath);

        if (tenants.length === 0) {
          console.log('No tenants found.');
          return;
        }

        console.log(`Found ${tenants.length} tenant(s):`);
        for (const tenant of tenants.sort()) {
          console.log(`  - ${tenant}`);
        }
      } catch (e) {
        console.error(`Failed to list tenants: ${(e as Error).message}`);
        process.exit(1);
      }
    });
}
```

**Step 5: Commit**

```bash
git add src/cli/
git commit -m "feat: add CLI with build and list commands"
```

---

## Task 11: CLI - Init Tenant Scaffolding

**Files:**
- Create: `src/cli/commands/init.ts`
- Create: `src/cli/templates/tenant/tenantConfiguration.json`
- Create: `src/cli/templates/tenant/frontendConfiguration.json`
- Create: `src/cli/templates/tenant/backendConfiguration.json`
- Create: `src/cli/templates/tenant/environment/dev.json`
- Create: `src/cli/templates/tenant/environment/beta.json`
- Create: `src/cli/templates/tenant/environment/prod.json`

**Step 1: Create blueprint templates**

Create `src/cli/templates/tenant/tenantConfiguration.json`:

```json
{
  "tenantName": "{{tenantName}}",
  "availableRoutes": ["/support"]
}
```

Create `src/cli/templates/tenant/frontendConfiguration.json`:

```json
{
  "navigation": {
    "logoUrl": "",
    "loginCTA": true,
    "links": []
  },
  "footer": {
    "links": [],
    "websiteUrl": "{{tenantName}}.example.com"
  }
}
```

Create `src/cli/templates/tenant/backendConfiguration.json`:

```json
{
  "featureFlags": {}
}
```

Create `src/cli/templates/tenant/environment/dev.json`:

```json
{}
```

Create `src/cli/templates/tenant/environment/beta.json`:

```json
{}
```

Create `src/cli/templates/tenant/environment/prod.json`:

```json
{}
```

**Step 2: Implement init command**

Create `src/cli/commands/init.ts`:

```typescript
import type { CAC } from 'cac';
import { join, dirname } from 'node:path';
import { readdir, readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const __dirname_cli = dirname(fileURLToPath(import.meta.url));
const TEMPLATES_DIR = join(__dirname_cli, '..', 'templates');

async function copyTemplate(
  templateDir: string,
  targetDir: string,
  replacements: Record<string, string>,
): Promise<string[]> {
  const createdFiles: string[] = [];
  await mkdir(targetDir, { recursive: true });

  const entries = await readdir(templateDir);
  for (const entry of entries) {
    const srcPath = join(templateDir, entry);
    const destPath = join(targetDir, entry);
    const entryStat = await stat(srcPath);

    if (entryStat.isDirectory()) {
      const nested = await copyTemplate(srcPath, destPath, replacements);
      createdFiles.push(...nested);
    } else {
      let content = await readFile(srcPath, 'utf-8');
      for (const [placeholder, value] of Object.entries(replacements)) {
        content = content.replaceAll(`{{${placeholder}}}`, value);
      }
      await writeFile(destPath, content, 'utf-8');
      createdFiles.push(destPath);
    }
  }

  return createdFiles;
}

export function registerInitCommand(cli: CAC): void {
  cli
    .command('init tenant <name>', 'Scaffold a new tenant from blueprint')
    .option('--dir <dir>', 'Target directory', { default: './configs/tenants' })
    .action(async (name: string, options: { dir: string }) => {
      const targetDir = join(options.dir, name);

      try {
        await stat(targetDir);
        console.error(`Error: Directory already exists: ${targetDir}`);
        process.exit(1);
      } catch {
        // Directory doesn't exist - good
      }

      try {
        const templateDir = join(TEMPLATES_DIR, 'tenant');
        const createdFiles = await copyTemplate(templateDir, targetDir, {
          tenantName: name,
        });

        console.log(`Scaffolded tenant "${name}" at ${targetDir}`);
        console.log(`Created ${createdFiles.length} file(s):`);
        for (const file of createdFiles) {
          console.log(`  + ${file}`);
        }
      } catch (e) {
        console.error(`Scaffold failed: ${(e as Error).message}`);
        process.exit(1);
      }
    });
}
```

**Step 3: Commit**

```bash
git add src/cli/
git commit -m "feat: add CLI init tenant scaffolding with blueprint templates"
```

---

## Task 12: Full Integration Test

**Files:**
- Create: `src/integration.test.ts`

**Step 1: Write integration test**

Create `src/integration.test.ts`:

```typescript
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { buildConfig, createConfigBuilder, filterPlugin, envAdapter } from './index';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const TMP = join(__dirname, '__test_fixtures_integration__');

beforeAll(() => {
  // Full realistic config structure
  // _base/
  mkdirSync(join(TMP, '_base'), { recursive: true });
  writeFileSync(
    join(TMP, '_base', 'tenantConfiguration.json'),
    JSON.stringify({
      tenantName: 'base',
      extraFlags: ['default'],
      availableRoutes: ['/support'],
    }),
  );
  writeFileSync(
    join(TMP, '_base', 'frontendConfiguration.json'),
    JSON.stringify({
      navigation: { logoUrl: 'default.png', loginCTA: false, links: [] },
      footer: { links: [], websiteUrl: 'example.com' },
      pageMetadata: { support: { h1: 'Support', phoneNumber: '000-000-0000' } },
    }),
  );
  writeFileSync(
    join(TMP, '_base', 'backendConfiguration.json'),
    JSON.stringify({
      featureFlags: { darkMode: false, betaFeature: false },
    }),
  );
  writeFileSync(
    join(TMP, '_base', 'ssm.json'),
    JSON.stringify({
      host: 'smtp.default.com',
      port: 587,
    }),
  );

  // env/
  mkdirSync(join(TMP, 'env'), { recursive: true });
  writeFileSync(join(TMP, 'env', 'dev.json'), JSON.stringify({ s3Bucket: 'dev-bucket', apiUrl: 'http://dev.api' }));
  writeFileSync(join(TMP, 'env', 'prod.json'), JSON.stringify({ s3Bucket: 'prod-bucket', apiUrl: 'http://prod.api' }));

  // tenants/acme/
  mkdirSync(join(TMP, 'tenants', 'acme', 'environment'), { recursive: true });
  mkdirSync(join(TMP, 'tenants', 'acme', 'pages'), { recursive: true });
  writeFileSync(
    join(TMP, 'tenants', 'acme', 'tenantConfiguration.json'),
    JSON.stringify({ tenantName: 'Acme Corp', availableRoutes: ['/support', '/about'] }),
  );
  writeFileSync(
    join(TMP, 'tenants', 'acme', 'frontendConfiguration.json'),
    JSON.stringify({
      navigation: { logoUrl: 'acme-logo.png', loginCTA: true },
      footer: { websiteUrl: 'acme.example.com' },
      pageMetadata: { support: { phoneNumber: '555-ACME' } },
    }),
  );
  writeFileSync(
    join(TMP, 'tenants', 'acme', 'backendConfiguration.json'),
    JSON.stringify({ featureFlags: { betaFeature: true } }),
  );
  writeFileSync(
    join(TMP, 'tenants', 'acme', 'environment', 'dev.json'),
    JSON.stringify({ debug: true }),
  );
  writeFileSync(
    join(TMP, 'tenants', 'acme', 'pages', 'support.json'),
    JSON.stringify({ h1: 'Acme Support', formEnabled: true }),
  );

  // tenants/beta/
  mkdirSync(join(TMP, 'tenants', 'beta'), { recursive: true });
  writeFileSync(
    join(TMP, 'tenants', 'beta', 'tenantConfiguration.json'),
    JSON.stringify({ tenantName: 'Beta Inc' }),
  );
});

afterAll(() => {
  rmSync(TMP, { recursive: true, force: true });
});

describe('Integration: full pipeline', () => {
  it('builds complete multi-tenant config with correct merge order', async () => {
    const config = await buildConfig({
      configDir: TMP,
      environment: 'dev',
    });

    // Both tenants present
    expect(Object.keys(config).sort()).toEqual(['acme', 'beta']);

    // Acme: tenant overrides merged with base
    const acme = config.acme;
    expect(acme.tenantConfiguration).toEqual({
      tenantName: 'Acme Corp',
      extraFlags: ['default'],
      availableRoutes: ['/support', '/about'], // replaced, not merged
    });

    // Deep merge: navigation.loginCTA overridden, links inherited
    expect(acme.frontendConfiguration).toEqual({
      navigation: { logoUrl: 'acme-logo.png', loginCTA: true, links: [] },
      footer: { links: [], websiteUrl: 'acme.example.com' },
      pageMetadata: { support: { h1: 'Support', phoneNumber: '555-ACME' } },
    });

    // Feature flags: betaFeature overridden, darkMode inherited
    expect(acme.backendConfiguration).toEqual({
      featureFlags: { darkMode: false, betaFeature: true },
    });

    // Pages loaded as nested key
    expect(acme.pages).toEqual({ support: { h1: 'Acme Support', formEnabled: true } });

    // SSM inherited from base
    expect(acme.ssm).toEqual({ host: 'smtp.default.com', port: 587 });

    // Global env
    expect(acme._env).toEqual({ s3Bucket: 'dev-bucket', apiUrl: 'http://dev.api' });

    // Beta: minimal override, mostly base
    const beta = config.beta;
    expect(beta.tenantConfiguration).toEqual({
      tenantName: 'Beta Inc',
      extraFlags: ['default'],
      availableRoutes: ['/support'],
    });
  });

  it('works with builder pattern + plugins', async () => {
    const config = await createConfigBuilder()
      .setConfigDir(TMP)
      .setEnvironment('dev')
      .setTenant('acme')
      .addPlugin(filterPlugin({ include: ['tenantConfiguration', 'frontendConfiguration'] }))
      .build();

    const acme = config.acme;
    expect(acme.tenantConfiguration).toBeDefined();
    expect(acme.frontendConfiguration).toBeDefined();
    expect(acme.backendConfiguration).toBeUndefined();
    expect(acme.ssm).toBeUndefined();
  });

  it('writes output file', async () => {
    const outputPath = join(TMP, 'output', 'config.json');
    await buildConfig({
      configDir: TMP,
      environment: 'prod',
      output: outputPath,
    });

    const { readFileSync } = await import('node:fs');
    const written = JSON.parse(readFileSync(outputPath, 'utf-8'));
    expect(written.acme._env.s3Bucket).toBe('prod-bucket');
  });
});
```

**Step 2: Run the full test suite**

Run: `npx vitest run`
Expected: All tests across all files PASS

**Step 3: Commit**

```bash
git add src/integration.test.ts
git commit -m "test: add full integration test covering multi-tenant pipeline"
```

---

## Task 13: Build & Verify Package

**Step 1: Run full test suite**

```bash
cd /home/oblong/Client/config-merge-sdk
npx vitest run
```
Expected: All tests PASS

**Step 2: Build the package**

```bash
npm run build
```
Expected: `dist/` directory created with `.mjs`, `.cjs`, and `.d.ts` files

**Step 3: Verify dist contents**

```bash
ls dist/
```
Expected: `index.mjs`, `index.cjs`, `index.d.ts`, `adapters.mjs`, `adapters.cjs`, `plugins.mjs`, `plugins.cjs`, `cli.mjs`

**Step 4: Commit**

```bash
git add -A
git commit -m "chore: verify build output"
```

---

## Summary of Implementation Order

| Task | Component | Tests | Commit Message |
|------|-----------|-------|----------------|
| 1 | Project scaffold | - | `chore: scaffold project with TS, Vite, Vitest` |
| 2 | Deep merge engine | 13 | `feat: add deep merge engine with array strategies and null removal` |
| 3 | File + directory loaders | 9 | `feat: add file and directory loaders with JSON + YAML support` |
| 4 | $ref resolver | 10 | `feat: add $ref resolver with circular detection and strict/lenient modes` |
| 5 | Config builder pipeline | 7 | `feat: add config builder pipeline with merge, refs, adapters, plugins` |
| 6 | Builder pattern API | 3 | `feat: add fluent builder pattern API (createConfigBuilder)` |
| 7 | Filter + flatten plugins | 7 | `feat: add filter and flatten plugins` |
| 8 | Env + SSM + custom adapters | 8 | `feat: add env, custom, and SSM adapters` |
| 9 | Public API exports | - | `feat: add public API barrel exports` |
| 10 | CLI build + list | - | `feat: add CLI with build and list commands` |
| 11 | CLI init scaffold | - | `feat: add CLI init tenant scaffolding with blueprint templates` |
| 12 | Integration test | 3 | `test: add full integration test covering multi-tenant pipeline` |
| 13 | Build & verify | - | `chore: verify build output` |

**Total: ~60 tests, 13 tasks, ~30 files**
