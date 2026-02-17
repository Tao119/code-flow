'use client'

import type { StackFrame } from '@code-flow/trace-format'
import { useExecutionStore, selectCallStack } from '@/stores/execution-store'

export function CallStackPanel() {
  const callStack = useExecutionStore(selectCallStack)

  if (callStack.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-8 text-center">
        <div className="space-y-2">
          <div className="text-base">📚</div>
          <div className="text-xs font-medium text-white">コールスタック</div>
          <div className="text-[11px] leading-relaxed text-[#858585]">
            関数の呼び出し履歴を表示します。
            <br />現在実行中の関数は<span className="text-accent">青色</span>でハイライトされます。
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="overflow-auto p-2">
      <div className="space-y-1">
        {[...callStack].reverse().map((frame, idx) => (
          <FrameItem
            key={frame.frameId}
            frame={frame}
            isCurrent={idx === 0}
          />
        ))}
      </div>
    </div>
  )
}

function FrameItem({
  frame,
  isCurrent,
}: {
  readonly frame: StackFrame
  readonly isCurrent: boolean
}) {
  return (
    <div
      className={`rounded px-3 py-2 text-sm ${
        isCurrent
          ? 'border border-accent/50 bg-accent/10'
          : 'border border-transparent bg-panel-bg'
      }`}
    >
      <div className="flex items-center gap-2">
        {isCurrent && (
          <span className="text-xs text-accent">{'>'}</span>
        )}
        <span className="font-mono text-[#dcdcaa]">{frame.functionName}</span>
        <span className="text-xs text-[#858585]">
          {frame.fileName}:{frame.callLine}
        </span>
      </div>
      {frame.parameters.order.length > 0 && (
        <div className="mt-1 text-xs text-[#858585]">
          args: {frame.parameters.order.join(', ')}
        </div>
      )}
    </div>
  )
}
