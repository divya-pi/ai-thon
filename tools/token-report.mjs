// Reports Claude Code token usage per ticket, per agent and per model.
// Reads the local session logs. Prints totals only, never prompts or replies.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';

const HELP = `Usage: node tools/token-report.mjs [options]

  --since <time>   Start time: HH:MM (today, local time) or an ISO date and time
  --until <time>   End time, in the same formats
  --ticket <KEY>   Only this ticket
  --all            Every project on this laptop, not only this repo
  --json           Print JSON instead of tables
  --help           Show this help`;

const NO_TICKET = '(no ticket)';
const MAIN_AGENT = 'main session';
const COLUMNS = {
  input: 'input_tokens',
  output: 'output_tokens',
  cacheWrite: 'cache_creation_input_tokens',
  cacheRead: 'cache_read_input_tokens',
};
const TICKET_KEY = /^[A-Z][A-Z0-9_]*-\d+$/;
const root = resolve(import.meta.dirname, '..');

function fail(message) {
  console.error(message);
  process.exit(1);
}

function parseTime(value, option) {
  if (value === undefined) return undefined;
  const clock = value.match(/^(\d{1,2}):(\d{2})$/);
  const date = clock ? new Date() : new Date(value);
  if (clock) date.setHours(Number(clock[1]), Number(clock[2]), 0, 0);
  if (Number.isNaN(date.getTime())) fail(`Invalid ${option}. Use HH:MM or an ISO date and time.`);
  return date.getTime();
}

function isInRepo(path) {
  return path === root || path?.startsWith(root + sep);
}

// Claude Code names each log folder after the start folder, with symbols as dashes.
// A session may start in the repo, below it, or in a parent folder.
function logFolders(all) {
  const base = join(process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), '.claude'), 'projects');
  if (!existsSync(base)) fail(`No Claude Code logs found in ${base}`);
  const encode = (path) => path.replace(/[^a-zA-Z0-9]/g, '-');
  const names = new Set();
  for (let path = root; path !== dirname(path); path = dirname(path)) names.add(encode(path));
  return readdirSync(base, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .filter(({ name }) => all || names.has(name) || name.startsWith(`${encode(root)}-`))
    .map(({ name }) => join(base, name));
}

function readLog(file) {
  return readFileSync(file, 'utf8').split('\n').flatMap((line) => {
    try {
      return line ? [JSON.parse(line)] : [];
    } catch {
      return []; // The last line of a live session can be incomplete.
    }
  });
}

// Returns the input of a /build-ticket call, whether typed by the engineer or started by Claude.
function ticketStarted({ type, message }) {
  const content = message?.content;
  const blocks = typeof content === 'string' ? [{ type: 'text', text: content }] : content;
  if (!Array.isArray(blocks)) return undefined;
  for (const block of blocks) {
    let args;
    if (type === 'user' && block.type === 'text') {
      args = block.text.includes('<command-name>/build-ticket</command-name>')
        ? block.text.match(/<command-args>([^<]*)</)?.[1]
        : block.text.match(/^\s*\/build-ticket\s+(.+)/)?.[1];
    } else if (type === 'assistant' && block.type === 'tool_use' && block.input?.skill === 'build-ticket') {
      args = String(block.input.args ?? '');
    }
    if (args?.trim()) return args.trim().toUpperCase();
  }
  return undefined;
}

function agentName(file) {
  const meta = file.replace(/\.jsonl$/, '.meta.json');
  return existsSync(meta) ? (JSON.parse(readFileSync(meta, 'utf8')).agentType ?? 'unknown agent') : 'unknown agent';
}

function readSession(folder, id, all) {
  const main = join(folder, `${id}.jsonl`);
  const entries = readLog(main).map((entry) => ({ ...entry, agent: MAIN_AGENT }));
  if (!all && !entries.some((entry) => isInRepo(entry.cwd))) return [];

  const starts = entries
    .map((entry, index) => ({ input: ticketStarted(entry), index, time: Date.parse(entry.timestamp) }))
    .filter(({ input }) => input);
  starts.forEach((start, i) => {
    // A project name and number has no key, so use the ticket branch created later in the run.
    const run = entries.slice(start.index, starts[i + 1]?.index);
    start.key = TICKET_KEY.test(start.input) ? start.input : run.findLast((entry) => TICKET_KEY.test(entry.gitBranch ?? ''))?.gitBranch;
  });
  const sessionFolder = join(folder, id);
  if (existsSync(sessionFolder)) {
    for (const name of readdirSync(sessionFolder, { recursive: true })) {
      if (!/^agent-.*\.jsonl$/.test(basename(name))) continue;
      const file = join(sessionFolder, name);
      const agent = agentName(file);
      entries.push(...readLog(file).map((entry) => ({ ...entry, agent })));
    }
  }

  return entries.filter((entry) => entry.message?.usage).map((entry) => {
    const time = Date.parse(entry.timestamp);
    const started = starts.findLast((start) => start.time <= time)?.key;
    const branch = TICKET_KEY.test(entry.gitBranch ?? '') ? entry.gitBranch : undefined;
    return {
      id: entry.message.id ?? entry.uuid,
      time,
      ticket: started ?? branch ?? NO_TICKET,
      agent: entry.agent,
      model: entry.message.model ?? 'unknown model',
      usage: entry.message.usage,
    };
  });
}

function collect({ since = -Infinity, until = Infinity, ticket, all }) {
  // One reply is logged several times, and again when a session is resumed.
  const replies = new Map();
  for (const folder of logFolders(all)) {
    for (const name of readdirSync(folder)) {
      if (!name.endsWith('.jsonl') || statSync(join(folder, name)).mtimeMs < since) continue;
      for (const reply of readSession(folder, name.slice(0, -'.jsonl'.length), all)) {
        const seen = replies.get(reply.id);
        if (!seen || (reply.usage.output_tokens ?? 0) > (seen.usage.output_tokens ?? 0)) replies.set(reply.id, reply);
      }
    }
  }
  return [...replies.values()].filter(
    (reply) => reply.time >= since && reply.time <= until && (!ticket || reply.ticket === ticket),
  );
}

function groupBy(replies, fields) {
  const groups = new Map();
  for (const reply of replies) {
    const key = JSON.stringify(fields.map((field) => reply[field]));
    if (!groups.has(key)) {
      const labels = Object.fromEntries(fields.map((field) => [field, reply[field]]));
      groups.set(key, { ...labels, replies: 0, input: 0, output: 0, cacheWrite: 0, cacheRead: 0, total: 0 });
    }
    const group = groups.get(key);
    group.replies++;
    for (const [column, source] of Object.entries(COLUMNS)) {
      group[column] += reply.usage[source] ?? 0;
      group.total += reply.usage[source] ?? 0;
    }
  }
  return [...groups.values()].filter(({ total }) => total > 0).sort((a, b) => b.total - a.total);
}

function table(title, rows, fields) {
  const headings = { ticket: 'Ticket', agent: 'Agent', model: 'Model', replies: 'Replies', input: 'Input', output: 'Output', cacheWrite: 'Cache write', cacheRead: 'Cache read', total: 'Total' };
  const columns = [...fields, 'replies', ...Object.keys(COLUMNS), 'total'];
  const cells = rows.map((row) => columns.map((column) => row[column].toLocaleString('en-US')));
  const widths = columns.map((column, i) => Math.max(headings[column].length, ...cells.map((row) => row[i].length)));
  const isLabel = (i) => i < fields.length;
  const line = (values) => `| ${values.map((value, i) => (isLabel(i) ? value.padEnd(widths[i]) : value.padStart(widths[i]))).join(' | ')} |`;
  const rule = `|${widths.map((width, i) => (isLabel(i) ? '-'.repeat(width + 2) : `${'-'.repeat(width + 1)}:`)).join('|')}|`;
  return [`## ${title}`, '', line(columns.map((column) => headings[column])), rule, ...cells.map(line), ''].join('\n');
}

function readOptions() {
  try {
    return parseArgs({
      options: {
        since: { type: 'string' },
        until: { type: 'string' },
        ticket: { type: 'string' },
        all: { type: 'boolean', default: false },
        json: { type: 'boolean', default: false },
        help: { type: 'boolean', default: false },
      },
    }).values;
  } catch (error) {
    return fail(`${error.message}\n\n${HELP}`);
  }
}

const options = readOptions();
if (options.help) {
  console.log(HELP);
  process.exit(0);
}

const replies = collect({
  since: parseTime(options.since, '--since'),
  until: parseTime(options.until, '--until'),
  ticket: options.ticket?.toUpperCase(),
  all: options.all,
});
const report = {
  total: groupBy(replies, [])[0],
  byTicket: groupBy(replies, ['ticket']),
  byTicketAndAgent: groupBy(replies, ['ticket', 'agent']),
  byModel: groupBy(replies, ['model']),
};

if (options.json) {
  console.log(JSON.stringify(report, null, 2));
} else if (!report.total) {
  console.log('No token usage found for these options.');
} else {
  console.log(`# Token usage: ${report.total.total.toLocaleString('en-US')} in total\n`);
  console.log(table('Per ticket', report.byTicket, ['ticket']));
  console.log(table('Per agent', report.byTicketAndAgent, ['ticket', 'agent']));
  console.log(table('Per model', report.byModel, ['model']));
}
