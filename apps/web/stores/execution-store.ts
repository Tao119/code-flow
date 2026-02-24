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
  CppExtensions,
  GoExtensions,
  SupportedLanguage,
} from '@code-flow/trace-format'
import { getVisibleVariables, getStep } from '@code-flow/trace-format'

// Stable empty references to avoid infinite re-renders in React 19
const EMPTY_VARIABLES: readonly TracedVariable[] = []
const EMPTY_CALL_STACK: readonly StackFrame[] = []
const EMPTY_HEAP: Readonly<Record<HeapAddress, HeapObject>> = {}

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
}))

// ============================================================
// Standalone selectors (stable references, safe for React 19)
//
// Selectors that derive new objects/arrays MUST be memoized
// so that useSyncExternalStore sees stable references.
// ============================================================

export function selectCurrentStep(state: ExecutionState): ExecutionStep | undefined {
  if (!state.trace) return undefined
  return getStep(state.trace, state.currentStepIndex)
}

// Memoize getVisibleVariables: it builds a new array each call,
// so we cache by the identity of the step object.
let _prevVarsStep: ExecutionStep | undefined
let _prevVarsResult: readonly TracedVariable[] = EMPTY_VARIABLES

export function selectVisibleVariables(state: ExecutionState): readonly TracedVariable[] {
  const step = selectCurrentStep(state)
  if (!step) return EMPTY_VARIABLES
  if (step === _prevVarsStep) return _prevVarsResult
  _prevVarsStep = step
  _prevVarsResult = getVisibleVariables(step)
  return _prevVarsResult
}

export function selectCallStack(state: ExecutionState): readonly StackFrame[] {
  const step = selectCurrentStep(state)
  return step?.callStack ?? EMPTY_CALL_STACK
}

export function selectHeap(state: ExecutionState): Readonly<Record<HeapAddress, HeapObject>> {
  const step = selectCurrentStep(state)
  return step?.heap ?? EMPTY_HEAP
}

export function selectStdout(state: ExecutionState): string {
  const step = selectCurrentStep(state)
  return step?.stdout ?? ''
}

export function selectStderr(state: ExecutionState): string {
  const step = selectCurrentStep(state)
  return step?.stderr ?? ''
}

export function selectRustExtensions(state: ExecutionState): RustExtensions | undefined {
  const step = selectCurrentStep(state)
  return step?.extensions?.rust
}

export function selectCExtensions(state: ExecutionState): CExtensions | undefined {
  const step = selectCurrentStep(state)
  return step?.extensions?.c
}

export function selectCppExtensions(state: ExecutionState): CppExtensions | undefined {
  const step = selectCurrentStep(state)
  return step?.extensions?.cpp
}

export function selectGoExtensions(state: ExecutionState): GoExtensions | undefined {
  const step = selectCurrentStep(state)
  return step?.extensions?.go
}

export function selectTotalSteps(state: ExecutionState): number {
  return state.trace?.steps.length ?? 0
}
