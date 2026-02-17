'use client'

import { useState } from 'react'
import { formatValue, type HeapObject, type StackFrame } from '@code-flow/trace-format'
import { useExecutionStore, selectCallStack, selectHeap } from '@/stores/execution-store'
import { MemoryDiagram } from '@/components/memory/MemoryDiagram'

type ViewMode = 'diagram' | 'table'

export function MemoryPanel() {
  const [viewMode, setViewMode] = useState<ViewMode>('diagram')
  const callStack = useExecutionStore(selectCallStack)
  const heap = useExecutionStore(selectHeap)
  const heapEntries = Object.values(heap)

  if (callStack.length === 0 && heapEntries.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-8 text-center">
        <div className="space-y-2">
          <div className="text-base">🧠</div>
          <div className="text-xs font-medium text-white">メモリパネル</div>
          <div className="text-[11px] leading-relaxed text-[#858585]">
            スタックとヒープのメモリ状態を可視化します。
            <br />図(Diagram)と表(Table)の2つのビューで確認できます。
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col">
      {/* View mode toggle */}
      <div className="flex items-center gap-2 border-b border-panel-border px-3 py-1.5">
        <button
          onClick={() => setViewMode('diagram')}
          className={`rounded px-2 py-0.5 text-[10px] font-medium transition-colors ${
            viewMode === 'diagram'
              ? 'bg-accent/20 text-accent'
              : 'text-[#858585] hover:text-[#ccc]'
          }`}
        >
          Diagram
        </button>
        <button
          onClick={() => setViewMode('table')}
          className={`rounded px-2 py-0.5 text-[10px] font-medium transition-colors ${
            viewMode === 'table'
              ? 'bg-accent/20 text-accent'
              : 'text-[#858585] hover:text-[#ccc]'
          }`}
        >
          Table
        </button>
      </div>

      {viewMode === 'diagram' ? (
        <MemoryDiagram />
      ) : (
        <div className="flex flex-1 gap-4 overflow-auto p-3">
          {/* Stack */}
          <div className="min-w-[200px] flex-1">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#858585]">
              Stack
            </h3>
            <div className="space-y-1">
              {[...callStack].reverse().map((frame) => (
                <StackFrameCard key={frame.frameId} frame={frame} />
              ))}
            </div>
          </div>

          {/* Heap */}
          {heapEntries.length > 0 && (
            <div className="min-w-[200px] flex-1">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#858585]">
                Heap
              </h3>
              <div className="space-y-2">
                {heapEntries.map((obj) => (
                  <HeapObjectCard key={obj.address} object={obj} />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function StackFrameCard({ frame }: { readonly frame: StackFrame }) {
  const allVars = [
    ...frame.parameters.order.map((name) => ({
      name,
      variable: frame.parameters.variables[name],
    })),
    ...frame.locals.order.map((name) => ({
      name,
      variable: frame.locals.variables[name],
    })),
  ]

  return (
    <div className="rounded border border-panel-border bg-[#2d2d30] p-2">
      <div className="mb-1 text-xs font-semibold text-[#dcdcaa]">{frame.functionName}()</div>
      {allVars.map(({ name, variable }) =>
        variable ? (
          <div key={name} className="flex justify-between py-0.5 text-xs">
            <span className="text-[#9cdcfe]">{name}</span>
            <span className="font-mono text-[#ce9178]">{formatValue(variable.value)}</span>
          </div>
        ) : null,
      )}
      {frame.stackAddress && (
        <div className="mt-1 text-[10px] text-[#555]">{frame.stackAddress}</div>
      )}
    </div>
  )
}

function HeapObjectCard({ object: obj }: { readonly object: HeapObject }) {
  return (
    <div
      className={`rounded border p-2 ${
        obj.freed
          ? 'border-[#f44747]/50 bg-[#f44747]/5'
          : 'border-[#4ec9b0]/30 bg-[#4ec9b0]/5'
      }`}
    >
      <div className="mb-1 flex items-center gap-2">
        <span className="text-[10px] text-[#858585]">{obj.address}</span>
        <span className="rounded bg-[#333] px-1 text-[10px] text-[#4ec9b0]">{obj.type}</span>
        {obj.freed && (
          <span className="rounded bg-[#f44747]/20 px-1 text-[10px] text-[#f44747]">freed</span>
        )}
      </div>
      <HeapContentDisplay content={obj.content} />
    </div>
  )
}

function HeapContentDisplay({ content }: { readonly content: HeapObject['content'] }) {
  switch (content.kind) {
    case 'sequence':
      return (
        <div className="flex flex-wrap gap-1 font-mono text-xs">
          {'['}
          {content.elements.map((el, i) => (
            <span key={i} className="text-[#ce9178]">
              {formatValue(el)}
              {i < content.elements.length - 1 ? ',' : ''}
            </span>
          ))}
          {']'}
        </div>
      )
    case 'mapping':
      return (
        <div className="space-y-0.5 font-mono text-xs">
          {content.entries.map((entry, i) => (
            <div key={i}>
              <span className="text-[#9cdcfe]">{formatValue(entry.key)}</span>
              <span className="text-[#858585]">: </span>
              <span className="text-[#ce9178]">{formatValue(entry.value)}</span>
            </div>
          ))}
        </div>
      )
    case 'fields':
      return (
        <div className="space-y-0.5 font-mono text-xs">
          {content.entries.map((entry, i) => (
            <div key={i}>
              <span className="text-[#9cdcfe]">{entry.name}</span>
              <span className="text-[#858585]">: </span>
              <span className="text-[#ce9178]">{formatValue(entry.value)}</span>
            </div>
          ))}
        </div>
      )
    case 'set_entries':
      return (
        <div className="flex flex-wrap gap-1 font-mono text-xs">
          {'{'}
          {content.elements.map((el, i) => (
            <span key={i} className="text-[#ce9178]">
              {formatValue(el)}
              {i < content.elements.length - 1 ? ',' : ''}
            </span>
          ))}
          {'}'}
        </div>
      )
    case 'raw_bytes':
      return <div className="font-mono text-xs text-[#858585]">{content.hex}</div>
  }
}
