'use client'

import type {
  MemoryAllocation,
  PointerRelation,
  MemoryIssue,
  SmartPointerInfo,
} from '@code-flow/trace-format'
import {
  useExecutionStore,
  selectCExtensions,
  selectCppExtensions,
} from '@/stores/execution-store'

export function CMemoryPanel() {
  const cExt = useExecutionStore(selectCExtensions)
  const cppExt = useExecutionStore(selectCppExtensions)
  const language = useExecutionStore((s) => s.language)

  if (language !== 'c' && language !== 'cpp') {
    return (
      <div className="flex h-full items-center justify-center p-8 text-sm text-[#858585]">
        C Memory panel is only available for C/C++ code.
      </div>
    )
  }

  const ext = cppExt ?? cExt
  if (!ext) {
    return (
      <div className="flex h-full items-center justify-center p-8 text-sm text-[#858585]">
        Run C/C++ code to see memory management information.
      </div>
    )
  }

  const smartPointers = cppExt?.smartPointers ?? []

  return (
    <div className="overflow-auto p-3">
      {/* Allocations */}
      {ext.allocations.length > 0 && (
        <section className="mb-4">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#858585]">
            Allocations
          </h3>
          <div className="space-y-1">
            {ext.allocations.map((alloc) => (
              <AllocationRow key={alloc.id} allocation={alloc} />
            ))}
          </div>
        </section>
      )}

      {/* Pointers */}
      {ext.pointers.length > 0 && (
        <section className="mb-4">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#858585]">
            Pointers
          </h3>
          <div className="space-y-1">
            {ext.pointers.map((ptr) => (
              <PointerRow key={`${ptr.pointer}->${ptr.target}`} pointer={ptr} />
            ))}
          </div>
        </section>
      )}

      {/* Smart Pointers (C++ only) */}
      {smartPointers.length > 0 && (
        <section className="mb-4">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#858585]">
            Smart Pointers
          </h3>
          <div className="space-y-1">
            {smartPointers.map((sp) => (
              <SmartPointerRow key={`${sp.kind}:${sp.name}`} smartPointer={sp} />
            ))}
          </div>
        </section>
      )}

      {/* Memory Issues */}
      {ext.memoryIssues.length > 0 && (
        <section>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#f44747]">
            Memory Issues
          </h3>
          <div className="space-y-1">
            {ext.memoryIssues.map((issue) => (
              <IssueRow key={`${issue.kind}:${issue.line}`} issue={issue} />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

const METHOD_LABELS: Record<MemoryAllocation['method'], string> = {
  malloc: 'malloc',
  calloc: 'calloc',
  realloc: 'realloc',
  new: 'new',
  'new[]': 'new[]',
  stack: 'stack',
}

function AllocationRow({ allocation }: { readonly allocation: MemoryAllocation }) {
  const isFreed = allocation.freed
  const statusColor = isFreed ? 'text-[#f44747]' : 'text-[#4ec9b0]'
  const statusLabel = isFreed ? 'freed' : 'live'

  return (
    <div
      className={`flex items-center gap-2 rounded border px-3 py-1.5 text-xs ${
        isFreed
          ? 'border-[#f44747]/30 bg-[#f44747]/5'
          : 'border-[#4ec9b0]/30 bg-[#4ec9b0]/5'
      }`}
    >
      <span className="font-mono text-[#858585]">{allocation.startAddress}</span>
      <span className="text-[#858585]">{allocation.sizeBytes}B</span>
      <span className="rounded bg-[#333] px-1 text-[10px] text-[#4ec9b0]">
        {METHOD_LABELS[allocation.method]}
      </span>
      <span className={`text-[10px] font-medium ${statusColor}`}>{statusLabel}</span>
      <span className="ml-auto text-[#858585]">
        L{allocation.allocLine}
        {allocation.freeLine != null ? ` - L${allocation.freeLine}` : ''}
      </span>
    </div>
  )
}

function PointerRow({ pointer }: { readonly pointer: PointerRelation }) {
  return (
    <div className="flex items-center gap-2 rounded bg-panel-bg px-3 py-1.5 text-xs">
      <span className="font-mono text-[#9cdcfe]">{pointer.pointer}</span>
      <span className="text-[#858585]">{'->'}</span>
      <span className="font-mono text-[#ce9178]">{pointer.target}</span>
      <span
        className={`ml-auto text-[10px] font-medium ${
          pointer.valid ? 'text-[#4ec9b0]' : 'text-[#f44747]'
        }`}
      >
        {pointer.valid ? 'valid' : 'invalid'}
      </span>
    </div>
  )
}

const SMART_POINTER_COLORS: Record<SmartPointerInfo['kind'], string> = {
  unique_ptr: 'text-[#dcdcaa]',
  shared_ptr: 'text-[#4ec9b0]',
  weak_ptr: 'text-[#569cd6]',
}

function SmartPointerRow({ smartPointer }: { readonly smartPointer: SmartPointerInfo }) {
  return (
    <div className="flex items-center gap-2 rounded bg-panel-bg px-3 py-1.5 text-xs">
      <span className={`font-medium ${SMART_POINTER_COLORS[smartPointer.kind]}`}>
        {smartPointer.kind.replace('_', ' ')}
      </span>
      <span className="font-mono text-[#9cdcfe]">{smartPointer.name}</span>
      {smartPointer.pointsTo && (
        <>
          <span className="text-[#858585]">{'->'}</span>
          <span className="font-mono text-[#ce9178]">{smartPointer.pointsTo}</span>
        </>
      )}
      {smartPointer.refCount != null && (
        <span className="text-[#858585]">refs: {smartPointer.refCount}</span>
      )}
      <span
        className={`ml-auto text-[10px] font-medium ${
          smartPointer.valid ? 'text-[#4ec9b0]' : 'text-[#f44747]'
        }`}
      >
        {smartPointer.valid ? 'valid' : 'expired'}
      </span>
    </div>
  )
}

const ISSUE_LABELS: Record<MemoryIssue['kind'], string> = {
  memory_leak: 'Memory Leak',
  double_free: 'Double Free',
  use_after_free: 'Use After Free',
  buffer_overflow: 'Buffer Overflow',
  null_dereference: 'Null Dereference',
  dangling_pointer: 'Dangling Pointer',
}

function IssueRow({ issue }: { readonly issue: MemoryIssue }) {
  return (
    <div className="rounded border border-[#f44747]/30 bg-[#f44747]/5 p-2 text-xs">
      <div className="flex items-center gap-2">
        <span className="rounded bg-[#f44747]/20 px-1.5 py-0.5 text-[10px] font-medium text-[#f44747]">
          {ISSUE_LABELS[issue.kind]}
        </span>
        <span className="ml-auto text-[#858585]">L{issue.line}</span>
      </div>
      <div className="mt-1 text-[#f44747]/80">{issue.description}</div>
    </div>
  )
}
