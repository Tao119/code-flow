'use client'

import type { SupportedLanguage } from '@code-flow/trace-format'
import { LANGUAGE_DISPLAY_NAMES } from '@/lib/code-templates'
import { useExecutionStore } from '@/stores/execution-store'

const LANGUAGES = Object.entries(LANGUAGE_DISPLAY_NAMES) as [SupportedLanguage, string][]

export function LanguageSelector() {
  const language = useExecutionStore((s) => s.language)
  const setLanguage = useExecutionStore((s) => s.setLanguage)

  return (
    <select
      value={language}
      onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
      className="rounded border border-panel-border bg-panel-bg px-3 py-1.5 text-sm text-[#ccc] outline-none focus:border-accent"
    >
      {LANGUAGES.map(([value, label]) => (
        <option key={value} value={value}>
          {label}
        </option>
      ))}
    </select>
  )
}
