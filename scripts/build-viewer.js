#!/usr/bin/env node
/**
 * Build the viewer for production
 */

const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const viewerDir = path.join(__dirname, '../src/viewer');
const outputDir = path.join(__dirname, '../dist/viewer');

console.log('📦 Building viewer for production...');

// Check if viewer directory exists
if (!fs.existsSync(viewerDir)) {
  console.error('❌ Viewer directory not found');
  process.exit(1);
}

// Install dependencies if needed
const nodeModulesPath = path.join(viewerDir, 'node_modules');
if (!fs.existsSync(nodeModulesPath)) {
  console.log('📥 Installing viewer dependencies...');
  execSync('npm install', { cwd: viewerDir, stdio: 'inherit' });
}

// Build the viewer
console.log('🔨 Building viewer...');
try {
  execSync('npm run build', { cwd: viewerDir, stdio: 'inherit' });
  console.log(`✅ Viewer built successfully to ${outputDir}`);
} catch (error) {
  console.error('❌ Failed to build viewer');
  process.exit(1);
}
