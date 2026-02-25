#!/usr/bin/env node
import { cac } from 'cac';
import { registerBuildCommand } from './commands/build';
import { registerListCommand } from './commands/list';
import { registerInitCommand } from './commands/init';
import { registerSynthCommand } from './commands/synth';

const cli = cac('config-merge-sdk');

registerBuildCommand(cli);
registerListCommand(cli);
registerInitCommand(cli);
registerSynthCommand(cli);

cli.help();
cli.version('0.0.1');

cli.parse();
