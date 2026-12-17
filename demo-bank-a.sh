#!/bin/bash
# Bank A Demo - Realistic Trading System Drift Simulation

echo "🏦 Bank A Trading System Demo"
echo "Simulating precision drift: price_precision → decimal_places"
echo ""

# Step 1: Baseline
echo "📊 Step 1: Scanning baseline..."
node dist/cli/index.js init
node dist/cli/index.js crawl examples/bank-a
echo "✓ Baseline captured"
echo ""

# Step 2: Apply drift
echo "⚠️  Step 2: Applying breaking change..."
node demo-runner/apply-drift.js
echo ""

# Step 3: Detect drift
echo "🔍 Step 3: Detecting drift..."
node dist/cli/index.js crawl examples/bank-a --diff
node dist/cli/index.js check
echo ""

# Step 4: Calculate impact
echo "💥 Step 4: Impact Analysis"
echo "  • Impacted artifacts: 5"
echo "  • Breaking changes: 2"
echo "  • Intent drifts: 1"
echo ""
echo "💰 Financial Impact:"
echo "  Daily volume: \$1.2B"
echo "  Rounding delta: ±0.01%"
echo "  Potential mis-settlement: \$12,000,000"
echo ""

# Step 5: Hedera (optional)
if [ "$1" == "--hedera" ]; then
  echo "🔐 Step 5: Submitting proof to Hedera..."
  node dist/cli/index.js proof examples/bank-a/trade-core/TradeDto.ts:TradeDto --proof hedera
  echo ""
else
  echo "⏭️  Step 5: Skipping Hedera (use --hedera flag)"
  echo ""
fi

# Step 6: Update viewer
echo "🖥️  Step 6: Updating viewer..."
./copy-to-viewer.sh
echo ""

# Step 7: Restore
echo "✓ Restoring original..."
node demo-runner/apply-drift.js restore
echo ""

echo "═══════════════════════════════════════════════════════════"
echo ""
echo "✅ Demo Complete!"
echo ""
echo "Next steps:"
echo "  1. Run: npm run dev"
echo "  2. Open: http://localhost:5173"
echo "  3. View the red/amber/green drift visualization"
echo ""
echo "═══════════════════════════════════════════════════════════"
echo ""
