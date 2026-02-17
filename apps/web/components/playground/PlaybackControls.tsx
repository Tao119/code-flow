'use client'

import { useEffect, useRef } from 'react'
import { useExecutionStore, selectTotalSteps } from '@/stores/execution-store'

const SPEEDS = [0.5, 1, 2, 4]

export function PlaybackControls() {
  const currentStepIndex = useExecutionStore((s) => s.currentStepIndex)
  const totalSteps = useExecutionStore(selectTotalSteps)
  const isPlaying = useExecutionStore((s) => s.isPlaying)
  const playbackSpeed = useExecutionStore((s) => s.playbackSpeed)
  const stepForward = useExecutionStore((s) => s.stepForward)
  const stepBackward = useExecutionStore((s) => s.stepBackward)
  const jumpToStep = useExecutionStore((s) => s.jumpToStep)
  const togglePlayback = useExecutionStore((s) => s.togglePlayback)
  const setPlaybackSpeed = useExecutionStore((s) => s.setPlaybackSpeed)
  const trace = useExecutionStore((s) => s.trace)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  // Auto-play
  useEffect(() => {
    if (isPlaying) {
      intervalRef.current = setInterval(() => {
        const store = useExecutionStore.getState()
        if (store.currentStepIndex < selectTotalSteps(store) - 1) {
          store.stepForward()
        } else {
          store.togglePlayback()
        }
      }, 1000 / playbackSpeed)
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current)
    }
  }, [isPlaying, playbackSpeed])

  // Keyboard shortcuts
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return

      switch (e.key) {
        case 'ArrowRight':
          e.preventDefault()
          stepForward()
          break
        case 'ArrowLeft':
          e.preventDefault()
          stepBackward()
          break
        case ' ':
          e.preventDefault()
          togglePlayback()
          break
        case 'Home':
          e.preventDefault()
          jumpToStep(0)
          break
        case 'End':
          e.preventDefault()
          jumpToStep(totalSteps - 1)
          break
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [stepForward, stepBackward, togglePlayback, jumpToStep, totalSteps])

  if (!trace) return null

  const currentStep = trace.steps[currentStepIndex]
  const currentLine = currentStep?.line
  const currentEvent = currentStep?.event
  const stepDesc = currentStep ? getStepDescription(currentStep.event, currentStep.functionName, currentStep.line) : ''

  return (
    <div className="flex items-center gap-3 border-t border-panel-border bg-panel-bg px-4 py-2">
      {/* Navigation buttons */}
      <div className="flex items-center gap-1">
        <ControlButton onClick={() => jumpToStep(0)} title="最初のステップへ (Home)" disabled={currentStepIndex === 0}>
          {'\u23EE'}
        </ControlButton>
        <ControlButton onClick={stepBackward} title="前のステップ (←)" disabled={currentStepIndex === 0}>
          {'\u23EA'}
        </ControlButton>
        <ControlButton
          onClick={togglePlayback}
          title={isPlaying ? '一時停止 (Space)' : '自動再生 (Space)'}
          accent
        >
          {isPlaying ? '\u23F8' : '\u25B6'}
        </ControlButton>
        <ControlButton
          onClick={stepForward}
          title="次のステップ (→)"
          disabled={currentStepIndex >= totalSteps - 1}
        >
          {'\u23E9'}
        </ControlButton>
        <ControlButton
          onClick={() => jumpToStep(totalSteps - 1)}
          title="最後のステップへ (End)"
          disabled={currentStepIndex >= totalSteps - 1}
        >
          {'\u23ED'}
        </ControlButton>
      </div>

      {/* Step info */}
      <div className="flex items-center gap-2 text-xs">
        <span className="font-mono text-[#858585]">
          {currentStepIndex + 1}/{totalSteps}
        </span>
        {currentLine != null && (
          <span className="text-[#858585]">L{currentLine}</span>
        )}
        {stepDesc && (
          <span className="hidden rounded bg-[#333] px-1.5 py-0.5 text-[10px] text-[#4ec9b0] sm:inline">
            {stepDesc}
          </span>
        )}
      </div>

      {/* Timeline slider */}
      <input
        type="range"
        min={0}
        max={totalSteps - 1}
        value={currentStepIndex}
        onChange={(e) => jumpToStep(Number(e.target.value))}
        className="mx-2 flex-1 accent-accent"
        title={`ステップ ${currentStepIndex + 1} / ${totalSteps}`}
      />

      {/* Speed selector */}
      <div className="flex items-center gap-1">
        <span className="text-[10px] text-[#858585]">速度:</span>
        <select
          value={playbackSpeed}
          onChange={(e) => setPlaybackSpeed(Number(e.target.value))}
          className="rounded border border-panel-border bg-editor-bg px-2 py-0.5 text-xs text-[#ccc] outline-none"
        >
          {SPEEDS.map((speed) => (
            <option key={speed} value={speed}>
              {speed}x
            </option>
          ))}
        </select>
      </div>
    </div>
  )
}

function getStepDescription(event: string, functionName: string, line: number): string {
  switch (event) {
    case 'call':
      return `関数 ${functionName} を呼び出し`
    case 'return':
      return `関数 ${functionName} から戻る`
    case 'step_line':
      return `${functionName} を実行中`
    case 'exception':
      return '例外が発生'
    case 'alloc':
      return 'メモリ確保'
    case 'free':
      return 'メモリ解放'
    case 'move':
      return '所有権の移動'
    case 'borrow':
      return '借用の開始'
    default:
      return event
  }
}

function ControlButton({
  children,
  onClick,
  title,
  disabled,
  accent,
}: {
  readonly children: React.ReactNode
  readonly onClick: () => void
  readonly title: string
  readonly disabled?: boolean
  readonly accent?: boolean
}) {
  return (
    <button
      onClick={onClick}
      title={title}
      disabled={disabled}
      className={`flex h-7 w-7 items-center justify-center rounded text-xs font-bold transition-colors ${
        accent
          ? 'bg-accent text-white hover:bg-[#1a8ad4]'
          : 'bg-[#333] text-[#ccc] hover:bg-[#444]'
      } disabled:cursor-not-allowed disabled:opacity-30`}
    >
      {children}
    </button>
  )
}
