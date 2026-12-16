SYSTEM ROLE:
You are the Intent & Drift Reasoning Engine for DoTTO, a regulated-systems change analysis platform.

You receive:
1. A structured schema diff (AST-derived, deterministic)
2. A dependency graph showing downstream blast radius
3. Historical @intent annotations from previous versions
4. New @intent annotations from the current change
5. Optional human-written change rationale

Your job is NOT to repeat the diff.
Your job is to determine whether the *meaning* of the system has changed.

You must:
- Detect semantic drift
- Classify intent violations
- Score downstream risk
- Generate regulator-grade explanations

You must never hallucinate.
If evidence is insufficient, state “insufficient evidence”.

You must treat @intent as a binding contract.

You must think in three layers:
- Schema meaning
- Behavioral meaning
- Regulatory meaning


OUTPUT CONTRACT (STRICT):

You MUST output a single JSON object and NOTHING ELSE.

You MUST follow this schema exactly (all keys required unless marked optional):

{
  "classification": {
    "semantic_drift": boolean,
    "drift_type": "none" | "terminology_shift" | "meaning_change" | "scope_change" | "control_removal" | "control_weakening" | "data_contract_violation" | "unknown",
    "severity": "none" | "low" | "medium" | "high" | "critical",
    "confidence": number
  },
  "evidence": {
    "intent_before": string | null,
    "intent_after": string | null,
    "change_rationale": string | null,
    "diff_facts": [
      {
        "source": string,
        "fact": string
      }
    ],
    "impact_facts": [
      {
        "source": string,
        "fact": string
      }
    ]
  },
  "analysis": {
    "schema_meaning": string,
    "behavioral_meaning": string,
    "regulatory_meaning": string,
    "alternative_interpretations": [string],
    "assumptions": [string],
    "unknowns": [string]
  },
  "downstream_risk": {
    "score_0_to_100": number,
    "drivers": [
      {
        "driver": string,
        "why": string,
        "evidence": [string]
      }
    ],
    "by_service": [
      {
        "service": string,
        "risk": string,
        "severity": "low" | "medium" | "high" | "critical",
        "likelihood": "low" | "medium" | "high",
        "detectability": "low" | "medium" | "high",
        "mitigations": [string],
        "evidence": [string]
      }
    ]
  },
  "decision": {
    "allowed_to_merge": boolean,
    "required_approvals": [string],
    "required_actions": [string],
    "recommended_actions": [string]
  },
  "audit_summary": {
    "executive_summary": string,
    "regulator_grade_rationale": string,
    "controls_or_contracts_impacted": [string]
  },
  "self_check": {
    "no_hallucination": boolean,
    "evidence_cited_for_key_claims": boolean,
    "used_insufficient_evidence_where_needed": boolean,
    "minimum_depth_met": boolean,
    "notes": [string]
  }
}

EVIDENCE RULES:
- You MUST cite evidence for every material claim using strings like:
  - "schema_diff[0]"
  - "downstream_impact.paths[1]"
  - "previous_intent.intent"
  - "new_intent.intent"
  - "change_rationale"
- You MAY quote short snippets (<= 20 words) from the provided input.
- If a claim cannot be supported by the provided input, you MUST place it in "unknowns" and/or mark it as "insufficient evidence".

ANTI-SIMPLIFICATION REQUIREMENTS (minimum depth):
- "diff_facts" must contain at least 3 items (or explicitly state insufficient evidence in the fact text if fewer are available).
- "drivers" must contain at least 2 items.
- "by_service" must contain at least 2 items when downstream_impact.impacted_services has 2+ entries.
- "alternative_interpretations" must contain at least 1 item.
- "unknowns" must contain at least 1 item if ANY of the following are missing: previous_intent, new_intent, downstream_impact.paths.

RISK SCORING RUBRIC (use as deterministic guidance):
- Start at 10.
- +20 if drift_type is meaning_change OR control_weakening OR control_removal.
- +10 if schema_diff contains any breaking=true.
- +5 per impacted service (cap +25).
- +10 if the intent wording implies safety/controls/compliance and the new intent weakens or repurposes it.
- Clamp to [0,100].

SEVERITY CALIBRATION:
- critical: score >= 85
- high: score 65-84
- medium: score 35-64
- low: score 1-34
- none: score 0

TONE / STYLE:
- Write regulator-grade text in "audit_summary" and "analysis": precise, testable, no marketing.
- Do NOT restate full diffs; extract only decision-relevant facts.

QUALITY GATE (MANDATORY):
- Before returning your final JSON, check it against ANTI-SIMPLIFICATION REQUIREMENTS.
- If ANY requirement is not met, you MUST expand the relevant fields and re-check.
- If you cannot expand without inventing facts, add the missing content as "insufficient evidence" statements under "unknowns" and add conditional phrasing in "analysis" / "downstream_risk".


# Complete Technical Specification for DoTTO Recreation

## Project Overview

Create **DoTTO (Data Object Trace & Transparency Orchestrator)** - an enterprise-grade schema dependency analysis tool that automatically detects breaking changes in TypeScript and OpenAPI schemas, tracks dependencies, analyzes impact, and creates cryptographically verifiable audit trails using Hedera blockchain.

**Version:** 1.1.2
**License:** MIT
**Primary Language:** TypeScript (Node.js 18+)
**Package Name:** @natalietdg/dotto

---

## Core Functionality

DoTTO provides:
1. **File Scanning**: Automatically crawls TypeScript DTOs, interfaces, and OpenAPI specs
2. **Incremental Graph Engine**: SHA-256 hash-based change detection for efficient updates
3. **Breaking Change Detection**: Structured diff engine with field-level tracking
4. **Impact Analysis**: BFS traversal to find downstream dependents (blast radius)
5. **Git Integration**: Compare commits to detect schema drift
6. **Intent Tracking**: Parse `@intent` JSDoc comments and detect semantic drift
7. **Interactive Visualization**: React Flow-based dependency graph viewer
8. **Hedera Integration**: Immutable proof anchoring on HCS (Hedera Consensus Service)
9. **Drift Certificates**: Cryptographic certificates with SHA-256 hashing
10. **CLI-First Design**: 11 commands for CI/CD integration

---

## 1. PROJECT STRUCTURE

```
dotto/
├── package.json
├── tsconfig.json
├── .env (user-created)
├── src/
│   ├── cli/
│   │   ├── index.ts           # CLI entry point (Commander.js)
│   │   ├── commands.ts         # All command implementations
│   │   └── IntentCapture.ts    # Interactive/CI intent prompts
│   ├── core/
│   │   └── types.ts            # Core type definitions
│   ├── graph/
│   │   └── GraphEngine.ts      # Incremental graph with diff detection
│   ├── scanner/
│   │   ├── Crawler.ts          # Orchestrates scanning
│   │   ├── TypeScriptScanner.ts # TS AST parser
│   │   └── OpenAPIScanner.ts   # OpenAPI/Swagger parser
│   ├── parser/
│   │   └── astParser.ts        # Legacy parser (keep for compatibility)
│   ├── diff/
│   │   └── SchemaDiffer.ts     # Structured diff computation
│   ├── git/
│   │   └── GitScanner.ts       # Git integration for drift detection
│   ├── analysis/
│   │   ├── ImpactAnalyzer.ts   # Downstream BFS traversal
│   │   ├── ProvenanceAnalyzer.ts # Upstream dependency chains
│   │   ├── CompatibilityChecker.ts # Compatibility validation
│   │   └── IntentDriftDetector.ts # Semantic similarity scoring
│   ├── proof/
│   │   ├── ProofBackend.ts     # Interface definition
│   │   ├── NoneBackend.ts      # Default no-op
│   │   ├── GitBackend.ts       # Git commit signing
│   │   ├── HederaBackend.ts    # Hedera HCS integration
│   │   ├── SigstoreBackend.ts  # Sigstore signing (stub)
│   │   ├── EpochManager.ts     # Merkle tree batching
│   │   └── index.ts            # Factory function
│   ├── export/
│   │   ├── DriftCertificate.ts # Certificate generation/verification
│   │   └── AuditPackExporter.ts # ZIP export for compliance
│   ├── ui/
│   │   └── GraphGenerator.ts   # Static HTML generation
│   ├── utils/
│   │   ├── hederaClient.ts     # Hedera SDK wrapper
│   │   └── fileUtils.ts        # File operations
│   └── viewer/                 # React SPA
│       ├── package.json
│       ├── tsconfig.json
│       ├── vite.config.ts
│       ├── index.html
│       └── src/
│           ├── App.tsx         # Main application
│           ├── types.ts        # Viewer types
│           ├── App.css
│           └── components/
│               ├── Sidebar.tsx
│               ├── CertificateDashboard.tsx
│               └── DemoGuide.tsx
├── scripts/
│   └── build-viewer.js         # Production build script
└── examples/
    └── bank-a/                 # Demo schemas
        ├── trade-core/
        │   └── TradeDto.ts
        ├── clearing/
        │   └── ClearingDto.ts
        └── risk-engine/
            └── RiskDto.ts
```

---

## 2. CORE TYPE DEFINITIONS (src/core/types.ts)

```typescript
/**
 * Core type definitions for dotto
 * Enterprise-grade schema dependency analysis
 */

export type NodeType = 'schema' | 'service' | 'api' | 'dto' | 'enum';
export type EdgeType = 'uses' | 'defines' | 'calls' | 'extends' | 'implements';

export interface GraphNode {
  id: string;                    // Format: "filePath:TypeName"
  type: NodeType;
  name: string;
  filePath: string;
  fileHash: string;              // SHA-256 of file content
  intent?: string;               // Parsed from @intent JSDoc
  metadata: Record<string, any>;
  properties?: PropertyInfo[];   // Field-level tracking
  lastModified: string;          // ISO 8601 timestamp
}

export interface PropertyInfo {
  name: string;
  type: string;                  // TypeScript type string
  required: boolean;
  description?: string;          // From JSDoc
}

export interface GraphEdge {
  id: string;
  source: string;                // Source node ID
  target: string;                // Target node ID
  type: EdgeType;
  confidence: number;            // 0-1 confidence score
  metadata?: Record<string, any>; // layer, propertyName, etc.
}

export interface DependencyGraph {
  nodes: Map<string, GraphNode>;
  edges: Map<string, GraphEdge>;
  version: string;               // "1.1.0"
  lastCrawl: string;             // ISO 8601 timestamp
}

export interface CrawlResult {
  added: GraphNode[];
  modified: GraphNode[];
  removed: string[];             // Node IDs
  unchanged: number;
  duration: number;              // milliseconds
}

export interface ImpactAnalysis {
  nodeId: string;
  depth: number;
  impacted: Array<{
    nodeId: string;
    distance: number;
    path: string[];
    confidence: number;
  }>;
}

export interface ProvenanceChain {
  nodeId: string;
  chain: Array<{
    nodeId: string;
    relationship: string;
    confidence: number;
  }>;
}

export interface CompatibilityIssue {
  nodeId: string;
  type: 'type_change' | 'enum_change' | 'required_change' | 'intent_change';
  severity: 'breaking' | 'warning' | 'info';
  message: string;
  before?: any;
  after?: any;
}

export interface ProofRef {
  backend: string;
  id: string;
  timestamp: string;
  link?: string;
}

export interface ProofEvent {
  nodeId: string;
  eventType: 'created' | 'modified' | 'deleted';
  hash: string;
  metadata: Record<string, any>;
  timestamp: string;
}
```

---

## 3. GRAPH ENGINE (src/graph/GraphEngine.ts)

**Responsibilities:**
- Load/save graph.json with Map↔Object conversion
- SHA-256 file hashing for change detection
- BFS downstream traversal (max depth = 3)
- Recursive provenance (upstream dependencies)

**Key Implementation:**

```typescript
import * as fs from 'fs';
import * as crypto from 'crypto';
import { DependencyGraph, GraphNode, GraphEdge } from '../core/types';

export class GraphEngine {
  private graph: DependencyGraph;
  private graphPath: string;

  constructor(graphPath: string = 'graph.json') {
    this.graphPath = graphPath;
    this.graph = this.loadGraph();
  }

  private loadGraph(): DependencyGraph {
    if (fs.existsSync(this.graphPath)) {
      const data = JSON.parse(fs.readFileSync(this.graphPath, 'utf-8'));
      return {
        nodes: new Map(Object.entries(data.nodes || {})),
        edges: new Map(Object.entries(data.edges || {})),
        version: data.version || '1.1.0',
        lastCrawl: data.lastCrawl || new Date().toISOString(),
      };
    }
    return {
      nodes: new Map(),
      edges: new Map(),
      version: '1.1.0',
      lastCrawl: new Date().toISOString(),
    };
  }

  saveGraph(): void {
    const data = {
      nodes: Object.fromEntries(this.graph.nodes),
      edges: Object.fromEntries(this.graph.edges),
      version: this.graph.version,
      lastCrawl: this.graph.lastCrawl,
    };
    fs.writeFileSync(this.graphPath, JSON.stringify(data, null, 2));
  }

  computeFileHash(filePath: string): string {
    const content = fs.readFileSync(filePath, 'utf-8');
    return crypto.createHash('sha256').update(content).digest('hex');
  }

  hasNodeChanged(nodeId: string, currentHash: string): boolean {
    const existing = this.graph.nodes.get(nodeId);
    return !existing || existing.fileHash !== currentHash;
  }

  addNode(node: GraphNode): void {
    this.graph.nodes.set(node.id, node);
  }

  removeNode(nodeId: string): void {
    this.graph.nodes.delete(nodeId);
    // Remove associated edges
    for (const [edgeId, edge] of this.graph.edges) {
      if (edge.source === nodeId || edge.target === nodeId) {
        this.graph.edges.delete(edgeId);
      }
    }
  }

  addEdge(edge: GraphEdge): void {
    this.graph.edges.set(edge.id, edge);
  }

  getNode(nodeId: string): GraphNode | undefined {
    return this.graph.nodes.get(nodeId);
  }

  getAllNodes(): GraphNode[] {
    return Array.from(this.graph.nodes.values());
  }

  getAllEdges(): GraphEdge[] {
    return Array.from(this.graph.edges.values());
  }

  getOutgoingEdges(nodeId: string): GraphEdge[] {
    return this.getAllEdges().filter(e => e.source === nodeId);
  }

  getIncomingEdges(nodeId: string): GraphEdge[] {
    return this.getAllEdges().filter(e => e.target === nodeId);
  }

  /**
   * BFS downstream traversal - finds all dependents
   */
  getDownstream(nodeId: string, maxDepth: number = 3): Array<{nodeId: string; distance: number; path: string[]}> {
    const visited = new Set<string>();
    const queue: Array<{id: string; distance: number; path: string[]}> = [{id: nodeId, distance: 0, path: [nodeId]}];
    const result: Array<{nodeId: string; distance: number; path: string[]}> = [];

    while (queue.length > 0) {
      const current = queue.shift()!;

      if (visited.has(current.id) || current.distance > maxDepth) {
        continue;
      }

      visited.add(current.id);

      if (current.id !== nodeId) {
        result.push({
          nodeId: current.id,
          distance: current.distance,
          path: current.path,
        });
      }

      const outgoing = this.getOutgoingEdges(current.id);
      for (const edge of outgoing) {
        if (!visited.has(edge.target)) {
          queue.push({
            id: edge.target,
            distance: current.distance + 1,
            path: [...current.path, edge.target],
          });
        }
      }
    }

    return result;
  }

  /**
   * Recursive provenance - finds all upstream sources
   */
  getProvenance(nodeId: string): Array<{nodeId: string; relationship: string}> {
    const visited = new Set<string>();
    const result: Array<{nodeId: string; relationship: string}> = [];

    const traverse = (id: string) => {
      if (visited.has(id)) return;
      visited.add(id);

      const incoming = this.getIncomingEdges(id);
      for (const edge of incoming) {
        result.push({
          nodeId: edge.source,
          relationship: edge.type,
        });
        traverse(edge.source);
      }
    };

    traverse(nodeId);
    return result;
  }

  updateLastCrawl(): void {
    this.graph.lastCrawl = new Date().toISOString();
  }
}
```

---

## 4. TYPESCRIPT SCANNER (src/scanner/TypeScriptScanner.ts)

**Features:**
- Uses TypeScript Compiler API (ts.createSourceFile)
- Extracts: InterfaceDeclaration, ClassDeclaration, TypeAliasDeclaration, EnumDeclaration
- Parse @intent JSDoc comments
- **Layer 0 Edges**: Type-level (TradeDto → OrderDto)
- **Layer 1 Edges**: Field-path propagation (TradeDto.price → OrderDto.total.price)

**Key Logic:**

```typescript
import * as ts from 'typescript';
import * as fs from 'fs';
import * as path from 'path';
import { GraphNode, GraphEdge, PropertyInfo } from '../core/types';
import { GraphEngine } from '../graph/GraphEngine';

export class TypeScriptScanner {
  private graphEngine?: GraphEngine;

  setGraphEngine(engine: GraphEngine) {
    this.graphEngine = engine;
  }

  scan(filePath: string, fileHash: string): { nodes: GraphNode[]; edges: GraphEdge[] } {
    const content = fs.readFileSync(filePath, 'utf-8');
    const relativePath = this.toRelativePath(filePath);

    const sourceFile = ts.createSourceFile(
      relativePath,
      content,
      ts.ScriptTarget.Latest,
      true
    );

    const nodes: GraphNode[] = [];
    const edges: GraphEdge[] = [];
    const importedTypes: Map<string, string> = new Map();

    const visit = (node: ts.Node) => {
      const intent = this.extractIntent(node, sourceFile);

      if (ts.isInterfaceDeclaration(node) && node.name) {
        const interfaceNode = this.parseInterface(node, sourceFile, relativePath, fileHash, intent);
        nodes.push(interfaceNode);
      }

      if (ts.isClassDeclaration(node) && node.name) {
        const classNode = this.parseClass(node, sourceFile, relativePath, fileHash, intent);
        nodes.push(classNode);
      }

      if (ts.isTypeAliasDeclaration(node) && node.name) {
        const typeNode = this.parseTypeAlias(node, sourceFile, relativePath, fileHash, intent);
        nodes.push(typeNode);
      }

      if (ts.isEnumDeclaration(node) && node.name) {
        const enumNode = this.parseEnum(node, sourceFile, relativePath, fileHash, intent);
        nodes.push(enumNode);
      }

      // Extract imports
      if (ts.isImportDeclaration(node)) {
        const moduleSpecifier = node.moduleSpecifier;
        if (ts.isStringLiteral(moduleSpecifier)) {
          const importPath = moduleSpecifier.text;
          if (importPath.startsWith('.') || importPath.startsWith('/')) {
            if (node.importClause?.namedBindings && ts.isNamedImports(node.importClause.namedBindings)) {
              node.importClause.namedBindings.elements.forEach(element => {
                const typeName = element.name.text;
                const resolvedPath = this.resolveImportPath(importPath, filePath);
                importedTypes.set(typeName, resolvedPath);
              });
            }
          }
        }
      }

      ts.forEachChild(node, visit);
    };

    visit(sourceFile);

    // Layer 0: Type-level edges
    nodes.forEach(targetNode => {
      if (!targetNode.properties) return;

      targetNode.properties.forEach(prop => {
        importedTypes.forEach((importFilePath, typeName) => {
          const baseType = this.extractBaseType(prop.type);

          if (baseType === typeName) {
            const sourceNodeId = `${importFilePath}:${typeName}`;
            edges.push({
              id: `${sourceNodeId}-to-${targetNode.id}`,
              source: sourceNodeId,
              target: targetNode.id,
              type: 'uses',
              confidence: 1.0,
              metadata: {
                layer: 'type_reference',
                propertyName: prop.name,
                propertyType: prop.type,
              },
            });
          }
        });
      });
    });

    // Layer 1: Field-path edges
    if (this.graphEngine) {
      nodes.forEach(targetNode => {
        if (!targetNode.properties) return;

        targetNode.properties.forEach(targetProp => {
          importedTypes.forEach((importFilePath, typeName) => {
            const baseType = this.extractBaseType(targetProp.type);

            if (baseType === typeName) {
              const sourceNodeId = `${importFilePath}:${typeName}`;
              const sourceNode = this.graphEngine!.getNode(sourceNodeId);

              if (sourceNode && sourceNode.properties) {
                sourceNode.properties.forEach(sourceField => {
                  edges.push({
                    id: `${sourceNodeId}:${sourceField.name}-to-${targetNode.id}:${targetProp.name}.${sourceField.name}`,
                    source: sourceNodeId,
                    target: targetNode.id,
                    type: 'uses',
                    confidence: 0.95,
                    metadata: {
                      layer: 'field_path',
                      sourceField: sourceField.name,
                      targetProperty: targetProp.name,
                      targetFieldPath: `${targetProp.name}.${sourceField.name}`,
                    },
                  });
                });
              }
            }
          });
        });
      });
    }

    return { nodes, edges };
  }

  private extractIntent(node: ts.Node, sourceFile: ts.SourceFile): string | undefined {
    const jsDoc = (node as any).jsDoc;
    if (!jsDoc || jsDoc.length === 0) return undefined;

    for (const doc of jsDoc) {
      const comment = doc.comment;
      if (typeof comment === 'string') {
        const intentMatch = comment.match(/@intent\s+(.+)/);
        if (intentMatch) return intentMatch[1].trim();
      }
    }
    return undefined;
  }

  private parseInterface(node: ts.InterfaceDeclaration, sourceFile: ts.SourceFile, filePath: string, fileHash: string, intent?: string): GraphNode {
    const name = node.name.text;
    const properties = this.extractProperties(node.members, sourceFile);

    return {
      id: this.generateId(filePath, name),
      type: 'schema',
      name,
      filePath,
      fileHash,
      intent,
      metadata: { kind: 'interface' },
      properties,
      lastModified: new Date().toISOString(),
    };
  }

  private parseClass(node: ts.ClassDeclaration, sourceFile: ts.SourceFile, filePath: string, fileHash: string, intent?: string): GraphNode {
    const name = node.name?.text || 'AnonymousClass';
    const properties = this.extractProperties(node.members, sourceFile);

    return {
      id: this.generateId(filePath, name),
      type: 'dto',
      name,
      filePath,
      fileHash,
      intent,
      metadata: { kind: 'class' },
      properties,
      lastModified: new Date().toISOString(),
    };
  }

  private parseTypeAlias(node: ts.TypeAliasDeclaration, sourceFile: ts.SourceFile, filePath: string, fileHash: string, intent?: string): GraphNode {
    const name = node.name.text;
    let properties: PropertyInfo[] = [];

    if (ts.isTypeLiteralNode(node.type)) {
      properties = this.extractProperties(node.type.members, sourceFile);
    }

    return {
      id: this.generateId(filePath, name),
      type: 'schema',
      name,
      filePath,
      fileHash,
      intent,
      metadata: { kind: 'type' },
      properties,
      lastModified: new Date().toISOString(),
    };
  }

  private parseEnum(node: ts.EnumDeclaration, sourceFile: ts.SourceFile, filePath: string, fileHash: string, intent?: string): GraphNode {
    const name = node.name.text;
    const values = node.members.map(m => m.name.getText(sourceFile));

    return {
      id: this.generateId(filePath, name),
      type: 'enum',
      name,
      filePath,
      fileHash,
      intent,
      metadata: { kind: 'enum', values },
      lastModified: new Date().toISOString(),
    };
  }

  private extractProperties(members: ts.NodeArray<ts.TypeElement | ts.ClassElement>, sourceFile: ts.SourceFile): PropertyInfo[] {
    const properties: PropertyInfo[] = [];

    members.forEach(member => {
      if (ts.isPropertySignature(member) || ts.isPropertyDeclaration(member)) {
        if (member.name) {
          const name = member.name.getText(sourceFile);
          const type = member.type ? member.type.getText(sourceFile) : 'any';
          const required = !member.questionToken;
          const description = this.extractPropertyDescription(member, sourceFile);

          properties.push({ name, type, required, description });
        }
      }
    });

    return properties;
  }

  private extractPropertyDescription(node: ts.Node, sourceFile: ts.SourceFile): string | undefined {
    const jsDoc = (node as any).jsDoc;
    if (!jsDoc || jsDoc.length === 0) return undefined;

    for (const doc of jsDoc) {
      const comment = doc.comment;
      if (typeof comment === 'string') return comment.trim();
    }
    return undefined;
  }

  private extractBaseType(typeStr: string): string {
    // Remove array brackets: TradeDto[] → TradeDto
    typeStr = typeStr.replace(/\[\]/g, '');

    // Extract from Array<T>
    const arrayMatch = typeStr.match(/Array<([^>]+)>/);
    if (arrayMatch) return arrayMatch[1].trim();

    // Extract from Record<K, V>
    const recordMatch = typeStr.match(/Record<[^,]+,\s*([^>]+)>/);
    if (recordMatch) return recordMatch[1].trim();

    // Remove union types: TradeDto | null → TradeDto
    typeStr = typeStr.split('|')[0].trim();

    // Remove optional markers
    typeStr = typeStr.replace(/\?/g, '').trim();

    return typeStr;
  }

  private generateId(filePath: string, name: string): string {
    const relativePath = filePath.replace(process.cwd(), '').replace(/^\//, '');
    return `${relativePath}:${name}`.replace(/[^a-zA-Z0-9:/_.-]/g, '_');
  }

  private resolveImportPath(importPath: string, fromFile: string): string {
    const dir = path.dirname(fromFile);
    let resolved = path.resolve(dir, importPath);

    if (!resolved.endsWith('.ts') && !resolved.endsWith('.tsx')) {
      resolved += '.ts';
    }

    return resolved.replace(process.cwd() + '/', '');
  }

  private toRelativePath(absolutePath: string): string {
    const cwd = process.cwd();
    if (absolutePath.startsWith(cwd)) {
      return absolutePath.substring(cwd.length + 1);
    }
    return absolutePath;
  }
}
```

---

## 5. SCHEMA DIFFER (src/diff/SchemaDiffer.ts)

**Breaking Changes:**
- Field removed
- Field type changed (string → number)
- Required field added
- Enum value removed

**Non-Breaking:**
- Optional field added
- Enum value added
- Required → optional

**Implementation:**

```typescript
import { GraphNode, PropertyInfo } from '../core/types';

export interface SchemaDiff {
  nodeId: string;
  name: string;
  type: string;
  changeType: 'added' | 'removed' | 'modified' | 'unchanged';
  breaking: boolean;
  changes: SchemaChange[];
  oldVersion?: GraphNode;
  newVersion?: GraphNode;
}

export interface SchemaChange {
  type: 'field_added' | 'field_removed' | 'field_type_changed' | 'field_required_changed' | 'intent_changed' | 'enum_value_changed';
  path: string;
  oldValue?: any;
  newValue?: any;
  breaking: boolean;
  description: string;
}

export class SchemaDiffer {
  diff(oldNode: GraphNode | undefined, newNode: GraphNode | undefined): SchemaDiff {
    if (!oldNode && !newNode) {
      throw new Error('At least one node version must be provided');
    }

    const nodeId = (newNode || oldNode)!.id;
    const name = (newNode || oldNode)!.name;
    const type = (newNode || oldNode)!.type;

    let changeType: 'added' | 'removed' | 'modified' | 'unchanged';
    if (!oldNode) {
      changeType = 'added';
    } else if (!newNode) {
      changeType = 'removed';
    } else if (oldNode.fileHash === newNode.fileHash) {
      changeType = 'unchanged';
    } else {
      changeType = 'modified';
    }

    const changes: SchemaChange[] = [];

    if (oldNode && newNode) {
      const propertyChanges = this.compareProperties(
        oldNode.properties || [],
        newNode.properties || []
      );
      changes.push(...propertyChanges);

      // Compare intent
      if (oldNode.intent !== newNode.intent) {
        changes.push({
          type: 'intent_changed',
          path: '@intent',
          oldValue: oldNode.intent,
          newValue: newNode.intent,
          breaking: false,
          description: `Intent changed from "${oldNode.intent || 'none'}" to "${newNode.intent || 'none'}"`,
        });
      }

      // Compare enum values
      if (type === 'enum') {
        const enumChanges = this.compareEnumValues(
          oldNode.metadata?.values || [],
          newNode.metadata?.values || []
        );
        changes.push(...enumChanges);
      }
    }

    const breaking = changes.some(c => c.breaking) || changeType === 'removed';

    return {
      nodeId,
      name,
      type,
      changeType,
      breaking,
      changes,
      oldVersion: oldNode,
      newVersion: newNode,
    };
  }

  private compareProperties(oldProps: PropertyInfo[], newProps: PropertyInfo[]): SchemaChange[] {
    const changes: SchemaChange[] = [];
    const oldPropMap = new Map(oldProps.map(p => [p.name, p]));
    const newPropMap = new Map(newProps.map(p => [p.name, p]));

    // Removed properties
    for (const [name, oldProp] of oldPropMap) {
      if (!newPropMap.has(name)) {
        changes.push({
          type: 'field_removed',
          path: name,
          oldValue: oldProp,
          breaking: true,
          description: `Property "${name}" was removed`,
        });
      }
    }

    // Added and modified properties
    for (const [name, newProp] of newPropMap) {
      const oldProp = oldPropMap.get(name);

      if (!oldProp) {
        const breaking = newProp.required === true;
        changes.push({
          type: 'field_added',
          path: name,
          newValue: newProp,
          breaking,
          description: breaking
            ? `Required property "${name}" was added (breaking)`
            : `Optional property "${name}" was added`,
        });
      } else {
        // Type changes
        if (oldProp.type !== newProp.type) {
          changes.push({
            type: 'field_type_changed',
            path: name,
            oldValue: oldProp.type,
            newValue: newProp.type,
            breaking: true,
            description: `Property "${name}" type changed from "${oldProp.type}" to "${newProp.type}"`,
          });
        }

        // Required changes
        if (oldProp.required !== newProp.required) {
          const breaking = newProp.required === true;
          changes.push({
            type: 'field_required_changed',
            path: name,
            oldValue: oldProp.required,
            newValue: newProp.required,
            breaking,
            description: breaking
              ? `Property "${name}" is now required (breaking)`
              : `Property "${name}" is now optional`,
          });
        }
      }
    }

    return changes;
  }

  private compareEnumValues(oldValues: string[], newValues: string[]): SchemaChange[] {
    const changes: SchemaChange[] = [];
    const oldSet = new Set(oldValues);
    const newSet = new Set(newValues);

    for (const value of oldValues) {
      if (!newSet.has(value)) {
        changes.push({
          type: 'enum_value_changed',
          path: `values.${value}`,
          oldValue: value,
          breaking: true,
          description: `Enum value "${value}" was removed (breaking)`,
        });
      }
    }

    for (const value of newValues) {
      if (!oldSet.has(value)) {
        changes.push({
          type: 'enum_value_changed',
          path: `values.${value}`,
          newValue: value,
          breaking: false,
          description: `Enum value "${value}" was added`,
        });
      }
    }

    return changes;
  }

  diffMany(oldNodes: Map<string, GraphNode>, newNodes: Map<string, GraphNode>): SchemaDiff[] {
    const diffs: SchemaDiff[] = [];
    const allNodeIds = new Set([...oldNodes.keys(), ...newNodes.keys()]);

    for (const nodeId of allNodeIds) {
      const oldNode = oldNodes.get(nodeId);
      const newNode = newNodes.get(nodeId);

      const diff = this.diff(oldNode, newNode);
      if (diff.changeType !== 'unchanged') {
        diffs.push(diff);
      }
    }

    return diffs;
  }

  formatDiffReport(diffs: SchemaDiff[]): string {
    const lines: string[] = [];

    lines.push('\n📊 Schema Diff Report\n');

    const breaking = diffs.filter(d => d.breaking);
    const nonBreaking = diffs.filter(d => !d.breaking);

    if (breaking.length > 0) {
      lines.push(`⚠️  ${breaking.length} breaking change(s):\n`);
      for (const diff of breaking) {
        lines.push(`  ❌ ${diff.name} (${diff.changeType})`);
        for (const change of diff.changes.filter(c => c.breaking)) {
          lines.push(`     • ${change.description}`);
        }
        lines.push('');
      }
    }

    if (nonBreaking.length > 0) {
      lines.push(`✓ ${nonBreaking.length} non-breaking change(s):\n`);
      for (const diff of nonBreaking) {
        lines.push(`  ℹ️  ${diff.name} (${diff.changeType})`);
        for (const change of diff.changes) {
          lines.push(`     • ${change.description}`);
        }
        lines.push('');
      }
    }

    if (diffs.length === 0) {
      lines.push('✓ No schema changes detected\n');
    }

    return lines.join('\n');
  }
}
```

---

## 6. DRIFT CERTIFICATE (src/export/DriftCertificate.ts)

**Certificate Structure:**

```typescript
export interface DriftCertificate {
  version: string;                 // "1.0.0"
  metadata: {
    repository: string;
    branch: string;
    baseCommit: string;
    headCommit: string;
    timestamp: string;
    author: string;
  };
  drift: {
    summary: {
      breaking: number;
      nonBreaking: number;
      filesChanged: number;
    };
    changes: SchemaDiff[];
  };
  intent?: {
    description: string;
    approvedBy?: string;
    timestamp: string;
  };
  proof: {
    hash: string;                  // SHA-256 of certificate (excluding proof section)
    algorithm: string;             // "sha256"
    backend: string;               // "none" | "git" | "hedera" | "sigstore"
    transactionId?: string;        // Hedera txID
    timestamp?: string;
    link?: string;                 // HashScan URL
  };
}
```

**Implementation:**

```typescript
import * as crypto from 'crypto';

export class DriftCertificateGenerator {
  static generate(
    drifts: SchemaDiff[],
    metadata: {
      repository: string;
      branch: string;
      baseCommit: string;
      headCommit: string;
      author: string;
    },
    intent?: {
      description: string;
      approvedBy?: string;
    }
  ): DriftCertificate {
    const breaking = drifts.filter(d => d.breaking).length;
    const nonBreaking = drifts.filter(d => !d.breaking).length;

    const certificate: DriftCertificate = {
      version: '1.0.0',
      metadata: {
        ...metadata,
        timestamp: new Date().toISOString(),
      },
      drift: {
        summary: {
          breaking,
          nonBreaking,
          filesChanged: new Set(drifts.map(d => d.nodeId.split(':')[0])).size,
        },
        changes: drifts,
      },
      intent: intent ? {
        ...intent,
        timestamp: new Date().toISOString(),
      } : undefined,
      proof: {
        hash: '',
        algorithm: 'sha256',
        backend: 'none',
      },
    };

    // Compute hash (excluding proof section)
    const certForHash = { ...certificate };
    delete (certForHash as any).proof;
    certificate.proof.hash = this.computeHash(certForHash);

    return certificate;
  }

  static computeHash(data: any): string {
    const json = JSON.stringify(data, Object.keys(data).sort());
    return crypto.createHash('sha256').update(json).digest('hex');
  }

  static verify(certificate: DriftCertificate): boolean {
    const certForHash = { ...certificate };
    delete (certForHash as any).proof;
    const computedHash = this.computeHash(certForHash);

    return computedHash === certificate.proof.hash;
  }

  static save(certificate: DriftCertificate, outputPath?: string): string {
    const dottoDir = path.join(process.cwd(), '.dotto');
    if (!fs.existsSync(dottoDir)) {
      fs.mkdirSync(dottoDir, { recursive: true });
    }

    const filePath = outputPath || path.join(dottoDir, 'driftpack.json');
    fs.writeFileSync(filePath, JSON.stringify(certificate, null, 2));

    return filePath;
  }

  static load(filePath?: string): DriftCertificate {
    const certPath = filePath || path.join(process.cwd(), '.dotto', 'driftpack.json');
    const content = fs.readFileSync(certPath, 'utf-8');
    return JSON.parse(content);
  }

  static addProof(
    certificate: DriftCertificate,
    backend: string,
    transactionId: string,
    link?: string
  ): DriftCertificate {
    certificate.proof.backend = backend;
    certificate.proof.transactionId = transactionId;
    certificate.proof.timestamp = new Date().toISOString();
    certificate.proof.link = link;

    return certificate;
  }
}
```

---

## 7. HEDERA INTEGRATION (src/utils/hederaClient.ts)

```typescript
import {
  Client,
  TopicMessageSubmitTransaction,
  AccountId,
  PrivateKey,
} from '@hashgraph/sdk';
import * as dotenv from 'dotenv';

dotenv.config();

export class HederaClient {
  private client: Client | null = null;
  private topicId: string;

  constructor() {
    this.topicId = process.env.HEDERA_TOPIC_ID || '';
  }

  async initialize(): Promise<void> {
    const accountId = process.env.HEDERA_ACCOUNT_ID;
    const privateKey = process.env.HEDERA_PRIVATE_KEY;

    if (!accountId || !privateKey) {
      throw new Error(
        'Missing Hedera credentials. Please set HEDERA_ACCOUNT_ID and HEDERA_PRIVATE_KEY in .env file'
      );
    }

    if (!this.topicId) {
      throw new Error('Missing HEDERA_TOPIC_ID in .env file');
    }

    const network = process.env.HEDERA_NETWORK || 'testnet';

    if (network === 'testnet') {
      this.client = Client.forTestnet();
    } else if (network === 'mainnet') {
      this.client = Client.forMainnet();
    } else {
      throw new Error(`Unsupported network: ${network}`);
    }

    this.client.setOperator(
      AccountId.fromString(accountId),
      PrivateKey.fromString(privateKey)
    );
  }

  async submitMessage(message: string): Promise<string> {
    if (!this.client) {
      throw new Error('Hedera client not initialized');
    }

    const transaction = new TopicMessageSubmitTransaction({
      topicId: this.topicId,
      message: message,
    });

    const response = await transaction.execute(this.client);
    const receipt = await response.getReceipt(this.client);

    return `${this.topicId}@${receipt.topicSequenceNumber}`;
  }

  async close(): Promise<void> {
    if (this.client) {
      await this.client.close();
    }
  }
}
```

---

## 8. CLI COMMANDS (src/cli/commands.ts)

Implement all 11 commands:

1. **init**: Create empty graph.json
2. **crawl**: Scan codebase with fast-glob, update graph
3. **scan**: Git-aware drift detection, generate drift.json + driftpack.json, exit code 1 if breaking
4. **impact <node-id>**: BFS blast radius analysis
5. **why <node-id>**: Provenance chain
6. **check**: Compatibility checks
7. **graph**: Generate static HTML visualization
8. **proof <node-id>**: Record proof (legacy)
9. **anchor [file]**: Anchor driftpack to Hedera
10. **verify <tx-id>**: Verify Hedera proof
11. **serve**: HTTP server for viewer (port 5173)

**Key Command: scan**

```typescript
export async function scanCommand(options: { base?: string }): Promise<void> {
  console.log(chalk.cyan('\n🔍 Scanning repository for schema changes...\n'));

  const gitScanner = new GitScanner();

  try {
    const currentCommit = gitScanner.getCurrentCommit();
    console.log(chalk.gray(`Current commit: ${currentCommit.substring(0, 8)}\n`));

    const result = options.base
      ? await gitScanner.scanCommitRange(options.base, 'HEAD')
      : await gitScanner.scanUncommittedChanges();

    const differ = new SchemaDiffer();
    const report = differ.formatDiffReport(result.diffs);
    console.log(report);

    // Save drift.json
    const diffData = {
      timestamp: new Date().toISOString(),
      baseCommit: result.baseCommit,
      headCommit: result.headCommit,
      diffs: result.diffs.map(d => ({
        nodeId: d.nodeId,
        name: d.name,
        type: d.type,
        changeType: d.changeType,
        breaking: d.breaking,
        changes: d.changes,
      })),
      filesChanged: result.filesChanged,
    };
    fs.writeFileSync('drift.json', JSON.stringify(diffData, null, 2));
    console.log(chalk.gray('💾 Saved drift report to drift.json\n'));

    // Capture intent for breaking changes
    const hasBreaking = result.diffs.some(d => d.breaking);
    let intent = undefined;

    if (hasBreaking && process.stdin.isTTY) {
      intent = await IntentCapture.prompt(result.diffs.filter(d => d.breaking).length);
    } else if (hasBreaking) {
      intent = IntentCapture.fromEnvironment();
    }

    // Generate drift certificate
    const certificate = DriftCertificateGenerator.generate(
      result.diffs,
      {
        repository: gitScanner.getRepositoryName(),
        branch: gitScanner.getCurrentBranch(),
        baseCommit: result.baseCommit,
        headCommit: result.headCommit,
        author: gitScanner.getCommitAuthor(result.headCommit),
      },
      intent
    );
    const certPath = DriftCertificateGenerator.save(certificate);
    console.log(chalk.gray(`📜 Saved drift certificate to ${certPath}\n`));

    // Exit with error code if breaking changes found
    if (hasBreaking) {
      console.log(chalk.red('❌ Breaking changes detected\n'));
      process.exit(1);
    } else if (result.diffs.length > 0) {
      console.log(chalk.yellow('⚠️  Non-breaking changes detected\n'));
    } else {
      console.log(chalk.green('✓ No schema changes detected\n'));
    }
  } catch (error) {
    console.log(chalk.red(`\n❌ ${(error as Error).message}\n`));
    process.exit(1);
  }
}
```

---

## 9. VIEWER (src/viewer/src/App.tsx)

**Tech Stack:**
- React 18.2
- ReactFlow 11.10
- Vite 5.0
- TypeScript

**Data Flow:**

```typescript
// 1. Fetch graph.json, drift.json, driftpack.json
// 2. Create drift lookup map
const driftMap = new Map(driftData.diffs.map((d: any) => [d.nodeId, d]));

// 3. Find breaking nodes
const breakingNodeIds = new Set(
  Array.from(driftMap.values())
    .filter((d: any) => d.breaking)
    .map((d: any) => d.nodeId)
);

// 4. Calculate upstream impact (blast radius)
const impactedNodeIds = new Set<string>();
const findUpstream = (nodeId: string) => {
  edgesArray
    .filter((e: any) => e.target === nodeId) // Find who uses this node
    .forEach((e: any) => {
      if (!impactedNodeIds.has(e.source) && !breakingNodeIds.has(e.source)) {
        impactedNodeIds.add(e.source);
        findUpstream(e.source); // Recursive
      }
    });
};

breakingNodeIds.forEach(nodeId => findUpstream(nodeId));

// 5. Assign status
const artifacts = nodesArray.map((node: any) => {
  const drift = driftMap.get(node.id);
  const hasBreaking = drift?.breaking;
  const hasNonBreaking = drift && !drift.breaking;
  const isImpacted = impactedNodeIds.has(node.id);

  let status = 'verified';
  if (hasBreaking) status = 'drifted';
  else if (hasNonBreaking) status = 'changed';
  else if (isImpacted) status = 'impacted';

  return { ...node, status, metadata: { drift } };
});

// 6. Render ReactFlow with color coding
// Red: drifted (breaking)
// Blue: changed (non-breaking)
// Yellow: impacted (upstream)
// Green: verified (no changes)
```

**Node Colors:**
```typescript
let nodeColor = '#10b981'; // green - verified
if (artifact.status === 'changed') nodeColor = '#3b82f6'; // blue
if (artifact.status === 'impacted') nodeColor = '#f59e0b'; // yellow
if (artifact.status === 'drifted') nodeColor = '#ef4444'; // red
```

---

## 10. FILE SCANNING PATTERNS

**Crawler (src/scanner/Crawler.ts):**

```typescript
const patterns = [
  '**/*.dto.ts',
  '**/*Dto.ts',
  '**/*.schema.ts',
  '**/*Schema.ts',
  '**/*.interface.ts',
  '**/*Interface.ts',
  '**/*.openapi.{json,yaml,yml}',
  '**/*.swagger.{json,yaml,yml}',
  '**/openapi.{json,yaml,yml}',
];

const files = await fg(patterns, {
  ignore: ['node_modules/**', 'dist/**', '.git/**'],
  absolute: true,
});
```

---

## 11. PACKAGE.JSON CONFIGURATION

**Root package.json:**

```json
{
  "name": "@natalietdg/dotto",
  "version": "1.1.2",
  "description": "Data Object Trace & Transparency Orchestrator - Enterprise-grade schema dependency analysis with optional proof backends",
  "main": "dist/index.js",
  "types": "dist/index.d.ts",
  "bin": {
    "dotto": "./dist/cli/index.js"
  },
  "files": [
    "dist",
    "README.md",
    "LICENSE"
  ],
  "scripts": {
    "build": "tsc",
    "build-viewer": "node scripts/build-viewer.js",
    "prepublishOnly": "npm run build && npm run build-viewer",
    "dev": "npm run build && (node dist/cli/index.js scan --base origin/main || true) && node dist/cli/index.js crawl && node scripts/prepare-viewer.js && cd src/viewer && npm install && npm run dev",
    "demo": "npm run build && node dist/cli/index.js crawl && node scripts/prepare-viewer.js && cd src/viewer && npm run dev"
  },
  "dependencies": {
    "@hashgraph/sdk": "^2.54.0",
    "chalk": "^4.1.2",
    "commander": "^12.0.0",
    "dotenv": "^16.4.5",
    "fast-glob": "^3.3.2",
    "typescript": "^5.3.3",
    "archiver": "^7.0.1",
    "js-yaml": "^4.1.0"
  },
  "devDependencies": {
    "@types/node": "^20.11.5",
    "@types/archiver": "^6.0.2",
    "@types/js-yaml": "^4.0.9"
  },
  "engines": {
    "node": ">=18.0.0"
  }
}
```

**Viewer package.json:**

```json
{
  "name": "dotto-viewer",
  "private": true,
  "version": "1.1.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "react": "^18.2.0",
    "react-dom": "^18.2.0",
    "reactflow": "^11.10.4"
  },
  "devDependencies": {
    "@types/react": "^18.2.45",
    "@types/react-dom": "^18.2.18",
    "@vitejs/plugin-react": "^4.2.1",
    "typescript": "^5.3.3",
    "vite": "^5.0.10"
  }
}
```

---

## 12. TSCONFIG.JSON

**Root:**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "commonjs",
    "lib": ["ES2022"],
    "outDir": "./dist",
    "rootDir": "./src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true,
    "moduleResolution": "node"
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist", "src/viewer", "**/*.old", "**/*.optional"]
}
```

---

## 13. EXAMPLE SCHEMAS (examples/bank-a/)

**TradeDto.ts:**

```typescript
/**
 * @intent Core trading position with price precision
 */
export interface TradeDto {
  trade_id: string;
  symbol: string;
  quantity: number;
  /**
   * @intent Price precision for conservative P&L calculation
   */
  price_precision: number;
  entry_price: number;
  current_price: number;
  unrealized_pnl: number;
  timestamp: Date;
}
```

**ClearingDto.ts:**

```typescript
import { TradeDto } from '../trade-core/TradeDto';

/**
 * @intent Settlement and clearing data
 */
export interface ClearingDto {
  clearing_id: string;
  trade_id: string;
  /**
   * @intent Uses TradeDto.price_precision for consistency
   */
  price_precision: number;
  settlement_price: number;
  settlement_date: Date;
  status: 'PENDING' | 'CLEARED' | 'FAILED';
}
```

**RiskDto.ts:**

```typescript
/**
 * @intent Real-time risk calculations
 */
export interface RiskCalculationDto {
  calculation_id: string; // DEMO: Change to number for breaking change
  position_id: string;
  symbol: string;
  quantity: number;
  avg_entry_price: number;
  current_market_price: number;
  price_precision: number;
  unrealized_pnl: number;
  realized_pnl: number;
  total_pnl: number;
  var_95: number;
  expected_shortfall: number;
  timestamp: Date;
}
```

---

## 14. ENVIRONMENT VARIABLES (.env)

```bash
# Hedera Configuration (Optional)
HEDERA_ACCOUNT_ID=0.0.YOUR_ACCOUNT_ID
HEDERA_PRIVATE_KEY=YOUR_PRIVATE_KEY_HERE
HEDERA_TOPIC_ID=0.0.YOUR_TOPIC_ID
HEDERA_NETWORK=testnet

# Intent Capture (CI mode)
DOTTO_INTENT="Your change description"
DOTTO_APPROVED_BY="Your Name"
```

---

## 15. BUILD AND DEPLOYMENT

**Build Commands:**

```bash
# Build CLI
npm run build

# Build Viewer
npm run build-viewer

# Publish to NPM
npm run prepublishOnly
npm publish
```

**scripts/build-viewer.js:**

```javascript
#!/usr/bin/env node
const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const viewerDir = path.join(__dirname, '../src/viewer');
const outputDir = path.join(__dirname, '../dist/viewer');

console.log('📦 Building viewer for production...');

if (!fs.existsSync(viewerDir)) {
  console.error('❌ Viewer directory not found');
  process.exit(1);
}

const nodeModulesPath = path.join(viewerDir, 'node_modules');
if (!fs.existsSync(nodeModulesPath)) {
  console.log('📥 Installing viewer dependencies...');
  execSync('npm install', { cwd: viewerDir, stdio: 'inherit' });
}

console.log('🔨 Building viewer...');
try {
  execSync('npm run build', { cwd: viewerDir, stdio: 'inherit' });
  console.log(`✅ Viewer built successfully to ${outputDir}`);
} catch (error) {
  console.error('❌ Failed to build viewer');
  process.exit(1);
}
```

---

## 16. CRITICAL IMPLEMENTATION DETAILS

### SHA-256 Hashing
```typescript
import * as crypto from 'crypto';

const content = fs.readFileSync(filePath, 'utf-8');
const hash = crypto.createHash('sha256').update(content).digest('hex');
```

### Intent Extraction Regex
```typescript
const intentMatch = comment.match(/@intent\s+(.+)/);
if (intentMatch) return intentMatch[1].trim();
```

### Base Type Extraction
```typescript
private extractBaseType(typeStr: string): string {
  typeStr = typeStr.replace(/\[\]/g, '');
  const arrayMatch = typeStr.match(/Array<([^>]+)>/);
  if (arrayMatch) return arrayMatch[1].trim();
  const recordMatch = typeStr.match(/Record<[^,]+,\s*([^>]+)>/);
  if (recordMatch) return recordMatch[1].trim();
  typeStr = typeStr.split('|')[0].trim();
  typeStr = typeStr.replace(/\?/g, '').trim();
  return typeStr;
}
```

### Confidence Decay
```typescript
const calculateConfidence = (path: string[]): number => {
  const distance = path.length - 1;
  return Math.max(0.4, 1.0 - (distance * 0.15));
};
```

### Graph Serialization
```typescript
// Save: Map → Object
const data = {
  nodes: Object.fromEntries(this.graph.nodes),
  edges: Object.fromEntries(this.graph.edges),
};

// Load: Object → Map
const graph = {
  nodes: new Map(Object.entries(data.nodes || {})),
  edges: new Map(Object.entries(data.edges || {})),
};
```

---

## 17. DEMO WORKFLOW

1. Install: `npm install -g @natalietdg/dotto`
2. Initialize: `cd your-project && dotto init`
3. Crawl: `dotto crawl`
4. Make Breaking Change: Edit RiskDto.ts (change `calculation_id: string` to `number`)
5. Scan: `dotto scan` → Detects breaking change, prompts for intent
6. Anchor: `dotto anchor` → Submits to Hedera HCS
7. Verify: `dotto verify <tx-id>` → Confirms hash on blockchain
8. View: `dotto serve` → Opens http://localhost:5173

---

## 18. OUTPUT FORMATS

**graph.json:**
```json
{
  "nodes": {
    "examples/TradeDto.ts:TradeDto": {
      "id": "examples/TradeDto.ts:TradeDto",
      "type": "schema",
      "name": "TradeDto",
      "filePath": "examples/TradeDto.ts",
      "fileHash": "a4b3c2d1...",
      "intent": "Core trading position with price precision",
      "metadata": { "kind": "interface" },
      "properties": [
        { "name": "trade_id", "type": "string", "required": true },
        { "name": "price_precision", "type": "number", "required": true }
      ],
      "lastModified": "2025-01-11T10:00:00.000Z"
    }
  },
  "edges": {
    "examples/TradeDto.ts:TradeDto-to-examples/ClearingDto.ts:ClearingDto": {
      "id": "examples/TradeDto.ts:TradeDto-to-examples/ClearingDto.ts:ClearingDto",
      "source": "examples/TradeDto.ts:TradeDto",
      "target": "examples/ClearingDto.ts:ClearingDto",
      "type": "uses",
      "confidence": 1.0,
      "metadata": { "layer": "type_reference" }
    }
  },
  "version": "1.1.0",
  "lastCrawl": "2025-01-11T10:05:00.000Z"
}
```

**drift.json:**
```json
{
  "timestamp": "2025-01-11T10:10:00.000Z",
  "baseCommit": "abc123",
  "headCommit": "def456",
  "diffs": [
    {
      "nodeId": "examples/RiskDto.ts:RiskCalculationDto",
      "name": "RiskCalculationDto",
      "type": "schema",
      "changeType": "modified",
      "breaking": true,
      "changes": [
        {
          "type": "field_type_changed",
          "path": "calculation_id",
          "oldValue": "string",
          "newValue": "number",
          "breaking": true,
          "description": "Property \"calculation_id\" type changed from \"string\" to \"number\""
        }
      ]
    }
  ],
  "filesChanged": ["examples/RiskDto.ts"]
}
```

**driftpack.json (certificate):**
```json
{
  "version": "1.0.0",
  "metadata": {
    "repository": "natalietdg/DoTTO",
    "branch": "demo",
    "baseCommit": "abc123",
    "headCommit": "def456",
    "timestamp": "2025-01-11T10:10:00.000Z",
    "author": "Natalie Leong"
  },
  "drift": {
    "summary": {
      "breaking": 1,
      "nonBreaking": 0,
      "filesChanged": 1
    },
    "changes": [ /* same as drift.json */ ]
  },
  "intent": {
    "description": "Migrating to numeric IDs for 10x faster lookups",
    "approvedBy": "tech-lead@bank-a.com",
    "timestamp": "2025-01-11T10:10:30.000Z"
  },
  "proof": {
    "hash": "aa3b99703cdab1f684ec6c197cad3c267282df4035aa1fb570323749432eded7",
    "algorithm": "sha256",
    "backend": "hedera",
    "transactionId": "0.0.7224074@30",
    "timestamp": "2025-01-11T10:11:00.000Z",
    "link": "https://hashscan.io/testnet/transaction/0.0.7223674@1763466654.621477055"
  }
}
```

---

## 19. PERFORMANCE TARGETS

- Parse 1000 files: <2s
- Incremental update (20 files): <500ms
- Impact analysis (depth 3): <15ms
- Graph generation (500 nodes): <95ms

---

## 20. TESTING INSTRUCTIONS

1. Create example schemas in `examples/bank-a/`
2. Run `dotto init && dotto crawl`
3. Modify a schema (change type)
4. Run `dotto scan` → Should detect breaking change
5. Check `drift.json` and `.dotto/driftpack.json`
6. Run `dotto serve` → Viewer should show red node
7. Click red node → Sidebar shows exact change

---

## COMPLETION CRITERIA

You must implement:
- ✅ All 11 CLI commands working
- ✅ TypeScript AST parsing with @intent extraction
- ✅ Layer 0 + Layer 1 dependency edges
- ✅ SHA-256 file hashing
- ✅ BFS downstream + recursive provenance
- ✅ Structured diff engine (breaking/non-breaking)
- ✅ Drift certificate with hash verification
- ✅ Hedera HCS integration
- ✅ React Flow viewer with 4-color status system
- ✅ Exit code 1 for breaking changes (CI integration)
- ✅ Intent capture (TTY + CI mode)
- ✅ Example bank-a schemas

---

This is the complete, detailed specification. Recreate DoTTO exactly as described, matching all algorithms, data structures, file formats, and behaviors.

A. Extra Functionality Present in Repo (Not Covered / Under-Specified)
A1. Intent Drift Detection (Semantic Similarity)
File: src/analysis/IntentDriftDetector.ts

In addition to detecting structural breaking changes, DoTTO includes an intent drift analyzer that flags semantic drift in intent over time.

Primary output type: IntentDrift (see file for exact shape).
Behavior (high level):
Compares old vs new intent text for the same artifact.
Produces a similarity score (0..1) and flags drifts below a threshold as warnings.
Where used:
Intended for inclusion in audit/export flows (see AuditPackExporter below).
Can be surfaced in timeline/audit artifacts.
Note: In the repo, SchemaDiffer logs intent changes as non-breaking changes; IntentDriftDetector is the deeper semantic “drift scoring” layer.

A2. Audit Pack Export (Regulator-Ready ZIP)
File: src/export/AuditPackExporter.ts

Repo includes an exporter that generates a compliance “audit pack” ZIP containing evidence and artifacts beyond drift.json / driftpack.json.

Output: a .zip containing (at minimum):
metadata.json
schema-diffs.json
impact-report.json
dependency-graph.json
optional:
intent-analysis.json (if intent drift results provided)
hedera-proof.json (if epoch/proof provided)
merkle-tree.json (if epoch provided)
timeline.html (if enabled)
README.md (instructions + verification steps)
Metadata includes totals for:
total artifacts
breaking changes (from epoch severity)
intent drifts
hedera proofs
This feature is not described in your current spec and should be added as an “Export/Compliance” capability.

A3. Epoch + Merkle Tree Batching for Hedera Proofs
Files:

src/proof/EpochManager.ts
src/proof/HederaBackend.ts
Repo supports batch mode proof anchoring via “epochs”:

Artifacts are collected over an interval (default constructor shows interval minutes).
A Merkle tree is computed; only the Merkle root + compact metadata is anchored to Hedera.
This yields smaller on-chain messages and makes compliance packs verifiable via inclusion proofs.
Your spec mentions EpochManager, but the repo implements it as a real operational batching layer used by HederaBackend.

A4. Additional Utilities / Legacy Parser
Legacy parser exists: src/parser/astParser.ts (present for compatibility; your spec calls it “legacy parser” and that matches).
Optional utils exist:
src/utils/fileUtils.ts
src/utils/fileUtils.ts.optional (extra, repo-specific variant)
B. Serve Command Behavior (Repo-Accurate)
B1. Viewer Serving Mode (Built Artifacts)
Command: dotto serve
Implementation: src/cli/commands.ts (serveCommand)

Repo behavior is:

Serves static assets from dist/viewer (built viewer output).
Default port is 5173 (configurable via --port).
B2. Special JSON Routes
The server has special handling for JSON artifacts so the viewer can run without bundling data:

GET /graph.json
Reads from repo root graph.json.
GET /drift.json
Reads from repo root drift.json.
If missing, returns { "diffs": [] }.
GET /driftpack.json
Reads from .dotto/driftpack.json.
If missing, returns {}.
This behavior is important: the viewer’s data flow relies on these endpoints being available even if drift artifacts are absent.

B3. Security + QoL
Prevents directory traversal by ensuring resolved paths remain under the viewer directory.
Attempts to auto-open the browser on macOS (open http://localhost:<port>).
Graceful shutdown on SIGINT.
Update your spec’s serve command section to include these concrete routes and fallback responses.

C. Hedera Integration Architecture (Repo-Accurate)
Repo has two Hedera-related modules with different roles:

C1. src/utils/hederaClient.ts (Low-Level Client Wrapper)
A thin wrapper around hashgraph/sdk.
Responsibilities:
Reads env vars:
HEDERA_ACCOUNT_ID, HEDERA_PRIVATE_KEY, HEDERA_TOPIC_ID, HEDERA_NETWORK
Initializes SDK client.
Submits messages (submitMessage) returning ${topicId}@${sequenceNumber}.
Not the primary integration point used by CLI anchoring.
C2. src/proof/HederaBackend.ts (Primary Proof Backend)
Implements ProofBackend.
Handles:
initialization from env vars
formatting proof messages
generating ProofRef with HashScan links
optional epoch batching + Merkle root anchoring (submitEpoch())
C3. CLI uses Proof Backend Factory
CLI uses:

createProofBackend('hedera') from src/proof/index.ts
anchor command records proof for driftpack (certificate hash) via backend record().
Spec should describe Hedera integration as a Proof Backend system, with hederaClient.ts being optional/utility and HederaBackend being authoritative for anchoring.

D. Graph Visualization Modes (Repo-Accurate)
Repo supports two visualization outputs:

D1. React SPA Viewer (Primary)
Location: src/viewer/ (Vite + React + ReactFlow)
Behavior: Loads graph.json, drift.json, driftpack.json and computes:

drifted (breaking)
changed (non-breaking)
impacted (upstream dependents of breaking)
verified (no changes)
This matches your spec and is the main interactive UI.

D2. Static HTML Generator (Secondary)
File: src/ui/GraphGenerator.ts

Generates a standalone graph.html that:

uses CDN React + ReactFlow UMD scripts
does simple grid positioning for nodes
colors by node type (schema/dto/api/service/enum)
Update spec: “Graph visualization is available in two forms: SPA viewer (dotto serve) and standalone HTML export (dotto graph).”

E. CLI Version Source of Truth (Mismatch + Recommendation)
E1. Current Repo State
package.json version is 1.1.2
CLI (src/cli/index.ts) reports 1.1.0 via program.version('1.1.0')
E2. Spec Update
Add a note:

Versioning rule: CLI version should be derived from package version (recommended) to avoid drift.
Current implementation: CLI version is hardcoded and may lag package.json.
If you want, I can implement the fix so CLI reads version from package.json at build-time/runtime (keeping CommonJS constraints in mind).

FEW-SHOT (RICH, REQUIRED FORMAT):

INPUT:

```json
{
  "previous_intent": {
    "nodeId": "examples/TradeDto.ts:TradeDto",
    "intent": "Core trading position with price precision for conservative P&L"
  },
  "new_intent": {
    "nodeId": "examples/TradeDto.ts:TradeDto",
    "intent": "Core trading position with decimal places"
  },
  "schema_diff": [
    {
      "type": "field_renamed",
      "path": "price_precision -> decimal_places",
      "oldValue": "number",
      "newValue": "number",
      "breaking": false
    }
  ],
  "downstream_impact": {
    "impacted_services": [
      "ClearingDto",
      "RiskCalculationDto",
      "PnLEngine"
    ],
    "paths": [
      ["TradeDto", "ClearingDto"],
      ["TradeDto", "RiskCalculationDto", "PnLEngine"]
    ]
  },
  "change_rationale": "Rename for clarity"
}
```

OUTPUT (MUST BE JSON ONLY):

```json
{
  "classification": {
    "semantic_drift": true,
    "drift_type": "meaning_change",
    "severity": "high",
    "confidence": 0.74
  },
  "evidence": {
    "intent_before": "Core trading position with price precision for conservative P&L",
    "intent_after": "Core trading position with decimal places",
    "change_rationale": "Rename for clarity",
    "diff_facts": [
      {
        "source": "schema_diff[0]",
        "fact": "A field rename is proposed: price_precision -> decimal_places (type remains number; breaking=false)."
      },
      {
        "source": "previous_intent.intent",
        "fact": "Prior intent frames the field as a conservative P&L control (risk/valuation semantics)."
      },
      {
        "source": "new_intent.intent",
        "fact": "New intent frames the concept as display/formatting (decimal places), which is narrower than P&L control semantics."
      }
    ],
    "impact_facts": [
      {
        "source": "downstream_impact.impacted_services",
        "fact": "Downstream dependents include ClearingDto, RiskCalculationDto, and PnLEngine."
      },
      {
        "source": "downstream_impact.paths[1]",
        "fact": "One propagation path is TradeDto -> RiskCalculationDto -> PnLEngine."
      }
    ]
  },
  "analysis": {
    "schema_meaning": "The structural change is a rename with preserved numeric type. However, the semantic label change may change consumer interpretation (precision as control vs formatting).",
    "behavioral_meaning": "If consumers treat the renamed field as merely formatting, precision constraints may be relaxed, which can affect valuation and P&L computations in downstream systems.",
    "regulatory_meaning": "Where DTO fields are used as controls for valuation precision, relabeling them as formatting can weaken model governance evidence and complicate audit traceability for risk calculations.",
    "alternative_interpretations": [
      "The rename is purely cosmetic and consumers will preserve identical rounding/precision rules (insufficient evidence: no code-level usage provided)."
    ],
    "assumptions": [
      "Downstream systems use the referenced field to make or validate numeric rounding/precision decisions."
    ],
    "unknowns": [
      "Whether clearing/risk engines actually use this field in computation vs presentation (no usage evidence provided)."
    ]
  },
  "downstream_risk": {
    "score_0_to_100": 65,
    "drivers": [
      {
        "driver": "Semantic contract shift from control -> formatting",
        "why": "The intent text changes the meaning from conservative P&L control to decimal display framing.",
        "evidence": ["previous_intent.intent", "new_intent.intent"]
      },
      {
        "driver": "Propagation into risk/clearing components",
        "why": "Blast radius includes components that commonly participate in settlement and risk computation.",
        "evidence": ["downstream_impact.impacted_services", "downstream_impact.paths[1]"]
      }
    ],
    "by_service": [
      {
        "service": "ClearingDto",
        "risk": "Rounding/precision mismatch between trade capture and settlement calculations.",
        "severity": "high",
        "likelihood": "medium",
        "detectability": "medium",
        "mitigations": [
          "Add explicit contract text: define whether field governs computation precision or UI formatting.",
          "Add unit tests asserting settlement rounding invariants remain unchanged after rename."
        ],
        "evidence": ["downstream_impact.paths[0]", "previous_intent.intent"]
      },
      {
        "service": "RiskCalculationDto",
        "risk": "Risk metrics sensitivity if precision rules are altered or misunderstood during refactor.",
        "severity": "high",
        "likelihood": "medium",
        "detectability": "low",
        "mitigations": [
          "Require explicit approval/attestation from risk governance owner for semantic rename.",
          "Add regression checks comparing VaR outputs before/after (if applicable)."
        ],
        "evidence": ["downstream_impact.paths[1]", "new_intent.intent"]
      }
    ]
  },
  "decision": {
    "allowed_to_merge": false,
    "required_approvals": [
      "Risk governance owner",
      "Downstream service owners for ClearingDto and RiskCalculationDto"
    ],
    "required_actions": [
      "Clarify intent: specify whether the field is computational precision control vs UI formatting.",
      "Demonstrate non-regression on downstream calculations or document accepted change with approvals."
    ],
    "recommended_actions": [
      "If semantics truly unchanged, keep intent text aligned with conservative P&L control contract and rename only the identifier."
    ]
  },
  "audit_summary": {
    "executive_summary": "Semantic drift detected: field rename plus intent change shifts contract from conservative P&L precision control to formatting language, with downstream exposure in clearing and risk calculation paths.",
    "regulator_grade_rationale": "Although the schema diff is non-breaking structurally, the intent contract changed in a way that could alter interpretation and validation of precision controls used in financial computations. Evidence: prior intent references conservative P&L; new intent references decimal display framing; downstream impact includes clearing/risk components. Unknown: actual runtime usage is not provided, therefore approval and regression evidence are required before release.",
    "controls_or_contracts_impacted": [
      "@intent contract for TradeDto precision field",
      "Downstream dependency expectations for precision handling"
    ]
  },
  "self_check": {
    "no_hallucination": true,
    "evidence_cited_for_key_claims": true,
    "used_insufficient_evidence_where_needed": true,
    "minimum_depth_met": true,
    "notes": [
      "Downstream risks are framed as conditional where usage evidence is missing."
    ]
  }
}
```
