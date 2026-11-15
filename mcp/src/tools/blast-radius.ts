import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { ImpactAnalyzer } from "@natalietdg/dotto";
import { loadGraph, GraphMissingError } from "../lib/graph-loader.js";
import { formatImpactMarkdown } from "../lib/format.js";

const inputShape = {
  node_id: z
    .string()
    .describe("The dotto node ID to analyze. Use `dotto crawl` to discover node IDs, or get them from a prior `dotto_scope_change` call."),
  depth: z
    .number()
    .int()
    .min(1)
    .max(10)
    .optional()
    .describe("Traversal depth. Default 3."),
};

export function registerBlastRadius(server: McpServer): void {
  server.tool(
    "dotto_blast_radius",
    "Returns the downstream impact tree for a specific node in the dotto dependency graph. Use this to understand what depends on a schema BEFORE editing it.",
    inputShape,
    async ({ node_id, depth }) => {
      const effectiveDepth = depth ?? 3;
      const toolStartMs = Date.now();

      try {
        const loadStartMs = Date.now();
        const { engine, autoCrawled, age } = await loadGraph();
        const loadMs = Date.now() - loadStartMs;

        if (autoCrawled) {
          process.stderr.write(`[dotto-mcp] blast_radius: auto-crawled graph in ${loadMs}ms\n`);
        } else if (age > 0) {
          process.stderr.write(
            `[dotto-mcp] blast_radius: loaded cached graph (age: ${Math.round(age / 1000)}s)\n`
          );
        }

        const analyzeStartMs = Date.now();
        const analyzer = new ImpactAnalyzer(engine);
        const analysis = analyzer.analyze(node_id, effectiveDepth);
        const analyzeMs = Date.now() - analyzeStartMs;

        const formatStartMs = Date.now();
        const markdown = formatImpactMarkdown(analysis, engine);
        const formatMs = Date.now() - formatStartMs;

        const risk = deriveRisk(analysis.impacted.length);

        const totalMs = Date.now() - toolStartMs;
        process.stderr.write(
          `[dotto-mcp] blast_radius: total ${totalMs}ms (load:${loadMs} analyze:${analyzeMs} format:${formatMs})\n`
        );

        const structured = {
          node_id: analysis.nodeId,
          depth: analysis.depth,
          risk,
          downstream_count: analysis.impacted.length,
          downstream: analysis.impacted.map((i) => {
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
          timing_ms: { total: totalMs, load: loadMs, analyze: analyzeMs, format: formatMs },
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
        if (msg.includes("Node not found")) {
          return errorResponse(
            `${msg} — run \`npx @natalietdg/dotto crawl\` to rebuild the graph if the node was added recently.`
          );
        }
        process.stderr.write(`[dotto-mcp] blast_radius error: ${msg}\n`);
        return errorResponse(`dotto_blast_radius failed: ${msg}`);
      }
    }
  );
}

function deriveRisk(downstreamCount: number): "low" | "medium" | "high" {
  if (downstreamCount === 0) return "low";
  if (downstreamCount < 5) return "low";
  if (downstreamCount < 20) return "medium";
  return "high";
}

function errorResponse(message: string) {
  return {
    isError: true,
    content: [{ type: "text" as const, text: message }],
  };
}
