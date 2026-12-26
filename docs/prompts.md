# Key prompts

The prompts that run the process are the skills and agents:

- [build-ticket](../.claude/skills/build-ticket/SKILL.md)
- [coding-standards](../.claude/skills/coding-standards/SKILL.md)
- [analyst](../.claude/agents/analyst.md), [developer](../.claude/agents/developer.md), [tester](../.claude/agents/tester.md), [reviewer](../.claude/agents/reviewer.md)
- [OpenSpec rules](../openspec/config.yaml)

## Prompts given by engineers

1. The AIthon challenge definition (PDF), used as the brief for the workspace.
2. The location of the cloned team repo, after Claude proposed the stack and the workspace design.
3. "Suggest improvement points" for the workspace, covering performance, token usage and scalability.
4. "First fix 6 points": archive order, edit hook, permissions, smoke test, compact test output and performance rules.
5. "Prepare a script: tokens per ticket, per agent and per model".
6. "Don't want to connect using MCP. It should work with project ID or name from Jira": replaced the MCP server with a REST script.
