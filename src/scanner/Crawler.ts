/**
 * Orchestrates file scanning and graph updates
 * Implements incremental crawling with diff detection
 */

import fg from 'fast-glob';
import * as fs from 'fs';
import * as path from 'path';
import { GraphEngine } from '../graph/GraphEngine';
import { TypeScriptScanner } from './TypeScriptScanner';
import { OpenAPIScanner } from './OpenAPIScanner';
import { CrawlResult, GraphNode } from '../core/types';

export const DEFAULT_INCLUDE_GLOBS = [
  '**/*.dto.ts',
  '**/*Dto.ts',
  '**/*.schema.ts',
  '**/*Schema.ts',
  '**/*.interface.ts',
  '**/*Interface.ts',
  '**/*.model.ts',
  '**/*.entity.ts',
  '**/*.types.ts',
  '**/types.ts',
  '**/*.openapi.{json,yaml,yml}',
  '**/*.swagger.{json,yaml,yml}',
  '**/openapi.{json,yaml,yml}',
];

const CONFIG_PATH = path.join('.dotto', 'config.json');

/**
 * Include globs from .dotto/config.json {"include": [...]}, else the defaults.
 */
export function loadIncludeGlobs(cwd: string = process.cwd()): string[] {
  const configPath = path.join(cwd, CONFIG_PATH);
  if (!fs.existsSync(configPath)) return DEFAULT_INCLUDE_GLOBS;
  
  const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
  const include = config.include;
  if (include === undefined) return DEFAULT_INCLUDE_GLOBS;
  if (!Array.isArray(include) || include.some((g: unknown) => typeof g !== 'string')) {
    throw new Error(`${CONFIG_PATH}: "include" must be an array of glob strings`);
  }
  return include;
}

export class Crawler {
  private graphEngine: GraphEngine;
  private tsScanner: TypeScriptScanner;
  private apiScanner: OpenAPIScanner;
  
  constructor(graphEngine: GraphEngine) {
    this.graphEngine = graphEngine;
    this.tsScanner = new TypeScriptScanner();
    this.tsScanner.setGraphEngine(graphEngine); // Enable field-level tracking
    this.apiScanner = new OpenAPIScanner();
  }
  
  /**
   * onUnreadableFile: called instead of throwing when a file fails to parse;
   * the file then contributes no nodes.
   */
  async crawl(options: {
    diff?: boolean;
    patterns?: string[];
    onUnreadableFile?: (relativePath: string, error: Error) => void;
  } = {}): Promise<CrawlResult> {
    const startTime = Date.now();
    const patterns = options.patterns || loadIncludeGlobs();
    
    const files = await fg(patterns, {
      ignore: ['node_modules/**', '**/node_modules/**', 'dist/**', '.git/**'],
      absolute: true,
    });
    
    const added: GraphNode[] = [];
    const modified: GraphNode[] = [];
    const removed: string[] = [];
    let unchanged = 0;
    
    // Track existing nodes
    const existingNodeIds = new Set(this.graphEngine.getAllNodes().map(n => n.id));
    const processedNodeIds = new Set<string>();
    
    for (const file of files) {
      const fileHash = this.graphEngine.computeFileHash(file);
      
      let scanResult: { nodes: GraphNode[]; edges: any[] };
      
      try {
        if (file.match(/\.(json|yaml|yml)$/)) {
          scanResult = await this.apiScanner.scan(file, fileHash);
        } else {
          scanResult = this.tsScanner.scan(file, fileHash);
        }
      } catch (error) {
        if (!options.onUnreadableFile) throw error;
        options.onUnreadableFile(path.relative(process.cwd(), file), error as Error);
        continue;
      }
      
      for (const node of scanResult.nodes) {
        processedNodeIds.add(node.id);
        
        if (options.diff && !this.graphEngine.hasNodeChanged(node.id, fileHash)) {
          unchanged++;
          continue;
        }
        
        const existing = this.graphEngine.getNode(node.id);
        if (existing) {
          modified.push(node);
        } else {
          added.push(node);
        }
        
        this.graphEngine.addNode(node);
      }
      
      for (const edge of scanResult.edges) {
        this.graphEngine.addEdge(edge);
      }
    }
    
    // Find removed nodes
    for (const nodeId of existingNodeIds) {
      if (!processedNodeIds.has(nodeId)) {
        removed.push(nodeId);
        this.graphEngine.removeNode(nodeId);
      }
    }
    
    this.graphEngine.updateLastCrawl();
    this.graphEngine.saveGraph();
    
    const duration = Date.now() - startTime;
    
    return {
      added,
      modified,
      removed,
      unchanged,
      duration,
      filesScanned: files.length,
    };
  }
}
