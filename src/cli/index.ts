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
