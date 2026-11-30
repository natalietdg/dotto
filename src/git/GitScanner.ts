/**
 * Git Integration
 * Compare schema changes between commits
 */

import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { GraphEngine } from '../graph/GraphEngine';
import { Crawler, loadIncludeGlobs } from '../scanner/Crawler';
import { SchemaDiffer, SchemaDiff } from '../diff/SchemaDiffer';
import { GraphNode } from '../core/types';

export interface GitComparisonResult {
  baseCommit: string;
  headCommit: string;
  diffs: SchemaDiff[];
  filesChanged: string[];
  schemaFilesScanned?: number;
}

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
   * Crawl `dir` (a checkout) into a throwaway graph and return its nodes.
   * Globs come from the caller's working tree so an uncommitted .dotto/config.json applies.
   */
  private async crawlDirectory(
    dir: string,
    patterns: string[],
    onUnreadableFile?: (relativePath: string, error: Error) => void
  ): Promise<{ nodes: Map<string, GraphNode>; filesScanned: number }> {
    const graphDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dotto-graph-'));
    const originalCwd = process.cwd();
    try {
      // Scanners name nodes relative to process.cwd()
      process.chdir(dir);
      const engine = new GraphEngine(path.join(graphDir, 'graph.json'));
      const result = await new Crawler(engine).crawl({ patterns, onUnreadableFile });
      return {
        nodes: new Map(engine.getAllNodes().map(n => [n.id, n])),
        filesScanned: result.filesScanned,
      };
    } finally {
      process.chdir(originalCwd);
      fs.rmSync(graphDir, { recursive: true, force: true });
    }
  }

  /**
   * Crawl `commit` in a temporary `git worktree`; the caller's checkout is never touched.
   */
  private async crawlCommit(
    commit: string,
    patterns: string[],
    onUnreadableFile?: (relativePath: string, error: Error) => void
  ): Promise<{ nodes: Map<string, GraphNode>; filesScanned: number }> {
    const worktreeDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'dotto-worktree-')));
    // Hooks off: a post-checkout hook must not run for a throwaway checkout
    this.runGit(['-c', 'core.hooksPath=/dev/null', 'worktree', 'add', '--quiet', '--detach', worktreeDir, commit]);
    try {
      // Same subfolder of the repo as the caller's cwd, so node ids match
      const subfolder = this.runGit(['rev-parse', '--show-prefix']);
      return await this.crawlDirectory(path.join(worktreeDir, subfolder), patterns, onUnreadableFile);
    } finally {
      this.removeWorktree(worktreeDir);
    }
  }

  private removeWorktree(worktreeDir: string): void {
    try {
      this.runGit(['worktree', 'remove', '--force', worktreeDir]);
    } catch {
      // Fall back to deleting the folder; prune drops git's record of it
      fs.rmSync(worktreeDir, { recursive: true, force: true });
      try { this.runGit(['worktree', 'prune']); } catch { /* best effort */ }
    }
  }

  /**
   * Base side of a comparison. A file that no longer parses at base is
   * treated as absent (its types count as added), so the PR that fixes it can pass.
   */
  private async crawlBase(commit: string, patterns: string[]) {
    return this.crawlCommit(commit, patterns, (relativePath, error) => {
      console.warn(`Warning: ${relativePath} could not be read at base ${commit.substring(0, 8)}; treating it as absent (${error.message.split('\n')[0]})`);
    });
  }

  /**
   * Compare schemas between two commits
   */
  async compareCommits(baseCommit: string, headCommit: string = 'HEAD'): Promise<GitComparisonResult> {
    return this.scanCommitRange(baseCommit, headCommit);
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
    
    const patterns = loadIncludeGlobs(this.repoPath);
    const base = await this.crawlBase(baseCommit, patterns);
    const head = await this.crawlCommit(headCommit, patterns);
    
    const diffs = new SchemaDiffer().diffMany(base.nodes, head.nodes);
    return { baseCommit, headCommit, diffs, filesChanged, schemaFilesScanned: head.filesScanned };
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
    
    const patterns = loadIncludeGlobs(this.repoPath);
    const base = await this.crawlBase(headCommit, patterns);
    // The working tree is only read, never stashed or checked out
    const head = await this.crawlDirectory(this.repoPath, patterns);
    const diffs = new SchemaDiffer().diffMany(base.nodes, head.nodes);
    
    return {
      baseCommit: headCommit,
      headCommit: 'working-directory',
      diffs,
      filesChanged,
      schemaFilesScanned: head.filesScanned,
    };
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
