'use client'

import { useState, useEffect, useCallback } from 'react'

const STORAGE_KEY = 'code-flow-first-run-hint-dismissed'
const AUTO_DISMISS_MS = 8000

export function useFirstRunHint() {
  const [show, setShow] = useState(false)

  const trigger = useCallback(() => {
    if (typeof window === 'undefined') return
    if (localStorage.getItem(STORAGE_KEY)) return
    setShow(true)
  }, [])

  const dismiss = useCallback(() => {
    setShow(false)
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, '1')
    }
  }, [])

  return { show, trigger, dismiss }
}

export function FirstRunHint({ onDismiss }: { readonly onDismiss: () => void }) {
  const [visible, setVisible] = useState(true)

  useEffect(() => {
    const timer = setTimeout(() => {
      setVisible(false)
      onDismiss()
    }, AUTO_DISMISS_MS)
    return () => clearTimeout(timer)
  }, [onDismiss])

  if (!visible) return null

  return (
    <div className="animate-slide-up absolute bottom-16 left-1/2 z-50 -translate-x-1/2">
      <div className="flex items-center gap-3 rounded-lg border border-accent/40 bg-[#1e1e1e] px-4 py-3 shadow-lg shadow-black/40">
        <span className="text-lg">💡</span>
        <div className="flex-1">
          <div className="text-sm font-medium text-white">実行が完了しました</div>
          <div className="text-[11px] text-[#858585]">
            下部のコントロールで、コードの動きをステップごとに確認できます。矢印キー(←/→)でも操作できます。
          </div>
        </div>
        <button
          onClick={() => {
            setVisible(false)
            onDismiss()
          }}
          className="shrink-0 rounded p-1 text-[#858585] hover:bg-[#333] hover:text-white"
          aria-label="閉じる"
        >
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
            <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </div>
  )
}
