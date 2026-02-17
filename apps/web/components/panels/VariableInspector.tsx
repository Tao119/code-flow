'use client'

import { formatValue, type TracedVariable } from '@code-flow/trace-format'
import { useExecutionStore, selectVisibleVariables } from '@/stores/execution-store'

export function VariableInspector() {
  const variables = useExecutionStore(selectVisibleVariables)

  if (variables.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-8 text-center">
        <div className="space-y-2">
          <div className="text-base">📊</div>
          <div className="text-xs font-medium text-white">変数パネル</div>
          <div className="text-[11px] leading-relaxed text-[#858585]">
            各ステップでの変数の値を表示します。
            <br />変更された変数は<span className="text-[#4ec9b0]">緑色</span>でハイライトされます。
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="overflow-auto p-2">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-panel-border text-left text-xs text-[#858585]">
            <th className="pb-2 pr-4 font-normal">Name</th>
            <th className="pb-2 pr-4 font-normal">Type</th>
            <th className="pb-2 font-normal">Value</th>
          </tr>
        </thead>
        <tbody>
          {variables.map((variable, idx) => (
            <VariableRow key={`${variable.name}-${idx}`} variable={variable} />
          ))}
        </tbody>
      </table>
    </div>
  )
}

function VariableRow({ variable }: { readonly variable: TracedVariable }) {
  return (
    <tr
      className={`border-b border-panel-border/50 ${
        variable.changed ? 'bg-[rgba(0,255,0,0.08)]' : ''
      }`}
    >
      <td className="py-1.5 pr-4 font-mono text-[#9cdcfe]">{variable.name}</td>
      <td className="py-1.5 pr-4">
        <TypeBadge type={variable.type} />
      </td>
      <td className="py-1.5 font-mono text-[#ce9178]">{formatValue(variable.value)}</td>
    </tr>
  )
}

function TypeBadge({ type }: { readonly type: string }) {
  return (
    <span className="rounded bg-[#333] px-1.5 py-0.5 text-xs text-[#4ec9b0]">{type}</span>
  )
}
