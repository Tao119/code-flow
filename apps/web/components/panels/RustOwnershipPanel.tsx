'use client'

import type { BorrowInfo, OwnershipEvent, RustExtensions } from '@code-flow/trace-format'
import { useExecutionStore, selectRustExtensions } from '@/stores/execution-store'

export function RustOwnershipPanel() {
  const rustExt = useExecutionStore(selectRustExtensions)
  const language = useExecutionStore((s) => s.language)

  if (language !== 'rust') {
    return (
      <div className="flex h-full items-center justify-center p-8 text-sm text-[#858585]">
        Ownership panel is only available for Rust code.
      </div>
    )
  }

  if (!rustExt) {
    return (
      <div className="flex h-full items-center justify-center p-8 text-sm text-[#858585]">
        Run Rust code to see ownership and borrowing information.
      </div>
    )
  }

  return (
    <div className="overflow-auto p-3">
      {/* Ownership Events */}
      {rustExt.ownershipEvents.length > 0 && (
        <section className="mb-4">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#858585]">
            Ownership Events
          </h3>
          <div className="space-y-1">
            {rustExt.ownershipEvents.map((event, i) => (
              <OwnershipEventRow key={i} event={event} />
            ))}
          </div>
        </section>
      )}

      {/* Active Borrows */}
      {rustExt.activeBorrows.length > 0 && (
        <section className="mb-4">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#858585]">
            Active Borrows
          </h3>
          <div className="space-y-1">
            {rustExt.activeBorrows.map((borrow) => (
              <BorrowRow key={borrow.borrowId} borrow={borrow} />
            ))}
          </div>
        </section>
      )}

      {/* Borrow Checker Notes */}
      {rustExt.borrowCheckerNotes && rustExt.borrowCheckerNotes.length > 0 && (
        <section>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#f44747]">
            Borrow Checker Notes
          </h3>
          <div className="space-y-1">
            {rustExt.borrowCheckerNotes.map((note, i) => (
              <div
                key={i}
                className="rounded border border-[#f44747]/30 bg-[#f44747]/5 p-2 text-xs text-[#f44747]"
              >
                {note}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

function OwnershipEventRow({ event }: { readonly event: OwnershipEvent }) {
  const colorMap: Record<OwnershipEvent['kind'], string> = {
    move: 'text-[#dcdcaa]',
    clone: 'text-[#4ec9b0]',
    drop: 'text-[#f44747]',
    borrow_start: 'text-[#569cd6]',
    borrow_end: 'text-[#858585]',
  }

  const iconMap: Record<OwnershipEvent['kind'], string> = {
    move: '->',
    clone: '++',
    drop: 'x',
    borrow_start: '&',
    borrow_end: '/',
  }

  return (
    <div className="flex items-center gap-2 rounded bg-panel-bg px-3 py-1.5 text-xs">
      <span className={`font-bold ${colorMap[event.kind]}`}>{iconMap[event.kind]}</span>
      <span className={colorMap[event.kind]}>{event.kind.toUpperCase()}</span>
      <span className="font-mono text-[#9cdcfe]">{event.from}</span>
      {event.to && (
        <>
          <span className="text-[#858585]">-{'>'}</span>
          <span className="font-mono text-[#9cdcfe]">{event.to}</span>
        </>
      )}
      <span className="ml-auto text-[#858585]">L{event.line}</span>
    </div>
  )
}

function BorrowRow({ borrow }: { readonly borrow: BorrowInfo }) {
  const isShared = borrow.kind === 'shared'

  return (
    <div
      className={`flex items-center gap-2 rounded border px-3 py-1.5 text-xs ${
        isShared
          ? 'border-[#569cd6]/30 bg-[#569cd6]/5'
          : 'border-[#dcdcaa]/30 bg-[#dcdcaa]/5'
      }`}
    >
      <span className={isShared ? 'text-[#569cd6]' : 'text-[#dcdcaa]'}>
        {isShared ? '&' : '&mut'}
      </span>
      <span className="font-mono text-[#9cdcfe]">{borrow.borrower}</span>
      <span className="text-[#858585]">borrows</span>
      <span className="font-mono text-[#9cdcfe]">{borrow.borrowedFrom}</span>
      <span className="ml-auto text-[#858585]">
        L{borrow.startLine}
        {borrow.endLine ? `-${borrow.endLine}` : '+'}
      </span>
    </div>
  )
}
