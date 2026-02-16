import type {
  ExecutionStep,
  ExecutionTrace,
  OrderedScope,
  TracedValue,
  TracedVariable,
} from './types'

/**
 * Get the current step from a trace at a given index.
 */
export function getStep(trace: ExecutionTrace, index: number): ExecutionStep | undefined {
  return trace.steps[index]
}

/**
 * Get all variables visible at a given step (globals + locals from current frame).
 */
export function getVisibleVariables(step: ExecutionStep): readonly TracedVariable[] {
  const variables: TracedVariable[] = []

  for (const name of step.globals.order) {
    const v = step.globals.variables[name]
    if (v) variables.push(v)
  }

  const currentFrame = step.callStack[step.callStack.length - 1]
  if (currentFrame) {
    for (const name of currentFrame.parameters.order) {
      const v = currentFrame.parameters.variables[name]
      if (v) variables.push(v)
    }
    for (const name of currentFrame.locals.order) {
      const v = currentFrame.locals.variables[name]
      if (v) variables.push(v)
    }
  }

  return variables
}

/**
 * Get variables that changed between two steps.
 */
export function getChangedVariables(step: ExecutionStep): readonly TracedVariable[] {
  return getVisibleVariables(step).filter((v) => v.changed)
}

/**
 * Format a TracedValue for display.
 */
export function formatValue(value: TracedValue): string {
  switch (value.kind) {
    case 'int':
    case 'float':
      return String(value.value)
    case 'bool':
      return String(value.value)
    case 'string':
      return `"${value.value}"`
    case 'char':
      return `'${value.value}'`
    case 'null':
      return 'null'
    case 'undefined':
      return 'undefined'
    case 'ref':
      return `-> ${value.address}`
    case 'pointer':
      return value.pointsTo ? `*${value.pointsTo}` : `(${value.address})`
    case 'enum_variant':
      return value.fields.length > 0
        ? `${value.variant}(${value.fields.map(formatValue).join(', ')})`
        : value.variant
    case 'error':
      return `<error: ${value.message}>`
    case 'uninitialized':
      return '<uninitialized>'
    case 'moved':
      return '<moved>'
  }
}

/**
 * Count total variables in an ordered scope.
 */
export function scopeSize(scope: OrderedScope): number {
  return scope.order.length
}

/**
 * Create an empty ordered scope.
 */
export function emptyScope(): OrderedScope {
  return { order: [], variables: {} }
}

/**
 * Get the file extension for a supported language.
 */
export function getFileExtension(language: string): string {
  const extensions: Record<string, string> = {
    python: 'py',
    javascript: 'js',
    typescript: 'ts',
    c: 'c',
    cpp: 'cpp',
    csharp: 'cs',
    rust: 'rs',
    go: 'go',
  }
  return extensions[language] ?? 'txt'
}

/**
 * Get Monaco Editor language ID for a supported language.
 */
export function getMonacoLanguage(language: string): string {
  const monacoLanguages: Record<string, string> = {
    python: 'python',
    javascript: 'javascript',
    typescript: 'typescript',
    c: 'c',
    cpp: 'cpp',
    csharp: 'csharp',
    rust: 'rust',
    go: 'go',
  }
  return monacoLanguages[language] ?? 'plaintext'
}
