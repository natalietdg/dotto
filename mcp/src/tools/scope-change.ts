import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { GitScanner, ImpactAnalyzer } from "@natalietdg/dotto";
import { loadGraph, GraphMissingError } from "../lib/graph-loader.js";
import { formatScopeChangeMarkdown } from "../lib/format.js";

const inputShape = {
  mode: z
    .enum(["uncommitted", "commit-range"])
    .optional()
    .describe("'uncommitted' (default) compares working tree against HEAD. 'commit-range' compares two refs."),
  base: z
    .string()
    .optional()
    .describe("Base git ref. Required when mode is 'commit-range'."),
  head: z
    .string()
    .optional()
    .describe("Head git ref. Defaults to 'HEAD'. Only used in 'commit-range' mode."),
  depth: z
    .number()
    .int()
    .min(1)
    .max(10)
    .optional()
    .describe("Downstream impact traversal depth. Default 2."),
};

export function registerScopeChange(server: McpServer): void {
  server.tool(
    "dotto_scope_change",
    "Returns the schemas affected by uncommitted changes or a commit range, with breaking-change flags and downstream impact. Use this BEFORE editing TypeScript DTOs, interfaces, or OpenAPI specs to understand what your change will affect.",
    inputShape,
    async ({ mode, base, head, depth }) => {
      const effectiveMode = mode ?? "uncommitted";
      const effectiveDepth = depth ?? 2;
      const toolStartMs = Date.now();

      try {
        const loadStartMs = Date.now();
        const { engine, autoCrawled, age } = await loadGraph();
        const loadMs = Date.now() - loadStartMs;

        if (autoCrawled) {
          process.stderr.write(`[dotto-mcp] scope_change: auto-crawled graph in ${loadMs}ms\n`);
        } else if (age > 0) {
          process.stderr.write(
            `[dotto-mcp] scope_change: loaded cached graph (age: ${Math.round(age / 1000)}s)\n`
          );
        }

        const gitScanner = new GitScanner();

        if (effectiveMode === "commit-range") {
          if (!base) {
            return errorResponse(
              "`base` is required when mode is 'commit-range'. Provide a git ref (e.g. 'origin/main')."
            );
          }
          if (!gitScanner.isWorkingDirectoryClean()) {
            return errorResponse(
              "Working tree is not clean. `commit-range` mode does temporary `git checkout` of both refs; commit or stash changes first, or use mode 'uncommitted'."
            );
          }
        }

        const scanStartMs = Date.now();
        const result =
          effectiveMode === "uncommitted"
            ? await gitScanner.scanUncommittedChanges()
            : await gitScanner.scanCommitRange(base!, head ?? "HEAD");
        const scanMs = Date.now() - scanStartMs;

        process.stderr.write(
          `[dotto-mcp] scope_change: git scan (${result.diffs.length} diffs) in ${scanMs}ms\n`
        );

        const analyzeStartMs = Date.now();
        const analyzer = new ImpactAnalyzer(engine);
        const perNodeImpact = new Map<string, ReturnType<typeof analyzer.analyze>>();
        for (const diff of result.diffs) {
          try {
            const impact = analyzer.analyze(diff.nodeId, effectiveDepth);
            perNodeImpact.set(diff.nodeId, impact);
          } catch {
            // Node may not exist in current graph (e.g. removed schemas). Skip.
          }
        }
        const analyzeMs = Date.now() - analyzeStartMs;

        const formatStartMs = Date.now();
        const markdown = formatScopeChangeMarkdown(
          result.diffs,
          result.filesChanged,
          perNodeImpact,
          engine
        );
        const formatMs = Date.now() - formatStartMs;

        const totalMs = Date.now() - toolStartMs;
        process.stderr.write(
          `[dotto-mcp] scope_change: total ${totalMs}ms (load:${loadMs} scan:${scanMs} analyze:${analyzeMs} format:${formatMs})\n`
        );

        const structured = {
          mode: effectiveMode,
          base_commit: result.baseCommit,
          head_commit: result.headCommit,
          files_changed: result.filesChanged,
          affected_nodes: result.diffs.map((d) => {
            const impact = perNodeImpact.get(d.nodeId);
            return {
              node_id: d.nodeId,
              name: d.name,
              type: d.type,
              change_type: d.changeType,
              breaking: d.breaking,
              changes: d.changes.map((c) => ({
                kind: c.type,
                path: c.path,
                breaking: c.breaking,
                description: c.description,
              })),
              downstream_count: impact?.impacted.length ?? 0,
              downstream: (impact?.impacted ?? []).map((i) => {
                const consumer = engine.getNode(i.nodeId);
                return {
                  node_id: i.nodeId,
                  name: consumer?.name,
                  type: consumer?.type,
                  file: consumer?.filePath,
                  distance: i.distance,
                  confidence: i.confidence,
                };
              }),
            };
          }),
          timing_ms: { total: totalMs, load: loadMs, scan: scanMs, analyze: analyzeMs, format: formatMs },
        };

        return {
          content: [
            { type: "text" as const, text: markdown },
            {
              type: "text" as const,
              text: "```json\n" + JSON.stringify(structured, null, 2) + "\n```",
            },
          ],
        };
      } catch (err) {
        if (err instanceof GraphMissingError) {
          return errorResponse(err.message);
        }
        const msg = (err as Error).message;
        process.stderr.write(`[dotto-mcp] scope_change error: ${msg}\n`);
        return errorResponse(`dotto_scope_change failed: ${msg}`);
      }
    }
  );
}

function errorResponse(message: string) {
  return {
    isError: true,
    content: [{ type: "text" as const, text: message }],
  };
}
