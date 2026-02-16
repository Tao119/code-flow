'use client'

import { useExecutionStore } from '@/stores/execution-store'

export function StdinInput() {
  const stdin = useExecutionStore((s) => s.stdin)
  const setStdin = useExecutionStore((s) => s.setStdin)

  return (
    <div className="border-t border-panel-border px-3 py-2">
      <label className="mb-1 block text-xs text-[#858585]">stdin (user input)</label>
      <textarea
        value={stdin}
        onChange={(e) => setStdin(e.target.value)}
        placeholder="Enter input values, one per line..."
        className="w-full resize-none rounded border border-panel-border bg-editor-bg p-2 font-mono text-xs text-[#ccc] outline-none focus:border-accent"
        rows={2}
      />
    </div>
  )
}
