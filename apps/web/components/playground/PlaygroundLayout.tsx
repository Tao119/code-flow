'use client'

import { useState, useCallback, useEffect, useRef } from 'react'
import { useExecutionStore } from '@/stores/execution-store'
import { CODE_TEMPLATES } from '@/lib/code-templates'
import { CodeEditor } from '@/components/editor/CodeEditor'
import { LanguageSelector } from '@/components/editor/LanguageSelector'
import { RunButton } from '@/components/editor/RunButton'
import { StdinInput } from '@/components/editor/StdinInput'
import { VariableInspector } from '@/components/panels/VariableInspector'
import { CallStackPanel } from '@/components/panels/CallStackPanel'
import { OutputPanel } from '@/components/panels/OutputPanel'
import { MemoryPanel } from '@/components/panels/MemoryPanel'
import { RustOwnershipPanel } from '@/components/panels/RustOwnershipPanel'
import { GoGoroutinePanel } from '@/components/panels/GoGoroutinePanel'
import { CMemoryPanel } from '@/components/panels/CMemoryPanel'
import { PlaybackControls } from './PlaybackControls'
import { WelcomeBanner } from './WelcomeBanner'
import { FirstRunHint, useFirstRunHint } from './FirstRunHint'
import { KeyboardShortcutsHelp } from './KeyboardShortcutsHelp'

import type { SupportedLanguage } from '@code-flow/trace-format'

type TabId = 'variables' | 'callstack' | 'memory' | 'output' | 'ownership' | 'goroutines' | 'cmemory'

const TABS: { id: TabId; label: string; desc: string; languages?: SupportedLanguage[] }[] = [
  { id: 'variables', label: 'Variables', desc: '変数の値' },
  { id: 'callstack', label: 'Call Stack', desc: '関数呼び出し' },
  { id: 'memory', label: 'Memory', desc: 'メモリの状態' },
  { id: 'output', label: 'Output', desc: 'プログラムの出力' },
  { id: 'ownership', label: 'Ownership', desc: '所有権 (Rust)', languages: ['rust'] },
  { id: 'goroutines', label: 'Goroutines', desc: 'ゴルーチン (Go)', languages: ['go'] },
  { id: 'cmemory', label: 'C Memory', desc: 'メモリ管理 (C/C++)', languages: ['c', 'cpp'] },
]

export function PlaygroundLayout() {
  const [activeTab, setActiveTab] = useState<TabId>('variables')
  const trace = useExecutionStore((s) => s.trace)
  const language = useExecutionStore((s) => s.language)
  const setCode = useExecutionStore((s) => s.setCode)
  const code = useExecutionStore((s) => s.code)
  const setIsExecuting = useExecutionStore((s) => s.setIsExecuting)
  const setExecutionError = useExecutionStore((s) => s.setExecutionError)
  const setTrace = useExecutionStore((s) => s.setTrace)
  const setLanguage = useExecutionStore((s) => s.setLanguage)

  const firstRunHint = useFirstRunHint()

  // Set default code when language changes
  useEffect(() => {
    if (!code) {
      setCode(CODE_TEMPLATES[language])
    }
  }, [])

  // Update code template when language changes via the selector
  const prevLanguageRef = useRef(language)
  useEffect(() => {
    if (language !== prevLanguageRef.current) {
      prevLanguageRef.current = language
      setCode(CODE_TEMPLATES[language])
    }
  }, [language, setCode])

  const handleRun = useCallback(async () => {
    const state = useExecutionStore.getState()
    setIsExecuting(true)
    setExecutionError(null)

    try {
      const res = await fetch('/api/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: state.code,
          language: state.language,
          stdin: state.stdin || undefined,
        }),
      })

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({ error: 'Unknown error' }))
        throw new Error(errorData.error ?? `HTTP ${res.status}`)
      }

      const data = await res.json()

      if (data.trace) {
        setTrace(data.trace)
        firstRunHint.trigger()
      } else if (data.jobId) {
        // Poll for result
        await pollForResult(data.jobId)
      }
    } catch (err) {
      setExecutionError(err instanceof Error ? err.message : 'Execution failed')
    } finally {
      setIsExecuting(false)
    }
  }, [setIsExecuting, setExecutionError, setTrace])

  const pollForResult = async (jobId: string) => {
    const maxAttempts = 60
    for (let i = 0; i < maxAttempts; i++) {
      await new Promise((resolve) => setTimeout(resolve, 500))

      const res = await fetch(`/api/status/${jobId}`)
      if (!res.ok) continue

      const data = await res.json()
      if (data.status === 'completed' && data.trace) {
        setTrace(data.trace)
        return
      }
      if (data.status === 'error') {
        throw new Error(data.error ?? 'Execution failed')
      }
      if (data.status === 'timeout') {
        throw new Error('Execution timed out (30s limit)')
      }
    }
    throw new Error('Polling timeout - execution took too long')
  }

  const visibleTabs = TABS.filter((tab) => !tab.languages || tab.languages.includes(language))

  // Fallback to 'variables' when the active tab is not visible for the current language
  useEffect(() => {
    const isActiveVisible = visibleTabs.some((tab) => tab.id === activeTab)
    if (!isActiveVisible) {
      setActiveTab('variables')
    }
  }, [language, activeTab])

  return (
    <div className="flex h-screen flex-col">
      {/* Top bar */}
      <header className="flex items-center gap-3 border-b border-panel-border bg-panel-bg px-4 py-2">
        <h1 className="text-sm font-bold text-white">
          code<span className="text-accent">-flow</span>
        </h1>
        <div className="mx-2 h-4 w-px bg-panel-border" />
        <LanguageSelector />
        <RunButton onRun={handleRun} />
        <div className="flex-1" />
        <span className="hidden text-xs text-[#858585] sm:inline">
          ←/→ でステップ移動 | Space で再生
        </span>
        <KeyboardShortcutsHelp />
      </header>

      {/* Main content */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left: Editor */}
        <div className="flex w-[45%] min-w-[300px] flex-col border-r border-panel-border">
          <div className="flex-1">
            <CodeEditor />
          </div>
          <StdinInput />
        </div>

        {/* Right: Visualization panels */}
        <div className="relative flex flex-1 flex-col">
          {trace ? (
            <>
              {/* Tab bar */}
              <div className="flex border-b border-panel-border bg-panel-bg">
                {visibleTabs.map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    title={tab.desc}
                    className={`flex flex-col items-center px-4 py-1.5 text-xs font-medium transition-colors ${
                      activeTab === tab.id
                        ? 'border-b-2 border-accent text-white'
                        : 'text-[#858585] hover:text-[#ccc]'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className="text-[9px] font-normal opacity-60">{tab.desc}</span>
                  </button>
                ))}
              </div>

              {/* Tab content */}
              <div className="flex-1 overflow-hidden">
                {activeTab === 'variables' && <VariableInspector />}
                {activeTab === 'callstack' && <CallStackPanel />}
                {activeTab === 'memory' && <MemoryPanel />}
                {activeTab === 'output' && <OutputPanel />}
                {activeTab === 'ownership' && <RustOwnershipPanel />}
                {activeTab === 'goroutines' && <GoGoroutinePanel />}
                {activeTab === 'cmemory' && <CMemoryPanel />}
              </div>
            </>
          ) : (
            <WelcomeBanner />
          )}

          {/* First run hint (overlay) */}
          {firstRunHint.show && <FirstRunHint onDismiss={firstRunHint.dismiss} />}
        </div>
      </div>

      {/* Bottom: Playback controls */}
      <PlaybackControls />
    </div>
  )
}
