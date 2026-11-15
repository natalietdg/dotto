# @natalietdg/dotto-claude-code

MCP server that gives Claude Code agents type-level blast-radius analysis for TypeScript and OpenAPI schemas, backed by the [dotto](https://github.com/natalietdg/dotto) dependency graph.

## Why this exists

When Claude Code edits a DTO, an interface, or an OpenAPI spec, it doesn't know which downstream services depend on the shape. So it either reads half your repo to figure it out (slow, expensive), or it makes the change and hopes (incidents).

This server exposes two tools the agent can call before it edits:

- **`dotto_scope_change`** — given uncommitted changes or a commit range, list every affected schema with breaking-change classification and downstream impact.
- **`dotto_blast_radius`** — given a node ID, return its downstream tree with confidence-weighted distances.

It runs against a precomputed graph built by the dotto CLI (TypeScript Compiler API, not regex).

## What it doesn't do (yet)

- Auto-crawl on cold start. Today you must run `dotto crawl` first. (Day 3–4 work.)
- Slash commands and plugin marketplace install. (Day 5–6 work — see `.claude-plugin/plugin.json` stub.)
- Languages other than TypeScript + OpenAPI.
- Blockchain anchoring. That's a different dotto product, for compliance buyers. This package is for engineers.

## Setup (dev)

```bash
# 1. Build the parent dotto package
cd ..
npm install && npm run build

# 2. Build the MCP server
cd mcp
npm install && npm run build

# 3. Crawl the target repo to build graph.json
cd /path/to/your/ts/repo
npx @natalietdg/dotto crawl

# 4. Wire into Claude Code's MCP config
#    (e.g. ~/.config/claude-code/mcp.json or project .mcp.json)
```

Claude Code MCP config snippet:

```json
{
  "mcpServers": {
    "dotto": {
      "command": "node",
      "args": ["/absolute/path/to/DoTTO/mcp/dist/server.js"]
    }
  }
}
```

## Tools

### `dotto_scope_change`

Returns the set of schemas affected by uncommitted changes or a commit range, with breaking-change flags and downstream consumers.

Args:
- `mode`: `"uncommitted"` (default) or `"commit-range"`
- `base`: required when `mode === "commit-range"` — git ref to compare against
- `head`: optional, defaults to `HEAD`
- `depth`: downstream traversal depth, default 2

### `dotto_blast_radius`

Returns the downstream impact tree for a specific node.

Args:
- `node_id`: required — the dotto node identifier
- `depth`: optional, default 3

## Honest caveats

- `confidence` in the impact analysis is a distance proxy (`1.0 - 0.15 * distance`, floored at 0.4), not a probabilistic score. Treat it as a ranking signal, not a probability.
- `scope_change` in `commit-range` mode does temporary `git checkout` of base and head. The wrapper requires a clean working tree to avoid surprises.
- Performance has been validated on small repos. The "<100ms" pitch needs benchmarks on real monorepos before going on a landing page.

## Status

Day 1–2 scaffold. Not yet published to npm. Not yet listed in the Claude Code plugin marketplace.
