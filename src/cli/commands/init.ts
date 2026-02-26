import type { CAC } from 'cac';
import { join, dirname } from 'node:path';
import { readdir, readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname_cli = dirname(fileURLToPath(import.meta.url));
const TEMPLATES_DIR = join(__dirname_cli, 'templates');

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

async function initProject(): Promise<void> {
  const cwd = process.cwd();
  const configFilePath = join(cwd, 'config-merge-sdk.config.js');

  if (existsSync(configFilePath)) {
    console.error('Error: config-merge-sdk.config.js already exists in this directory');
    process.exit(1);
  }

  const projectTemplateDir = join(TEMPLATES_DIR, 'project');
  const createdFiles: string[] = [];

  // Copy config file
  const configContent = await readFile(join(projectTemplateDir, 'config-merge-sdk.config.js'), 'utf-8');
  await writeFile(configFilePath, configContent, 'utf-8');
  createdFiles.push(configFilePath);

  // Create directory structure (structured layout: schemas/ + defaults/)
  const dirs = [
    join(cwd, 'configs', '_base', 'schemas'),
    join(cwd, 'configs', '_base', 'defaults'),
    join(cwd, 'configs', 'targets'),
    join(cwd, 'configs', 'env'),
  ];
  for (const dir of dirs) {
    await mkdir(dir, { recursive: true });
  }

  // Copy schema template into schemas/
  const schemaContent = await readFile(join(projectTemplateDir, '_schema.yaml'), 'utf-8');
  const schemaPath = join(cwd, 'configs', '_base', 'schemas', 'app.yaml');
  await writeFile(schemaPath, schemaContent, 'utf-8');
  createdFiles.push(schemaPath);

  // Copy env templates
  for (const envFile of ['dev.yaml', 'prod.yaml']) {
    const envContent = await readFile(join(projectTemplateDir, envFile), 'utf-8');
    const envPath = join(cwd, 'configs', 'env', envFile);
    await writeFile(envPath, envContent, 'utf-8');
    createdFiles.push(envPath);
  }

  console.log('Initialized config-merge-sdk project');
  console.log(`Created ${createdFiles.length} file(s):`);
  for (const file of createdFiles) {
    console.log(`  + ${file}`);
  }
  console.log('\nNext steps:');
  console.log('  1. Add schema files in configs/_base/schemas/');
  console.log('  2. Add default config files in configs/_base/defaults/');
  console.log('  3. Run: config-merge-sdk init target <name>');
}

async function initTarget(name: string, dir: string): Promise<void> {
  const targetDir = join(dir, name);

  try {
    await stat(targetDir);
    console.error(`Error: Directory already exists: ${targetDir}`);
    process.exit(1);
  } catch {
    // Directory doesn't exist - good
  }

  try {
    const templateDir = join(TEMPLATES_DIR, 'target');
    const createdFiles = await copyTemplate(templateDir, targetDir, {
      targetName: name,
    });

    console.log(`Scaffolded target "${name}" at ${targetDir}`);
    console.log(`Created ${createdFiles.length} file(s):`);
    for (const file of createdFiles) {
      console.log(`  + ${file}`);
    }
  } catch (e) {
    console.error(`Scaffold failed: ${(e as Error).message}`);
    process.exit(1);
  }
}

export function registerInitCommand(cli: CAC): void {
  cli
    .command('init [what] [name]', 'Initialize project or scaffold a new target')
    .option('--dir <dir>', 'Target directory', { default: './configs/targets' })
    .action(async (what: string | undefined, name: string | undefined, options: { dir: string }) => {
      if (!what) {
        // No args: init project
        await initProject();
        return;
      }

      if (what === 'target') {
        if (!name) {
          console.error('Error: target name is required. Usage: config-merge-sdk init target <name>');
          process.exit(1);
        }
        await initTarget(name, options.dir);
        return;
      }

      console.error(`Unknown init type: "${what}". Use: config-merge-sdk init [target <name>]`);
      process.exit(1);
    });
}
