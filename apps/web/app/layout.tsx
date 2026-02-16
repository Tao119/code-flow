import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'code-flow - Code Execution Visualizer',
  description:
    'Visualize code execution step by step. See variables, memory, call stack, and ownership flow in real time.',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-editor-bg text-[#ccc] antialiased">{children}</body>
    </html>
  )
}
