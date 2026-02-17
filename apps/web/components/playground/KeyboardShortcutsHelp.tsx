'use client'

import { useState, useEffect } from 'react'

const SHORTCUTS = [
  { keys: '→', description: '次のステップへ進む' },
  { keys: '←', description: '前のステップへ戻る' },
  { keys: 'Space', description: '自動再生 / 一時停止' },
  { keys: 'Home', description: '最初のステップへ' },
  { keys: 'End', description: '最後のステップへ' },
]

export function KeyboardShortcutsHelp() {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return
      if (e.key === '?' && e.shiftKey) {
        e.preventDefault()
        setOpen((prev) => !prev)
      }
      if (e.key === 'Escape' && open) {
        setOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open])

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="flex h-6 w-6 items-center justify-center rounded text-xs font-bold text-[#858585] transition-colors hover:bg-[#333] hover:text-white"
        title="キーボードショートカット (Shift+?)"
      >
        ?
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-80 rounded-lg border border-panel-border bg-[#1e1e1e] p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">
                キーボードショートカット
              </h2>
              <button
                onClick={() => setOpen(false)}
                className="rounded p-1 text-[#858585] hover:bg-[#333] hover:text-white"
              >
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                  <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
              </button>
            </div>

            <div className="space-y-2.5">
              {SHORTCUTS.map((shortcut) => (
                <div key={shortcut.keys} className="flex items-center justify-between">
                  <span className="text-xs text-[#ccc]">{shortcut.description}</span>
                  <kbd className="rounded bg-[#333] px-2 py-0.5 font-mono text-[11px] text-accent">
                    {shortcut.keys}
                  </kbd>
                </div>
              ))}
            </div>

            <div className="mt-4 border-t border-panel-border pt-3 text-center text-[10px] text-[#555]">
              Shift + ? でこのヘルプを表示
            </div>
          </div>
        </div>
      )}
    </>
  )
}
