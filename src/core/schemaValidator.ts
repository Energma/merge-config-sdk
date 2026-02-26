import { existsSync } from 'node:fs';
import { readdirSync, statSync } from 'node:fs';
import { join, basename, extname } from 'node:path';
import { loadFile } from '../loader/fileLoader';

export interface SchemaField {
  type: 'string' | 'number' | 'boolean' | 'array' | 'object';
  required: boolean;
}

export interface SchemaNode {
  [key: string]: SchemaField | SchemaNode;
}

export interface SchemaError {
  path: string;
  message: string;
  expected?: string;
  actual?: string;
}

export interface SchemaValidationResult {
  valid: boolean;
  errors: SchemaError[];
}

const VALID_TYPES = ['string', 'number', 'boolean', 'array', 'object'];

function isSchemaField(value: unknown): value is SchemaField {
  return typeof value === 'object' && value !== null && 'type' in value && 'required' in value;
}

export function parseSchemaValue(value: string): SchemaField {
  const trimmed = value.trim();
  const required = trimmed.endsWith('!');
  const typeName = required ? trimmed.slice(0, -1) : trimmed;

  if (!VALID_TYPES.includes(typeName)) {
    throw new Error(`Unknown schema type: "${typeName}". Valid types: ${VALID_TYPES.join(', ')}`);
  }

  return {
    type: typeName as SchemaField['type'],
    required,
  };
}

export function parseSchema(raw: Record<string, unknown>): SchemaNode {
  const result: SchemaNode = {};

  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === 'string') {
      result[key] = parseSchemaValue(value);
    } else if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      result[key] = parseSchema(value as Record<string, unknown>);
    }
  }

  return result;
}

function getActualType(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

export function validateAgainstSchema(
  config: Record<string, unknown>,
  schema: SchemaNode,
  pathPrefix: string = '',
): SchemaValidationResult {
  const errors: SchemaError[] = [];

  for (const [key, schemaEntry] of Object.entries(schema)) {
    const fullPath = pathPrefix ? `${pathPrefix}.${key}` : key;
    const configValue = config[key];

    if (isSchemaField(schemaEntry)) {
      // Check required
      if (schemaEntry.required && (configValue === undefined || configValue === null || configValue === '')) {
        errors.push({
          path: fullPath,
          message: 'required field missing',
          expected: schemaEntry.type,
        });
        continue;
      }

      // If value exists, check type
      if (configValue !== undefined && configValue !== null) {
        const actualType = getActualType(configValue);
        if (actualType !== schemaEntry.type) {
          errors.push({
            path: fullPath,
            message: `expected ${schemaEntry.type}, got ${actualType}`,
            expected: schemaEntry.type,
            actual: actualType,
          });
        }
      }
    } else {
      // Nested schema node — recurse if config has this key as an object
      if (configValue !== undefined && typeof configValue === 'object' && configValue !== null && !Array.isArray(configValue)) {
        const nested = validateAgainstSchema(
          configValue as Record<string, unknown>,
          schemaEntry as SchemaNode,
          fullPath,
        );
        errors.push(...nested.errors);
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

const SCHEMA_FILE_NAMES = ['_schema.yaml', '_schema.yml', '_schema.json'];
const SUPPORTED_SCHEMA_EXTENSIONS = new Set(['.json', '.yaml', '.yml']);

/**
 * Load per-section schema files from a directory.
 * Each file's basename becomes a top-level section key in the combined schema.
 * e.g., schemas/tenantConfiguration.yaml → { tenantConfiguration: { ...parsed schema... } }
 */
export async function loadSchemaDirectory(schemasDir: string): Promise<SchemaNode | null> {
  if (!existsSync(schemasDir)) return null;

  const entries = readdirSync(schemasDir);
  const schemaFiles = entries.filter((entry) => {
    const fullPath = join(schemasDir, entry);
    return statSync(fullPath).isFile() && SUPPORTED_SCHEMA_EXTENSIONS.has(extname(entry).toLowerCase());
  });

  if (schemaFiles.length === 0) return null;

  const combined: SchemaNode = {};

  for (const file of schemaFiles) {
    const sectionKey = basename(file, extname(file));
    const raw = await loadFile(join(schemasDir, file));
    combined[sectionKey] = parseSchema(raw as Record<string, unknown>);
  }

  return combined;
}

/**
 * Load schema with auto-detection:
 * 1. If schemasDir exists → load per-section files from it (structured mode)
 * 2. Else → look for single _schema.yaml/yml/json in baseDir (flat mode)
 */
export async function loadSchema(baseDir: string, schemasDir: string = 'schemas'): Promise<SchemaNode | null> {
  // Try structured mode first
  const structuredPath = join(baseDir, schemasDir);
  const structuredSchema = await loadSchemaDirectory(structuredPath);
  if (structuredSchema) return structuredSchema;

  // Fallback to flat mode: single _schema file
  for (const name of SCHEMA_FILE_NAMES) {
    const filePath = join(baseDir, name);
    if (existsSync(filePath)) {
      const raw = await loadFile(filePath);
      return parseSchema(raw);
    }
  }
  return null;
}
