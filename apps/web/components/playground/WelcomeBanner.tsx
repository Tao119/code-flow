'use client'

const STEPS = [
  { num: '1', text: '左側のエディタでコードを編集' },
  { num: '2', text: '上部の Run ボタンで実行' },
  { num: '3', text: '下部のコントロールでステップ実行' },
]

const PANELS = [
  { icon: '📊', name: 'Variables', desc: '各ステップでの変数の値を表示' },
  { icon: '📚', name: 'Call Stack', desc: '関数呼び出しの履歴と深さを表示' },
  { icon: '🧠', name: 'Memory', desc: 'メモリ(スタック/ヒープ)の状態を可視化' },
  { icon: '📝', name: 'Output', desc: 'プログラムの出力(print等)を表示' },
]

export function WelcomeBanner() {
  return (
    <div className="flex h-full items-center justify-center p-6">
      <div className="max-w-sm space-y-5">
        <div className="text-center">
          <h2 className="mb-1 text-base font-semibold text-white">
            code-flow へようこそ
          </h2>
          <p className="text-xs text-[#858585]">
            コードの実行過程をステップごとに可視化するツールです
          </p>
        </div>

        {/* 操作手順 */}
        <div className="space-y-2">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#858585]">
            使い方
          </div>
          {STEPS.map((step) => (
            <div key={step.num} className="flex items-center gap-3">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent/20 text-[10px] font-bold text-accent">
                {step.num}
              </span>
              <span className="text-xs text-[#ccc]">{step.text}</span>
            </div>
          ))}
        </div>

        {/* パネル説明 */}
        <div className="space-y-1.5">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#858585]">
            パネルの説明
          </div>
          {PANELS.map((panel) => (
            <div key={panel.name} className="flex items-start gap-2 rounded bg-[#2d2d30] px-3 py-1.5">
              <span className="text-sm">{panel.icon}</span>
              <div>
                <span className="text-xs font-medium text-white">{panel.name}</span>
                <span className="ml-1.5 text-[10px] text-[#858585]">{panel.desc}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
