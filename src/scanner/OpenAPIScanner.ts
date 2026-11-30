/**
 * OpenAPI/Swagger scanner
 * Extracts API endpoints and schema definitions
 */

import * as fs from 'fs';
import * as yaml from 'js-yaml';
import { GraphNode, GraphEdge, PropertyInfo } from '../core/types';

const HTTP_METHODS = ['get', 'post', 'put', 'delete', 'patch', 'head', 'options', 'trace'];

// Inline schemas nest at most this deep; guards against YAML alias loops
const MAX_INLINE_DEPTH = 10;

export class OpenAPIScanner {

  async scan(filePath: string, fileHash: string): Promise<{ nodes: GraphNode[]; edges: GraphEdge[] }> {
    const content = fs.readFileSync(filePath, 'utf-8');

    // Normalize to relative path
    const relativePath = this.toRelativePath(filePath);

    const spec = filePath.endsWith('.json')
      ? JSON.parse(content)
      : yaml.load(content);

    const nodes: GraphNode[] = [];
    const edges: GraphEdge[] = [];

    // Extract schemas/components; a schema that $refs another depends on it
    if (spec?.components?.schemas) {
      for (const [name, schema] of Object.entries(spec.components.schemas)) {
        const node = this.parseSchema(name, (schema || {}) as any, relativePath, fileHash);
        nodes.push(node);
        edges.push(...this.refEdges(schema, node.id, relativePath));
      }
    }

    // Extract API endpoints
    if (spec?.paths) {
      for (const [pathStr, pathItem] of Object.entries(spec.paths as Record<string, any>)) {
        if (!pathItem || typeof pathItem !== 'object') continue;
        for (const [method, operation] of Object.entries(pathItem)) {
          if (!HTTP_METHODS.includes(method) || !operation) continue;
          const apiNode = this.parseOperation(spec, pathStr, method, operation, pathItem.parameters, relativePath, fileHash);
          nodes.push(apiNode);
          edges.push(...this.refEdges(operation, apiNode.id, relativePath));
        }
      }
    }

    return { nodes, edges };
  }

  /**
   * Edges from each referenced component schema to the node that uses it,
   * so impact on a schema reaches the schemas and operations built on it.
   */
  private refEdges(obj: unknown, dependentId: string, filePath: string): GraphEdge[] {
    return this.extractSchemaRefs(obj)
      .map(ref => `${filePath}:${ref}`)
      .filter(sourceId => sourceId !== dependentId)
      .map(sourceId => ({
        id: `${sourceId}-used-by-${dependentId}`,
        source: sourceId,
        target: dependentId,
        type: 'uses' as const,
        confidence: 1.0,
      }));
  }

  private parseSchema(name: string, schema: any, filePath: string, fileHash: string): GraphNode {
    return {
      id: `${filePath}:${name}`,
      type: 'schema',
      name,
      filePath,
      fileHash,
      metadata: {
        kind: 'openapi-schema',
        description: schema.description,
      },
      properties: this.flattenProperties(schema, ''),
      lastModified: new Date().toISOString(),
    };
  }

  /**
   * Properties of an object schema, plus those of inline nested objects
   * as dotted paths: `address.line1`, `lines[].sku`.
   */
  private flattenProperties(
    schema: any,
    prefix: string,
    direction?: PropertyInfo['direction'],
    depth = 0
  ): PropertyInfo[] {
    if (!schema || typeof schema !== 'object' || depth > MAX_INLINE_DEPTH) return [];
    const properties: PropertyInfo[] = [];
    const required: string[] = this.collectRequired(schema);

    for (const [propName, rawPropSchema] of Object.entries(this.collectProperties(schema))) {
      const propSchema = (rawPropSchema || {}) as any;
      const name = `${prefix}${propName}`;
      properties.push({
        name,
        required: required.includes(propName),
        description: propSchema.description,
        direction,
        ...this.describePropertyType(propSchema),
      });
      properties.push(...this.flattenNested(propSchema, name, direction, depth + 1));
    }
    return properties;
  }

  /**
   * Inline object or array-of-inline-object children of a property.
   * $ref targets are their own nodes, so they are not inlined here.
   */
  private flattenNested(
    propSchema: any,
    name: string,
    direction: PropertyInfo['direction'],
    depth: number
  ): PropertyInfo[] {
    if (propSchema.$ref) return [];
    if (propSchema.items && !propSchema.items.$ref) {
      return this.flattenProperties(propSchema.items, `${name}[].`, direction, depth);
    }
    return this.flattenProperties(propSchema, `${name}.`, direction, depth);
  }

  // `properties` merged across inline allOf members
  private collectProperties(schema: any): Record<string, unknown> {
    const merged: Record<string, unknown> = {};
    for (const part of Array.isArray(schema.allOf) ? schema.allOf : []) {
      if (part && !part.$ref) Object.assign(merged, this.collectProperties(part));
    }
    return Object.assign(merged, schema.properties || {});
  }

  private collectRequired(schema: any): string[] {
    const own: string[] = Array.isArray(schema.required) ? schema.required : [];
    const fromAllOf = (Array.isArray(schema.allOf) ? schema.allOf : [])
      .filter((part: any) => part && !part.$ref)
      .flatMap((part: any) => this.collectRequired(part));
    return [...own, ...fromAllOf];
  }

  /**
   * Fold $ref, format, enum and nullable into one comparable type string,
   * e.g. `$ref:Customer`, `string<date-time>`, `"open" | "paid" | null`.
   */
  private describePropertyType(propSchema: any): Pick<PropertyInfo, 'type' | 'nullable' | 'enumValues' | 'format' | 'ref'> {
    const ref = this.refName(propSchema.$ref);
    const format = typeof propSchema.format === 'string' ? propSchema.format : undefined;
    const enumValues = Array.isArray(propSchema.enum) ? propSchema.enum.map((v: unknown) => String(v)) : undefined;
    const typeList = Array.isArray(propSchema.type) ? propSchema.type : [propSchema.type];
    // OpenAPI 3.0 `nullable: true`, or 3.1 `type: [x, "null"]`
    const nullable = propSchema.nullable === true || typeList.includes('null') || undefined;

    let type: string;
    if (ref) {
      type = `$ref:${ref}`;
    } else if (enumValues) {
      type = enumValues.map((v: string) => JSON.stringify(v)).join(' | ');
    } else if (typeList[0] === 'array' && propSchema.items) {
      const itemType = this.describePropertyType(propSchema.items).type;
      type = itemType.includes('|') ? `(${itemType})[]` : `${itemType}[]`;
    } else {
      type = typeList.filter((t: unknown) => t && t !== 'null').join(' | ') || 'object';
    }
    if (format) type = `${type}<${format}>`;
    if (nullable) type = `${type} | null`;

    return { type, nullable, enumValues, format, ref };
  }

  private refName(ref: unknown): string | undefined {
    if (typeof ref !== 'string') return undefined;
    return ref.split('/').pop();
  }

  /**
   * Follow a local `#/components/...` $ref (parameters, requestBodies, responses).
   */
  private resolveLocalRef(spec: any, obj: any): any {
    if (!obj || typeof obj.$ref !== 'string' || !obj.$ref.startsWith('#/')) return obj;
    if (obj.$ref.startsWith('#/components/schemas/')) return obj;
    const target = obj.$ref.slice(2).split('/').reduce((node: any, key: string) => node?.[key], spec);
    return target ?? obj;
  }

  // The JSON body schema of a requestBody or response, else the first media type's
  private contentSchema(content: any): any {
    if (!content || typeof content !== 'object') return undefined;
    const media = content['application/json'] ?? Object.values(content)[0];
    return (media as any)?.schema;
  }

  private parseOperation(
    spec: any,
    path: string,
    method: string,
    operation: any,
    pathLevelParameters: any,
    filePath: string,
    fileHash: string
  ): GraphNode {
    const operationId = operation.operationId || `${method}_${path.replace(/\//g, '_')}`;

    return {
      id: `${filePath}:${operationId}`,
      type: 'api',
      name: operationId,
      filePath,
      fileHash,
      metadata: {
        kind: 'openapi-operation',
        path,
        method: method.toUpperCase(),
        summary: operation.summary,
        description: operation.description,
      },
      properties: [
        ...this.parameterProperties(spec, pathLevelParameters, operation.parameters),
        ...this.requestBodyProperties(spec, operation.requestBody),
        ...this.responseProperties(spec, operation.responses),
      ],
      lastModified: new Date().toISOString(),
    };
  }

  /**
   * `param.<in>.<name>`; operation-level parameters override path-level ones.
   */
  private parameterProperties(spec: any, pathLevel: any, operationLevel: any): PropertyInfo[] {
    const byKey = new Map<string, any>();
    for (const list of [pathLevel, operationLevel]) {
      for (const raw of Array.isArray(list) ? list : []) {
        const param = this.resolveLocalRef(spec, raw);
        if (param?.name && param?.in) byKey.set(`${param.in}.${param.name}`, param);
      }
    }
    return Array.from(byKey.entries()).map(([key, param]) => ({
      name: `param.${key}`,
      required: param.in === 'path' || param.required === true,
      description: param.description,
      direction: 'request' as const,
      ...this.describePropertyType(param.schema || {}),
    }));
  }

  private requestBodyProperties(spec: any, rawBody: any): PropertyInfo[] {
    const body = this.resolveLocalRef(spec, rawBody);
    if (!body) return [];
    const schema = this.contentSchema(body.content) || {};
    return [
      {
        name: 'body',
        required: body.required === true,
        description: body.description,
        direction: 'request',
        ...this.describePropertyType(schema),
      },
      ...this.flattenNested(schema, 'body', 'request', 1),
    ];
  }

  /**
   * `response.<code>` for each declared status code, plus inline body fields.
   */
  private responseProperties(spec: any, responses: any): PropertyInfo[] {
    if (!responses || typeof responses !== 'object') return [];
    return Object.entries(responses).flatMap(([code, rawResponse]) => {
      const response = this.resolveLocalRef(spec, rawResponse) || {};
      const schema = this.contentSchema(response.content);
      const name = `response.${code}`;
      return [
        {
          name,
          required: true,
          description: response.description,
          direction: 'response' as const,
          ...(schema ? this.describePropertyType(schema) : { type: 'none' }),
        },
        ...(schema ? this.flattenNested(schema, name, 'response', 1) : []),
      ];
    });
  }

  private extractSchemaRefs(obj: any, refs: Set<string> = new Set()): string[] {
    if (typeof obj !== 'object' || obj === null) {
      return Array.from(refs);
    }

    if (obj.$ref && typeof obj.$ref === 'string') {
      // Extract schema name from #/components/schemas/SchemaName
      const match = obj.$ref.match(/#\/components\/schemas\/(.+)/);
      if (match) {
        refs.add(match[1]);
      }
    }

    for (const value of Object.values(obj)) {
      this.extractSchemaRefs(value, refs);
    }

    return Array.from(refs);
  }

  /**
   * Convert absolute path to relative path from project root
   */
  private toRelativePath(absolutePath: string): string {
    const cwd = process.cwd();
    if (absolutePath.startsWith(cwd)) {
      return absolutePath.substring(cwd.length + 1);
    }
    return absolutePath;
  }
}
