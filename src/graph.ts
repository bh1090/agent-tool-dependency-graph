export type RawTool = Record<string, unknown>;

export type ToolField = {
  name: string;
  normalized: string;
  required: boolean;
  source: "input" | "output";
  description?: string;
};

export type NormalizedTool = {
  id: string;
  name: string;
  toolkit: string;
  description: string;
  tags: string[];
  inputs: ToolField[];
  outputs: ToolField[];
};

export type GraphNode = {
  id: string;
  name: string;
  toolkit: string;
  description: string;
  inputCount: number;
  outputCount: number;
};

export type GraphEdge = {
  from: string;
  to: string;
  label: string;
  confidence: "high" | "medium" | "low";
  reason: string;
};

export type Graph = {
  nodes: GraphNode[];
  edges: GraphEdge[];
  stats: {
    nodeCount: number;
    edgeCount: number;
    unresolvedRequiredInputs: number;
  };
  unresolvedInputs: Array<{
    toolId: string;
    toolName: string;
    input: string;
  }>;
};

export type GraphOptions = {
  allowCrossToolkit: boolean;
  includeUserInputs: boolean;
  minConfidence: "high" | "medium" | "low";
};

const USER_INPUT_HINTS = new Set([
  "query",
  "prompt",
  "message",
  "body",
  "title",
  "subject",
  "content",
  "description",
  "text",
  "comment",
  "reason",
  "name",
]);

const FIELD_SYNONYMS: Record<string, string[]> = {
  email: ["email_address", "user_email"],
  email_address: ["email"],
  thread_id: ["threadid", "id"],
  message_id: ["messageid"],
  issue_number: ["issue_id", "number"],
  repo: ["repo_name", "repository"],
  repo_name: ["repo"],
  owner: ["user", "username"],
  user: ["owner", "username"],
};

const confidenceRank: Record<GraphOptions["minConfidence"], number> = {
  high: 3,
  medium: 2,
  low: 1,
};

function normalizeFieldName(value: string): string {
  const withUnderscores = value
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/([A-Z]+)([A-Z][a-z0-9])/g, "$1_$2");

  return withUnderscores
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function expandFieldVariants(normalized: string): string[] {
  const variants = new Set<string>([normalized]);
  const synonymList = FIELD_SYNONYMS[normalized];
  if (synonymList) {
    for (const synonym of synonymList) {
      variants.add(normalizeFieldName(synonym));
    }
  }
  return Array.from(variants);
}

function isLikelyUserInput(normalized: string): boolean {
  if (USER_INPUT_HINTS.has(normalized)) {
    return true;
  }
  if (normalized.endsWith("_text") || normalized.endsWith("_message")) {
    return true;
  }
  return false;
}

function readString(value: unknown): string {
  if (typeof value === "string") {
    return value;
  }
  return "";
}

function getObject(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

function getToolkitFromObject(value: Record<string, unknown>): string {
  return (
    readString(value.slug) ||
    readString(value.name) ||
    readString(value.toolkit) ||
    "unknown"
  );
}

function extractSchemaProperties(schema: Record<string, unknown>): {
  properties: Record<string, unknown>;
  required: string[];
} {
  const properties = getObject(schema.properties) ?? {};
  const required = Array.isArray(schema.required)
    ? schema.required.filter((item) => typeof item === "string")
    : [];
  return { properties, required };
}

function resolveSchemaCandidate(tool: RawTool, keys: string[]): Record<string, unknown> | null {
  for (const key of keys) {
    const candidate = getObject(tool[key]);
    if (!candidate) {
      continue;
    }
    const asSchema = getObject(candidate.schema) ?? candidate;
    const asParameters = getObject(candidate.parameters);
    if (asParameters) {
      return asParameters;
    }
    if (asSchema.properties) {
      return asSchema;
    }
  }
  return null;
}

function collectSchemaPropertyNames(
  schema: Record<string, unknown>,
  defs: Record<string, unknown> | null,
  accumulator: Set<string>,
  depth: number,
) {
  if (depth <= 0) {
    return;
  }

  const ref = readString(schema["$ref"]);
  if (ref && defs) {
    const defKey = ref.replace(/^#\/\$defs\//, "");
    const defSchema = getObject(defs[defKey]);
    if (defSchema) {
      collectSchemaPropertyNames(defSchema, defs, accumulator, depth - 1);
    }
  }

  const { properties } = extractSchemaProperties(schema);
  for (const key of Object.keys(properties)) {
    accumulator.add(key);
    const child = getObject(properties[key]);
    if (child) {
      collectSchemaPropertyNames(child, defs, accumulator, depth - 1);
    }
  }
}

function extractFieldsFromSchema(
  schema: Record<string, unknown> | null,
  source: "input" | "output",
): ToolField[] {
  if (!schema) {
    return [];
  }
  const { properties, required } = extractSchemaProperties(schema);
  const fields: ToolField[] = [];
  const defs = getObject(schema["$defs"]);
  const allPropertyNames = new Set<string>(Object.keys(properties));

  if (defs) {
    collectSchemaPropertyNames(schema, defs, allPropertyNames, 3);
    for (const def of Object.values(defs)) {
      const defSchema = getObject(def);
      if (defSchema) {
        collectSchemaPropertyNames(defSchema, defs, allPropertyNames, 2);
      }
    }
  }

  for (const key of allPropertyNames) {
    const propertySchema = getObject(properties[key]);
    const normalized = normalizeFieldName(key);
    fields.push({
      name: key,
      normalized,
      required: required.includes(key),
      source,
      description: propertySchema ? readString(propertySchema.description) : "",
    });
  }
  return fields;
}

function getToolId(tool: RawTool): string {
  return (
    readString(tool.slug) ||
    readString(tool.name) ||
    readString(tool.tool_name) ||
    readString(tool.action) ||
    readString(tool.id) ||
    "unknown_tool"
  );
}

function getToolkitName(tool: RawTool): string {
  const rawToolkit = getObject(tool.toolkit);
  if (rawToolkit) {
    return getToolkitFromObject(rawToolkit);
  }
  return (
    readString(tool.toolkit) ||
    readString(tool.toolkit_name) ||
    readString(tool.toolkitName) ||
    "unknown"
  );
}

function getDescription(tool: RawTool): string {
  return (
    readString(tool.description) ||
    readString(tool.summary) ||
    readString(tool.display_name) ||
    ""
  );
}

function getTags(tool: RawTool): string[] {
  const tags = Array.isArray(tool.tags)
    ? tool.tags.filter((tag) => typeof tag === "string")
    : [];
  return tags.map((tag) => tag.trim()).filter(Boolean);
}

function inferOutputsFromText(
  text: string,
  toolName: string,
  toolkit: string,
): ToolField[] {
  const lowered = text.toLowerCase();
  const nameLower = toolName.toLowerCase();
  const outputs: ToolField[] = [];
  const toolkitLower = toolkit.toLowerCase();

  const includesAny = (value: string, needles: string[]) =>
    needles.some((needle) => value.includes(needle));

  const issueHints = ["list issues", "get issue", "search issues", "find issues", "create issue"];
  const prHints = [
    "list pull requests",
    "get pull request",
    "search pull requests",
    "create pull request",
  ];
  const threadHints = ["list threads", "get thread"];
  const messageHints = ["get message", "list messages", "create email", "create draft", "send email"];
  const commentHints = ["create comment", "list comments", "get comment", "issue comment"];

  if (includesAny(nameLower, issueHints)) {
    outputs.push({
      name: "issue_number",
      normalized: "issue_number",
      required: false,
      source: "output",
      description: "Inferred from issue-related action",
    });
  }

  if (includesAny(nameLower, prHints)) {
    outputs.push({
      name: "pull_request_number",
      normalized: "pull_request_number",
      required: false,
      source: "output",
      description: "Inferred from pull request action",
    });
  }

  if (includesAny(nameLower, threadHints) ||
      (toolkitLower.includes("google") && nameLower.includes("thread"))) {
    outputs.push({
      name: "thread_id",
      normalized: "thread_id",
      required: false,
      source: "output",
      description: "Inferred from thread-related action",
    });
  }

  if (includesAny(nameLower, messageHints)) {
    outputs.push({
      name: "message_id",
      normalized: "message_id",
      required: false,
      source: "output",
      description: "Inferred from message-related action",
    });
  }

  if (includesAny(nameLower, commentHints) || lowered.includes("review comment")) {
    outputs.push({
      name: "comment_id",
      normalized: "comment_id",
      required: false,
      source: "output",
      description: "Inferred from comment-related action",
    });
  }

  return outputs;
}

export function normalizeTools(rawTools: RawTool[]): NormalizedTool[] {
  return rawTools.map((tool) => {
    const inputSchema = resolveSchemaCandidate(tool, [
      "input_schema",
      "inputSchema",
      "inputParameters",
      "input_parameters",
      "schema",
      "parameters",
      "request_schema",
      "requestSchema",
    ]);

    const outputSchema = resolveSchemaCandidate(tool, [
      "output_schema",
      "outputSchema",
      "outputParameters",
      "output_parameters",
      "response_schema",
      "responseSchema",
      "result_schema",
      "resultSchema",
      "returns",
    ]);

    const inputs = extractFieldsFromSchema(inputSchema, "input");
    const outputs = extractFieldsFromSchema(outputSchema, "output");

    const id = getToolId(tool);
    const displayName = readString(tool.name) || id;
    const tags = getTags(tool);
    const inferredOutputs = inferOutputsFromText(
      `${displayName} ${getDescription(tool)} ${tags.join(" ")}`,
      displayName,
      getToolkitName(tool),
    );
    return {
      id,
      name: displayName,
      toolkit: getToolkitName(tool),
      description: getDescription(tool),
      tags,
      inputs,
      outputs: [...outputs, ...inferredOutputs],
    };
  });
}

export function buildGraph(
  tools: NormalizedTool[],
  options: GraphOptions,
): Graph {
  const nodes: GraphNode[] = tools.map((tool) => ({
    id: tool.id,
    name: tool.name,
    toolkit: tool.toolkit,
    description: tool.description,
    inputCount: tool.inputs.length,
    outputCount: tool.outputs.length,
  }));

  const userNodeId = "USER_INPUT";
  if (options.includeUserInputs) {
    nodes.push({
      id: userNodeId,
      name: "User Input",
      toolkit: "user",
      description: "Inputs provided directly by the user",
      inputCount: 0,
      outputCount: 0,
    });
  }

  const outputIndex = new Map<string, { toolId: string; toolkit: string }[]>();
  for (const tool of tools) {
    for (const output of tool.outputs) {
      const list = outputIndex.get(output.normalized) ?? [];
      list.push({ toolId: tool.id, toolkit: tool.toolkit });
      outputIndex.set(output.normalized, list);
    }
  }

  const edges: GraphEdge[] = [];
  const unresolvedInputs: Graph["unresolvedInputs"] = [];

  const toolNameIndex = new Map<string, NormalizedTool>();
  for (const tool of tools) {
    toolNameIndex.set(tool.name.toLowerCase(), tool);
  }

  const heuristicProducers: Record<string, string[]> = {
    issue_number: [
      "list issues",
      "get issue",
      "search issues",
      "find issues",
      "create issue",
    ],
    thread_id: ["list threads", "get thread"],
    message_id: ["create email", "send email", "get message", "list messages"],
    comment_id: ["create comment", "list comments", "get comment"],
    pull_request_number: [
      "list pull requests",
      "get pull request",
      "search pull requests",
      "create pull request",
    ],
  };

  function findToolByNameFragment(fragment: string): NormalizedTool | null {
    const needle = fragment.toLowerCase().trim();
    if (!needle) {
      return null;
    }
    for (const tool of tools) {
      if (tool.name.toLowerCase().includes(needle)) {
        return tool;
      }
    }
    return toolNameIndex.get(needle) ?? null;
  }

  for (const tool of tools) {
    for (const input of tool.inputs) {
      if (!input.required) {
        continue;
      }

      if (!options.includeUserInputs && isLikelyUserInput(input.normalized)) {
        unresolvedInputs.push({
          toolId: tool.id,
          toolName: tool.name,
          input: input.name,
        });
        continue;
      }

      const variants = expandFieldVariants(input.normalized);
      let matched = false;

      for (const variant of variants) {
        const producers = outputIndex.get(variant);
        if (!producers || producers.length === 0) {
          continue;
        }

        for (const producer of producers) {
          if (!options.allowCrossToolkit && producer.toolkit !== tool.toolkit) {
            continue;
          }

          const confidence = variant === input.normalized ? "high" : "medium";
          if (confidenceRank[confidence] < confidenceRank[options.minConfidence]) {
            continue;
          }

          edges.push({
            from: producer.toolId,
            to: tool.id,
            label: input.name,
            confidence,
            reason:
              confidence === "high"
                ? "Exact field match"
                : "Synonym field match",
          });
          matched = true;
        }
      }

      if (!matched) {
        const desc = (input.description || "").toString();
        const quoted = [...desc.matchAll(/['"]([^'"]+)['"]/g)].map(
          (match) => match[1],
        );

        for (const fragment of quoted) {
          const candidate = findToolByNameFragment(fragment);
          if (!candidate) {
            continue;
          }
          if (!options.allowCrossToolkit && candidate.toolkit !== tool.toolkit) {
            continue;
          }
          edges.push({
            from: candidate.id,
            to: tool.id,
            label: input.name,
            confidence: "low",
            reason: "Input description references another action",
          });
          matched = true;
        }
      }

      if (!matched) {
        const heuristics = heuristicProducers[input.normalized] ?? [];
        let heuristicCount = 0;
        for (const fragment of heuristics) {
          const candidate = findToolByNameFragment(fragment);
          if (!candidate) {
            continue;
          }
          if (!options.allowCrossToolkit && candidate.toolkit !== tool.toolkit) {
            continue;
          }
          if (candidate.id === tool.id) {
            continue;
          }
          edges.push({
            from: candidate.id,
            to: tool.id,
            label: input.name,
            confidence: "low",
            reason: "Heuristic producer match",
          });
          matched = true;
          heuristicCount += 1;
          if (heuristicCount >= 3) {
            break;
          }
        }
      }

      if (!matched) {
        unresolvedInputs.push({
          toolId: tool.id,
          toolName: tool.name,
          input: input.name,
        });
      }

      if (!matched && options.includeUserInputs) {
        if (input.normalized.endsWith("_id") || input.normalized === "id") {
          edges.push({
            from: userNodeId,
            to: tool.id,
            label: input.name,
            confidence: "low",
            reason: "User-supplied identifier",
          });
        }
      }
    }
  }

  return {
    nodes,
    edges,
    stats: {
      nodeCount: nodes.length,
      edgeCount: edges.length,
      unresolvedRequiredInputs: unresolvedInputs.length,
    },
    unresolvedInputs,
  };
}
