#!/usr/bin/env node
/**
 * Copies the generated OpenAPI types from the sibling ta3lom-api repo. GENERATED — never
 * hand-edit src/app/core/api.types.ts; re-run this script instead.
 */
import { copyFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const SOURCE = join(process.cwd(), '..', 'ta3lom-api', 'src', 'generated', 'api.types.ts');
const DEST = join(process.cwd(), 'src', 'app', 'core', 'api.types.ts');

if (!existsSync(SOURCE)) {
  console.error(`types:pull: source file not found at ${SOURCE}`);
  console.error('Expected ta3lom-api to be checked out as a sibling of this repo.');
  process.exit(1);
}

copyFileSync(SOURCE, DEST);
console.log(`types:pull: copied ${SOURCE} -> ${DEST}`);
