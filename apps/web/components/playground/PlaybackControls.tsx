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

  const currentLine = trace.steps[currentStepIndex]?.line
  const currentEvent = trace.steps[currentStepIndex]?.event

  return (
    <div className="flex items-center gap-3 border-t border-panel-border bg-panel-bg px-4 py-2">
      {/* Navigation buttons */}
      <div className="flex items-center gap-1">
        <ControlButton onClick={() => jumpToStep(0)} title="First step (Home)" disabled={currentStepIndex === 0}>
          {'|<'}
        </ControlButton>
        <ControlButton onClick={stepBackward} title="Previous step (Left arrow)" disabled={currentStepIndex === 0}>
          {'<'}
        </ControlButton>
        <ControlButton
          onClick={togglePlayback}
          title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
          accent
        >
          {isPlaying ? '||' : '>'}
        </ControlButton>
        <ControlButton
          onClick={stepForward}
          title="Next step (Right arrow)"
          disabled={currentStepIndex >= totalSteps - 1}
        >
          {'>'}
        </ControlButton>
        <ControlButton
          onClick={() => jumpToStep(totalSteps - 1)}
          title="Last step (End)"
          disabled={currentStepIndex >= totalSteps - 1}
        >
          {'>|'}
        </ControlButton>
      </div>

      {/* Step info */}
      <div className="flex items-center gap-2 text-xs">
        <span className="text-[#858585]">
          Step {currentStepIndex + 1}/{totalSteps}
        </span>
        {currentLine && (
          <span className="text-[#858585]">| L{currentLine}</span>
        )}
        {currentEvent && (
          <span className="rounded bg-[#333] px-1.5 py-0.5 text-[10px] text-[#4ec9b0]">
            {currentEvent}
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
        title={`Step ${currentStepIndex + 1} of ${totalSteps}`}
      />

      {/* Speed selector */}
      <div className="flex items-center gap-1">
        <span className="text-xs text-[#858585]">Speed:</span>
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
