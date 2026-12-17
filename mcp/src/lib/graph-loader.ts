import * as fs from "node:fs";
import * as path from "node:path";
import { GraphEngine, Crawler } from "@natalietdg/dotto";

export interface LoadedGraph {
  engine: GraphEngine;
  graphPath: string;
  autoCrawled: boolean;
  age: number; // milliseconds since graph.json was modified
}

export class GraphMissingError extends Error {
  constructor(public readonly graphPath: string) {
    super(
      `No dotto graph found at ${graphPath}. ` +
        `Auto-crawling the repository (this may take 10-30 seconds on large codebases)...`
    );
    this.name = "GraphMissingError";
  }
}

// Module-level cache: reuse GraphEngine across tool calls within same MCP session
const engineCache = new Map<string, { engine: GraphEngine; timestamp: number }>();

/**
 * Load graph.json with auto-crawl fallback.
 * On first call, if graph.json missing: crawls repo (blocking, slow).
 * On subsequent calls: reuses cached GraphEngine.
 * Emits staleness warnings if graph > 5 min old.
 */
export async function loadGraph(cwd: string = process.cwd()): Promise<LoadedGraph> {
  const graphPath = path.join(cwd, "graph.json");
  const cacheKey = graphPath;

  // Check cache first
  if (engineCache.has(cacheKey)) {
    const { engine } = engineCache.get(cacheKey)!;
    const age = fs.existsSync(graphPath)
      ? Date.now() - fs.statSync(graphPath).mtimeMs
      : -1;
    return { engine, graphPath, autoCrawled: false, age };
  }

  let autoCrawled = false;

  // If graph doesn't exist, auto-crawl
  if (!fs.existsSync(graphPath)) {
    const startMs = Date.now();
    process.stderr.write(
      `[dotto-mcp] graph.json not found at ${graphPath}, auto-crawling...\n`
    );

    try {
      const engine = new GraphEngine(graphPath);
      const crawler = new Crawler(engine);
      await crawler.crawl();
      engine.saveGraph();

      const elapsedMs = Date.now() - startMs;
      process.stderr.write(`[dotto-mcp] auto-crawl complete in ${elapsedMs}ms\n`);
      autoCrawled = true;

      // Cache
      engineCache.set(cacheKey, { engine, timestamp: Date.now() });
      return { engine, graphPath, autoCrawled, age: 0 };
    } catch (err) {
      throw new Error(
        `Failed to auto-crawl: ${(err as Error).message}. ` +
          `Check that you're in a TypeScript repo with DTO/schema files.`
      );
    }
  }

  // Graph exists; load it
  const engine = new GraphEngine(graphPath);
  const stat = fs.statSync(graphPath);
  const ageMs = Date.now() - stat.mtimeMs;

  // Warn if stale
  const staleThresholdMs = 5 * 60 * 1000; // 5 minutes
  if (ageMs > staleThresholdMs) {
    const ageMin = Math.round(ageMs / 60000);
    process.stderr.write(
      `[dotto-mcp] warning: graph.json is ${ageMin}m old; results may be stale. ` +
        `Run \`npx @natalietdg/dotto crawl\` to refresh.\n`
    );
  }

  // Cache
  engineCache.set(cacheKey, { engine, timestamp: Date.now() });
  return { engine, graphPath, autoCrawled, age: ageMs };
}

/**
 * Clear cache (called on SIGHUP or explicit flush).
 */
export function clearGraphCache(): void {
  engineCache.clear();
  process.stderr.write(`[dotto-mcp] graph cache cleared\n`);
}
