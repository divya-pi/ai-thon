// PreToolUse hook: blocks file edits under projects/ unless a ticket branch is
// checked out. build-ticket creates that branch only after the spec is approved.
// Exit code 2 blocks the call and returns stderr to Claude.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';

const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
const { cwd = root, tool_input: input = {} } = JSON.parse(readFileSync(0, 'utf8'));
const file = input.file_path ?? input.notebook_path ?? '';
if (relative(root, resolve(cwd, file)).split(sep)[0] !== 'projects') process.exit(0);

const branch = spawnSync('git', ['branch', '--show-current'], { cwd: root, encoding: 'utf8' }).stdout.trim();
if (/^[A-Z][A-Z0-9_]*-\d+$/.test(branch)) process.exit(0);

console.error('Edit blocked: application code changes only on a ticket branch, after an engineer approves the spec. Use /build-ticket <KEY>.');
process.exit(2);
