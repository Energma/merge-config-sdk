import { readdir } from 'node:fs/promises';
import { join, dirname, resolve, extname } from 'node:path';
import { existsSync } from 'node:fs';
import { loadFile } from '../loader/fileLoader';

export interface FileRefResolverOptions {
  basePath?: string;
  maxDepth?: number;
}

/**
 * Resolves file references in config objects
 * Supports:
 * - Single files: { "$ref": "./path/to/file.json" }
 * - Wildcards: { "$ref": "./path/*.json" }
 * - Relative paths from basePath
 */
export async function resolveFileRefs(
  config: unknown,
  options: FileRefResolverOptions = {},
): Promise<unknown> {
  const { basePath = process.cwd(), maxDepth = 10 } = options;
  const resolvedPaths = new Set<string>();

  async function resolveValue(value: unknown, depth: number, currentPath: string): Promise<unknown> {
    if (depth > maxDepth) {
      throw new Error(`Maximum recursion depth (${maxDepth}) exceeded while resolving $ref at path: ${currentPath}`);
    }

    // Handle objects with $ref
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      const obj = value as Record<string, unknown>;
      
      // Check if this is a $ref object
      if ('$ref' in obj && typeof obj.$ref === 'string') {
        return await resolveRef(obj.$ref, currentPath, depth);
      }

      // Recursively resolve all object values (don't increment depth for same-level traversal)
      const resolved: Record<string, unknown> = {};
      for (const [key, val] of Object.entries(obj)) {
        resolved[key] = await resolveValue(val, depth, currentPath);
      }
      return resolved;
    }

    // Handle arrays
    if (Array.isArray(value)) {
      return Promise.all(value.map(item => resolveValue(item, depth, currentPath)));
    }

    return value;
  }

  async function resolveRef(refPath: string, currentPath: string, depth: number): Promise<unknown> {
    // Resolve relative to basePath (target directory)
    const absoluteRef = resolve(basePath, refPath);

    // Check if it's a wildcard pattern
    if (refPath.includes('*')) {
      return await resolveWildcard(absoluteRef, depth);
    }

    // Prevent circular references
    if (resolvedPaths.has(absoluteRef)) {
      throw new Error(`Circular reference detected: ${absoluteRef}`);
    }

    // Single file reference
    if (!existsSync(absoluteRef)) {
      throw new Error(`Referenced file not found: ${refPath} (resolved to ${absoluteRef})`);
    }

    resolvedPaths.add(absoluteRef);
    const loaded = await loadFile(absoluteRef);
    // Recursively resolve refs in the loaded file
    const resolved = await resolveValue(loaded, depth + 1, absoluteRef);
    resolvedPaths.delete(absoluteRef);
    
    return resolved;
  }

  async function resolveWildcard(pattern: string, depth: number): Promise<unknown[]> {
    const dir = dirname(pattern);
    const filename = pattern.split('/').pop() || '';
    
    if (!existsSync(dir)) {
      return [];
    }

    // Convert glob pattern to regex
    const regexPattern = filename
      .replace(/\./g, '\\.')
      .replace(/\*/g, '.*');
    const regex = new RegExp(`^${regexPattern}$`);

    const files = await readdir(dir);
    const matchingFiles = files.filter(f => regex.test(f));

    const results = await Promise.all(
      matchingFiles.map(async (file) => {
        const filePath = join(dir, file);
        
        // Skip if already being resolved (circular ref protection)
        if (resolvedPaths.has(filePath)) {
          return null;
        }
        
        resolvedPaths.add(filePath);
        const loaded = await loadFile(filePath);
        const resolved = await resolveValue(loaded, depth + 1, filePath);
        resolvedPaths.delete(filePath);
        
        return resolved;
      })
    );

    return results.filter(r => r !== null);
  }

  return await resolveValue(config, 0, basePath);
}
