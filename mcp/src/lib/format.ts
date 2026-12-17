import type { GraphEngine } from "@natalietdg/dotto";

interface ImpactedItem {
  nodeId: string;
  distance: number;
  path: string[];
  confidence: number;
}

interface ImpactAnalysisShape {
  nodeId: string;
  depth: number;
  impacted: ImpactedItem[];
}

export function formatImpactMarkdown(
  analysis: ImpactAnalysisShape,
  engine: GraphEngine
): string {
  const root = engine.getNode(analysis.nodeId);
  if (!root) return `_Node ${analysis.nodeId} not found in graph._`;

  const lines: string[] = [];
  lines.push(`## Blast radius: \`${root.name}\` (${root.type})`);
  lines.push(`- File: \`${root.filePath}\``);
  lines.push(`- Downstream consumers: **${analysis.impacted.length}**`);
  lines.push("");

  if (analysis.impacted.length === 0) {
    lines.push("_No downstream dependencies found._");
    return lines.join("\n");
  }

  const byDistance = new Map<number, ImpactedItem[]>();
  for (const item of analysis.impacted) {
    const arr = byDistance.get(item.distance) ?? [];
    arr.push(item);
    byDistance.set(item.distance, arr);
  }

  const distances = Array.from(byDistance.keys()).sort((a, b) => a - b);
  for (const distance of distances) {
    const items = byDistance.get(distance)!;
    lines.push(`### Distance ${distance} (${items.length})`);
    for (const item of items) {
      const node = engine.getNode(item.nodeId);
      if (!node) continue;
      const conf = Math.round(item.confidence * 100);
      lines.push(`- **${node.name}** (${node.type}) — \`${node.filePath}\` _(confidence ${conf}%)_`);
    }
    lines.push("");
  }

  return lines.join("\n");
}

interface SchemaChangeShape {
  type: string;
  path: string;
  breaking: boolean;
  description: string;
}

interface SchemaDiffShape {
  nodeId: string;
  name: string;
  type: string;
  changeType: string;
  breaking: boolean;
  changes: SchemaChangeShape[];
}

export function formatScopeChangeMarkdown(
  diffs: SchemaDiffShape[],
  filesChanged: string[],
  perNodeImpact: Map<string, ImpactAnalysisShape>,
  engine: GraphEngine
): string {
  const lines: string[] = [];
  const breaking = diffs.filter((d) => d.breaking);
  const nonBreaking = diffs.filter((d) => !d.breaking);

  lines.push(`## Scope of change`);
  lines.push(`- Files changed: ${filesChanged.length}`);
  lines.push(`- Schemas affected: ${diffs.length} (${breaking.length} breaking, ${nonBreaking.length} non-breaking)`);
  lines.push("");

  if (breaking.length > 0) {
    lines.push(`### Breaking changes (${breaking.length})`);
    for (const diff of breaking) {
      renderDiff(diff, perNodeImpact.get(diff.nodeId), engine, lines);
    }
  }

  if (nonBreaking.length > 0) {
    lines.push(`### Non-breaking changes (${nonBreaking.length})`);
    for (const diff of nonBreaking) {
      renderDiff(diff, perNodeImpact.get(diff.nodeId), engine, lines);
    }
  }

  if (diffs.length === 0) {
    lines.push("_No schema changes detected in the diff range._");
  }

  return lines.join("\n");
}

function renderDiff(
  diff: SchemaDiffShape,
  impact: ImpactAnalysisShape | undefined,
  engine: GraphEngine,
  lines: string[]
): void {
  const node = engine.getNode(diff.nodeId);
  const filePath = node?.filePath ?? "(unknown file)";
  lines.push(`- **${diff.name}** (${diff.type}, ${diff.changeType}) — \`${filePath}\``);
  for (const change of diff.changes) {
    const marker = change.breaking ? "BREAKING" : "info";
    lines.push(`  - [${marker}] ${change.description}`);
  }
  if (impact && impact.impacted.length > 0) {
    lines.push(`  - ${impact.impacted.length} downstream consumer(s):`);
    for (const item of impact.impacted.slice(0, 5)) {
      const consumer = engine.getNode(item.nodeId);
      if (!consumer) continue;
      const conf = Math.round(item.confidence * 100);
      lines.push(
        `    - ${consumer.name} (depth ${item.distance}, confidence ${conf}%) — \`${consumer.filePath}\``
      );
    }
    if (impact.impacted.length > 5) {
      lines.push(`    - _… and ${impact.impacted.length - 5} more_`);
    }
  }
  lines.push("");
}
