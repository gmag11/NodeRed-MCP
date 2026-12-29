/**
 * Shared Zod output schemas for MCP tool responses.
 *
 * Used by server.js to define outputSchema on each registered tool,
 * enabling LLM clients to understand response shapes without parsing JSON.
 */

import { z } from 'zod';

// ── Staging ─────────────────────────────────────────────────────────

export const StagingSummarySchema = z.object({
  pendingChanges: z.number(),
  dirtyNodeIds: z.array(z.string()),
  dirtyFlowIds: z.array(z.string()),
  deployed: z.boolean(),
});

// ── Flow / Subflow summaries ───────────────────────────────────────

export const FlowSummarySchema = z.object({
  id: z.string(),
  label: z.string(),
  type: z.string(),
  disabled: z.boolean(),
  locked: z.boolean(),
  info: z.string(),
  nodeCount: z.number(),
  nodeTypes: z.array(z.string()),
});

export const SubflowSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  info: z.string().optional(),
  inputCount: z.number(),
  outputCount: z.number(),
  nodeCount: z.number(),
  nodeTypes: z.array(z.string()),
  instanceCount: z.number(),
});

// ── Node summaries ──────────────────────────────────────────────────

export const NodeBasicSchema = z.object({
  id: z.string(),
  type: z.string(),
  name: z.string().optional(),
  disabled: z.boolean().optional(),
  x: z.number().optional(),
  y: z.number().optional(),
  wires: z.array(z.array(z.string())).optional(),
  g: z.string().optional(),
});

export const ConfigNodeSummarySchema = z.object({
  id: z.string(),
  type: z.string(),
  name: z.string().optional(),
});

export const PaletteNodeSchema = z.object({
  id: z.string().optional(),
  name: z.string().optional(),
  module: z.string(),
  version: z.string().optional(),
  types: z.array(z.string()).optional(),
  enabled: z.boolean().optional(),
});

// ── Pagination ──────────────────────────────────────────────────────

export const PaginationMeta = z.object({
  offset: z.number(),
  limit: z.number(),
  total: z.number(),
});

// ── Mutation responses ──────────────────────────────────────────────

/** Response for tools that return nodeId + currentState + staging */
export const CreateNodeResponseSchema = z.object({
  nodeId: z.string(),
  currentState: z.object({}).passthrough(),
  staging: StagingSummarySchema,
});

/** Response for flow creation */
export const CreateFlowResponseSchema = z.object({
  flowId: z.string(),
  currentState: z.object({}).passthrough(),
  staging: StagingSummarySchema,
});

/** Response for subflow creation */
export const CreateSubflowResponseSchema = z.object({
  subflowId: z.string(),
  currentState: z.object({}).passthrough(),
  staging: StagingSummarySchema,
});

/** Response for subflow instance creation */
export const CreateSubflowInstanceResponseSchema = z.object({
  instanceId: z.string(),
  currentState: z.object({}).passthrough(),
  staging: StagingSummarySchema,
});

/** Response for updates (previousState + currentState + staging) */
export const UpdateNodeResponseSchema = z.object({
  previousState: z.object({}).passthrough(),
  currentState: z.object({}).passthrough(),
  staging: StagingSummarySchema,
});

export const UpdateFlowResponseSchema = z.object({
  previousState: z.object({}).passthrough(),
  currentState: z.object({}).passthrough(),
  staging: StagingSummarySchema,
});

export const UpdateSubflowResponseSchema = z.object({
  previousState: z.object({}).passthrough(),
  currentState: z.object({}).passthrough(),
  staging: StagingSummarySchema,
});

/** Response for connect-nodes / disconnect-nodes */
export const WireChangeResponseSchema = z.object({
  previousWires: z.array(z.array(z.string())).optional(),
  currentWires: z.array(z.array(z.string())).optional(),
  staging: StagingSummarySchema,
});

/** Response for add-nodes-to-group */
export const AddNodesToGroupResponseSchema = z.object({
  groupId: z.string(),
  created: z.boolean(),
  boundingBox: z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() }).optional(),
  staging: StagingSummarySchema,
});

/** Response for remove-nodes-from-group */
export const RemoveNodesFromGroupResponseSchema = z.object({
  removed: z.array(z.string()),
  staging: StagingSummarySchema,
});

/** Response for import-flow */
export const ImportFlowResponseSchema = z.object({
  imported: z.object({
    flows: z.number(),
    nodes: z.number(),
    configNodes: z.number(),
  }).optional(),
  conflicts: z.number().optional(),
  strategy: z.string().optional(),
  targetFlowId: z.string().optional(),
  staging: StagingSummarySchema,
});

/** Response for delete-node */
export const DeleteNodeResponseSchema = z.object({
  nodeId: z.string(),
  previousState: z.object({}).passthrough(),
  staging: StagingSummarySchema,
});

/** Response for delete-flow */
export const DeleteFlowResponseSchema = z.object({
  flowId: z.string(),
  previousState: z.object({}).passthrough(),
  staging: StagingSummarySchema,
});

/** Response for delete-subflow */
export const DeleteSubflowResponseSchema = z.object({
  subflowId: z.string(),
  previousState: z.object({}).passthrough(),
  staging: StagingSummarySchema,
});

/** Response for delete-group */
export const DeleteGroupResponseSchema = z.object({
  groupId: z.string(),
  previousState: z.object({}).passthrough(),
  staging: StagingSummarySchema,
});

/** Response for delete-context */
export const DeleteContextResponseSchema = z.object({
  success: z.boolean(),
  deletedKeys: z.array(z.string()).optional(),
  staging: StagingSummarySchema.optional(),
});

// ── Special tools ───────────────────────────────────────────────────

export const DeployResponseSchema = z.object({
  success: z.boolean(),
  deployType: z.enum(['full', 'flows', 'nodes']).optional(),
  message: z.string().optional(),
  previousPendingChanges: z.number().optional(),
  staging: StagingSummarySchema,
});

export const InjectMessageResponseSchema = z.object({
  success: z.boolean(),
  nodeId: z.string(),
  message: z.string().optional(),
});

/**
 * Connection state of the Node-RED `/comms` debug stream.
 *
 * `ready` distinguishes "connected but nothing has fired yet" from
 * "not receiving anything at all", which the previous schema could not express.
 */
export const CommsConnectionStateSchema = z.object({
  state: z.enum(['idle', 'connecting', 'open', 'authenticating', 'ready', 'closed']),
  ready: z.boolean(),
  authenticated: z.boolean(),
  subscribed: z.boolean(),
  lastAuthOutcome: z.enum(['ok', 'fail']).nullable(),
});

export const DebugMessagesResponseSchema = z.object({
  messages: z.array(z.object({}).passthrough()),
  total: z.number(),
  bufferSize: z.number(),
  connection: CommsConnectionStateSchema,
  diagnostic: z.string().optional(),
});

export const UninstallNodeResponseSchema = z.object({
  uninstalled: z.boolean(),
  module: z.string(),
});

export const ProjectsStateSchema = z.object({
  state: z.enum(['enabled', 'disabled', 'unknown']),
  reason: z.string().optional(),
});

export const RefreshStagingResponseSchema = z.object({
  previousState: StagingSummarySchema,
  newState: StagingSummarySchema,
  projects: ProjectsStateSchema.optional(),
});

// ── Read-only responses ─────────────────────────────────────────────

export const GetProjectsResponseSchema = z.object({
  projects: z.array(z.string()),
  activeProject: z.string().nullable(),
  workflowMode: z.enum(['manual', 'auto']).nullable(),
});

const ProjectCommitSchema = z.object({
  sha: z.string(),
  subject: z.string(),
  author: z.string(),
  date: z.string(),
  refs: z.array(z.string()),
  merge: z.boolean(),
});

export const GetProjectCommitsResponseSchema = z.object({
  project: z.string(),
  commits: z.array(ProjectCommitSchema),
  total: z.number(),
  nextBefore: z.string().nullable(),
});

export const GetProjectDependenciesResponseSchema = z.object({
  project: z.string(),
  dependencies: z.array(z.object({
    module: z.string(),
    declared: z.string(),
    installed: z.string().nullable(),
    state: z.enum(['ok', 'outdated', 'installed-older', 'not-installed', 'not-comparable']),
    pendingRestart: z.boolean().optional(),
  })),
  unlisted: z.array(z.object({ module: z.string(), installed: z.string() })),
  outdatedCount: z.number(),
});

export const UpdateProjectDependenciesResponseSchema = z.object({
  project: z.string(),
  updated: z.array(z.object({ module: z.string(), from: z.string(), to: z.string() })),
  committed: z.boolean(),
  message: z.string(),
});

const NodeChangeCountsSchema = z.object({
  added: z.number(),
  deleted: z.number(),
  changed: z.number(),
  positionOnly: z.number(),
});

const FlowChangesSchema = NodeChangeCountsSchema.extend({
  id: z.string(),
  label: z.string(),
  type: z.string(),
  flowChange: z.string().optional(),
});

const ProjectFileSchema = z.object({
  file: z.string(),
  oldFile: z.string().optional(),
  change: z.string(),
});

export const StageProjectFilesResponseSchema = z.object({
  project: z.string(),
  staged: z.array(z.string()),
  toCommit: z.array(ProjectFileSchema),
  notStaged: z.array(ProjectFileSchema),
  sshKeyUsed: z.string().optional(),
  warnings: z.array(z.string()),
});

export const CommitProjectResponseSchema = z.object({
  project: z.string(),
  commit: ProjectCommitSchema,
  files: z.array(ProjectFileSchema),
  notCommitted: z.array(ProjectFileSchema),
  remoteBranch: z.string().nullable(),
  commitsToPush: z.number().nullable(),
  // Only when the access to the remote had to be recovered
  sshKeyUsed: z.string().optional(),
  message: z.string(),
});

export const PushProjectResponseSchema = z.object({
  project: z.string(),
  remoteBranch: z.string(),
  pushed: z.array(ProjectCommitSchema),
  sshKeyUsed: z.string().optional(),
  message: z.string(),
});

export const GetProjectDiffResponseSchema = ProjectFileSchema.partial().extend({
  project: z.string(),
  source: z.enum(['working-tree', 'index', 'commit']),
  commit: ProjectCommitSchema.optional(),
  // Overview
  files: z.array(ProjectFileSchema).optional(),
  flowFile: z.object({
    file: z.string(),
    summary: NodeChangeCountsSchema,
    flows: z.array(FlowChangesSchema),
  }).optional(),
  // Flow file
  summary: NodeChangeCountsSchema.optional(),
  flows: z.array(FlowChangesSchema).optional(),
  nodes: z.array(z.object({
    id: z.string(),
    type: z.string(),
    name: z.string(),
    flowId: z.string(),
    change: z.enum(['added', 'deleted', 'changed', 'position']),
    properties: z.array(z.object({
      property: z.string(),
      old: z.any(),
      new: z.any(),
      diff: z.string().optional(),
      truncated: z.boolean().optional(),
    })).optional(),
    node: z.record(z.any()).optional(),
  })).optional(),
  // Any other file
  diff: z.string().optional(),
  note: z.string().optional(),
  totalCount: z.number().optional(),
  offset: z.number().optional(),
  limit: z.number().optional(),
  hasMore: z.boolean().optional(),
});

export const PaletteUpdatesResponseSchema = z.object({
  updates: z.array(z.object({
    module: z.string(),
    installed: z.string(),
    latest: z.string(),
    mayBreak: z.boolean(),
    url: z.string().optional(),
  })),
  pendingRestart: z.array(z.object({ module: z.string(), installed: z.string(), pending: z.string() })),
  notInCatalogue: z.array(z.object({ module: z.string(), installed: z.string() })),
  upToDate: z.number(),
  updatesAllowed: z.boolean().nullable(),
  warnings: z.array(z.string()),
});

export const UpdateNodeModuleResponseSchema = z.object({
  module: z.string(),
  running: z.string(),
  pending: z.string(),
  restartRequired: z.boolean(),
  message: z.string(),
  // Only when projects are enabled and one is active
  projectDependencies: z.object({
    project: z.string(),
    outOfSync: z.array(z.object({
      module: z.string(), declared: z.string(), installed: z.string(), state: z.string(),
    })),
    nextStep: z.string().optional(),
  }).optional(),
  warning: z.string().optional(),
});

export const FlowNodesResponseSchema = z.object({
  nodes: z.array(NodeBasicSchema),
  total: z.number(),
  offset: z.number(),
  limit: z.number(),
});

export const FlowDiagramResponseSchema = z.object({
  mermaid: z.string(),
  nodeCount: z.number(),
});

export const ConfigNodesResponseSchema = z.object({
  configNodes: z.array(ConfigNodeSummarySchema),
  total: z.number(),
});

export const PaletteNodesResponseSchema = z.object({
  nodes: z.array(PaletteNodeSchema),
  total: z.number(),
  offset: z.number(),
  limit: z.number(),
});

export const SubflowDetailResponseSchema = z.object({
  subflow: z.object({}).passthrough(),
  internalNodes: z.array(NodeBasicSchema),
  instances: z.array(z.object({}).passthrough()),
  mermaid: z.string(),
});

export const SkillListResponseSchema = z.object({
  categories: z.array(
    z.object({
      name: z.string(),
      skills: z.array(
        z.object({
          name: z.string(),
          description: z.string(),
          uri: z.string(),
          useCase: z.string(),
        })
      ),
    })
  ),
});

export const SuccessResponseSchema = z.object({
  success: z.boolean(),
  message: z.string().optional(),
});

/** Generic passthrough schema for tools with variable/untyped responses. */
export const GenericObjectSchema = z.object({}).passthrough();
