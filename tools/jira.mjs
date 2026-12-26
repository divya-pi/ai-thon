// Reads and comments on Jira tickets through the Jira Cloud REST API.
// The site and login come from environment variables or the .env file.
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const HELP = `Usage: node tools/jira.mjs <command>

  find "<ticket or project>"  Turn a ticket key, a project name, ID or key, or a
                              project with a ticket number into a ticket key.
                              A project on its own lists its open tickets.
  get <KEY>                   Print a ticket with its criteria and comments
  comment <KEY>               Add the text from standard input as a comment`;

const TICKET_KEY = /^[A-Z][A-Z0-9_]*-\d+$/;

class JiraError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

function readSettings() {
  const envFile = join(resolve(import.meta.dirname, '..'), '.env');
  if (existsSync(envFile)) process.loadEnvFile(envFile); // Does not override variables already set.
  const names = ['JIRA_BASE_URL', 'JIRA_EMAIL', 'JIRA_API_TOKEN'];
  const missing = names.filter((name) => !process.env[name]?.trim());
  if (missing.length) throw new JiraError(`Missing ${missing.join(', ')}. Copy .env.example to .env and fill them in.`);

  const [baseUrl, email, token] = names.map((name) => process.env[name].trim());
  const url = URL.canParse(baseUrl) ? new URL(baseUrl) : undefined;
  const isLocal = url?.hostname === 'localhost' || url?.hostname === '127.0.0.1';
  if (url?.protocol !== 'https:' && !(url?.protocol === 'http:' && isLocal)) {
    throw new JiraError('JIRA_BASE_URL must start with https://');
  }
  return {
    baseUrl: baseUrl.replace(/\/+$/, ''),
    authorization: `Basic ${Buffer.from(`${email}:${token}`).toString('base64')}`,
  };
}

async function request(path, { query = {}, body } = {}) {
  const { baseUrl, authorization } = readSettings();
  const search = new URLSearchParams(query).toString();
  let response;
  try {
    response = await fetch(`${baseUrl}/rest/api/3/${path}${search && `?${search}`}`, {
      method: body ? 'POST' : 'GET',
      headers: { authorization, accept: 'application/json', ...(body && { 'content-type': 'application/json' }) },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
  } catch (error) {
    throw new JiraError(`Cannot reach Jira: ${error.cause?.code ?? error.message}`);
  }
  if (response.ok) {
    return response.json().catch(() => {
      throw new JiraError('Jira did not return JSON. Check JIRA_BASE_URL.');
    });
  }
  const reasons = {
    401: 'Jira rejected the login. Check JIRA_EMAIL and JIRA_API_TOKEN.',
    403: 'This Jira account is not allowed to do that.',
    404: 'Not found in Jira, or this account cannot see it.',
    429: 'Jira is limiting requests. Try again in a minute.',
  };
  throw new JiraError(reasons[response.status] ?? `Jira returned status ${response.status}.`, response.status);
}

const indent = (text, prefix) => text.split('\n').join(`\n${' '.repeat(prefix.length)}`);

// Turns Jira's rich text (Atlassian Document Format) into plain text, keeping the exact wording.
function toText(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  const children = node.content ?? [];
  const inline = () => children.map(toText).join('');
  const blocks = (separator) => children.map(toText).join(separator);
  switch (node.type) {
    case 'text':
      return node.text;
    case 'hardBreak':
      return '\n';
    case 'paragraph':
      return inline();
    case 'heading':
      return `${'#'.repeat(node.attrs?.level ?? 1)} ${inline()}`;
    case 'codeBlock':
      return `\`\`\`\n${inline()}\n\`\`\``;
    case 'bulletList':
    case 'taskList':
      return children.map((item) => `- ${indent(toText(item), '- ')}`).join('\n');
    case 'orderedList':
      return children
        .map((item, i) => {
          const prefix = `${(node.attrs?.order ?? 1) + i}. `;
          return prefix + indent(toText(item), prefix);
        })
        .join('\n');
    case 'listItem':
      return blocks('\n');
    case 'taskItem':
      return inline();
    case 'table':
      return blocks('\n');
    case 'tableRow':
      return `| ${blocks(' | ')} |`;
    case 'tableHeader':
    case 'tableCell':
      return blocks(' ');
    case 'rule':
      return '---';
    case 'inlineCard':
    case 'blockCard':
      return node.attrs?.url ?? '';
    case 'mention':
      return '@user'; // Names are personal details that the spec does not need.
    case 'emoji':
    case 'status':
      return node.attrs?.text ?? '';
    case 'date':
      return new Date(Number(node.attrs?.timestamp)).toISOString().slice(0, 10);
    case 'media':
      return '[attached image or file]';
    default:
      return blocks('\n\n');
  }
}

function toDocument(text) {
  const paragraphs = text.trim().split(/\n\s*\n/).map((paragraph) => ({
    type: 'paragraph',
    content: paragraph.split('\n').flatMap((line, i) => [
      ...(i ? [{ type: 'hardBreak' }] : []),
      ...(line ? [{ type: 'text', text: line }] : []),
    ]),
  }));
  return { type: 'doc', version: 1, content: paragraphs };
}

async function getTicket(key) {
  const [issue, { comments, total }] = await Promise.all([
    request(`issue/${key}`, { query: { expand: 'names' } }),
    request(`issue/${key}/comment`, { query: { maxResults: 100, orderBy: '-created' } }),
  ]);
  const { fields, names = {} } = issue;
  const facts = [
    ['Type', fields.issuetype?.name],
    ['Status', fields.status?.name],
    ['Priority', fields.priority?.name],
    ['Labels', fields.labels?.join(', ')],
    ['Parent', fields.parent && `${fields.parent.key} ${fields.parent.fields?.summary ?? ''}`],
    ['Attachments', fields.attachment?.map(({ filename }) => filename).join(', ')],
  ].filter(([, value]) => value);
  const criteria = Object.keys(fields)
    .filter((id) => id.startsWith('customfield_') && /accept|criteri/i.test(names[id] ?? ''))
    .map((id) => ({ title: names[id], text: toText(fields[id]).trim() }))
    .filter(({ text }) => text);

  const sections = [
    `# ${issue.key}: ${fields.summary}`,
    facts.map(([name, value]) => `${name}: ${value}`).join('\n'),
    `## Description\n\n${toText(fields.description).trim() || '(empty)'}`,
    ...criteria.map(({ title, text }) => `## ${title}\n\n${text}`),
  ];
  if (comments.length) sections.push('## Comments, oldest first');
  if (total > comments.length) sections.push(`(Only the latest ${comments.length} of ${total} comments are shown.)`);
  for (const comment of comments.reverse()) sections.push(`### ${comment.created}\n\n${toText(comment.body).trim()}`);
  return sections.join('\n\n');
}

async function findProject(reference) {
  if (/^\w+$/.test(reference)) {
    try {
      return await request(`project/${reference}`);
    } catch (error) {
      if (error.status !== 404) throw error;
    }
  }
  const { values } = await request('project/search', { query: { query: reference, maxResults: 50 } });
  const exact = values.filter(({ name }) => name.toLowerCase() === reference.toLowerCase());
  if (exact.length > 1) {
    throw new JiraError(`Several projects have this name. Use a key instead: ${exact.map(({ key }) => key).join(', ')}`);
  }
  return exact[0];
}

async function listOpenTickets(project) {
  const { issues } = await request('search/jql', {
    query: {
      jql: `project = "${project.key}" AND statusCategory != Done ORDER BY created ASC`,
      fields: 'summary,status',
      maxResults: 50,
    },
  });
  const rows = issues.map(({ key, fields }) => `${key}  ${fields.summary} (${fields.status.name})`);
  return [`PROJECT ${project.key}: ${project.name}`, ...(rows.length ? rows : ['No open tickets.'])].join('\n');
}

async function find(input) {
  const reference = input.trim();
  if (!reference) throw new JiraError('Give a ticket key, or a project name or ID.');
  let key = reference.toUpperCase();
  if (!TICKET_KEY.test(key)) {
    const project = await findProject(reference);
    if (project) return listOpenTickets(project);
    const [, name, number] = reference.match(/^(.+?)[\s#-]+(\d+)$/) ?? [];
    const named = name && (await findProject(name));
    if (!named) throw new JiraError(`No Jira project matches "${name ?? reference}".`);
    key = `${named.key}-${number}`;
  }
  const issue = await request(`issue/${key}`, { query: { fields: 'summary' } });
  return `TICKET ${issue.key}: ${issue.fields.summary}`;
}

async function addComment(key) {
  const text = readFileSync(0, 'utf8').trim();
  if (!text) throw new JiraError('The comment is empty.');
  await request(`issue/${key}/comment`, { body: { body: toDocument(text) } });
  return `Comment added to ${key}.`;
}

function ticketKey(value = '') {
  const key = value.toUpperCase();
  if (!TICKET_KEY.test(key)) throw new JiraError('Give a ticket key such as ABC-123.');
  return key;
}

const [command, ...args] = process.argv.slice(2);
const commands = {
  find: () => find(args.join(' ')),
  get: () => getTicket(ticketKey(args[0])),
  comment: () => addComment(ticketKey(args[0])),
};
try {
  if (!Object.hasOwn(commands, command ?? '')) throw new JiraError(HELP);
  console.log(await commands[command]());
} catch (error) {
  console.error(error instanceof JiraError ? error.message : error);
  process.exitCode = 1;
}
