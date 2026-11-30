#!/usr/bin/env node
// Builds dist/, then runs `dotto scan` on throwaway git repos and checks drift.json + exit codes.
// Run: node test/run.mjs   (fixtures go in DOTTO_FIXTURE_DIR, or a fresh OS temp dir)

import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cliPath = path.join(repoRoot, 'dist', 'cli', 'index.js');
const fixtureRoot = process.env.DOTTO_FIXTURE_DIR
  ? path.resolve(process.env.DOTTO_FIXTURE_DIR)
  : fs.mkdtempSync(path.join(os.tmpdir(), 'dotto-test-'));

const build = spawnSync(path.join(repoRoot, 'node_modules', '.bin', 'tsc'), [], { cwd: repoRoot, encoding: 'utf-8' });
if (build.status !== 0) {
  console.error(build.stdout, build.stderr);
  process.exit(1);
}

// ---------- fixture helpers ----------

function git(cwd, ...args) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf-8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
}

function writeFiles(dir, files) {
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(dir, rel);
    if (content === null) { fs.rmSync(full, { force: true }); continue; }
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
  }
}

// Repo with a base commit on main and a head commit on branch feature
function makeRepo(name, baseFiles, headFiles, untracked = {}) {
  const dir = path.join(fixtureRoot, name);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.email', 'test@example.com');
  git(dir, 'config', 'user.name', 'test');
  git(dir, 'config', 'commit.gpgsign', 'false');
  writeFiles(dir, baseFiles);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'base');
  git(dir, 'checkout', '-q', '-b', 'feature');
  writeFiles(dir, headFiles);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '--allow-empty', '-m', 'head');
  writeFiles(dir, untracked);
  return dir;
}

function dotto(dir, ...args) {
  fs.rmSync(path.join(dir, 'drift.json'), { force: true });
  const r = spawnSync('node', [cliPath, ...args], { cwd: dir, encoding: 'utf-8', stdin: 'ignore' });
  const driftPath = path.join(dir, 'drift.json');
  return {
    code: r.status,
    out: r.stdout + r.stderr,
    drift: fs.existsSync(driftPath) ? JSON.parse(fs.readFileSync(driftPath, 'utf-8')) : null,
  };
}

const scan = (dir, base = 'main') => dotto(dir, 'scan', '--base', base);
const changesOf = (drift) => drift.diffs.flatMap(d => d.changes.map(c => ({ ...c, node: d.name })));

// ---------- assertions ----------

let passed = 0;
const failures = [];
function check(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  ok   ${name}`);
  } catch (e) {
    failures.push(name);
    console.log(`  FAIL ${name}\n       ${e.message}`);
  }
}
function assert(cond, msg) { if (!cond) throw new Error(msg); }
function eq(actual, expected, msg) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${msg}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

const ORDER = (body) => `export class OrderDto {\n${body}\n}\n`;

// ---------- cases ----------

console.log(`fixtures: ${fixtureRoot}\n`);

check('#3 #8 field removed: exit 1, string oldValue, headCommit is HEAD sha', () => {
  const dir = makeRepo('field_removed',
    { 'src/OrderDto.ts': ORDER('  id: string;\n  currency: string;') },
    { 'src/OrderDto.ts': ORDER('  id: string;') });
  const r = scan(dir);
  eq(r.code, 1, 'exit code');
  const [c] = changesOf(r.drift);
  eq([c.type, c.oldValue, c.required, c.breaking], ['field_removed', 'string', true, true], 'change');
  eq(r.drift.headCommit, git(dir, 'rev-parse', 'HEAD'), 'headCommit');
  eq(git(dir, 'rev-parse', '--abbrev-ref', 'HEAD'), 'feature', 'branch restored');
});

check('#8 required field added: newValue is the type string', () => {
  const dir = makeRepo('required_field_added',
    { 'src/OrderDto.ts': ORDER('  id: string;') },
    { 'src/OrderDto.ts': ORDER('  id: string;\n  qty: number;') });
  const r = scan(dir);
  eq(r.code, 1, 'exit code');
  const [c] = changesOf(r.drift);
  eq([c.type, c.newValue, c.required], ['field_added', 'number', true], 'change');
});

check('#34 comment-only edit: exit 0, no diffs, "No schema changes" once', () => {
  const dir = makeRepo('comment_only',
    { 'src/OrderDto.ts': ORDER('  id: string;') },
    { 'src/OrderDto.ts': '// reformatted\n' + ORDER('  id: string;') });
  const r = scan(dir);
  eq(r.code, 0, 'exit code');
  eq(r.drift.diffs, [], 'diffs');
  eq((r.out.match(/No schema changes/g) || []).length, 1, '"No schema changes" count');
});

check('#34 untouched sibling type in an edited file is not reported', () => {
  const dir = makeRepo('two_types_one_file',
    { 'src/OrderDto.ts': ORDER('  id: string;\n  currency: string;') + 'export class OtherDto { a: string; }\n' },
    { 'src/OrderDto.ts': ORDER('  id: string;') + 'export class OtherDto { a: string; }\n' });
  const r = scan(dir);
  eq(r.drift.diffs.map(d => d.name), ['OrderDto'], 'diffed types');
});

check('#6 union reorder, whitespace, Array<T> vs T[] are not changes', () => {
  const dir = makeRepo('type_normalise',
    { 'src/OrderDto.ts': ORDER(`  status: 'open' | 'paid';\n  tags: Array<string>;\n  m: Record<string,number>;`) },
    { 'src/OrderDto.ts': ORDER(`  status: 'paid'|'open';\n  tags: string[];\n  m: Record<string, number>;`) });
  const r = scan(dir);
  eq(r.code, 0, 'exit code');
  eq(r.drift.diffs, [], 'diffs');
});

check('#6 removing a union member is still breaking', () => {
  const dir = makeRepo('union_value_removed',
    { 'src/OrderDto.ts': ORDER(`  status: 'open' | 'paid' | 'void';`) },
    { 'src/OrderDto.ts': ORDER(`  status: 'paid' | 'open';`) });
  const r = scan(dir);
  eq(r.code, 1, 'exit code');
  eq(changesOf(r.drift)[0].type, 'field_type_changed', 'change type');
});

check('#7 enum wire value changed: breaking with old/new values', () => {
  const dir = makeRepo('enum_value_changed',
    { 'src/StatusDto.ts': 'export enum Status { Open = "open", Paid = "paid" }\n' },
    { 'src/StatusDto.ts': 'export enum Status { Open = "open", Paid = "PAID" }\n' });
  const r = scan(dir);
  eq(r.code, 1, 'exit code');
  const [c] = changesOf(r.drift);
  eq([c.type, c.oldValue, c.newValue, c.breaking], ['enum_value_changed', '"paid"', '"PAID"', true], 'change');
});

check('#7 enum member removed: breaking; member added: non-breaking', () => {
  const removed = makeRepo('enum_member_removed',
    { 'src/StatusDto.ts': 'export enum Status { Open, Paid, Void }\n' },
    { 'src/StatusDto.ts': 'export enum Status { Open, Paid }\n' });
  eq(scan(removed).code, 1, 'removed exit code');
  const added = makeRepo('enum_member_added',
    { 'src/StatusDto.ts': 'export enum Status { Open = "open" }\n' },
    { 'src/StatusDto.ts': 'export enum Status { Open = "open", Paid = "paid" }\n' });
  const r = scan(added);
  eq(r.code, 0, 'added exit code');
  eq(changesOf(r.drift).map(c => [c.type, c.breaking]), [['enum_value_changed', false]], 'added change');
});

check('#7 inserting into an auto-numbered enum shifts values: breaking', () => {
  const dir = makeRepo('enum_auto_shift',
    { 'src/StatusDto.ts': 'export enum Status { Open, Paid }\n' },
    { 'src/StatusDto.ts': 'export enum Status { Open, Pending, Paid }\n' });
  const r = scan(dir);
  eq(r.code, 1, 'exit code');
  assert(changesOf(r.drift).some(c => c.path === 'values.Paid' && c.oldValue === '1' && c.newValue === '2'), 'Paid 1 -> 2');
});

const OPENAPI = (props) => `openapi: 3.0.0
info: { title: t, version: '1' }
paths: {}
components:
  schemas:
    Order:
      type: object
      required: [id]
      properties:
        id: { type: string }
${props}
    Customer: { type: object, properties: { name: { type: string } } }
    Customer2: { type: object, properties: { name: { type: string } } }
`;

check('#5 OpenAPI nullable added / enum value removed / $ref changed / format changed: breaking', () => {
  const dir = makeRepo('openapi_deep',
    { 'api/openapi.yaml': OPENAPI(`        price: { type: number }
        status: { type: string, enum: [open, paid, void] }
        customer: { $ref: "#/components/schemas/Customer" }
        at: { type: string, format: date }`) },
    { 'api/openapi.yaml': OPENAPI(`        price: { type: number, nullable: true }
        status: { type: string, enum: [paid, open] }
        customer: { $ref: "#/components/schemas/Customer2" }
        at: { type: string, format: date-time }`) });
  const r = scan(dir);
  eq(r.code, 1, 'exit code');
  const byPath = Object.fromEntries(changesOf(r.drift).filter(c => c.node === 'Order').map(c => [c.path, c]));
  for (const p of ['price', 'status', 'customer', 'at']) {
    assert(byPath[p]?.breaking === true, `${p} should be a breaking change, got ${JSON.stringify(byPath[p])}`);
  }
  eq(byPath.price.newValue, 'number | null', 'price newValue');
  eq(byPath.customer.newValue, '$ref:Customer2', 'customer newValue');
});

check('#5 OpenAPI enum value added only: non-breaking', () => {
  const dir = makeRepo('openapi_enum_added',
    { 'api/openapi.yaml': OPENAPI('        status: { type: string, enum: [open] }') },
    { 'api/openapi.yaml': OPENAPI('        status: { type: string, enum: [open, paid] }') });
  const r = scan(dir);
  eq(r.code, 0, 'exit code');
  eq(changesOf(r.drift).map(c => [c.path, c.breaking]), [['status', false]], 'changes');
});

check('#10 *.model.ts, types.ts, *.entity.ts, *.types.ts are scanned and counted', () => {
  const dir = makeRepo('other_file_names',
    {
      'src/order.model.ts': 'export interface Order { id: string; price: number; }\n',
      'src/types.ts': 'export interface PaymentRequest { amount: number; }\n',
      'src/user.entity.ts': 'export class User { id: string; }\n',
      'src/api.types.ts': 'export type Api = { v: string };\n',
    },
    {
      'src/order.model.ts': 'export interface Order { id: string; }\n',
      'src/types.ts': 'export interface PaymentRequest { }\n',
      'src/user.entity.ts': 'export class User { }\n',
      'src/api.types.ts': 'export type Api = { };\n',
    });
  const r = scan(dir);
  eq(r.code, 1, 'exit code');
  eq(r.drift.diffs.map(d => d.name).sort(), ['Api', 'Order', 'PaymentRequest', 'User'], 'diffed types');
  assert(/Scanned 4 schema file\(s\)/.test(r.out), 'prints scanned count');
});

check('#10 .dotto/config.json include globs; 0 matches warns', () => {
  const dir = makeRepo('config_include',
    { 'src/thing.ts': 'export interface Thing { a: string; b: string; }\n' },
    { 'src/thing.ts': 'export interface Thing { a: string; }\n' },
    { '.dotto/config.json': JSON.stringify({ include: ['src/thing.ts'] }) });
  const r = scan(dir);
  eq(r.code, 1, 'exit code');
  eq(r.drift.diffs.map(d => d.name), ['Thing'], 'diffed types');
  fs.writeFileSync(path.join(dir, '.dotto/config.json'), JSON.stringify({ include: ['nothing/**/*.ts'] }));
  const empty = scan(dir);
  eq(empty.code, 0, 'exit code with no matches');
  assert(/Scanned 0 schema file\(s\)/.test(empty.out) && /No schema files matched/.test(empty.out), 'warns on 0 files');
});

check('#11 NestJS @IsOptional / @ApiPropertyOptional / @ApiProperty({ required: false }) mean optional (r2 #5: breaking)', () => {
  const dir = makeRepo('nestjs_optional',
    { 'src/create-order.dto.ts': ORDER('  @IsString() a: string;\n  @IsString() b: string;\n  @IsString() c: string;\n  @IsString() d: string;') },
    { 'src/create-order.dto.ts': ORDER('  @IsOptional() @IsString() a: string;\n  @ApiPropertyOptional() b: string;\n  @ApiProperty({ required: false }) c: string;\n  @ApiProperty() @IsString() d: string;') });
  const r = scan(dir);
  eq(r.code, 1, 'exit code');
  eq(changesOf(r.drift).map(c => [c.path, c.type, c.newValue]).sort(),
    [['a', 'field_became_optional', 'optional'], ['b', 'field_became_optional', 'optional'], ['c', 'field_became_optional', 'optional']],
    'changes');
});

check('#35 same-file nested DTO gets an edge', () => {
  const dir = makeRepo('nested_same_file',
    { 'src/OrderDto.ts': 'export class LineDto { sku: string; }\nexport class OrderDto { lines: LineDto[]; }\n' },
    {});
  const r = dotto(dir, 'crawl');
  eq(r.code, 0, 'crawl exit code');
  const graph = JSON.parse(fs.readFileSync(path.join(dir, 'graph.json'), 'utf-8'));
  const edge = Object.values(graph.edges).find(e => e.source === 'src/OrderDto.ts:LineDto' && e.target === 'src/OrderDto.ts:OrderDto');
  assert(edge, `no LineDto -> OrderDto edge; edges: ${JSON.stringify(Object.keys(graph.edges))}`);
});

check('confidence scores are not printed by impact', () => {
  const dir = path.join(fixtureRoot, 'nested_same_file');
  const r = dotto(dir, 'impact', 'src/OrderDto.ts:LineDto');
  assert(/Distance 1:[\s\S]*OrderDto/.test(r.out), `impact output lists OrderDto at distance 1: ${r.out}`);
  assert(!/confidence/i.test(r.out), 'output mentions confidence');
});

check('#23 --base "" exits 2 with "No base commit", no drift.json', () => {
  const dir = makeRepo('empty_base', { 'src/OrderDto.ts': ORDER('  id: string;') }, { 'src/OrderDto.ts': ORDER('') });
  const r = scan(dir, '');
  eq(r.code, 2, 'exit code');
  assert(/No base commit/i.test(r.out), 'message');
  eq(r.drift, null, 'drift.json');
});

check('#24 unknown base exits 2 with fetch-depth hint, no drift.json', () => {
  const dir = path.join(fixtureRoot, 'empty_base');
  const r = scan(dir, 'origin/main');
  eq(r.code, 2, 'exit code');
  assert(/fetch-depth: 0/.test(r.out), `message: ${r.out}`);
  eq(r.drift, null, 'drift.json');
});

check('#25 shell metacharacters in --base run nothing', () => {
  const dir = path.join(fixtureRoot, 'empty_base');
  const r = scan(dir, 'main; touch PWNED');
  eq(r.code, 2, 'exit code');
  assert(!fs.existsSync(path.join(dir, 'PWNED')), 'PWNED file was created');
  const r2 = scan(dir, '$(touch PWNED2)');
  eq(r2.code, 2, 'exit code $()');
  assert(!fs.existsSync(path.join(dir, 'PWNED2')), 'PWNED2 file was created');
});

check('#3 r2 #11 unparseable YAML at base: warns, treated as absent, exit by head result', () => {
  const dir = makeRepo('bad_yaml_at_base',
    { 'api/openapi.yaml': 'openapi: 3.0.0\ncomponents: [unclosed\n' },
    { 'api/openapi.yaml': OPENAPI('        price: { type: number }') });
  const r = scan(dir);
  eq(r.code, 0, 'exit code');
  assert(/api\/openapi\.yaml could not be read at base/.test(r.out), `warning: ${r.out}`);
  assert(r.drift.diffs.length > 0 && r.drift.diffs.every(d => d.changeType === 'added'), 'everything added');
  eq(git(dir, 'rev-parse', '--abbrev-ref', 'HEAD'), 'feature', 'branch restored');
  assert(!fs.existsSync(path.join(dir, '.dotto-baseline.json')), 'temp graph left behind');
});

check('r2 #11 unparseable YAML at head still fails: exit 2, no drift.json', () => {
  const dir = makeRepo('bad_yaml_at_head',
    { 'api/openapi.yaml': OPENAPI('        price: { type: number }') },
    { 'api/openapi.yaml': 'openapi: 3.0.0\ncomponents: [unclosed\n' });
  const r = scan(dir);
  eq(r.code, 2, 'exit code');
  eq(r.drift, null, 'drift.json');
});

check('detached HEAD is restored after scan', () => {
  const dir = path.join(fixtureRoot, 'field_removed');
  const sha = git(dir, 'rev-parse', 'HEAD');
  git(dir, 'checkout', '-q', '--detach', sha);
  const r = scan(dir);
  eq(r.code, 1, 'exit code');
  eq(git(dir, 'rev-parse', 'HEAD'), sha, 'HEAD sha');
  git(dir, 'checkout', '-q', 'feature');
});


// ---------- round 2 ----------

const SPEC = ({ path = '/orders/{id}', expandRequired = false, code = '200', line1 = 'string', withOp = true } = {}) => `openapi: 3.0.3
info: { title: Pay, version: '1' }
paths:
${withOp ? `  ${path}:
    get:
      operationId: getOrder
      parameters:
        - { name: id, in: path, required: true, schema: { type: string } }
        - { name: expand, in: query, required: ${expandRequired}, schema: { type: string } }
      responses:
        '${code}':
          description: ok
          content: { application/json: { schema: { $ref: '#/components/schemas/Order' } } }
` : '  {}\n'}components:
  schemas:
    Order:
      type: object
      required: [id]
      properties:
        id: { type: string }
        customer: { $ref: '#/components/schemas/Customer' }
        address:
          type: object
          properties:
            line1: { type: ${line1} }
    Customer: { type: object, properties: { name: { type: string } } }
`;
const specRepo = (name, headOpts) => makeRepo(name, { 'api/openapi.yaml': SPEC() }, { 'api/openapi.yaml': SPEC(headOpts) });
const changeOf = (r, node, p) => changesOf(r.drift).find(c => c.node === node && c.path === p);

check('r2 #4 OpenAPI path renamed, same operationId: breaking endpoint_changed', () => {
  const r = scan(specRepo('oas_path_renamed', { path: '/v2/orders/{id}' }));
  eq(r.code, 1, 'exit code');
  const c = changeOf(r, 'getOrder', '@path');
  eq([c?.type, c?.oldValue, c?.newValue, c?.breaking], ['endpoint_changed', '/orders/{id}', '/v2/orders/{id}', true], 'change');
});

check('r2 #4 OpenAPI query param became required: breaking', () => {
  const r = scan(specRepo('oas_param_required', { expandRequired: true }));
  eq(r.code, 1, 'exit code');
  const c = changeOf(r, 'getOrder', 'param.query.expand');
  eq([c?.type, c?.newValue, c?.breaking], ['field_required_changed', 'required', true], 'change');
});

check('r2 #4 OpenAPI response 200 -> 201: breaking (200 removed)', () => {
  const r = scan(specRepo('oas_response_code', { code: '201' }));
  eq(r.code, 1, 'exit code');
  eq([changeOf(r, 'getOrder', 'response.200')?.type, changeOf(r, 'getOrder', 'response.200')?.breaking], ['field_removed', true], '200');
  eq(changeOf(r, 'getOrder', 'response.201')?.breaking, false, '201 added is non-breaking');
});

check('r2 #4 OpenAPI nested inline property type change: breaking at address.line1', () => {
  const r = scan(specRepo('oas_nested_inline', { line1: 'integer' }));
  eq(r.code, 1, 'exit code');
  const c = changeOf(r, 'Order', 'address.line1');
  eq([c?.type, c?.oldValue, c?.newValue, c?.breaking], ['field_type_changed', 'string', 'integer', true], 'change');
});

check('r2 #24 OpenAPI operation removed: changeType and kind endpoint_removed', () => {
  const r = scan(specRepo('oas_op_removed', { withOp: false }));
  eq(r.code, 1, 'exit code');
  const d = r.drift.diffs.find(x => x.name === 'getOrder');
  eq([d?.changeType, d?.breaking, d?.changes[0]?.type, d?.changes[0]?.oldValue],
    ['endpoint_removed', true, 'endpoint_removed', 'GET /orders/{id}'], 'diff');
});

check('r2 #16 OpenAPI impact of a schema names its operations (schema -> operation edges)', () => {
  const dir = makeRepo('oas_impact', { 'api/openapi.yaml': SPEC() }, {});
  eq(dotto(dir, 'crawl').code, 0, 'crawl exit code');
  const r = dotto(dir, 'impact', 'api/openapi.yaml:Customer');
  assert(/Distance 1:[\s\S]*Order \(schema\)/.test(r.out), `Customer -> Order: ${r.out}`);
  assert(/Distance 2:[\s\S]*getOrder \(api\)/.test(r.out), `Customer -> Order -> getOrder: ${r.out}`);
});

check('r2 #5 required -> optional on a DTO: breaking field_became_optional', () => {
  const dir = makeRepo('req_to_opt',
    { 'src/OrderDto.ts': ORDER('  price: number;') },
    { 'src/OrderDto.ts': ORDER('  price?: number;') });
  const r = scan(dir);
  eq(r.code, 1, 'exit code');
  const [c] = changesOf(r.drift);
  eq([c.type, c.oldValue, c.newValue, c.breaking], ['field_became_optional', 'required', 'optional', true], 'change');
});

check('r2 #5 request parameter required -> optional stays non-breaking', () => {
  const dir = makeRepo('oas_param_optional',
    { 'api/openapi.yaml': SPEC({ expandRequired: true }) },
    { 'api/openapi.yaml': SPEC() });
  const r = scan(dir);
  eq(r.code, 0, 'exit code');
  eq(changeOf(r, 'getOrder', 'param.query.expand')?.type, 'field_required_changed', 'change type');
});

check('r2 #8 quote style inside literal unions is not a change', () => {
  const dir = makeRepo('literal_quotes',
    { 'src/OrderDto.ts': ORDER(`  kind: 'a' | 'b';\n  esc: 'it\\'s';`) },
    { 'src/OrderDto.ts': ORDER(`  kind: "a" | "b";\n  esc: "it's";`) });
  const r = scan(dir);
  eq(r.code, 0, 'exit code');
  eq(r.drift.diffs, [], 'diffs');
});

check('r2 #20 note?: string vs note?: string | undefined is not a change', () => {
  const dir = makeRepo('optional_undefined',
    { 'src/OrderDto.ts': ORDER('  note?: string;') },
    { 'src/OrderDto.ts': ORDER('  note?: string | undefined;') });
  const r = scan(dir);
  eq(r.code, 0, 'exit code');
  eq(r.drift.diffs, [], 'diffs');
});

check('r2 #9 moving a file with the same type and fields: moved, not breaking', () => {
  const dir = makeRepo('moved_file',
    { 'src/cart.dto.ts': 'export class CartDto { id: string; }\n' },
    { 'src/cart.dto.ts': null, 'src/cart/cart.dto.ts': 'export class CartDto { id: string; }\n' });
  const r = scan(dir);
  eq(r.code, 0, 'exit code');
  eq(r.drift.diffs.map(d => [d.name, d.changeType, d.breaking, d.nodeId]),
    [['CartDto', 'moved', false, 'src/cart/cart.dto.ts:CartDto']], 'diffs');
  eq(changesOf(r.drift)[0].oldValue, 'src/cart.dto.ts', 'old path');
});

check('r2 #10 committed graph.json and a dirty tree: scan works, working tree untouched', () => {
  const dir = makeRepo('dirty_tree',
    { 'src/OrderDto.ts': ORDER('  id: string;\n  currency: string;'), 'graph.json': '{"committed":true}\n' },
    { 'src/OrderDto.ts': ORDER('  id: string;'), 'graph.json': '{"committed":"head"}\n' });
  fs.writeFileSync(path.join(dir, 'src/OrderDto.ts'), ORDER('  id: string;\n  dirty: string;'));
  const statusBefore = git(dir, 'status', '--porcelain');
  const r = scan(dir);
  eq(r.code, 1, 'exit code');
  eq(changesOf(r.drift).map(c => [c.path, c.type]), [['currency', 'field_removed']], 'compares commits, not the dirty edit');
  eq(fs.readFileSync(path.join(dir, 'graph.json'), 'utf-8'), '{"committed":"head"}\n', 'graph.json untouched');
  eq(fs.readFileSync(path.join(dir, 'src/OrderDto.ts'), 'utf-8'), ORDER('  id: string;\n  dirty: string;'), 'dirty edit kept');
  // drift.json and .dotto/driftpack.json are scan's own outputs
  const statusAfter = git(dir, 'status', '--porcelain').split('\n').filter(l => !/ (drift\.json|\.dotto\/)$/.test(l)).join('\n');
  eq(statusAfter, statusBefore, 'git status unchanged apart from scan outputs');
  eq(git(dir, 'worktree', 'list').split('\n').length, 1, 'temp worktrees removed');
});

check('r2 #18 @ApiProperty nullable / enum options are compared', () => {
  const dir = makeRepo('nest_api_property_options',
    { 'src/create-user.dto.ts': ORDER(`  @ApiProperty() nickname: string;\n  @ApiProperty({ enum: ['a', 'b'] }) role: string;`) },
    { 'src/create-user.dto.ts': ORDER(`  @ApiProperty({ nullable: true }) nickname: string;\n  @ApiProperty({ enum: ['a'] }) role: string;`) });
  const r = scan(dir);
  eq(r.code, 1, 'exit code');
  const byPath = Object.fromEntries(changesOf(r.drift).map(c => [c.path, c]));
  eq([byPath.nickname?.type, byPath.nickname?.newValue, byPath.nickname?.breaking], ['field_type_changed', 'string | null', true], 'nickname');
  eq([byPath.role?.type, byPath.role?.breaking], ['field_type_changed', true], 'role');
  assert(/enum value\(s\) removed: b/.test(byPath.role.description), byPath.role.description);
});

check('r2 #18 extends / PartialType / PickType give heritage edges', () => {
  const dir = makeRepo('nest_heritage', {
    'src/base.dto.ts': 'export class BaseDto { id: string; }\nexport class OtherDto { x: string; }\n',
    'src/update.dto.ts': `import { BaseDto, OtherDto } from './base.dto';
export class UpdateDto extends PartialType(BaseDto) {}
export class PickDto extends PickType(OtherDto, ['x'] as const) {}
export class ChildDto extends BaseDto {}
`,
  }, {});
  eq(dotto(dir, 'crawl').code, 0, 'crawl exit code');
  const graph = JSON.parse(fs.readFileSync(path.join(dir, 'graph.json'), 'utf-8'));
  const heritage = Object.values(graph.edges).filter(e => e.type === 'extends').map(e => `${e.source} -> ${e.target}`).sort();
  eq(heritage, [
    'src/base.dto.ts:BaseDto -> src/update.dto.ts:ChildDto',
    'src/base.dto.ts:BaseDto -> src/update.dto.ts:UpdateDto',
    'src/base.dto.ts:OtherDto -> src/update.dto.ts:PickDto',
  ], 'extends edges');
});

console.log(`\n${passed} passed, ${failures.length} failed`);
process.exit(failures.length === 0 ? 0 : 1);
