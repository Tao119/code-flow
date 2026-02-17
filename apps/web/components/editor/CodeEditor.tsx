'use client'

import { useCallback, useRef } from 'react'
import Editor, { type OnMount } from '@monaco-editor/react'
import type { editor } from 'monaco-editor'
import { getMonacoLanguage } from '@code-flow/trace-format'
import { useExecutionStore, selectCurrentStep } from '@/stores/execution-store'

export function CodeEditor() {
  const code = useExecutionStore((s) => s.code)
  const setCode = useExecutionStore((s) => s.setCode)
  const language = useExecutionStore((s) => s.language)
  const currentStep = useExecutionStore(selectCurrentStep)
  const editorRef = useRef<editor.IStandaloneCodeEditor | null>(null)
  const decorationsRef = useRef<editor.IEditorDecorationsCollection | null>(null)

  const handleEditorDidMount: OnMount = useCallback((editorInstance) => {
    editorRef.current = editorInstance
    decorationsRef.current = editorInstance.createDecorationsCollection([])
  }, [])

  const handleChange = useCallback(
    (value: string | undefined) => {
      setCode(value ?? '')
    },
    [setCode],
  )

  // Update line highlighting when step changes
  if (editorRef.current && decorationsRef.current) {
    if (currentStep) {
      decorationsRef.current.set([
        {
          range: {
            startLineNumber: currentStep.line,
            startColumn: 1,
            endLineNumber: currentStep.line,
            endColumn: 1,
          },
          options: {
            isWholeLine: true,
            className: 'current-line-highlight',
            glyphMarginClassName: 'current-line-glyph',
          },
        },
      ])
      editorRef.current.revealLineInCenter(currentStep.line)
    } else {
      decorationsRef.current.set([])
    }
  }

  return (
    <div className="h-full">
      <Editor
        height="100%"
        language={getMonacoLanguage(language)}
        value={code}
        onChange={handleChange}
        onMount={handleEditorDidMount}
        theme="vs-dark"
        options={{
          fontSize: 14,
          fontFamily: "'JetBrains Mono', 'Fira Code', Consolas, monospace",
          minimap: { enabled: false },
          lineNumbers: 'on',
          scrollBeyondLastLine: false,
          automaticLayout: true,
          tabSize: 2,
          wordWrap: 'on',
          padding: { top: 8 },
          glyphMargin: true,
          folding: true,
          renderLineHighlight: 'none',
        }}
      />
      <style jsx global>{`
        .current-line-highlight {
          background-color: rgba(255, 255, 0, 0.1) !important;
        }
        .current-line-glyph {
          background-color: #007acc;
          border-radius: 2px;
          width: 4px !important;
          margin-left: 3px;
        }
      `}</style>
    </div>
  )
}
