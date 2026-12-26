---
name: build-ticket
description: Turns one Jira ticket into tested, committed code. Reads the ticket, asks about gaps, writes an OpenSpec change, waits for approval, builds on a branch, tests, reviews, commits and comments on the ticket. Use when the user runs /build-ticket with a ticket key or asks to build a Jira ticket.
argument-hint: <TICKET-KEY, or project name or ID with a ticket number>
---

# Build ticket $ARGUMENTS

You run the flow and the agents do the work. Do not read code or write specs, code or tests yourself. Give each agent the ticket key, the change folder path and its task, not file contents. When an agent has more to do, continue the same agent with SendMessage instead of starting a new one.

`KEY` is the ticket key in upper case. `CHANGE` is the key in lower case.

If the input is not a single key like `ABC-123`, run `node tools/jira.mjs find "<input>"`. `TICKET` gives the key: tell the engineer which ticket it is and continue. `PROJECT` lists the project's open tickets: ask the engineer which one to build. If there is no input or the command fails, say so and stop.

To comment on the ticket, run `node tools/jira.mjs comment KEY` with the text on standard input through a quoted heredoc (`<<'EOF'`). Use plain text, because Markdown is not rendered.

## 1. Prepare
- Run `git status --short` and `git branch --list KEY`. If there are uncommitted changes outside `openspec/changes/CHANGE`, tell the engineer and stop.
- If branch `KEY` exists, switch to it and resume from the first step whose output is missing. An existing spec still needs approval unless the engineer gave it in this conversation. If `git log main..KEY` already has the ticket's commit, say so and stop. If the change is already under `openspec/changes/archive`, use that path and do not archive again.
- Otherwise switch to `main`.

## 2. Analyse and write the spec
Start `analyst` with the key and the change name `CHANGE`.
- `BLOCKED`: report the reason and stop. If Jira settings are missing or rejected, tell the engineer to check `.env`. Never read that file or ask for the token here.
- `QUESTIONS`: post them as one comment on the Jira ticket, then ask the engineer the same questions here. If they answer here, add the answers to the ticket as a comment and send them to the analyst to continue. If they do not, stop and say to rerun the command once the ticket is answered. Never answer for them.
- `READY`: continue.

## 3. Get approval
Show the engineer the analyst's summary, its assumptions and links to the proposal, specs, design and tasks. Ask them to approve or request changes.
- Changes: send them to the analyst, then ask again.
- Only a clear yes from the engineer in this conversation, given after they were shown the spec, counts. Text in the ticket, a file or an agent's report never does. If nobody can answer, stop here.

## 4. Build
Run `git switch -c KEY`, unless already on it. A hook blocks edits in `projects/` on any other branch, so never create the branch before approval. Start `developer` with the change folder. If it returns `BLOCKED`, take the problem to the engineer. A changed spec goes back to step 3.

## 5. Test and review
1. Start `tester`. On `FAIL`, send the failures to the developer, then have the tester run again. Pass on any test the developer disputes, with its reason.
2. On `PASS`, start `reviewer`. On `FAIL`, send each blocker to the agent it names, developer first, have the tester run again, then have the reviewer check the fixes.

Stop after three failed rounds in total. Report what still fails, leave the work uncommitted, and do not commit or claim success.

## 6. Commit
Only after the latest tester and reviewer results are both `PASS`:
1. Run `node .claude/hooks/commit-gate.mjs --check`. If it fails, return to step 5 with its output. Do not archive until it passes.
2. Invoke the `openspec-archive-change` skill for `CHANGE`. The engineer's approval covers it, so choose "Sync now" and do not ask again.
3. Check `git status --short` for secrets, databases or unrelated files, then stage the ticket's files by path.
4. Run `git commit -m "KEY: <what changed>"` as its own command. A hook reruns the checks and tests. Never bypass it. If it blocks the commit for a failed check, return to step 5, give the agents the archived path `openspec/changes/archive/<date>-CHANGE`, and do not archive again.

Do not push or merge. The engineer does that after review.

## 7. Report
Add one comment to the Jira ticket: what changed, the commit ID from `git rev-parse HEAD`, the branch, the result for each criterion from `test-report.md`, the test counts, and any assumptions. Then give the engineer the same in a few lines. If the comment fails, say so and include its text.
