import { z } from 'zod'

// ============================================================
// Zod schemas for validating trace data at API boundaries
// ============================================================

export const supportedLanguageSchema = z.enum([
  'python',
  'javascript',
  'typescript',
  'c',
  'cpp',
  'csharp',
  'rust',
  'go',
])

export const executionStatusSchema = z.enum(['completed', 'error', 'timeout', 'oom'])

export const executionEventSchema = z.enum([
  'step_line',
  'call',
  'return',
  'exception',
  'yield',
  'await',
  'loop_iteration',
  'branch',
  'alloc',
  'dealloc',
  'move',
  'borrow',
  'borrow_end',
])

// ============================================================
// Value schemas
// ============================================================

const baseTracedValueSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('int'), value: z.number() }),
  z.object({ kind: z.literal('float'), value: z.number() }),
  z.object({ kind: z.literal('bool'), value: z.boolean() }),
  z.object({ kind: z.literal('string'), value: z.string() }),
  z.object({ kind: z.literal('char'), value: z.string().max(1) }),
  z.object({ kind: z.literal('null') }),
  z.object({ kind: z.literal('undefined') }),
  z.object({ kind: z.literal('ref'), address: z.string() }),
  z.object({
    kind: z.literal('pointer'),
    address: z.string(),
    pointsTo: z.string().nullable(),
  }),
  z.object({ kind: z.literal('error'), message: z.string() }),
  z.object({ kind: z.literal('uninitialized') }),
  z.object({ kind: z.literal('moved') }),
])

// For enum_variant with recursive fields, use lazy
export const tracedValueSchema: z.ZodType<unknown> = z.lazy(() =>
  z.union([
    baseTracedValueSchema,
    z.object({
      kind: z.literal('enum_variant'),
      variant: z.string(),
      fields: z.array(tracedValueSchema),
    }),
  ]),
)

// ============================================================
// Scope & Variable schemas
// ============================================================

export const ownershipInfoSchema = z.object({
  owner: z.string(),
  moved: z.boolean(),
  borrowed: z.boolean(),
  borrowType: z.enum(['shared', 'mutable']).optional(),
  borrowCount: z.number().int().min(0),
  lifetime: z.string().optional(),
})

export const pointerInfoSchema = z.object({
  rawAddress: z.string(),
  pointsTo: z.string().nullable(),
  valid: z.boolean(),
  isNull: z.boolean(),
  indirectionLevel: z.number().int().min(1),
})

export const tracedVariableSchema = z.object({
  name: z.string(),
  type: z.string(),
  value: tracedValueSchema,
  changed: z.boolean(),
  address: z.string().optional(),
  ownership: ownershipInfoSchema.optional(),
  pointerInfo: pointerInfoSchema.optional(),
})

export const orderedScopeSchema = z.object({
  order: z.array(z.string()),
  variables: z.record(z.string(), tracedVariableSchema),
})

export const stackFrameSchema = z.object({
  frameId: z.string(),
  functionName: z.string(),
  fileName: z.string(),
  callLine: z.number().int(),
  locals: orderedScopeSchema,
  parameters: orderedScopeSchema,
  returnValue: tracedValueSchema.optional(),
  stackAddress: z.string().optional(),
})

// ============================================================
// Heap schemas
// ============================================================

export const heapContentSchema: z.ZodType<unknown> = z.lazy(() =>
  z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('sequence'), elements: z.array(tracedValueSchema) }),
    z.object({
      kind: z.literal('mapping'),
      entries: z.array(z.object({ key: tracedValueSchema, value: tracedValueSchema })),
    }),
    z.object({
      kind: z.literal('fields'),
      entries: z.array(
        z.object({
          name: z.string(),
          value: tracedValueSchema,
          offset: z.number().optional(),
        }),
      ),
    }),
    z.object({ kind: z.literal('set_entries'), elements: z.array(tracedValueSchema) }),
    z.object({ kind: z.literal('raw_bytes'), hex: z.string() }),
  ]),
)

export const heapObjectSchema = z.object({
  address: z.string(),
  type: z.string(),
  kind: z.enum([
    'list',
    'tuple',
    'dict',
    'set',
    'object',
    'struct',
    'array',
    'string',
    'function',
    'class',
    'closure',
    'iterator',
    'buffer',
    'linked_node',
    'tree_node',
  ]),
  allocationType: z
    .enum(['stack', 'heap_malloc', 'heap_new', 'heap_box', 'heap_vec', 'heap_rc', 'heap_arc'])
    .optional(),
  sizeBytes: z.number().int().min(0).optional(),
  freed: z.boolean().optional(),
  allocatedAtStep: z.number().int().min(0).optional(),
  freedAtStep: z.number().int().min(0).optional(),
  content: heapContentSchema,
})

// ============================================================
// Language extension schemas
// ============================================================

export const borrowInfoSchema = z.object({
  borrowId: z.string(),
  borrower: z.string(),
  borrowedFrom: z.string(),
  kind: z.enum(['shared', 'mutable']),
  startLine: z.number().int(),
  endLine: z.number().int().optional(),
  startStep: z.number().int(),
  endStep: z.number().int().optional(),
  active: z.boolean(),
})

export const lifetimeInfoSchema = z.object({
  name: z.string(),
  boundVariables: z.array(z.string()),
  startStep: z.number().int(),
  endStep: z.number().int().optional(),
})

export const ownershipEventSchema = z.object({
  kind: z.enum(['move', 'clone', 'drop', 'borrow_start', 'borrow_end']),
  from: z.string(),
  to: z.string().optional(),
  line: z.number().int(),
})

export const rustExtensionsSchema = z.object({
  activeBorrows: z.array(borrowInfoSchema),
  activeLifetimes: z.array(lifetimeInfoSchema),
  ownershipEvents: z.array(ownershipEventSchema),
  borrowCheckerNotes: z.array(z.string()).optional(),
})

export const memoryAllocationSchema = z.object({
  id: z.string(),
  startAddress: z.string(),
  sizeBytes: z.number().int().min(0),
  method: z.enum(['malloc', 'calloc', 'realloc', 'new', 'new[]', 'stack']),
  freed: z.boolean(),
  allocLine: z.number().int(),
  freeLine: z.number().int().optional(),
})

export const memoryIssueSchema = z.object({
  kind: z.enum([
    'memory_leak',
    'double_free',
    'use_after_free',
    'buffer_overflow',
    'null_dereference',
    'dangling_pointer',
  ]),
  description: z.string(),
  line: z.number().int(),
})

export const cExtensionsSchema = z.object({
  allocations: z.array(memoryAllocationSchema),
  pointers: z.array(
    z.object({
      pointer: z.string(),
      target: z.string(),
      valid: z.boolean(),
    }),
  ),
  memoryIssues: z.array(memoryIssueSchema),
})

export const languageExtensionsSchema = z.object({
  rust: rustExtensionsSchema.optional(),
  c: cExtensionsSchema.optional(),
  go: z
    .object({
      goroutines: z.array(
        z.object({
          id: z.number(),
          state: z.enum(['running', 'sleeping', 'waiting', 'dead']),
          currentFunction: z.string(),
          currentLine: z.number().int(),
        }),
      ),
      channels: z.array(
        z.object({
          name: z.string(),
          type: z.string(),
          bufferSize: z.number().int(),
          currentItems: z.number().int(),
          closed: z.boolean(),
        }),
      ),
    })
    .optional(),
})

// ============================================================
// Execution step schema
// ============================================================

export const executionStepSchema = z.object({
  index: z.number().int().min(0),
  line: z.number().int().min(1),
  column: z.number().int().min(1).optional(),
  event: executionEventSchema,
  functionName: z.string(),
  stdout: z.string(),
  stderr: z.string(),
  awaitingStdin: z.boolean(),
  callStack: z.array(stackFrameSchema),
  heap: z.record(z.string(), heapObjectSchema),
  globals: orderedScopeSchema,
  extensions: languageExtensionsSchema.optional(),
})

// ============================================================
// Top-level trace schema
// ============================================================

export const executionErrorSchema = z.object({
  type: z.string(),
  message: z.string(),
  line: z.number().int().optional(),
  column: z.number().int().optional(),
  traceback: z.string().optional(),
})

export const traceMetadataSchema = z.object({
  totalSteps: z.number().int().min(0),
  executionTimeMs: z.number().min(0),
  peakMemoryBytes: z.number().int().min(0),
  runtimeVersion: z.string(),
})

export const executionTraceSchema = z.object({
  code: z.string(),
  language: supportedLanguageSchema,
  steps: z.array(executionStepSchema),
  status: executionStatusSchema,
  error: executionErrorSchema.optional(),
  metadata: traceMetadataSchema,
})

// ============================================================
// API request/response schemas
// ============================================================

export const executeRequestSchema = z.object({
  code: z.string().min(1).max(10_000),
  language: supportedLanguageSchema,
  stdin: z.string().max(1_000).optional(),
})

export type ExecuteRequest = z.infer<typeof executeRequestSchema>

export const executeResponseSchema = z.object({
  jobId: z.string().uuid(),
  status: z.literal('queued'),
})

export const jobStatusSchema = z.object({
  jobId: z.string(),
  status: z.enum(['queued', 'running', 'completed', 'error', 'timeout']),
  trace: executionTraceSchema.optional(),
  error: z.string().optional(),
  position: z.number().int().min(0).optional(),
})
