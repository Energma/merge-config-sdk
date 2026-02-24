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
