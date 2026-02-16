import Link from 'next/link'

export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-8 p-8">
      <div className="text-center">
        <h1 className="mb-4 text-5xl font-bold tracking-tight text-white">
          code<span className="text-accent">-flow</span>
        </h1>
        <p className="max-w-xl text-lg text-[#858585]">
          Visualize code execution step by step. See variables change, watch memory allocate, and
          understand ownership flow in real time.
        </p>
      </div>

      <div className="flex flex-wrap justify-center gap-3">
        {['Python', 'JavaScript', 'TypeScript', 'C', 'C++', 'Rust', 'Go', 'C#'].map((lang) => (
          <span
            key={lang}
            className="rounded-full border border-panel-border px-3 py-1 text-sm text-[#858585]"
          >
            {lang}
          </span>
        ))}
      </div>

      <Link
        href="/playground"
        className="rounded-lg bg-accent px-8 py-3 text-lg font-medium text-white transition-colors hover:bg-[#1a8ad4]"
      >
        Open Playground
      </Link>

      <div className="mt-12 grid max-w-3xl grid-cols-1 gap-6 md:grid-cols-3">
        <FeatureCard
          title="Step-by-Step Execution"
          description="Navigate forward and backward through every line of execution"
        />
        <FeatureCard
          title="Memory Visualization"
          description="See stack frames, heap allocations, pointers, and memory layout"
        />
        <FeatureCard
          title="Rust Ownership"
          description="Visualize ownership moves, borrows, lifetimes, and drops"
        />
      </div>
    </main>
  )
}

function FeatureCard({ title, description }: { title: string; description: string }) {
  return (
    <div className="rounded-lg border border-panel-border bg-panel-bg p-6">
      <h3 className="mb-2 font-semibold text-white">{title}</h3>
      <p className="text-sm text-[#858585]">{description}</p>
    </div>
  )
}
