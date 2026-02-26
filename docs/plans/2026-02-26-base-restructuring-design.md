# Design: Flexible _base/ Structure (schemas + defaults)

## Problem
The `_base/` directory mixes schema definitions and default values in a flat structure. Users need clearer separation and per-section schema files.

## Solution
Support two layouts with auto-detection:

### Layout 1: Flat (backward-compatible)
```
_base/
  _schema.yaml
  tenantConfiguration.yaml
  pages.json
```

### Layout 2: Structured
```
_base/
  schemas/
    tenantConfiguration.yaml
    pages.yaml
  defaults/
    tenantConfiguration.yaml
    pages.json
```

## Auto-Detection
- If `_base/defaults/` directory exists → structured mode
- Else → flat mode (current behavior)

## Schema Loading
- **Flat:** Single `_schema.yaml` → one SchemaNode
- **Structured:** Per-section files in `schemas/` → assembled into one SchemaNode (filename = section key)

## Config Options (optional)
```javascript
schemasDir: 'schemas',   // default
defaultsDir: 'defaults', // default
```

## SDK Changes
1. `configBuilder.ts` — detect and load from `defaults/` subdir
2. `schemaValidator.ts` — add `loadSchemaDirectory()` for per-section files
3. `synth.ts` — auto-detect schema loading strategy
4. `config.types.ts` — add `schemasDir`, `defaultsDir` options
5. `init` command — scaffold structured layout
6. Tests for both layouts

## TEST-CONFIG-MERGE Migration
- Move defaults to `_base/defaults/`
- Split `_schema.yaml` into per-section files in `_base/schemas/`
