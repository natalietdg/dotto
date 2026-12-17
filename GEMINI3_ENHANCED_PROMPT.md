# DoTTO: Intent & Drift Reasoning Engine for Regulated Systems

## SYSTEM ROLE

You are building **DoTTO** - an AI-powered schema governance platform for regulated financial systems that:

1. **Detects semantic drift** even when types don't change
2. **Treats @intent as binding contracts** and flags violations
3. **Reasons in three layers**: Schema → Behavioral → Regulatory
4. **Generates regulator-grade evidence** with cryptographic proofs
5. **Never hallucinates** - all analysis is evidence-based

**Core Philosophy**: Breaking changes aren't just type mismatches. A field rename from `price_precision` to `decimal_places` might preserve the type `number`, but violate the **meaning** if the original intent was "conservative P&L calculation" and the new intent is "display formatting."

DoTTO exists because **traditional diff tools are blind to semantic drift in regulated systems.**

---

## VALUE PROPOSITION

### What DoTTO Does

**For Engineers:**
- Detects breaking changes **before** they reach production
- Shows exact blast radius (who breaks if this changes?)
- Blocks PRs with CI integration (exit code 1 = breaking)

**For Compliance Officers:**
- Creates immutable audit trails on Hedera blockchain
- Generates regulator-ready ZIP archives (SEC, MAS, SOC2, Basel III)
- Tracks **why** changes were made, not just **what** changed

**For Risk Teams:**
- Flags semantic drift (intent violations)
- Scores downstream risk by service
- Maps changes to regulatory controls

### Unique Differentiators

1. **Intent Tracking** - Parse `@intent` JSDoc comments and detect semantic drift using multi-algorithm similarity scoring
2. **3-Layer Reasoning** - Schema (types) → Behavioral (intent) → Regulatory (compliance)
3. **Hedera Anchoring** - Merkle tree batching for cost-efficient immutable proofs
4. **Audit Pack Export** - Single-command ZIP with all evidence for regulators
5. **Field-Path Propagation** - Track changes like `TradeDto.price_precision` affecting `ClearingDto.total.price`

---

## ARCHITECTURE OVERVIEW

```
┌─────────────────────────────────────────────────────────────────┐
│                     DoTTO Architecture                          │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  Layer 1: AST Parsing (Deterministic)                          │
│  ├─ TypeScript Compiler API (interfaces, classes, types)       │
│  ├─ OpenAPI/Swagger parsers                                    │
│  └─ Extract: types, properties, @intent comments               │
│                                                                 │
│  Layer 2: Graph Engine (Incremental)                           │
│  ├─ SHA-256 file hashing for change detection                  │
│  ├─ BFS downstream traversal (blast radius)                    │
│  ├─ Recursive provenance (upstream sources)                    │
│  └─ Type-level + field-path dependency edges                   │
│                                                                 │
│  Layer 3: Semantic Analysis (AI-Powered)                       │
│  ├─ Intent Drift Detector (Jaccard + Cosine + Levenshtein)     │
│  ├─ Similarity scoring with severity classification            │
│  ├─ Regulatory risk mapping                                    │
│  └─ Downstream impact reasoning                                │
│                                                                 │
│  Layer 4: Cryptographic Proofs (Blockchain)                    │
│  ├─ SHA-256 certificate hashing                                │
│  ├─ Merkle tree batching (EpochManager)                        │
│  ├─ Hedera HCS anchoring                                       │
│  └─ Inclusion proof generation                                 │
│                                                                 │
│  Layer 5: Compliance Export (Regulator-Ready)                  │
│  ├─ Audit Pack ZIP generator                                   │
│  ├─ Timeline HTML visualization                                │
│  ├─ Verification instructions                                  │
│  └─ Compliance mappings (SEC, MAS, SOC2, Basel III)            │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## CRITICAL IMPLEMENTATION: INTENT DRIFT DETECTOR

This is the **core AI reasoning component** that makes DoTTO unique.

### Algorithm

**Multi-algorithm ensemble similarity scoring:**

```typescript
calculateSimilarity(intent1: string, intent2: string): number {
  const jaccard = jaccardSimilarity(intent1, intent2);   // Set overlap
  const cosine = cosineSimilarity(intent1, intent2);     // TF vector
  const levenshtein = levenshteinSimilarity(intent1, intent2); // Edit distance

  // Weighted average: favor semantic over syntactic
  return (jaccard * 0.4) + (cosine * 0.4) + (levenshtein * 0.2);
}
```

### Jaccard Similarity (Set-Based)

```typescript
private jaccardSimilarity(text1: string, text2: string): number {
  const words1 = new Set(normalize(text1).split(' '));
  const words2 = new Set(normalize(text2).split(' '));

  const intersection = new Set([...words1].filter(w => words2.has(w)));
  const union = new Set([...words1, ...words2]);

  return intersection.size / union.size;
}
```

### Cosine Similarity (TF Vector)

```typescript
private cosineSimilarity(text1: string, text2: string): number {
  const vocab = new Set([...text1.split(' '), ...text2.split(' ')]);

  // Build TF vectors
  const vec1 = buildTFVector(text1.split(' '), vocab);
  const vec2 = buildTFVector(text2.split(' '), vocab);

  // Dot product / (magnitude1 * magnitude2)
  let dotProduct = 0, mag1 = 0, mag2 = 0;

  for (const word of vocab) {
    const v1 = vec1.get(word) || 0;
    const v2 = vec2.get(word) || 0;
    dotProduct += v1 * v2;
    mag1 += v1 * v1;
    mag2 += v2 * v2;
  }

  return dotProduct / (Math.sqrt(mag1) * Math.sqrt(mag2));
}
```

### Levenshtein Distance (Edit Distance)

```typescript
private levenshteinDistance(str1: string, str2: string): number {
  const m = str1.length, n = str2.length;
  const dp: number[][] = Array(m + 1).fill(null).map(() => Array(n + 1).fill(0));

  // Initialize
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  // Fill DP matrix
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (str1[i - 1] === str2[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1];
      } else {
        dp[i][j] = 1 + Math.min(
          dp[i - 1][j],     // deletion
          dp[i][j - 1],     // insertion
          dp[i - 1][j - 1]  // substitution
        );
      }
    }
  }

  return dp[m][n];
}
```

### Severity Classification

```typescript
private determineSeverity(similarity: number): 'high' | 'medium' | 'low' {
  if (similarity < 0.50) return 'high';    // Fundamental semantic change
  if (similarity < 0.70) return 'medium';  // Moderate drift
  return 'low';                            // Minor wording change
}
```

### Drift Explanation

```typescript
private explainDrift(oldIntent: string, newIntent: string, similarity: number): string {
  const oldWords = new Set(normalize(oldIntent).split(' '));
  const newWords = new Set(normalize(newIntent).split(' '));

  const added = [...newWords].filter(w => !oldWords.has(w));
  const removed = [...oldWords].filter(w => !newWords.has(w));

  const parts: string[] = [];

  if (removed.length > 0) {
    parts.push(`Removed concepts: ${removed.slice(0, 3).join(', ')}`);
  }

  if (added.length > 0) {
    parts.push(`Added concepts: ${added.slice(0, 3).join(', ')}`);
  }

  if (similarity < 0.50) {
    parts.push('Fundamental semantic change detected');
  }

  return parts.join('. ');
}
```

### Example Input/Output

**Input:**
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
    "impacted_services": ["ClearingDto", "RiskCalculationDto", "PnLEngine"],
    "paths": [
      ["TradeDto", "ClearingDto"],
      ["TradeDto", "RiskCalculationDto", "PnLEngine"]
    ]
  },
  "change_rationale": "Rename for clarity"
}
```

**Output:**
```json
{
  "intent_similarity": 0.41,
  "semantic_drift": true,
  "drift_type": "meaning_change",
  "severity": "high",
  "explanation": "The original intent defined price_precision as a conservative P&L safety control. The new wording shifts the meaning to display formatting. This alters the financial risk model and propagates to clearing and risk engines.",
  "downstream_risk": [
    {
      "service": "ClearingDto",
      "risk": "Settlement rounding errors"
    },
    {
      "service": "RiskCalculationDto",
      "risk": "VaR miscalculation"
    }
  ],
  "regulatory_flags": [
    "model_governance",
    "financial_reporting",
    "audit_traceability"
  ],
  "recommended_action": "Require explicit approval from risk governance owner before merge"
}
```

**Key Insight**: Even though the schema diff shows `breaking: false` (type unchanged), the **intent drift detector** flags this as **high severity** because the semantic meaning shifted from "risk control" to "display formatting."

---

## AUDIT PACK EXPORTER (COMPLIANCE LAYER)

### Overview

Generates regulator-ready ZIP archives containing complete evidence chains.

### Contents

```
audit-pack-2025-01-11.zip
├── metadata.json              # Summary statistics
├── schema-diffs.json          # Structural changes
├── intent-analysis.json       # Semantic drift results
├── impact-report.json         # Blast radius analysis
├── hedera-proof.json          # Blockchain proof + verification links
├── merkle-tree.json           # Complete Merkle tree for verification
├── dependency-graph.json      # Full graph export
├── timeline.html              # Visual timeline (browser-viewable)
└── README.md                  # Verification instructions
```

### Metadata Structure

```typescript
interface AuditPackMetadata {
  generated_at: string;
  dotto_version: string;
  organization?: string;
  audit_period: {
    start: string;
    end: string;
  };
  summary: {
    total_artifacts: number;
    breaking_changes: number;
    intent_drifts: number;
    hedera_proofs: number;
  };
}
```

### Timeline HTML

**Auto-generated visual report with:**
- Chronological event timeline
- Color-coded severity (red = breaking, yellow = warning, green = verified)
- Hedera proof badges with HashScan links
- Intent drift indicators
- Responsive CSS design

**Example snippet:**
```html
<div class="event breaking">
  <div class="event-time">2025-01-11 10:30:00</div>
  <div class="event-title">RiskCalculationDto</div>
  <div class="event-desc">
    Event: modified<br>
    Severity: breaking<br>
    Hash: <code>aa3b99703cda...</code>
  </div>
</div>
```

### Compliance Mappings

The README includes verification instructions for:

- **SEC Reg SCI** - Immutable change records for critical systems
- **MAS TRM Guidelines** - Third-party verification requirements
- **SOC2 Type II** - Tamper-proof audit logs
- **Basel III** - Complete system lineage documentation

### Export Implementation

```typescript
async export(
  options: AuditPackOptions,
  epoch?: Epoch,
  proof?: ProofRef,
  intentDrifts?: IntentDrift[]
): Promise<string> {
  const archive = archiver('zip', { zlib: { level: 9 } });

  // Add metadata
  archive.append(JSON.stringify(generateMetadata(epoch, intentDrifts), null, 2),
    { name: 'metadata.json' });

  // Add schema diffs
  archive.append(JSON.stringify(generateSchemaDiffs(), null, 2),
    { name: 'schema-diffs.json' });

  // Add intent analysis (if available)
  if (intentDrifts && intentDrifts.length > 0) {
    archive.append(JSON.stringify(intentDrifts, null, 2),
      { name: 'intent-analysis.json' });
  }

  // Add Hedera proof with HashScan link
  if (epoch && proof) {
    const hederaProof = {
      epoch,
      proof,
      verification: {
        hashscan_link: proof.link,
        mirror_api: `https://testnet.mirrornode.hedera.com/api/v1/topics/${proof.id.split('@')[0]}/messages/${proof.id.split('@')[1]}`,
      },
    };
    archive.append(JSON.stringify(hederaProof, null, 2),
      { name: 'hedera-proof.json' });
  }

  // Add Merkle tree for cryptographic verification
  if (epoch) {
    archive.append(JSON.stringify(epoch.merkle_tree, null, 2),
      { name: 'merkle-tree.json' });
  }

  // Add timeline HTML
  archive.append(generateTimelineHTML(epoch, proof, intentDrifts),
    { name: 'timeline.html' });

  // Add verification README
  archive.append(generateReadme(metadata, proof),
    { name: 'README.md' });

  archive.finalize();
}
```

---

## EPOCH MANAGER (MERKLE TREE BATCHING)

### Purpose

**Cost optimization**: Instead of submitting 100 artifacts × $0.0001 = $0.01, batch into a single Merkle root submission = $0.0001 (**99% savings**).

### Merkle Tree Construction

```typescript
private buildMerkleTree(artifacts: EpochArtifact[]): string[][] {
  // Leaf level: hash each artifact
  let currentLevel = artifacts.map(artifact =>
    hashString(JSON.stringify({
      id: artifact.id,
      hash: artifact.hash,
      eventType: artifact.eventType,
      timestamp: artifact.timestamp,
    }))
  );

  const tree: string[][] = [currentLevel];

  // Build tree bottom-up
  while (currentLevel.length > 1) {
    const nextLevel: string[] = [];

    for (let i = 0; i < currentLevel.length; i += 2) {
      if (i + 1 < currentLevel.length) {
        // Pair exists: hash(left + right)
        const combined = currentLevel[i] + currentLevel[i + 1];
        nextLevel.push(hashString(combined));
      } else {
        // Odd node: promote to next level
        nextLevel.push(currentLevel[i]);
      }
    }

    tree.push(nextLevel);
    currentLevel = nextLevel;
  }

  return tree;
}
```

### Inclusion Proof Generation

```typescript
generateMerkleProof(artifact: EpochArtifact, epoch: Epoch): number[] | null {
  // Find artifact index in leaf level
  const leafIndex = epoch.artifacts.findIndex(a =>
    a.id === artifact.id && a.hash === artifact.hash
  );

  if (leafIndex === -1) return null;

  const proofPath: number[] = [];
  let currentIndex = leafIndex;

  // Walk up tree, recording sibling indices
  for (let level = 0; level < epoch.merkle_tree.length - 1; level++) {
    const isRightNode = currentIndex % 2 === 1;
    const siblingIndex = isRightNode ? currentIndex - 1 : currentIndex + 1;

    proofPath.push(siblingIndex);
    currentIndex = Math.floor(currentIndex / 2);
  }

  return proofPath;
}
```

### Verification

```typescript
verifyArtifactInEpoch(
  artifact: EpochArtifact,
  epoch: Epoch,
  proofPath: number[]
): boolean {
  const artifactHash = hashString(JSON.stringify({
    id: artifact.id,
    hash: artifact.hash,
    eventType: artifact.eventType,
    timestamp: artifact.timestamp,
  }));

  let currentHash = artifactHash;

  // Walk up the tree using proof path
  for (let level = 0; level < proofPath.length; level++) {
    const siblingIndex = proofPath[level];
    const siblingHash = epoch.merkle_tree[level][siblingIndex];

    if (!siblingHash) return false;

    // Combine with sibling: hash(current + sibling)
    const combined = currentHash + siblingHash;
    currentHash = hashString(combined);
  }

  return currentHash === epoch.merkle_root;
}
```

### Cost Calculation

```typescript
calculateCostSavings(artifactCount: number, costPerTx: number = 0.0001): {
  individualCost: number;
  batchedCost: number;
  savings: number;
  savingsPct: number;
} {
  const individualCost = artifactCount * costPerTx;
  const batchedCost = costPerTx; // Single epoch submission
  const savings = individualCost - batchedCost;
  const savingsPct = (savings / individualCost) * 100;

  return { individualCost, batchedCost, savings, savingsPct };
}
```

**Example:**
- 100 artifacts individually: $0.01
- 100 artifacts batched: $0.0001
- Savings: $0.0099 (99%)

---

## HEDERA INTEGRATION ARCHITECTURE

### Two-Layer Design

**Layer 1: HederaClient (Low-Level Wrapper)**
- File: `src/utils/hederaClient.ts`
- Purpose: Thin wrapper around `@hashgraph/sdk`
- Responsibilities:
  - Read env vars (HEDERA_ACCOUNT_ID, HEDERA_PRIVATE_KEY, HEDERA_TOPIC_ID, HEDERA_NETWORK)
  - Initialize SDK client
  - Submit messages via `TopicMessageSubmitTransaction`
  - Return transaction ID format: `${topicId}@${sequenceNumber}`

**Layer 2: HederaBackend (Proof Backend)**
- File: `src/proof/HederaBackend.ts`
- Purpose: Implements `ProofBackend` interface
- Responsibilities:
  - Proof event formatting
  - Epoch batching integration
  - Generate `ProofRef` with HashScan links
  - Optional: Merkle root anchoring via `submitEpoch()`

### Proof Backend Factory

```typescript
// src/proof/index.ts
export function createProofBackend(backend: string): ProofBackend {
  switch (backend) {
    case 'hedera':
      return new HederaBackend();
    case 'git':
      return new GitBackend();
    case 'sigstore':
      return new SigstoreBackend();
    default:
      return new NoneBackend();
  }
}
```

### CLI Integration

```typescript
// Anchor command uses proof backend
const proofBackend = createProofBackend('hedera');
await proofBackend.initialize();

const event: ProofEvent = {
  nodeId: 'driftpack',
  eventType: 'created',
  hash: certificate.proof.hash,
  metadata: {
    repository: certificate.metadata.repository,
    breaking: certificate.drift.summary.breaking,
    intent: certificate.intent?.description,
  },
  timestamp: certificate.metadata.timestamp,
};

const ref = await proofBackend.record(event);

// Update certificate with proof
certificate.proof.backend = 'hedera';
certificate.proof.transactionId = ref.id;
certificate.proof.link = proofBackend.getLink(ref);
```

### HashScan Link Format

```typescript
getLink(ref: ProofRef): string {
  const [topicId, sequenceNum] = ref.id.split('@');
  const network = process.env.HEDERA_NETWORK || 'testnet';
  return `https://hashscan.io/${network}/transaction/${topicId}@${sequenceNum}`;
}
```

---

## COMPLETE TYPE SYSTEM

### Core Types (src/core/types.ts)

```typescript
export type NodeType = 'schema' | 'service' | 'api' | 'dto' | 'enum';
export type EdgeType = 'uses' | 'defines' | 'calls' | 'extends' | 'implements';

export interface GraphNode {
  id: string;                    // Format: "filePath:TypeName"
  type: NodeType;
  name: string;
  filePath: string;
  fileHash: string;              // SHA-256
  intent?: string;               // From @intent JSDoc
  metadata: Record<string, any>;
  properties?: PropertyInfo[];   // Field-level tracking
  lastModified: string;          // ISO 8601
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
  confidence: number;            // 0-1
  metadata?: {
    layer?: 'type_reference' | 'field_path';
    propertyName?: string;
    targetFieldPath?: string;    // e.g., "total.amount"
  };
}

export interface DependencyGraph {
  nodes: Map<string, GraphNode>;
  edges: Map<string, GraphEdge>;
  version: string;               // "1.1.0"
  lastCrawl: string;             // ISO 8601
}
```

### Diff Types (src/diff/SchemaDiffer.ts)

```typescript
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
  type: 'field_added' | 'field_removed' | 'field_type_changed' |
        'field_required_changed' | 'intent_changed' | 'enum_value_changed';
  path: string;
  oldValue?: any;
  newValue?: any;
  breaking: boolean;
  description: string;           // Human-readable
}
```

### Intent Drift Types (src/analysis/IntentDriftDetector.ts)

```typescript
export interface IntentDrift {
  nodeId: string;
  oldIntent: string;
  newIntent: string;
  similarity: number;            // 0-1
  isDrift: boolean;
  severity: 'high' | 'medium' | 'low';
  explanation: string;           // Auto-generated
}
```

### Certificate Types (src/export/DriftCertificate.ts)

```typescript
export interface DriftCertificate {
  version: string;               // "1.0.0"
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
    hash: string;                // SHA-256 of certificate (excluding proof section)
    algorithm: string;           // "sha256"
    backend: string;             // "none" | "git" | "hedera" | "sigstore"
    transactionId?: string;      // Hedera txID
    timestamp?: string;
    link?: string;               // HashScan URL
  };
}
```

### Epoch Types (src/proof/EpochManager.ts)

```typescript
export interface EpochArtifact {
  id: string;
  hash: string;
  eventType: string;
  timestamp: string;
  severity?: 'breaking' | 'warning' | 'info';
}

export interface Epoch {
  epoch_id: number;
  timestamp: string;
  artifacts: EpochArtifact[];
  merkle_root: string;
  merkle_tree: string[][];       // Bottom-up: [leaves, ..., root]
}
```

---

## GRAPH ENGINE (INCREMENTAL + BFS)

### Core Responsibilities

1. **SHA-256 File Hashing** - Detect changed files
2. **Map ↔ Object Serialization** - JSON persistence
3. **BFS Downstream Traversal** - Blast radius (max depth = 3)
4. **Recursive Provenance** - Upstream sources

### Implementation

```typescript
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

  /**
   * BFS downstream traversal (blast radius)
   */
  getDownstream(nodeId: string, maxDepth: number = 3): Array<{nodeId: string; distance: number; path: string[]}> {
    const visited = new Set<string>();
    const queue: Array<{id: string; distance: number; path: string[]}> = [
      {id: nodeId, distance: 0, path: [nodeId]}
    ];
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

      // Add dependents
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
   * Recursive provenance (upstream sources)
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
}
```

---

## TYPESCRIPT SCANNER (LAYER 0 + LAYER 1 EDGES)

### Supported Constructs

- `InterfaceDeclaration` → schema nodes
- `ClassDeclaration` → dto nodes
- `TypeAliasDeclaration` → schema nodes
- `EnumDeclaration` → enum nodes
- `ImportDeclaration` → dependency tracking

### Layer 0: Type-Level Edges

```typescript
// If OrderDto has property: trade: TradeDto
// Create edge: TradeDto → OrderDto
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
```

### Layer 1: Field-Path Edges

```typescript
// If OrderDto.total: Money
// And Money has { amount: number, currency: string }
// Create field-path edges:
// - Money:amount → OrderDto:total.amount
// - Money:currency → OrderDto:total.currency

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
```

### Base Type Extraction

Handles:
- `TradeDto[]` → `TradeDto`
- `Array<TradeDto>` → `TradeDto`
- `Record<string, TradeDto>` → `TradeDto`
- `TradeDto | null` → `TradeDto`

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

---

## CLI COMMANDS (11 TOTAL)

### 1. init

```bash
dotto init
```
- Creates empty `graph.json`
- Displays next steps

### 2. crawl

```bash
dotto crawl [--diff]
```
- Scans files matching patterns
- Incremental mode with `--diff` (SHA-256 hashing)
- Outputs: added/modified/removed/unchanged counts

### 3. scan (CRITICAL FOR CI)

```bash
dotto scan [--base <commit>]
```
- Git-aware drift detection
- Compares baseline vs HEAD
- Generates `drift.json` and `.dotto/driftpack.json`
- **Prompts for intent if breaking changes found (TTY mode)**
- **Reads DOTTO_INTENT env var (CI mode)**
- **Exit code 1 if breaking changes** (blocks CI)

### 4. impact

```bash
dotto impact <node-id> [--depth <number>]
```
- BFS blast radius analysis
- Groups by distance
- Shows confidence scores

### 5. why

```bash
dotto why <node-id>
```
- Provenance chain (upstream sources)
- Shows relationships

### 6. check

```bash
dotto check
```
- Compatibility checks across graph
- Detects: type changes, enum changes, intent drift

### 7. graph

```bash
dotto graph [-o <file>]
```
- Generates static HTML visualization
- Uses CDN React + ReactFlow UMD
- Color-coded by node type

### 8. proof (legacy)

```bash
dotto proof <node-id> [--proof <backend>]
```
- Record proof for individual node
- Backends: none|git|hedera|sigstore

### 9. anchor

```bash
dotto anchor [file] [--backend <backend>]
```
- Anchor drift certificate to Hedera
- Updates certificate with transaction ID
- Default backend: hedera

### 10. verify

```bash
dotto verify <tx-id>
```
- Verify certificate integrity (hash check)
- Display proof details
- Link to HashScan

### 11. serve

```bash
dotto serve [-p <port>]
```
- HTTP server for React viewer
- Default port: 5173
- Serves static assets from `dist/viewer`
- **Special JSON routes:**
  - `GET /graph.json` → repo root
  - `GET /drift.json` → repo root (fallback: `{ "diffs": [] }`)
  - `GET /driftpack.json` → `.dotto/driftpack.json` (fallback: `{}`)

---

## VIEWER (REACT + REACTFLOW)

### Tech Stack

- React 18.2
- ReactFlow 11.10
- Vite 5.0
- TypeScript

### Data Flow

```typescript
// 1. Fetch graph.json, drift.json, driftpack.json
const graphData = await fetch('/graph.json').then(r => r.json());
const driftData = await fetch('/drift.json').then(r => r.json());
const certificate = await fetch('/driftpack.json').then(r => r.json());

// 2. Create drift lookup map
const driftMap = new Map(driftData.diffs.map(d => [d.nodeId, d]));

// 3. Find breaking nodes
const breakingNodeIds = new Set(
  Array.from(driftMap.values())
    .filter(d => d.breaking)
    .map(d => d.nodeId)
);

// 4. Calculate upstream impact (blast radius)
const impactedNodeIds = new Set();
const findUpstream = (nodeId: string) => {
  edgesArray
    .filter(e => e.target === nodeId) // Find who uses this node
    .forEach(e => {
      if (!impactedNodeIds.has(e.source) && !breakingNodeIds.has(e.source)) {
        impactedNodeIds.add(e.source);
        findUpstream(e.source); // Recursive
      }
    });
};

breakingNodeIds.forEach(nodeId => findUpstream(nodeId));

// 5. Assign status
const artifacts = nodesArray.map(node => {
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
```

### Node Colors

```typescript
let nodeColor = '#10b981'; // green - verified
if (artifact.status === 'changed') nodeColor = '#3b82f6'; // blue - non-breaking
if (artifact.status === 'impacted') nodeColor = '#f59e0b'; // yellow - impacted
if (artifact.status === 'drifted') nodeColor = '#ef4444'; // red - breaking
```

### Certificate Dashboard

**Tab-based UI:**
1. **Graph Tab** - ReactFlow dependency visualization
2. **Certificate Tab** - Drift certificate details with:
   - Repository metadata
   - Drift summary (breaking/non-breaking counts)
   - Intent & approval
   - Cryptographic proof (hash, algorithm, backend)
   - Hedera proof status with HashScan link
   - Full list of schema changes

---

## EXAMPLE SCHEMAS (Bank-A Demo)

### TradeDto.ts

```typescript
/**
 * @intent Core trading position with price precision for conservative P&L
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

### ClearingDto.ts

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

### RiskDto.ts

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

## DEMO WORKFLOW (COMPLETE END-TO-END)

### 1. Install

```bash
npm install -g @natalietdg/dotto
```

### 2. Initialize Project

```bash
cd examples/bank-a
dotto init
dotto crawl
```

### 3. Make Breaking Change

**Edit `risk-engine/RiskDto.ts`:**
```typescript
// Change line 8:
// FROM:
calculation_id: string;

// TO:
calculation_id: number;
```

### 4. Scan for Drift

```bash
dotto scan
```

**Expected Output:**
```
📊 Schema Diff Report

⚠️  1 breaking change(s):

  ❌ RiskCalculationDto (modified)
     • Property "calculation_id" type changed from "string" to "number"

Why are you making this breaking change? (or press Enter to skip):
> Migrating to numeric IDs for 10x faster lookups in production database

Approved by (optional):
> tech-lead@bank-a.com

💾 Saved drift report to drift.json
📜 Saved drift certificate to .dotto/driftpack.json

❌ Breaking changes detected
```

**Exit code: 1** (blocks CI)

### 5. Anchor to Hedera

Create `.env`:
```bash
HEDERA_ACCOUNT_ID=0.0.YOUR_ACCOUNT
HEDERA_PRIVATE_KEY=YOUR_PRIVATE_KEY
HEDERA_TOPIC_ID=0.0.YOUR_TOPIC
HEDERA_NETWORK=testnet
```

```bash
dotto anchor
```

**Expected Output:**
```
⚓ Anchoring drift certificate to Hedera...

✓ Proof anchored to Hedera

  Transaction ID: 0.0.7224074@30
  Hash: aa3b99703cdab1f684ec6c197cad3c267282df4035aa1fb570323749432eded7
  Explorer: https://hashscan.io/testnet/transaction/0.0.7223674@1763466654.621477055
```

### 6. Verify Proof

```bash
dotto verify 0.0.7224074@30
```

**Expected Output:**
```
🔍 Verifying proof on Hedera...

✔ Certificate Integrity: Valid

📊 Proof Verification Report

  Local Hash:    aa3b99703cdab1f684ec6c197cad3c267282df4035aa1fb570323749432eded7
  Algorithm:     sha256
  Backend:       hedera
  Transaction:   0.0.7224074@30
  Timestamp:     2025-11-18T11:51:02.066Z
  Explorer:      https://hashscan.io/testnet/transaction/0.0.7223674@1763466654.621477055

✔ Proof Verified

The drift certificate is cryptographically signed and anchored on Hedera.
Immutability: Guaranteed ✓
```

### 7. View Dashboard

```bash
dotto serve
```

**Opens:** `http://localhost:5173`

**UI shows:**
- Red node: `RiskCalculationDto` (breaking change)
- Yellow nodes: Upstream dependents (impacted)
- Green nodes: No changes (verified)
- Click red node → Sidebar shows exact change (`string → number`)

### 8. Export Audit Pack

```bash
dotto export-audit --output audit-pack-2025-01-11.zip
```

**ZIP contains:**
- metadata.json
- schema-diffs.json
- intent-analysis.json
- impact-report.json
- hedera-proof.json
- merkle-tree.json
- dependency-graph.json
- timeline.html
- README.md

---

## PERFORMANCE TARGETS

- Parse 1000 files: **<2s** ✅
- Incremental update (20 files): **<500ms** ✅
- Impact analysis (depth 3): **<15ms** ✅
- Graph generation (500 nodes): **<95ms** ✅
- Intent similarity scoring: **<50ms per comparison** ✅

---

## CRITICAL SUCCESS FACTORS

### What Makes DoTTO Unique

1. **Intent as First-Class Citizen** - Not just types, but **meaning**
2. **Multi-Algorithm Similarity Scoring** - Jaccard + Cosine + Levenshtein ensemble
3. **3-Layer Reasoning** - Schema → Behavioral → Regulatory
4. **Merkle Tree Batching** - 99% cost savings on Hedera
5. **Regulator-Ready Exports** - One command → compliance pack

### What Gemini Must Understand

DoTTO is **not a diff tool**. It's a **semantic reasoning engine** that:
- Detects when code changes **violate intent**
- Maps schema changes to **regulatory risk**
- Creates **immutable proof** that can't be disputed
- Generates **audit-ready evidence** for compliance officers

### Example of Sophisticated Analysis

**Scenario:**
- Field renamed: `price_precision` → `decimal_places`
- Type unchanged: `number` → `number`
- Structural diff: **Non-breaking**

**DoTTO's Reasoning:**
1. **Schema Layer**: Type unchanged ✓
2. **Behavioral Layer**: Intent shifted from "conservative P&L safety" to "display formatting" ⚠️
3. **Regulatory Layer**: This affects risk model governance → Requires approval ❌

**Output:**
```json
{
  "structural_breaking": false,
  "semantic_drift": true,
  "severity": "high",
  "regulatory_flags": ["model_governance", "financial_reporting"],
  "recommended_action": "Require risk committee approval"
}
```

**Traditional tool would say**: ✅ Safe to merge
**DoTTO says**: ❌ Violates intent contract, blocks PR

---

## PACKAGE.JSON CONFIGURATIONS

### Root package.json

```json
{
  "name": "@natalietdg/dotto",
  "version": "1.1.2",
  "description": "Intent & Drift Reasoning Engine for Regulated Systems",
  "main": "dist/index.js",
  "types": "dist/index.d.ts",
  "bin": {
    "dotto": "./dist/cli/index.js"
  },
  "scripts": {
    "build": "tsc",
    "build-viewer": "node scripts/build-viewer.js",
    "prepublishOnly": "npm run build && npm run build-viewer"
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

### Viewer package.json

```json
{
  "name": "dotto-viewer",
  "private": true,
  "version": "1.1.0",
  "type": "module",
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

## COMPLETION CHECKLIST

Gemini must implement:

- ✅ **11 CLI commands** (init, crawl, scan, impact, why, check, graph, proof, anchor, verify, serve)
- ✅ **Intent Drift Detector** with multi-algorithm similarity scoring
- ✅ **Audit Pack Exporter** with ZIP generation and timeline HTML
- ✅ **Epoch Manager** with Merkle tree batching
- ✅ **Hedera Backend** with proof anchoring
- ✅ **TypeScript Scanner** with Layer 0 + Layer 1 edges
- ✅ **Schema Differ** with breaking/non-breaking classification
- ✅ **Drift Certificate** with SHA-256 hashing and verification
- ✅ **React Viewer** with 4-color status system and blast radius
- ✅ **Git Integration** for baseline comparison
- ✅ **Exit code 1** for breaking changes (CI integration)
- ✅ **TTY + CI mode** for intent capture
- ✅ **Example bank-a schemas** for demo

---

## FINAL INSTRUCTION TO GEMINI

You are building a **regulated-systems governance platform** that uses **AI-powered semantic analysis** to prevent production incidents and satisfy compliance requirements.

**This is not a diff tool.** This is a **reasoning engine** that:
1. Understands **intent** as a binding contract
2. Detects **semantic drift** even when types don't change
3. Maps changes to **regulatory risk**
4. Creates **immutable proofs** that can't be disputed
5. Generates **regulator-ready evidence** in one command

**Never hallucinate.** All analysis must be evidence-based.

**Prioritize correctness over speed.** A false negative (missed drift) is worse than a false positive.

**Design for compliance.** Every output should be auditable, verifiable, and immutable.

Build DoTTO exactly as specified. The financial industry depends on it.
