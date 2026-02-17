/**
 * code-flow JavaScript/TypeScript Tracer
 * Uses Babel AST transformation to instrument code with trace calls.
 * Outputs Unified Trace Format (UTF) JSON to stdout.
 */

import { readFileSync } from 'fs'
import { parse } from '@babel/parser'
import _traverse from '@babel/traverse'
import _generate from '@babel/generator'
import * as t from '@babel/types'
import vm from 'vm'

// Handle ESM default export quirks
const traverse = _traverse.default || _traverse
const generate = _generate.default || _generate

const MAX_STEPS = 10_000
const MAX_STRING_LENGTH = 500
const MAX_COLLECTION_SIZE = 100
const MAX_DEPTH = 5
const MAX_OUTPUT_SIZE = 1_000_000

class JavaScriptTracer {
  constructor(code, language = 'javascript', stdinData = '') {
    this.originalCode = code
    this.language = language
    this.stdinData = stdinData
    this.steps = []
    this.heapCounter = 0
    this.objectIdMap = new WeakMap()
    this.objectIdMapPrimitive = new Map()
    this.heap = {}
    this.prevVariables = new Map()
    this.stdoutBuffer = ''
    this.stderrBuffer = ''
    this.callStack = []
    this.stepCount = 0
    this.errorInfo = null
  }

  run() {
    const startTime = performance.now()
    let status = 'completed'

    try {
      const instrumented = this.instrumentCode(this.originalCode)
      this.executeInstrumented(instrumented)
    } catch (e) {
      if (e.message === 'STEP_LIMIT_EXCEEDED') {
        status = 'timeout'
      } else {
        status = 'error'
        this.errorInfo = {
          type: e.constructor.name || 'Error',
          message: e.message,
          traceback: e.stack || '',
        }
        // Extract line from stack trace
        const lineMatch = e.stack?.match(/<user_code>:(\d+)/)
        if (lineMatch) {
          this.errorInfo.line = parseInt(lineMatch[1], 10)
        }
      }
    }

    const executionTime = performance.now() - startTime

    const trace = {
      code: this.originalCode,
      language: this.language,
      steps: this.steps,
      status,
      metadata: {
        totalSteps: this.steps.length,
        executionTimeMs: Math.round(executionTime * 100) / 100,
        peakMemoryBytes: 0,
        runtimeVersion: `Node.js ${process.version}`,
      },
    }

    if (this.errorInfo) {
      trace.error = this.errorInfo
    }

    return trace
  }

  instrumentCode(code) {
    const isTypeScript = this.language === 'typescript'

    const ast = parse(code, {
      sourceType: 'module',
      plugins: [
        ...(isTypeScript ? ['typescript'] : []),
        'jsx',
        'optionalChaining',
        'nullishCoalescingOperator',
      ],
      sourceFilename: '<user_code>',
    })

    traverse(ast, {
      // Insert trace call before every statement
      Statement: {
        enter(path) {
          // Skip our own injected code
          if (path.node._instrumented) return
          // Skip block statements themselves
          if (t.isBlockStatement(path.node)) return
          // Skip declarations within for loops
          if (t.isForStatement(path.parent) && path.key !== 'body') return

          const line = path.node.loc?.start.line
          if (!line) return

          const traceCall = t.expressionStatement(
            t.callExpression(t.identifier('__codeflow_trace'), [
              t.numericLiteral(line),
              t.stringLiteral('step_line'),
              t.stringLiteral(''),
            ])
          )
          traceCall._instrumented = true

          if (path.isExpressionStatement() || path.isVariableDeclaration() ||
              path.isReturnStatement() || path.isIfStatement() ||
              path.isForStatement() || path.isWhileStatement() ||
              path.isDoWhileStatement() || path.isSwitchStatement() ||
              path.isThrowStatement()) {
            path.insertBefore(traceCall)
          }
        }
      },

      // Track function calls
      Function: {
        enter(path) {
          const line = path.node.loc?.start.line
          if (!line) return
          const name = path.node.id?.name || '<anonymous>'

          const enterCall = t.expressionStatement(
            t.callExpression(t.identifier('__codeflow_trace'), [
              t.numericLiteral(line),
              t.stringLiteral('call'),
              t.stringLiteral(name),
            ])
          )
          enterCall._instrumented = true

          const body = path.get('body')
          if (body.isBlockStatement()) {
            body.unshiftContainer('body', enterCall)
          }
        }
      },
    })

    // Strip TypeScript type annotations for execution
    if (isTypeScript) {
      traverse(ast, {
        TSTypeAnnotation(path) { path.remove() },
        TSTypeParameterDeclaration(path) { path.remove() },
        TSTypeParameterInstantiation(path) { path.remove() },
        TSAsExpression(path) { path.replaceWith(path.node.expression) },
        TSNonNullExpression(path) { path.replaceWith(path.node.expression) },
        TSTypeAliasDeclaration(path) { path.remove() },
        TSInterfaceDeclaration(path) { path.remove() },
        TSEnumDeclaration(path) { path.remove() },
        TSDeclareFunction(path) { path.remove() },
      })
    }

    const output = generate(ast, { retainLines: true }, code)
    return output.code
  }

  executeInstrumented(code) {
    const self = this

    const sandbox = {
      console: {
        log: (...args) => { self.appendOutput('stdout', args.map(String).join(' ') + '\n') },
        error: (...args) => { self.appendOutput('stderr', args.map(String).join(' ') + '\n') },
        warn: (...args) => { self.appendOutput('stderr', args.map(String).join(' ') + '\n') },
        info: (...args) => { self.appendOutput('stdout', args.map(String).join(' ') + '\n') },
      },
      __codeflow_trace: (line, event, funcName) => {
        self.captureStep(line, event, funcName, sandbox)
      },
      setTimeout: () => {},
      setInterval: () => {},
      clearTimeout: () => {},
      clearInterval: () => {},
      Math,
      Date,
      JSON,
      parseInt,
      parseFloat,
      isNaN,
      isFinite,
      Array,
      Object,
      String: globalThis.String,
      Number,
      Boolean,
      Map,
      Set,
      WeakMap,
      WeakSet,
      Promise,
      Symbol,
      RegExp,
      Error,
      TypeError,
      RangeError,
      SyntaxError,
      ReferenceError,
      undefined,
      NaN,
      Infinity,
    }

    // Prevent sandbox escape via constructor chain (e.g. this.constructor.constructor('return process')())
    Object.defineProperty(sandbox, 'constructor', { value: undefined, writable: false, configurable: false })

    const context = vm.createContext(sandbox)

    // Wrap in strict mode to prevent access to global object via 'this'
    const wrappedCode = `'use strict';\n${code}`
    vm.runInContext(wrappedCode, context, {
      filename: '<user_code>',
      timeout: 30000,
    })
  }

  appendOutput(stream, text) {
    if (stream === 'stdout') {
      if (this.stdoutBuffer.length < MAX_OUTPUT_SIZE) {
        this.stdoutBuffer += text
        if (this.stdoutBuffer.length > MAX_OUTPUT_SIZE) {
          this.stdoutBuffer = this.stdoutBuffer.slice(0, MAX_OUTPUT_SIZE) + '\n[Output truncated]'
        }
      }
    } else {
      if (this.stderrBuffer.length < MAX_OUTPUT_SIZE) {
        this.stderrBuffer += text
        if (this.stderrBuffer.length > MAX_OUTPUT_SIZE) {
          this.stderrBuffer = this.stderrBuffer.slice(0, MAX_OUTPUT_SIZE) + '\n[Output truncated]'
        }
      }
    }
  }

  captureStep(line, event, funcName, sandbox) {
    if (this.stepCount >= MAX_STEPS) {
      throw new Error('STEP_LIMIT_EXCEEDED')
    }
    this.stepCount++

    // Reset heap for this step
    this.heap = {}
    this.heapCounter = 0
    this.objectIdMap = new WeakMap()

    // Capture global variables from sandbox
    const globals = this.buildScope(sandbox, true)

    const step = {
      index: this.steps.length,
      line,
      event,
      functionName: funcName || '<module>',
      stdout: this.stdoutBuffer,
      stderr: this.stderrBuffer,
      awaitingStdin: false,
      callStack: [{
        frameId: 'frame_0',
        functionName: funcName || '<module>',
        fileName: '<user_code>',
        callLine: line,
        locals: { order: [], variables: {} },
        parameters: { order: [], variables: {} },
      }],
      heap: this.heap,
      globals,
    }

    this.steps.push(step)
  }

  buildScope(obj, isGlobal = false) {
    const order = []
    const variables = {}
    const skipKeys = new Set([
      'console', '__codeflow_trace', 'setTimeout', 'setInterval',
      'clearTimeout', 'clearInterval', 'Math', 'Date', 'JSON',
      'parseInt', 'parseFloat', 'isNaN', 'isFinite', 'Array',
      'Object', 'String', 'Number', 'Boolean', 'Map', 'Set',
      'WeakMap', 'WeakSet', 'Promise', 'Symbol', 'RegExp',
      'Error', 'TypeError', 'RangeError', 'SyntaxError',
      'ReferenceError', 'undefined', 'NaN', 'Infinity',
    ])

    for (const key of Object.keys(obj)) {
      if (isGlobal && skipKeys.has(key)) continue

      const value = obj[key]
      order.push(key)

      const serialized = this.serializeValue(value)
      const prevKey = `${isGlobal ? 'global' : 'local'}:${key}`
      const currentStr = JSON.stringify(serialized)
      const prevStr = this.prevVariables.get(prevKey)
      const changed = prevStr === undefined || prevStr !== currentStr
      this.prevVariables.set(prevKey, currentStr)

      variables[key] = {
        name: key,
        type: this.getTypeName(value),
        value: serialized,
        changed,
      }
    }

    return { order, variables }
  }

  getTypeName(value) {
    if (value === null) return 'null'
    if (value === undefined) return 'undefined'
    if (Array.isArray(value)) return 'Array'
    const t = typeof value
    if (t === 'object') return value.constructor?.name || 'Object'
    return t
  }

  serializeValue(value, depth = 0) {
    if (depth > MAX_DEPTH) return { kind: 'string', value: '...' }

    if (value === null) return { kind: 'null' }
    if (value === undefined) return { kind: 'undefined' }

    if (typeof value === 'boolean') return { kind: 'bool', value }
    if (typeof value === 'number') {
      if (Number.isInteger(value)) return { kind: 'int', value }
      return { kind: 'float', value }
    }
    if (typeof value === 'string') {
      const truncated = value.length > MAX_STRING_LENGTH
        ? value.slice(0, MAX_STRING_LENGTH) + '...'
        : value
      return { kind: 'string', value: truncated }
    }
    if (typeof value === 'function') {
      return { kind: 'string', value: `<function ${value.name || 'anonymous'}>` }
    }
    if (typeof value === 'symbol') {
      return { kind: 'string', value: value.toString() }
    }

    // Complex objects -> heap
    return this.serializeHeapObject(value, depth)
  }

  serializeHeapObject(value, depth) {
    // Check if already on heap
    if (typeof value === 'object' && value !== null) {
      const existingId = this.objectIdMap.get(value)
      if (existingId) return { kind: 'ref', address: existingId }
    }

    const address = `heap_${this.heapCounter++}`
    if (typeof value === 'object' && value !== null) {
      this.objectIdMap.set(value, address)
    }

    if (Array.isArray(value)) {
      const elements = value.slice(0, MAX_COLLECTION_SIZE)
        .map(v => this.serializeValue(v, depth + 1))
      this.heap[address] = {
        address,
        type: 'Array',
        kind: 'list',
        content: { kind: 'sequence', elements },
      }
    } else if (value instanceof Map) {
      const entries = [...value.entries()].slice(0, MAX_COLLECTION_SIZE)
        .map(([k, v]) => ({
          key: this.serializeValue(k, depth + 1),
          value: this.serializeValue(v, depth + 1),
        }))
      this.heap[address] = {
        address,
        type: 'Map',
        kind: 'dict',
        content: { kind: 'mapping', entries },
      }
    } else if (value instanceof Set) {
      const elements = [...value].slice(0, MAX_COLLECTION_SIZE)
        .map(v => this.serializeValue(v, depth + 1))
      this.heap[address] = {
        address,
        type: 'Set',
        kind: 'set',
        content: { kind: 'set_entries', elements },
      }
    } else {
      // Generic object
      const entries = Object.entries(value).slice(0, MAX_COLLECTION_SIZE)
        .map(([name, val]) => ({
          name,
          value: this.serializeValue(val, depth + 1),
        }))
      this.heap[address] = {
        address,
        type: value.constructor?.name || 'Object',
        kind: 'object',
        content: { kind: 'fields', entries },
      }
    }

    return { kind: 'ref', address }
  }
}

// Main entry
const codeFile = process.argv[2]
const stdinFile = process.argv[3]
const lang = process.argv[4] || 'javascript'

if (!codeFile) {
  process.stderr.write('Usage: node tracer.mjs <code-file> [stdin-file] [language]\n')
  process.exit(1)
}

const code = readFileSync(codeFile, 'utf-8')
const stdinData = stdinFile ? readFileSync(stdinFile, 'utf-8') : ''

const tracer = new JavaScriptTracer(code, lang, stdinData)
const trace = tracer.run()

process.stdout.write(JSON.stringify(trace) + '\n')
