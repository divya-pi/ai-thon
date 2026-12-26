# AI development workspace

One command, `/build-ticket <KEY>`, turns a Jira ticket into tested, committed code. It uses Claude Code and OpenSpec.

## Set up

You need Node.js 22.20.0 or newer, Git, Claude Code, and access to a Jira Cloud site.

1. Run `npm install -g @fission-ai/openspec@latest`.
2. Clone this repo and run `claude` from its root. Trust the folder when asked.
3. Copy `.env.example` to `.env` and fill in the three `JIRA_` settings. Create the token at <https://id.atlassian.com/manage-profile/security/api-tokens>. Git ignores `.env`, so no Jira site, project or login is stored in the repo.
4. Check the connection with `node tools/jira.mjs find <KEY>`.
5. In Claude Code, run `/build-ticket <KEY>`.

`/build-ticket` also accepts a project name or ID with a ticket number, such as `/build-ticket Todo App 12`. With only a project name or ID, it lists the open tickets to choose from.

All settings are listed in [.env.example](.env.example). The app settings are optional.

Jira is reached through its REST API with [tools/jira.mjs](tools/jira.mjs), not an MCP server, so there is no `.mcp.json`.

## App commands

The app is created by the first practice ticket. Run these from the repo root:

| Purpose | Command |
|---|---|
| Install and start on port 8080 | `npm start --prefix projects/todo-app` |
| Install and run the tests | `npm test --prefix projects/todo-app` |

## How it works

1. **Analyst** reads the ticket. If something is unclear, the questions go to the Jira ticket and the engineer.
2. **Analyst** writes the OpenSpec change. No code is written until an engineer approves it.
3. **Developer** builds it on a branch named after the ticket.
4. **Tester** writes and runs tests for each acceptance criterion.
5. **Reviewer** checks the diff for spec match, security and quality. Failures go back to the developer, for at most three rounds.
6. The change is archived and committed, and the commit ID is posted to the ticket.

Two hooks back this up, so the main gates do not rely on an agent's word:

- The [edit hook](.claude/hooks/edit-gate.mjs) blocks Claude's file edits in `projects/` unless a ticket branch is checked out. The flow creates that branch only after approval.
- The [commit hook](.claude/hooks/commit-gate.mjs) reruns the tests and type check before each ticket commit made through Claude Code, and blocks the commit if anything fails.

## Token usage

`node tools/token-report.mjs --since 10:00` shows the tokens used per ticket, per agent and per model. It reads Claude Code's local logs and prints totals only. Run it with `--help` for all options, and test it with `node --test tools/*.test.mjs`.

- A ticket's usage runs from its `/build-ticket` command to the next one, or to the end of the session. Use a new session for each ticket.
- It covers one laptop. Add `--all` to include other projects on it.

## Models and skills

- **Models:** the four agents use Claude Opus. The main session uses the model chosen by the operator.
- **Written for this repo:** `build-ticket`, `coding-standards`.
- **Installed by OpenSpec 2.4.2:** `openspec`, `openspec-propose`, `openspec-apply-change`, `openspec-archive-change`, `openspec-sync-specs`, `openspec-update-change`, `openspec-explore`.

## Evidence

- Specs and test reports for each ticket: `openspec/changes/archive/`
- Key prompts: [docs/prompts.md](docs/prompts.md)

## Manual edits

None.
