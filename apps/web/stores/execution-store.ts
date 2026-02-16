import { create } from 'zustand'
import type {
  ExecutionTrace,
  ExecutionStep,
  TracedVariable,
  StackFrame,
  HeapObject,
  HeapAddress,
  RustExtensions,
  CExtensions,
  SupportedLanguage,
} from '@code-flow/trace-format'
import { getVisibleVariables, getStep } from '@code-flow/trace-format'

interface ExecutionState {
  // Trace data
  trace: ExecutionTrace | null
  currentStepIndex: number
  isPlaying: boolean
  playbackSpeed: number

  // Execution state
  isExecuting: boolean
  executionError: string | null

  // Editor state
  language: SupportedLanguage
  code: string
  stdin: string

  // Actions
  setTrace: (trace: ExecutionTrace) => void
  clearTrace: () => void
  stepForward: () => void
  stepBackward: () => void
  jumpToStep: (index: number) => void
  togglePlayback: () => void
  setPlaybackSpeed: (speed: number) => void
  setIsExecuting: (isExecuting: boolean) => void
  setExecutionError: (error: string | null) => void
  setLanguage: (language: SupportedLanguage) => void
  setCode: (code: string) => void
  setStdin: (stdin: string) => void

  // Derived (computed via selectors)
  getCurrentStep: () => ExecutionStep | undefined
  getVisibleVariables: () => readonly TracedVariable[]
  getCallStack: () => readonly StackFrame[]
  getHeap: () => Readonly<Record<HeapAddress, HeapObject>>
  getStdout: () => string
  getRustExtensions: () => RustExtensions | undefined
  getCExtensions: () => CExtensions | undefined
  getTotalSteps: () => number
}

export const useExecutionStore = create<ExecutionState>((set, get) => ({
  trace: null,
  currentStepIndex: 0,
  isPlaying: false,
  playbackSpeed: 1,
  isExecuting: false,
  executionError: null,
  language: 'python',
  code: '',
  stdin: '',

  setTrace: (trace) => set({ trace, currentStepIndex: 0, isPlaying: false, executionError: null }),
  clearTrace: () => set({ trace: null, currentStepIndex: 0, isPlaying: false }),

  stepForward: () => {
    const { trace, currentStepIndex } = get()
    if (trace && currentStepIndex < trace.steps.length - 1) {
      set({ currentStepIndex: currentStepIndex + 1 })
    }
  },

  stepBackward: () => {
    const { currentStepIndex } = get()
    if (currentStepIndex > 0) {
      set({ currentStepIndex: currentStepIndex - 1 })
    }
  },

  jumpToStep: (index) => {
    const { trace } = get()
    if (trace && index >= 0 && index < trace.steps.length) {
      set({ currentStepIndex: index })
    }
  },

  togglePlayback: () => set((state) => ({ isPlaying: !state.isPlaying })),
  setPlaybackSpeed: (speed) => set({ playbackSpeed: speed }),
  setIsExecuting: (isExecuting) => set({ isExecuting }),
  setExecutionError: (error) => set({ executionError: error }),
  setLanguage: (language) => set({ language }),
  setCode: (code) => set({ code }),
  setStdin: (stdin) => set({ stdin }),

  getCurrentStep: () => {
    const { trace, currentStepIndex } = get()
    if (!trace) return undefined
    return getStep(trace, currentStepIndex)
  },

  getVisibleVariables: () => {
    const step = get().getCurrentStep()
    if (!step) return []
    return getVisibleVariables(step)
  },

  getCallStack: () => {
    const step = get().getCurrentStep()
    return step?.callStack ?? []
  },

  getHeap: () => {
    const step = get().getCurrentStep()
    return step?.heap ?? {}
  },

  getStdout: () => {
    const step = get().getCurrentStep()
    return step?.stdout ?? ''
  },

  getRustExtensions: () => {
    const step = get().getCurrentStep()
    return step?.extensions?.rust
  },

  getCExtensions: () => {
    const step = get().getCurrentStep()
    return step?.extensions?.c
  },

  getTotalSteps: () => {
    const { trace } = get()
    return trace?.steps.length ?? 0
  },
}))
