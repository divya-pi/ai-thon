// PreToolUse hook: on a ticket branch, blocks `git commit` unless the message
// starts with the ticket key and every project's checks and tests pass.
// With --check it only runs the checks and tests, so the flow can run them early.
// Exit code 2 blocks the call and returns stderr to Claude.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();

function block(reason) {
  console.error(`Blocked: ${reason}`);
  process.exit(2);
}

const run = (cmd, args, cwd = root) => spawnSync(cmd, args, { cwd, encoding: 'utf8' });

function checkCommitCommand() {
  const command = JSON.parse(readFileSync(0, 'utf8')).tool_input?.command ?? '';
  if (!/\bgit\b[^\n;&|]*\scommit\b/.test(command)) process.exit(0);

  const branch = run('git', ['branch', '--show-current']).stdout.trim();
  if (!/^[A-Z][A-Z0-9_]*-\d+$/.test(branch)) process.exit(0);

  if (/\bgit\s+(switch|checkout)\b/.test(command)) block('switch branches in a separate command.');
  // Claude often passes the message as "$(cat <<'EOF' ...)"; drop that wrapper first.
  const unwrapped = command.replace(/\$\(cat <<-?\s*['"]?\w+['"]?\s*\n/, '');
  const message = unwrapped.match(/\s(?:-m|--message)[ =]?\s*["']?([^\n"']*)/)?.[1] ?? '';
  if (!message.startsWith(`${branch}: `)) block(`use git commit -m "${branch}: <summary>".`);
}

if (!process.argv.includes('--check')) checkCommitCommand();

const projects = join(root, 'projects');
for (const name of existsSync(projects) ? readdirSync(projects) : []) {
  const dir = join(projects, name);
  if (!existsSync(join(dir, 'package.json'))) continue;
  for (const args of [['run', 'check'], ['test']]) {
    const result = run('npm', ['--silent', ...args], dir);
    if (result.status !== 0) {
      const tail = `${result.stdout}\n${result.stderr}`.trim().split('\n').slice(-40).join('\n');
      block(`npm ${args.join(' ')} failed in projects/${name}.\n${tail}`);
    }
  }
}
