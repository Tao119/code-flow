'use client'

import { useExecutionStore, selectStdout } from '@/stores/execution-store'

export function OutputPanel() {
  const stdout = useExecutionStore(selectStdout)
  const error = useExecutionStore((s) => s.executionError)
  const trace = useExecutionStore((s) => s.trace)

  return (
    <div className="flex h-full flex-col overflow-auto p-3">
      {trace?.error && (
        <div className="mb-2 rounded border border-[#f44747]/30 bg-[#f44747]/10 p-3 text-sm">
          <div className="mb-1 font-semibold text-[#f44747]">{trace.error.type}</div>
          <div className="font-mono text-xs text-[#ccc]">{trace.error.message}</div>
          {trace.error.traceback && (
            <pre className="mt-2 whitespace-pre-wrap font-mono text-xs text-[#858585]">
              {trace.error.traceback}
            </pre>
          )}
        </div>
      )}

      {error && (
        <div className="mb-2 rounded border border-[#f44747]/30 bg-[#f44747]/10 p-3 text-sm text-[#f44747]">
          {error}
        </div>
      )}

      <pre className="flex-1 whitespace-pre-wrap font-mono text-sm text-[#ccc]">
        {stdout || (
          <span className="text-[#858585]">Output will appear here...</span>
        )}
      </pre>
    </div>
  )
}
