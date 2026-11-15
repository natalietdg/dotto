# DoTTO Landing Page Specifications

## Overview

A single-page marketing site to introduce DoTTO (Data Object Trace & Transparency Orchestrator) - an enterprise-grade schema dependency analysis tool that prevents breaking changes from silently breaking downstream services.

---

## Target Audience

| Segment | Pain Points | Key Messaging |
|---------|-------------|---------------|
| **Engineering Leads** | Breaking changes cause cascading failures across services | "Know exactly what breaks before you ship" |
| **Platform/API Teams** | No visibility into who depends on their schemas | "See your full dependency graph instantly" |
| **DevOps/SRE** | CI/CD lacks schema-aware validation | "Block breaking changes in CI automatically" |
| **Compliance Teams** | No audit trail for schema evolution | "Immutable proof of every change" |

---

## Page Structure

### 1. Hero Section

**Headline:**
"Stop Breaking Changes From Breaking Production"

**Subheadline:**
"DoTTO maps your schema dependencies, detects breaking changes before merge, and captures the intent behind every modification."

**CTA Buttons:**
- Primary: "Get Started" (links to installation/docs)
- Secondary: "View Demo" (links to interactive graph demo)

**Hero Visual:**
Animated dependency graph visualization showing:
- Schema nodes connecting across services
- A breaking change highlighted in red
- Downstream impact rippling through the graph

---

### 2. Problem Statement Section

**Headline:** "Schema Changes Shouldn't Be a Guessing Game"

**Three Problem Cards:**

1. **Silent Breakage**
   - Icon: Broken link
   - "A type change in one service breaks three others. You find out in production."

2. **No Audit Trail**
   - Icon: Question mark in folder
   - "Why was this field removed? Who approved it? No one knows."

3. **Manual Coordination**
   - Icon: Tangled threads
   - "Every schema change requires Slack threads and prayer."

---

### 3. Solution/Features Section

**Headline:** "Full Visibility Into Every Schema Change"

**Feature Grid (2x3):**

| Feature | Description | Visual |
|---------|-------------|--------|
| **Automatic Scanning** | Crawls TypeScript DTOs, interfaces, and OpenAPI specs. No manual tagging required. | File tree with highlighted schema files |
| **Breaking Change Detection** | Detects type changes, new required fields, removed enum values - anything that could break consumers. | Diff view with red highlights |
| **Impact Analysis** | BFS traversal shows exactly which services are affected, with confidence scores. | Blast radius visualization |
| **Intent Tracking** | Captures `@intent` comments and detects semantic drift even when types don't change. | Before/after intent comparison |
| **Interactive Graph** | Auto-generated React Flow visualization. Click any node to see dependencies. | Screenshot of graph UI |
| **CI/CD Integration** | GitHub Actions workflow blocks PRs with breaking changes. Exit code 1 = breaking. | GitHub PR check screenshot |

---

### 4. How It Works Section

**Headline:** "From Chaos to Clarity in 4 Steps"

**Timeline/Steps:**

```
1. INIT          2. CRAWL         3. CHECK         4. SHIP
   |                |                |                |
[graph.json] --> [Scan repos] --> [Detect drift] --> [Merge safely]
                                      |
                               [Block if breaking]
```

**Step Details:**

1. **Initialize** - `dotto init` creates your dependency graph
2. **Crawl** - Scans TypeScript and OpenAPI files, extracts schemas and relationships
3. **Check** - Compares against baseline, detects breaking changes and intent drift
4. **Ship** - Non-breaking changes merge; breaking changes require explicit approval

---

### 5. Code Example Section

**Headline:** "See It In Action"

**Tabbed Code Blocks:**

**Tab 1: Basic Scan**
```bash
$ dotto crawl --diff
Scanning 847 files...
Found 12 changed schemas

Breaking changes detected:
  - UserDTO: email field type changed (string -> string | null)

Downstream impact:
  - AuthService (direct dependency)
  - NotificationService (2 hops)
  - BillingService (2 hops)

Exit code: 1 (breaking changes found)
```

**Tab 2: Impact Analysis**
```bash
$ dotto impact UserDTO

Blast Radius for UserDTO:
----------------------------------------
Depth 1 (confidence: 0.95):
  - AuthService.authenticate()
  - ProfileController.getUser()

Depth 2 (confidence: 0.85):
  - NotificationService.sendWelcome()
  - BillingService.createInvoice()

Total affected: 4 downstream consumers
```

**Tab 3: Intent Tracking**
```typescript
// Before
/** @intent User's primary email for authentication */
email: string;

// After
/** @intent User's contact email (nullable for OAuth users) */
email: string | null;

// DoTTO detects:
// - Type change: string -> string | null (BREAKING)
// - Intent drift: 0.42 similarity (SIGNIFICANT)
```

---

### 6. Proof Backends Section (Enterprise Feature)

**Headline:** "Immutable Proof for Regulated Industries"

**Backend Options:**

| Backend | Use Case | Trust Level |
|---------|----------|-------------|
| **None** | Development, small teams | Local only |
| **Git** | Most teams | Signed commits |
| **Hedera** | Finance, healthcare, compliance | Blockchain consensus |
| **Sigstore** | Open source, supply chain | Cryptographic signing |

**Hedera Callout Box:**
> "For regulated industries, DoTTO anchors every schema change to Hedera Consensus Service - creating immutable, timestamped proof that can't be altered or disputed."

---

### 7. Integration Section

**Headline:** "Works Where You Work"

**Integration Logos/Cards:**
- GitHub Actions (with workflow snippet)
- GitLab CI
- Pre-commit hooks
- Slack notifications (coming soon)

**GitHub Actions Example:**
```yaml
- name: Schema Check
  run: |
    npx @natalietdg/dotto crawl --diff
    npx @natalietdg/dotto check
  # Fails PR if breaking changes detected
```

---

### 8. Performance Stats Section

**Headline:** "Built for Scale"

**Stats Grid:**
- **< 2s** - Parse 1,000 files
- **< 500ms** - Incremental updates (20 files)
- **< 15ms** - Impact analysis at depth 3
- **0** - Runtime dependencies for graph viewer

---

### 9. Quick Start Section

**Headline:** "Up and Running in 60 Seconds"

**Installation:**
```bash
# Install globally
npm install -g @natalietdg/dotto

# Or use npx (no install required)
npx @natalietdg/dotto --help
```

**Quick Start Example:**
```bash
# 1. Navigate to your project with TypeScript DTOs or OpenAPI specs
cd your-project

# 2. Initialize dotto (creates .dotto/ directory and graph.json)
dotto init

# 3. Crawl your codebase to build the dependency graph
dotto crawl

# 4. View the interactive dependency graph
dotto graph
open graph.html

# 5. Check for breaking changes against main branch
dotto scan --base origin/main

# 6. Analyze impact of a specific schema
dotto impact UserDTO

# 7. See why a schema exists (provenance)
dotto why PaymentDto
```

**What Gets Scanned:**
```
Automatically detects:
├── **/*.dto.ts          # TypeScript DTOs
├── **/*.schema.ts       # Schema files
├── **/*.interface.ts    # Interface definitions
├── **/*.openapi.json    # OpenAPI specs
├── **/*.openapi.yaml
├── **/*.swagger.json    # Swagger specs
└── **/*.swagger.yml
```

**CLI Commands Reference:**

| Command | Description |
|---------|-------------|
| `dotto init` | Initialize dotto in current directory |
| `dotto crawl` | Scan codebase and build dependency graph |
| `dotto crawl --diff` | Incremental scan (changed files only) |
| `dotto scan --base <commit>` | Git-aware change detection |
| `dotto impact <node-id>` | Analyze downstream impact |
| `dotto why <node-id>` | Show provenance chain |
| `dotto check` | Run compatibility checks |
| `dotto graph` | Generate HTML visualization |
| `dotto anchor` | Anchor to Hedera blockchain |
| `dotto verify <tx-id>` | Verify proof on Hedera |

---

### 10. Open Source Section

**Headline:** "Free, Open, Extensible"

**Key Points:**
- MIT Licensed
- TypeScript native
- Pluggable proof backends
- Active development

**GitHub Star Button** + **NPM Install Badge**

```bash
npm install -g @natalietdg/dotto
```

**Repository:** [github.com/natalietdg/dotto](https://github.com/natalietdg/dotto)

---

### 11. CTA Footer Section

**Headline:** "Stop Guessing. Start Knowing."

**Subtext:** "Add DoTTO to your CI pipeline in 5 minutes."

**CTA Buttons:**
- Primary: "Read the Docs"
- Secondary: "Star on GitHub"

---

## Design Guidelines

### Color Palette

| Color | Hex | Usage |
|-------|-----|-------|
| Primary Blue | `#2563EB` | CTAs, links, highlights |
| Dark Navy | `#1E293B` | Headers, text |
| Success Green | `#10B981` | Non-breaking indicators |
| Breaking Red | `#EF4444` | Breaking change highlights |
| Warning Amber | `#F59E0B` | Intent drift warnings |
| Background | `#F8FAFC` | Page background |
| Card White | `#FFFFFF` | Card backgrounds |

### Typography

- **Headlines:** Inter Bold, 48px/36px/24px
- **Body:** Inter Regular, 16px/18px line-height 1.6
- **Code:** JetBrains Mono, 14px

### Visual Style

- Clean, minimal design
- Generous whitespace
- Subtle shadows on cards (0 4px 6px rgba(0,0,0,0.1))
- Graph visualizations use React Flow aesthetic
- Icons: Lucide or Heroicons (outline style)

---

## Interactive Elements

### 1. Live Graph Demo
- Embedded React Flow component
- Pre-loaded with example `bank-a` scenario
- Users can click nodes to see details
- Demonstrates impact analysis visually

### 2. Terminal Animation
- Animated typing effect for CLI examples
- Shows real command output
- Pauses on important lines

### 3. Comparison Slider
- Before/after schema comparison
- Drag slider to reveal breaking changes
- Highlights diff in red/green

---

## SEO Metadata

```html
<title>DoTTO - Schema Dependency Analysis & Breaking Change Detection</title>
<meta name="description" content="Prevent breaking changes from reaching production. DoTTO scans your TypeScript and OpenAPI schemas, maps dependencies, and blocks breaking changes in CI.">
<meta name="keywords" content="schema validation, breaking changes, API compatibility, TypeScript, OpenAPI, dependency graph, CI/CD">
```

---

## Technical Requirements

- **Framework:** Next.js or Astro (static export)
- **Styling:** Tailwind CSS
- **Animations:** Framer Motion
- **Graph Component:** React Flow (for demo)
- **Analytics:** Plausible or Fathom (privacy-focused)
- **Deployment:** Vercel or GitHub Pages

---

## Page Sections Summary

1. Hero (headline + CTA + visual)
2. Problem Statement (3 pain points)
3. Features (6 feature cards)
4. How It Works (4-step flow)
5. Code Examples (tabbed terminal)
6. Proof Backends (enterprise feature)
7. Integrations (CI/CD platforms)
8. Performance Stats (4 metrics)
9. Quick Start (installation + CLI reference)
10. Open Source (MIT + GitHub link)
11. CTA Footer (final conversion)

---

## Success Metrics

- GitHub stars increase
- NPM weekly downloads
- Time on page > 2 minutes
- Demo interaction rate > 30%
- Docs click-through rate > 15%
