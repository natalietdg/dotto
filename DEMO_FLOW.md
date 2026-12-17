# Bank A Demo Flow

## Quick Demo (5 Commands)

```bash
# 1. Build the project
npm run build

# 2. Initialize and scan baseline
node dist/cli/index.js init
node dist/cli/index.js crawl examples/bank-a

# 3. Apply breaking change
node demo-runner/apply-drift.js

# 4. Detect drift
node dist/cli/index.js crawl examples/bank-a --diff
node dist/cli/index.js check

# 5. View in UI
./copy-to-viewer.sh
npm run dev
```

Open browser at `http://localhost:5173`

## What You'll See

### CLI Output
- 🔴 **Breaking changes**: `TradeDto.price_precision` → `decimal_places`
- 🟡 **Intent drift**: "floor to 2 decimals" → "bankers' rounding"
- 📊 **Blast radius**: 5 artifacts across 3 services
- 💰 **Potential loss**: $12M mis-settlement risk

### UI Visualization
- **Green nodes**: ✓ OK
- **Amber nodes**: ⚠ Intent drift
- **Red nodes**: ✗ Breaking change
- **Purple badge**: ✅ Verified on Hedera (mock for now)
- **Animated edges**: Show drift propagation

## With Real Hedera (Optional)

```bash
# 1. Create .env
cat > .env << EOF
HEDERA_ACCOUNT_ID=0.0.YOUR_ACCOUNT
HEDERA_PRIVATE_KEY=YOUR_KEY
HEDERA_TOPIC_ID=0.0.YOUR_TOPIC
HEDERA_NETWORK=testnet
EOF

# 2. Submit proof after detecting drift
node dist/cli/index.js proof examples/bank-a/trade-core/TradeDto.ts:TradeDto --proof hedera

# 3. Copy real proof to viewer
cp proof.json src/viewer/public/proof.json
```

## Restore Original

```bash
node demo-runner/apply-drift.js restore
```

## Key Points for Judges

1. **Innovation**: Intent drift detection via semantic similarity
2. **Feasibility**: Epoch batching = $3.50/year (not $365/year)
3. **Execution**: Working code, not vaporware
4. **Integration**: Real HCS submission (or mock for demo)
5. **Success**: Prevents $12M error in realistic scenario
6. **Validation**: Research-backed, no fake testimonials
7. **Pitch**: Version code, not truth
