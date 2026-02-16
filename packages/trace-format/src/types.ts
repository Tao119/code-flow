// ============================================================
// Unified Trace Format (UTF) - The Core Data Contract
// All language tracers must produce output conforming to this schema.
// ============================================================

export type SupportedLanguage =
  | 'python'
  | 'javascript'
  | 'typescript'
  | 'c'
  | 'cpp'
  | 'csharp'
  | 'rust'
  | 'go'

export type ExecutionStatus = 'completed' | 'error' | 'timeout' | 'oom'

export type ExecutionEvent =
  | 'step_line'
  | 'call'
  | 'return'
  | 'exception'
  | 'yield'
  | 'await'
  | 'loop_iteration'
  | 'branch'
  | 'alloc'
  | 'dealloc'
  | 'move'
  | 'borrow'
  | 'borrow_end'

export type HeapAddress = string

// ============================================================
// Top-level trace
// ============================================================

export interface ExecutionTrace {
  readonly code: string
  readonly language: SupportedLanguage
  readonly steps: readonly ExecutionStep[]
  readonly status: ExecutionStatus
  readonly error?: ExecutionError
  readonly metadata: TraceMetadata
}

export interface TraceMetadata {
  readonly totalSteps: number
  readonly executionTimeMs: number
  readonly peakMemoryBytes: number
  readonly runtimeVersion: string
}

export interface ExecutionError {
  readonly type: string
  readonly message: string
  readonly line?: number
  readonly column?: number
  readonly traceback?: string
}

// ============================================================
// Execution step - complete program state snapshot
// ============================================================

export interface ExecutionStep {
  readonly index: number
  readonly line: number
  readonly column?: number
  readonly event: ExecutionEvent
  readonly functionName: string
  readonly stdout: string
  readonly stderr: string
  readonly awaitingStdin: boolean
  readonly callStack: readonly StackFrame[]
  readonly heap: Readonly<Record<HeapAddress, HeapObject>>
  readonly globals: OrderedScope
  readonly extensions?: LanguageExtensions
}

// ============================================================
// Stack & Scope
// ============================================================

export interface StackFrame {
  readonly frameId: string
  readonly functionName: string
  readonly fileName: string
  readonly callLine: number
  readonly locals: OrderedScope
  readonly parameters: OrderedScope
  readonly returnValue?: TracedValue
  readonly stackAddress?: string
}

export interface OrderedScope {
  readonly order: readonly string[]
  readonly variables: Readonly<Record<string, TracedVariable>>
}

export interface TracedVariable {
  readonly name: string
  readonly type: string
  readonly value: TracedValue
  readonly changed: boolean
  readonly address?: string
  readonly ownership?: OwnershipInfo
  readonly pointerInfo?: PointerInfo
}

// ============================================================
// Values
// ============================================================

export type TracedValue =
  | { readonly kind: 'int'; readonly value: number }
  | { readonly kind: 'float'; readonly value: number }
  | { readonly kind: 'bool'; readonly value: boolean }
  | { readonly kind: 'string'; readonly value: string }
  | { readonly kind: 'char'; readonly value: string }
  | { readonly kind: 'null' }
  | { readonly kind: 'undefined' }
  | { readonly kind: 'ref'; readonly address: HeapAddress }
  | { readonly kind: 'pointer'; readonly address: string; readonly pointsTo: string | null }
  | { readonly kind: 'enum_variant'; readonly variant: string; readonly fields: readonly TracedValue[] }
  | { readonly kind: 'error'; readonly message: string }
  | { readonly kind: 'uninitialized' }
  | { readonly kind: 'moved' }

// ============================================================
// Heap objects
// ============================================================

export type HeapObjectKind =
  | 'list'
  | 'tuple'
  | 'dict'
  | 'set'
  | 'object'
  | 'struct'
  | 'array'
  | 'string'
  | 'function'
  | 'class'
  | 'closure'
  | 'iterator'
  | 'buffer'
  | 'linked_node'
  | 'tree_node'

export type AllocationType =
  | 'stack'
  | 'heap_malloc'
  | 'heap_new'
  | 'heap_box'
  | 'heap_vec'
  | 'heap_rc'
  | 'heap_arc'

export interface HeapObject {
  readonly address: HeapAddress
  readonly type: string
  readonly kind: HeapObjectKind
  readonly allocationType?: AllocationType
  readonly sizeBytes?: number
  readonly freed?: boolean
  readonly allocatedAtStep?: number
  readonly freedAtStep?: number
  readonly content: HeapContent
}

export type HeapContent =
  | { readonly kind: 'sequence'; readonly elements: readonly TracedValue[] }
  | { readonly kind: 'mapping'; readonly entries: readonly MappingEntry[] }
  | { readonly kind: 'fields'; readonly entries: readonly FieldEntry[] }
  | { readonly kind: 'set_entries'; readonly elements: readonly TracedValue[] }
  | { readonly kind: 'raw_bytes'; readonly hex: string }

export interface MappingEntry {
  readonly key: TracedValue
  readonly value: TracedValue
}

export interface FieldEntry {
  readonly name: string
  readonly value: TracedValue
  readonly offset?: number
}

// ============================================================
// Language-specific extensions
// ============================================================

export interface LanguageExtensions {
  readonly rust?: RustExtensions
  readonly c?: CExtensions
  readonly cpp?: CppExtensions
  readonly go?: GoExtensions
}

// ============================================================
// Rust: Ownership, Borrowing, Lifetimes
// ============================================================

export interface RustExtensions {
  readonly activeBorrows: readonly BorrowInfo[]
  readonly activeLifetimes: readonly LifetimeInfo[]
  readonly ownershipEvents: readonly OwnershipEvent[]
  readonly borrowCheckerNotes?: readonly string[]
}

export interface OwnershipInfo {
  readonly owner: string
  readonly moved: boolean
  readonly borrowed: boolean
  readonly borrowType?: 'shared' | 'mutable'
  readonly borrowCount: number
  readonly lifetime?: string
}

export interface BorrowInfo {
  readonly borrowId: string
  readonly borrower: string
  readonly borrowedFrom: string
  readonly kind: 'shared' | 'mutable'
  readonly startLine: number
  readonly endLine?: number
  readonly startStep: number
  readonly endStep?: number
  readonly active: boolean
}

export interface LifetimeInfo {
  readonly name: string
  readonly boundVariables: readonly string[]
  readonly startStep: number
  readonly endStep?: number
}

export interface OwnershipEvent {
  readonly kind: 'move' | 'clone' | 'drop' | 'borrow_start' | 'borrow_end'
  readonly from: string
  readonly to?: string
  readonly line: number
}

// ============================================================
// C/C++: Pointers, Memory Management
// ============================================================

export interface CExtensions {
  readonly allocations: readonly MemoryAllocation[]
  readonly pointers: readonly PointerRelation[]
  readonly memoryIssues: readonly MemoryIssue[]
}

export interface CppExtensions extends CExtensions {
  readonly smartPointers: readonly SmartPointerInfo[]
}

export interface PointerInfo {
  readonly rawAddress: string
  readonly pointsTo: string | null
  readonly valid: boolean
  readonly isNull: boolean
  readonly indirectionLevel: number
}

export interface MemoryAllocation {
  readonly id: string
  readonly startAddress: string
  readonly sizeBytes: number
  readonly method: 'malloc' | 'calloc' | 'realloc' | 'new' | 'new[]' | 'stack'
  readonly freed: boolean
  readonly allocLine: number
  readonly freeLine?: number
}

export interface PointerRelation {
  readonly pointer: string
  readonly target: string
  readonly valid: boolean
}

export type MemoryIssueKind =
  | 'memory_leak'
  | 'double_free'
  | 'use_after_free'
  | 'buffer_overflow'
  | 'null_dereference'
  | 'dangling_pointer'

export interface MemoryIssue {
  readonly kind: MemoryIssueKind
  readonly description: string
  readonly line: number
}

export interface SmartPointerInfo {
  readonly name: string
  readonly kind: 'unique_ptr' | 'shared_ptr' | 'weak_ptr'
  readonly refCount?: number
  readonly pointsTo: string | null
  readonly valid: boolean
}

// ============================================================
// Go: Goroutines, Channels
// ============================================================

export interface GoExtensions {
  readonly goroutines: readonly GoroutineInfo[]
  readonly channels: readonly ChannelInfo[]
}

export interface GoroutineInfo {
  readonly id: number
  readonly state: 'running' | 'sleeping' | 'waiting' | 'dead'
  readonly currentFunction: string
  readonly currentLine: number
}

export interface ChannelInfo {
  readonly name: string
  readonly type: string
  readonly bufferSize: number
  readonly currentItems: number
  readonly closed: boolean
}
