/**
 * Schema Diff Engine
 * Computes structured diffs between schema versions
 */

import { GraphNode, PropertyInfo } from '../core/types';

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
  type: 'field_added' | 'field_removed' | 'field_type_changed' | 'field_required_changed' | 'intent_changed' | 'enum_value_changed';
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
 * whitespace outside string literals dropped, `Array<T>` written as `T[]`,
 * top-level union members sorted.
 */
export function normaliseType(typeText: string): string {
  let text = stripWhitespaceOutsideQuotes(typeText).replace(/^\|/, '');
  let previous: string;
  do {
    previous = text;
    text = text.replace(/Array<([^<>]+)>/g, (_match, inner: string) =>
      splitTopLevel(inner, '|').length > 1 ? `(${inner})[]` : `${inner}[]`
    );
  } while (text !== previous);
  return splitTopLevel(text, '|').sort().join('|');
}

function stripWhitespaceOutsideQuotes(text: string): string {
  let result = '';
  let quote: string | null = null;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      result += ch;
      if (ch === '\\') { result += text[++i] ?? ''; continue; }
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      result += ch;
    } else if (!/\s/.test(ch)) {
      result += ch;
    }
  }
  return result;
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
    let changeType: 'added' | 'removed' | 'modified' | 'unchanged';
    if (!oldNode) {
      changeType = 'added';
    } else if (!newNode) {
      changeType = 'removed';
    } else if (oldNode.fileHash === newNode.fileHash) {
      changeType = 'unchanged';
    } else {
      changeType = 'modified';
    }
    
    const changes: SchemaChange[] = [];
    
    // Compare properties if both versions exist
    if (oldNode && newNode) {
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
   * Compare properties between two schema versions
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
          description: `Property "${name}" was removed`,
        });
      }
    }
    
    // Check for added and modified properties
    for (const [name, newProp] of newPropMap) {
      const oldProp = oldPropMap.get(name);
      
      if (!oldProp) {
        // Property added
        const breaking = newProp.required === true;
        changes.push({
          type: 'field_added',
          path: name,
          newValue: newProp.type,
          required: newProp.required,
          breaking,
          description: breaking
            ? `Required property "${name}" was added (breaking)`
            : `Optional property "${name}" was added`,
        });
      } else {
        // Check for type changes
        if (normaliseType(oldProp.type) !== normaliseType(newProp.type)) {
          changes.push(this.describeTypeChange(name, oldProp, newProp));
        }
        
        // Check for required changes
        if (oldProp.required !== newProp.required) {
          const breaking = newProp.required === true;
          changes.push({
            type: 'field_required_changed',
            path: name,
            oldValue: oldProp.required ? 'required' : 'optional',
            newValue: newProp.required ? 'required' : 'optional',
            breaking,
            description: breaking
              ? `Property "${name}" is now required (breaking)`
              : `Property "${name}" is now optional`,
          });
        }
      }
    }
    
    return changes;
  }
  
  /**
   * Type change; only adding enum values (nothing else changed) is non-breaking.
   */
  private describeTypeChange(name: string, oldProp: PropertyInfo, newProp: PropertyInfo): SchemaChange {
    const change: SchemaChange = {
      type: 'field_type_changed',
      path: name,
      oldValue: oldProp.type,
      newValue: newProp.type,
      breaking: true,
      description: `Property "${name}" type changed from "${oldProp.type}" to "${newProp.type}"`,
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
        change.description = `Property "${name}" enum value(s) removed: ${removed.join(', ')}`;
      } else if (restUnchanged) {
        change.breaking = false;
        change.description = `Property "${name}" enum value(s) added: ${added.join(', ')}`;
      }
    } else if (!oldProp.nullable && newProp.nullable) {
      change.description = `Property "${name}" is now nullable (${oldProp.type} → ${newProp.type})`;
    } else if (oldProp.ref && newProp.ref && oldProp.ref !== newProp.ref) {
      change.description = `Property "${name}" $ref changed from ${oldProp.ref} to ${newProp.ref}`;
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
