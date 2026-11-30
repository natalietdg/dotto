/**
 * Schema Diff Engine
 * Computes structured diffs between schema versions
 */

import { GraphNode, PropertyInfo } from '../core/types';

export interface SchemaDiff {
  nodeId: string;
  name: string;
  type: string;
  changeType: ChangeType;
  breaking: boolean;
  changes: SchemaChange[];
  oldVersion?: GraphNode;
  newVersion?: GraphNode;
}

// `moved`: same type and fields under a new file path; `endpoint_removed`: an API operation was deleted
export type ChangeType = 'added' | 'removed' | 'modified' | 'unchanged' | 'moved' | 'endpoint_removed';

export interface SchemaChange {
  type:
    | 'field_added'
    | 'field_removed'
    | 'field_type_changed'
    | 'field_required_changed'
    | 'field_became_optional'
    | 'intent_changed'
    | 'enum_value_changed'
    | 'endpoint_changed'
    | 'endpoint_removed'
    | 'type_moved';
  path: string;
  // Always strings: the field type, "required"/"optional", or the enum wire value
  oldValue?: string;
  newValue?: string;
  // Whether the field is required, for field_added / field_removed
  required?: boolean;
  breaking: boolean;
  description: string;
}

interface EnumMember {
  name: string;
  value: string;
}

/**
 * Canonical form of a type string so formatting-only edits compare equal:
 * whitespace outside string literals dropped, 'x' written as "x",
 * `Array<T>` written as `T[]`, top-level union members sorted.
 * For an optional property, a top-level `undefined` member is dropped
 * (`note?: string | undefined` is `note?: string`).
 */
export function normaliseType(typeText: string, optional = false): string {
  let text = canonicaliseStringLiterals(typeText).replace(/^\|/, '');
  let previous: string;
  do {
    previous = text;
    text = text.replace(/Array<([^<>]+)>/g, (_match, inner: string) =>
      splitTopLevel(inner, '|').length > 1 ? `(${inner})[]` : `${inner}[]`
    );
  } while (text !== previous);
  const members = splitTopLevel(text, '|');
  const kept = optional && members.length > 1 ? members.filter(m => m !== 'undefined') : members;
  return kept.sort().join('|');
}

/**
 * Drop whitespace outside string literals and rewrite '...' and "..."
 * literals as JSON strings, so quote style never shows up as a change.
 */
function canonicaliseStringLiterals(text: string): string {
  let result = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"' || ch === "'" || ch === '`') {
      let literal = '';
      let j = i + 1;
      for (; j < text.length && text[j] !== ch; j++) {
        if (text[j] === '\\' && j + 1 < text.length) { literal += text[j] + text[++j]; continue; }
        literal += text[j];
      }
      const raw = text.slice(i, j + 1);
      result += ch === '`' ? raw : JSON.stringify(unescapeLiteral(literal));
      i = j;
    } else if (!/\s/.test(ch)) {
      result += ch;
    }
  }
  return result;
}

// Value of a quoted literal's body: `it\'s` is `it's`
function unescapeLiteral(body: string): string {
  return body.replace(/\\(.)/g, (_match, escaped: string) =>
    ({ n: '\n', t: '\t', r: '\r' } as Record<string, string>)[escaped] ?? escaped
  );
}

function splitTopLevel(text: string, separator: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let current = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      current += ch;
      if (ch === '\\') { current += text[++i] ?? ''; continue; }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') quote = ch;
    else if ('<([{'.includes(ch)) depth++;
    else if ('>)]}'.includes(ch)) depth--;
    if (ch === separator && depth === 0) {
      parts.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  parts.push(current);
  return parts;
}

/**
 * Type plus anything stored beside it (decorator enum values), normalised.
 */
function comparableType(prop: PropertyInfo): string {
  const enumPart = prop.enumValues ? `#enum(${[...prop.enumValues].sort().join(',')})` : '';
  return normaliseType(prop.type, !prop.required) + enumPart;
}

/**
 * Human label for a property path; OpenAPI operation fields read as
 * parameters, request body and responses.
 */
function fieldLabel(name: string): string {
  const param = name.match(/^param\.([^.]+)\.(.+)$/);
  if (param) return `Parameter "${param[2]}" (${param[1]})`;
  const response = name.match(/^response\.([^.]+)(?:\.(.+))?$/);
  if (response) return response[2] ? `Response ${response[1]} field "${response[2]}"` : `Response ${response[1]}`;
  if (name === 'body') return 'Request body';
  if (name.startsWith('body.')) return `Request body field "${name.slice(5)}"`;
  return `Property "${name}"`;
}

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

export class SchemaDiffer {
  
  /**
   * Compare two versions of the same schema
   */
  diff(oldNode: GraphNode | undefined, newNode: GraphNode | undefined): SchemaDiff {
    if (!oldNode && !newNode) {
      throw new Error('At least one node version must be provided');
    }
    
    const nodeId = (newNode || oldNode)!.id;
    const name = (newNode || oldNode)!.name;
    const type = (newNode || oldNode)!.type;
    
    // Determine change type
    let changeType: ChangeType;
    if (!oldNode) {
      changeType = 'added';
    } else if (!newNode) {
      changeType = type === 'api' ? 'endpoint_removed' : 'removed';
    } else if (oldNode.fileHash === newNode.fileHash) {
      changeType = 'unchanged';
    } else {
      changeType = 'modified';
    }
    
    const changes: SchemaChange[] = [];
    
    if (oldNode && !newNode && type === 'api') {
      const endpoint = `${oldNode.metadata?.method ?? ''} ${oldNode.metadata?.path ?? name}`.trim();
      changes.push({
        type: 'endpoint_removed',
        path: '@endpoint',
        oldValue: endpoint,
        breaking: true,
        description: `Endpoint ${endpoint} (${name}) was removed`,
      });
    }
    
    // Compare properties if both versions exist
    if (oldNode && newNode) {
      if (type === 'api') {
        changes.push(...this.compareEndpoint(oldNode, newNode));
      }
      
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
          breaking: false, // Intent changes are warnings, not breaking
          description: `Intent changed from "${oldNode.intent || 'none'}" to "${newNode.intent || 'none'}"`,
        });
      }
      
      // Compare enum members (wire values when both versions have them)
      if (type === 'enum') {
        const oldMembers: EnumMember[] | undefined = oldNode.metadata?.members;
        const newMembers: EnumMember[] | undefined = newNode.metadata?.members;
        const enumChanges = oldMembers && newMembers
          ? this.compareEnumMembers(oldMembers, newMembers)
          : this.compareEnumValues(oldNode.metadata?.values || [], newNode.metadata?.values || []);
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
  
  /**
   * HTTP path or method of an operation changed (same operationId): breaking.
   */
  private compareEndpoint(oldNode: GraphNode, newNode: GraphNode): SchemaChange[] {
    const changes: SchemaChange[] = [];
    for (const key of ['path', 'method'] as const) {
      const oldValue = oldNode.metadata?.[key];
      const newValue = newNode.metadata?.[key];
      if (oldValue !== newValue) {
        changes.push({
          type: 'endpoint_changed',
          path: `@${key}`,
          oldValue,
          newValue,
          breaking: true,
          description: `Endpoint ${key} changed from ${oldValue} to ${newValue} (breaking)`,
        });
      }
    }
    return changes;
  }
  
  /**
   * Compare properties between two schema versions.
   * Direction (OpenAPI operations only) decides what breaks:
   * request side breaks when the server demands more, response side when it promises less.
   */
  private compareProperties(oldProps: PropertyInfo[], newProps: PropertyInfo[]): SchemaChange[] {
    const changes: SchemaChange[] = [];
    const oldPropMap = new Map(oldProps.map(p => [p.name, p]));
    const newPropMap = new Map(newProps.map(p => [p.name, p]));
    
    // Check for removed properties
    for (const [name, oldProp] of oldPropMap) {
      if (!newPropMap.has(name)) {
        changes.push({
          type: 'field_removed',
          path: name,
          oldValue: oldProp.type,
          required: oldProp.required,
          breaking: true,
          description: `${fieldLabel(name)} was removed`,
        });
      }
    }
    
    // Check for added and modified properties
    for (const [name, newProp] of newPropMap) {
      const oldProp = oldPropMap.get(name);
      
      if (!oldProp) {
        // A new response field or status code never breaks a reader
        const breaking = newProp.required === true && newProp.direction !== 'response';
        changes.push({
          type: 'field_added',
          path: name,
          newValue: newProp.type,
          required: newProp.required,
          breaking,
          description: breaking
            ? `Required ${lowerFirst(fieldLabel(name))} was added (breaking)`
            : `${newProp.required ? 'Required' : 'Optional'} ${lowerFirst(fieldLabel(name))} was added`,
        });
      } else {
        // Check for type changes
        if (comparableType(oldProp) !== comparableType(newProp)) {
          changes.push(this.describeTypeChange(name, oldProp, newProp));
        }
        
        // Check for required changes
        if (oldProp.required !== newProp.required) {
          changes.push(this.describeRequiredChange(name, oldProp, newProp));
        }
      }
    }
    
    return changes;
  }
  
  /**
   * optional → required breaks writers (unless response side);
   * required → optional breaks readers (unless request side).
   */
  private describeRequiredChange(name: string, oldProp: PropertyInfo, newProp: PropertyInfo): SchemaChange {
    const oldValue = oldProp.required ? 'required' : 'optional';
    const newValue = newProp.required ? 'required' : 'optional';
    const label = fieldLabel(name);
    if (newProp.required) {
      const breaking = newProp.direction !== 'response';
      return {
        type: 'field_required_changed',
        path: name,
        oldValue,
        newValue,
        breaking,
        description: breaking ? `${label} is now required (breaking)` : `${label} is now required`,
      };
    }
    if (newProp.direction === 'request') {
      return {
        type: 'field_required_changed',
        path: name,
        oldValue,
        newValue,
        breaking: false,
        description: `${label} is now optional`,
      };
    }
    return {
      type: 'field_became_optional',
      path: name,
      oldValue,
      newValue,
      breaking: true,
      description: `${label} is now optional; readers that expect it may break`,
    };
  }
  
  /**
   * Type change; only adding enum values (nothing else changed) is non-breaking.
   */
  private describeTypeChange(name: string, oldProp: PropertyInfo, newProp: PropertyInfo): SchemaChange {
    const label = fieldLabel(name);
    const change: SchemaChange = {
      type: 'field_type_changed',
      path: name,
      oldValue: oldProp.type,
      newValue: newProp.type,
      breaking: true,
      description: `${label} type changed from "${oldProp.type}" to "${newProp.type}"`,
    };
    
    const oldEnum = oldProp.enumValues;
    const newEnum = newProp.enumValues;
    if (oldEnum && newEnum) {
      const removed = oldEnum.filter(v => !newEnum.includes(v));
      const added = newEnum.filter(v => !oldEnum.includes(v));
      const restUnchanged = oldProp.ref === newProp.ref &&
        oldProp.format === newProp.format &&
        !!oldProp.nullable === !!newProp.nullable;
      if (removed.length > 0) {
        change.description = `${label} enum value(s) removed: ${removed.join(', ')}`;
      } else if (restUnchanged) {
        change.breaking = false;
        change.description = `${label} enum value(s) added: ${added.join(', ')}`;
      }
    } else if (!oldProp.nullable && newProp.nullable) {
      change.description = `${label} is now nullable (${oldProp.type} → ${newProp.type})`;
    } else if (oldProp.ref && newProp.ref && oldProp.ref !== newProp.ref) {
      change.description = `${label} $ref changed from ${oldProp.ref} to ${newProp.ref}`;
    }
    return change;
  }
  
  /**
   * Compare enum members by name and wire value
   */
  private compareEnumMembers(oldMembers: EnumMember[], newMembers: EnumMember[]): SchemaChange[] {
    const changes: SchemaChange[] = [];
    const newByName = new Map(newMembers.map(m => [m.name, m.value]));
    const oldNames = new Set(oldMembers.map(m => m.name));
    
    for (const { name, value } of oldMembers) {
      const newValue = newByName.get(name);
      if (newValue === undefined) {
        changes.push({
          type: 'enum_value_changed',
          path: `values.${name}`,
          oldValue: value,
          breaking: true,
          description: `Enum member "${name}" was removed (breaking)`,
        });
      } else if (newValue !== value) {
        changes.push({
          type: 'enum_value_changed',
          path: `values.${name}`,
          oldValue: value,
          newValue,
          breaking: true,
          description: `Enum member "${name}" value changed from ${value} to ${newValue} (breaking)`,
        });
      }
    }
    
    for (const { name, value } of newMembers) {
      if (!oldNames.has(name)) {
        changes.push({
          type: 'enum_value_changed',
          path: `values.${name}`,
          newValue: value,
          breaking: false,
          description: `Enum member "${name}" was added`,
        });
      }
    }
    
    return changes;
  }
  
  /**
   * Compare enum values
   */
  private compareEnumValues(oldValues: string[], newValues: string[]): SchemaChange[] {
    const changes: SchemaChange[] = [];
    const oldSet = new Set(oldValues);
    const newSet = new Set(newValues);
    
    // Check for removed values (breaking)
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
    
    // Check for added values (non-breaking)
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
  
  /**
   * Batch diff multiple nodes
   */
  diffMany(oldNodes: Map<string, GraphNode>, newNodes: Map<string, GraphNode>): SchemaDiff[] {
    const diffs: SchemaDiff[] = [];
    const allNodeIds = new Set([...oldNodes.keys(), ...newNodes.keys()]);
    const moves = this.pairMovedNodes(oldNodes, newNodes);
    
    for (const [oldId, newId] of moves) {
      allNodeIds.delete(oldId);
      allNodeIds.delete(newId);
      diffs.push(this.describeMove(oldNodes.get(oldId)!, newNodes.get(newId)!));
    }
    
    for (const nodeId of allNodeIds) {
      const oldNode = oldNodes.get(nodeId);
      const newNode = newNodes.get(nodeId);
      
      const diff = this.diff(oldNode, newNode);
      // Modified file but no schema-level change (comments, formatting, sibling types)
      const hasNoSchemaChange = diff.changeType === 'modified' && diff.changes.length === 0;
      if (diff.changeType !== 'unchanged' && !hasNoSchemaChange) {
        diffs.push(diff);
      }
    }
    
    return diffs;
  }
  
  /**
   * Removed + added node pairs with the same name, kind and fields: a file move.
   * Returns old id → new id; a name with several candidates is left unpaired.
   */
  private pairMovedNodes(oldNodes: Map<string, GraphNode>, newNodes: Map<string, GraphNode>): Map<string, string> {
    const removed = [...oldNodes.values()].filter(n => !newNodes.has(n.id));
    const added = [...newNodes.values()].filter(n => !oldNodes.has(n.id));
    const moves = new Map<string, string>();
    for (const oldNode of removed) {
      const candidates = added.filter(n =>
        n.name === oldNode.name && n.type === oldNode.type && this.diff(oldNode, n).changes.length === 0
      );
      const sameNameRemoved = removed.filter(n => n.name === oldNode.name && n.type === oldNode.type);
      if (candidates.length === 1 && sameNameRemoved.length === 1) {
        moves.set(oldNode.id, candidates[0].id);
      }
    }
    return moves;
  }
  
  private describeMove(oldNode: GraphNode, newNode: GraphNode): SchemaDiff {
    return {
      nodeId: newNode.id,
      name: newNode.name,
      type: newNode.type,
      changeType: 'moved',
      breaking: false,
      changes: [{
        type: 'type_moved',
        path: '@file',
        oldValue: oldNode.filePath,
        newValue: newNode.filePath,
        breaking: false,
        description: `Moved from ${oldNode.filePath} to ${newNode.filePath}`,
      }],
      oldVersion: oldNode,
      newVersion: newNode,
    };
  }
  
  /**
   * Format diff report for CLI output
   */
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
      lines.push('✓ No schema changes\n');
    }
    
    return lines.join('\n');
  }
}
