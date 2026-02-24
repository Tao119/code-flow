'use client'

import type { GoroutineInfo, ChannelInfo } from '@code-flow/trace-format'
import { useExecutionStore, selectGoExtensions } from '@/stores/execution-store'

export function GoGoroutinePanel() {
  const goExt = useExecutionStore(selectGoExtensions)
  const language = useExecutionStore((s) => s.language)

  if (language !== 'go') {
    return (
      <div className="flex h-full items-center justify-center p-8 text-sm text-[#858585]">
        Goroutines panel is only available for Go code.
      </div>
    )
  }

  if (!goExt) {
    return (
      <div className="flex h-full items-center justify-center p-8 text-sm text-[#858585]">
        Run Go code to see goroutine and channel information.
      </div>
    )
  }

  return (
    <div className="overflow-auto p-3">
      {/* Goroutines */}
      {goExt.goroutines.length > 0 && (
        <section className="mb-4">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#858585]">
            Goroutines
          </h3>
          <div className="space-y-1">
            {goExt.goroutines.map((g) => (
              <GoroutineRow key={g.id} goroutine={g} />
            ))}
          </div>
        </section>
      )}

      {/* Channels */}
      {goExt.channels.length > 0 && (
        <section>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#858585]">
            Channels
          </h3>
          <div className="space-y-1">
            {goExt.channels.map((ch) => (
              <ChannelRow key={ch.name} channel={ch} />
            ))}
          </div>
        </section>
      )}

      {goExt.goroutines.length === 0 && goExt.channels.length === 0 && (
        <div className="flex h-32 items-center justify-center text-sm text-[#858585]">
          No goroutine or channel data at this step.
        </div>
      )}
    </div>
  )
}

const STATE_STYLES: Record<GoroutineInfo['state'], { color: string; bg: string; label: string }> = {
  running: { color: 'text-[#4ec9b0]', bg: 'bg-[#4ec9b0]/10', label: 'running' },
  sleeping: { color: 'text-[#569cd6]', bg: 'bg-[#569cd6]/10', label: 'sleeping' },
  waiting: { color: 'text-[#dcdcaa]', bg: 'bg-[#dcdcaa]/10', label: 'waiting' },
  dead: { color: 'text-[#858585]', bg: 'bg-[#858585]/10', label: 'dead' },
}

function GoroutineRow({ goroutine }: { readonly goroutine: GoroutineInfo }) {
  const style = STATE_STYLES[goroutine.state]

  return (
    <div className="flex items-center gap-2 rounded bg-panel-bg px-3 py-1.5 text-xs">
      <span className="font-mono text-[#858585]">G{goroutine.id}</span>
      <span
        className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${style.color} ${style.bg}`}
      >
        {style.label}
      </span>
      <span className="font-mono text-[#dcdcaa]">{goroutine.currentFunction}</span>
      <span className="ml-auto text-[#858585]">L{goroutine.currentLine}</span>
    </div>
  )
}

function ChannelRow({ channel }: { readonly channel: ChannelInfo }) {
  const usage = channel.bufferSize > 0
    ? `${channel.currentItems}/${channel.bufferSize}`
    : 'unbuffered'

  return (
    <div
      className={`flex items-center gap-2 rounded border px-3 py-1.5 text-xs ${
        channel.closed
          ? 'border-[#f44747]/30 bg-[#f44747]/5'
          : 'border-[#4ec9b0]/30 bg-[#4ec9b0]/5'
      }`}
    >
      <span className="font-mono text-[#9cdcfe]">{channel.name}</span>
      <span className="rounded bg-[#333] px-1 text-[10px] text-[#4ec9b0]">{channel.type}</span>
      <span className="text-[#858585]">{usage}</span>
      {channel.closed && (
        <span className="rounded bg-[#f44747]/20 px-1 text-[10px] text-[#f44747]">closed</span>
      )}
    </div>
  )
}
