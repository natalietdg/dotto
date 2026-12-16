/**
 * Git Integration
 * Compare schema changes between commits
 */

import { execFileSync } from 'child_process';
import * as fs from 'fs';
import { GraphEngine } from '../graph/GraphEngine';
import { Crawler } from '../scanner/Crawler';
import { SchemaDiffer, SchemaDiff } from '../diff/SchemaDiffer';
import { GraphNode } from '../core/types';

export interface GitComparisonResult {
  baseCommit: string;
  headCommit: string;
  diffs: SchemaDiff[];
  filesChanged: string[];
  schemaFilesScanned?: number;
}

const BASELINE_GRAPH_PATH = '.dotto-baseline.json';
const HEAD_GRAPH_PATH = '.dotto-head.json';

export class GitScanner {
  private repoPath: string;
  
  constructor(repoPath: string = process.cwd()) {
    this.repoPath = repoPath;
  }

  /**
   * Run git with an argument array (no shell), returning trimmed stdout.
   * Throws with git's stderr on failure.
   */
  private runGit(args: string[]): string {
    try {
      return execFileSync('git', args, {
        cwd: this.repoPath,
        encoding: 'utf-8',
        stdio: ['ignore', 'pipe', 'pipe'],
      }).trim();
    } catch (error) {
      const stderr = String((error as { stderr?: string }).stderr || '').trim();
      throw new Error(`git ${args.join(' ')} failed${stderr ? `: ${stderr}` : ''}`);
    }
  }

  /**
   * Resolve a ref to a commit sha, or throw a message the user can act on.
   */
  verifyCommit(ref: string): string {
    if (!ref || ref.trim() === '') {
      throw new Error('No base commit given. Pass --base <ref>, e.g. --base origin/main');
    }
    if (ref.startsWith('-')) {
      throw new Error(`Invalid base ref "${ref}"`);
    }
    try {
      return this.runGit(['rev-parse', '--verify', '--quiet', `${ref}^{commit}`]);
    } catch {
      throw new Error(
        `Base commit "${ref}" not found in this clone. ` +
        'In CI, fetch full history (actions/checkout with fetch-depth: 0) so the base branch is available.'
      );
    }
  }
  
  /**
   * Get current git commit hash
   */
  getCurrentCommit(): string {
    try {
      return this.runGit(['rev-parse', 'HEAD']);
    } catch (error) {
      throw new Error('Not a git repository or git not available');
    }
  }
  
  /**
   * Get list of changed files between two commits
   */
  getChangedFiles(baseCommit: string, headCommit: string = 'HEAD'): string[] {
    try {
      const output = this.runGit(['diff', '--name-only', baseCommit, headCommit, '--']);
      
      return output
        .split('\n')
        .filter(f => f.trim().length > 0)
        .filter(f => this.isSchemaFile(f));
    } catch (error) {
      throw new Error(`Failed to get changed files: ${error}`);
    }
  }
  
  /**
   * Check if file is a schema file
   */
  private isSchemaFile(filePath: string): boolean {
    // Which files hold schemas is decided by the crawler's include globs.
    return /\.(ts|tsx|json|yaml|yml)$/i.test(filePath);
  }
  
  /**
   * Get file content at specific commit
   */
  getFileAtCommit(filePath: string, commit: string): string | null {
    try {
      return this.runGit(['show', `${commit}:${filePath}`]);
    } catch (error) {
      return null; // File didn't exist at that commit
    }
  }
  
  /**
   * Crawl the working tree into a fresh temp graph and return its nodes.
   */
  private async crawlSnapshot(graphPath: string): Promise<{ nodes: Map<string, GraphNode>; filesScanned: number }> {
    this.removeTempGraph(graphPath);
    const engine = new GraphEngine(graphPath);
    const result = await new Crawler(engine).crawl();
    return {
      nodes: new Map(engine.getAllNodes().map(n => [n.id, n])),
      filesScanned: result.filesScanned,
    };
  }

  private removeTempGraph(graphPath: string): void {
    if (fs.existsSync(graphPath)) fs.unlinkSync(graphPath);
  }

  private removeTempGraphs(): void {
    try {
      this.removeTempGraph(BASELINE_GRAPH_PATH);
      this.removeTempGraph(HEAD_GRAPH_PATH);
    } catch {
      // Temp files are best-effort cleanup
    }
  }

  /**
   * Compare schemas between two commits
   */
  async compareCommits(baseCommit: string, headCommit: string = 'HEAD'): Promise<GitComparisonResult> {
    const filesChanged = this.getChangedFiles(baseCommit, headCommit);
    
    try {
      const base = await this.crawlSnapshot(BASELINE_GRAPH_PATH);
      const head = await this.crawlSnapshot(HEAD_GRAPH_PATH);
      const diffs = new SchemaDiffer().diffMany(base.nodes, head.nodes);
      return { baseCommit, headCommit, diffs, filesChanged, schemaFilesScanned: head.filesScanned };
    } finally {
      this.removeTempGraphs();
    }
  }
  
  /**
   * Compare two commits or branches
   */
  async scanCommitRange(baseRef: string, headRef: string): Promise<GitComparisonResult> {
    const baseCommit = this.verifyCommit(baseRef);
    const headCommit = this.verifyCommit(headRef);
    
    console.log(`Comparing ${baseRef} (${baseCommit.substring(0, 8)}) → ${headRef} (${headCommit.substring(0, 8)})`);
    
    const filesChanged = this.getChangedFilesBetweenCommits(baseCommit, headCommit);
    
    if (filesChanged.length === 0) {
      return { baseCommit, headCommit, diffs: [], filesChanged: [], schemaFilesScanned: 0 };
    }
    
    // Restore target: the branch name, or the sha when HEAD is detached
    const currentBranch = this.getCurrentBranch();
    const restoreRef = currentBranch === 'HEAD' ? this.getCurrentCommit() : currentBranch;
    
    try {
      this.runGit(['checkout', '--quiet', baseCommit]);
      const base = await this.crawlSnapshot(BASELINE_GRAPH_PATH);
      
      this.runGit(['checkout', '--quiet', headCommit]);
      const head = await this.crawlSnapshot(HEAD_GRAPH_PATH);
      
      const diffs = new SchemaDiffer().diffMany(base.nodes, head.nodes);
      return { baseCommit, headCommit, diffs, filesChanged, schemaFilesScanned: head.filesScanned };
    } finally {
      this.removeTempGraphs();
      this.runGit(['checkout', '--quiet', restoreRef]);
    }
  }
  
  /**
   * Compare current working directory against last commit
   */
  async scanUncommittedChanges(): Promise<GitComparisonResult> {
    const headCommit = this.getCurrentCommit();
    
    const filesChanged = this.getWorkingDirectoryChanges();
    
    if (filesChanged.length === 0) {
      return {
        baseCommit: headCommit,
        headCommit: 'working-directory',
        diffs: [],
        filesChanged: [],
        schemaFilesScanned: 0,
      };
    }
    
    // Stash current changes temporarily
    const hasStash = this.stashChanges();
    let stashRestored = false;
    
    try {
      // Scan baseline (HEAD - committed version)
      const base = await this.crawlSnapshot(BASELINE_GRAPH_PATH);
      
      if (hasStash) {
        this.unstashChanges();
        stashRestored = true;
      }
      
      const head = await this.crawlSnapshot(HEAD_GRAPH_PATH);
      const diffs = new SchemaDiffer().diffMany(base.nodes, head.nodes);
      
      return {
        baseCommit: headCommit,
        headCommit: 'working-directory',
        diffs,
        filesChanged,
        schemaFilesScanned: head.filesScanned,
      };
    } finally {
      this.removeTempGraphs();
      if (hasStash && !stashRestored) {
        this.unstashChanges();
      }
    }
  }
  
  /**
   * Get current branch name
   */
  getCurrentBranch(): string {
    try {
      return this.runGit(['rev-parse', '--abbrev-ref', 'HEAD']);
    } catch (error) {
      return 'HEAD';
    }
  }
  
  /**
   * Get repository name from git remote
   */
  getRepositoryName(): string {
    try {
      const remote = this.runGit(['config', '--get', 'remote.origin.url']);
      // Extract repo name from URL (e.g., git@github.com:user/repo.git -> user/repo)
      const match = remote.match(/[:/]([^/]+\/[^/]+?)(\.git)?$/);
      return match ? match[1] : 'unknown';
    } catch (error) {
      return 'unknown';
    }
  }
  
  /**
   * Get changed files between two commits. Throws if git diff fails.
   */
  private getChangedFilesBetweenCommits(baseCommit: string, headCommit: string): string[] {
    return this.runGit(['diff', '--name-only', baseCommit, headCommit, '--'])
      .split('\n')
      .filter(f => f.trim())
      .filter(f => this.isSchemaFile(f));
  }
  
  /**
   * Stash current changes
   */
  private stashChanges(): boolean {
    try {
      this.runGit(['stash', 'push', '-u', '-m', 'dotto-temp-scan']);
      return true;
    } catch (error) {
      return false;
    }
  }
  
  /**
   * Unstash changes
   */
  private unstashChanges(): void {
    try {
      this.runGit(['stash', 'pop']);
    } catch (error) {
      console.warn('Warning: Failed to restore stashed changes');
    }
  }
  
  /**
   * Get files changed in working directory (uncommitted)
   */
  private getWorkingDirectoryChanges(): string[] {
    return this.runGit(['diff', '--name-only', 'HEAD', '--'])
      .split('\n')
      .filter(f => f.trim().length > 0)
      .filter(f => this.isSchemaFile(f));
  }
  
  /**
   * Get commit message
   */
  getCommitMessage(commit: string): string {
    try {
      return this.runGit(['log', '-1', '--pretty=%B', commit, '--']);
    } catch (error) {
      return '';
    }
  }
  
  /**
   * Get commit author
   */
  getCommitAuthor(commit: string): string {
    try {
      return this.runGit(['log', '-1', '--pretty=%an', commit, '--']);
    } catch (error) {
      return '';
    }
  }
  
  /**
   * Check if working directory is clean
   */
  isWorkingDirectoryClean(): boolean {
    try {
      return this.runGit(['status', '--porcelain']).length === 0;
    } catch (error) {
      return false;
    }
  }
}
