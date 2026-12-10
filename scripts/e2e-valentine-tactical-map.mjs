import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import { TACTICAL_RACE_GRANT, TACTICAL_RACE_REQUEST, TACTICAL_REQUEST, TACTICAL_SNAPSHOT } from '../packages/shared/dist/index.js';

const { values } = parseArgs({ options: {
  scenario: { type: 'string', default: 'rendering' },
  origin: { type: 'string', default: 'http://127.0.0.1:4318' },
  evidence: { type: 'string' },
  angle: { type: 'string', default: 'swiftshader' },
  'runtime-root': { type: 'string' },
} });
assert.ok(['rendering', 'activity', 'routing'].includes(values.scenario), 'Choose rendering, activity or routing');
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', `--use-angle=${values.angle}`, '--disable-background-timer-throttling'] });
