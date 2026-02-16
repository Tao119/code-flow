'use client'

import { useExecutionStore } from '@/stores/execution-store'

interface RunButtonProps {
  readonly onRun: () => void
}

export function RunButton({ onRun }: RunButtonProps) {
  const isExecuting = useExecutionStore((s) => s.isExecuting)

  return (
    <button
      onClick={onRun}
      disabled={isExecuting}
      className="flex items-center gap-2 rounded bg-accent px-4 py-1.5 text-sm font-medium text-white transition-colors hover:bg-[#1a8ad4] disabled:cursor-not-allowed disabled:opacity-50"
    >
      {isExecuting ? (
        <>
          <LoadingSpinner />
          Running...
        </>
      ) : (
        <>
          <PlayIcon />
          Run
        </>
      )}
    </button>
  )
}

function PlayIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
      <path d="M8 5v14l11-7z" />
    </svg>
  )
}

function LoadingSpinner() {
  return (
    <svg className="animate-spin" width="14" height="14" viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" opacity="0.25" />
      <path
        d="M12 2a10 10 0 019.95 9"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  )
}
