'use client'

import { useRef, useMemo, useCallback } from 'react'
import { formatValue, type HeapObject, type StackFrame, type TracedValue, type HeapAddress } from '@code-flow/trace-format'
import { useExecutionStore, selectCallStack, selectHeap } from '@/stores/execution-store'

// Layout constants
const STACK_X = 20
const HEAP_X_OFFSET = 360
const FRAME_WIDTH = 280
const HEAP_OBJ_WIDTH = 260
const ROW_HEIGHT = 24
const FRAME_HEADER_HEIGHT = 28
const FRAME_PADDING = 8
const FRAME_GAP = 12
const HEAP_GAP = 16
const ARROW_COLOR = '#569cd6'
const ARROW_HEAD_SIZE = 6

interface Position {
  readonly x: number
  readonly y: number
}

interface FrameLayout {
  readonly frame: StackFrame
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
  readonly variablePositions: ReadonlyMap<string, Position>
}

interface HeapLayout {
  readonly object: HeapObject
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

interface Arrow {
  readonly from: Position
  readonly to: Position
  readonly id: string
}

function computeFrameHeight(frame: StackFrame): number {
  const varCount = frame.parameters.order.length + frame.locals.order.length
  return FRAME_HEADER_HEIGHT + Math.max(varCount, 1) * ROW_HEIGHT + FRAME_PADDING * 2
}

function computeHeapHeight(obj: HeapObject): number {
  let rows = 1
  switch (obj.content.kind) {
    case 'sequence':
      rows = Math.max(obj.content.elements.length, 1)
      break
    case 'mapping':
      rows = Math.max(obj.content.entries.length, 1)
      break
    case 'fields':
      rows = Math.max(obj.content.entries.length, 1)
      break
    case 'set_entries':
      rows = Math.max(obj.content.elements.length, 1)
      break
    case 'raw_bytes':
      rows = 1
      break
  }
  return FRAME_HEADER_HEIGHT + rows * ROW_HEIGHT + FRAME_PADDING * 2
}

function collectRefs(value: TracedValue): readonly HeapAddress[] {
  if (value.kind === 'ref') return [value.address]
  return []
}

export function MemoryDiagram() {
  const svgRef = useRef<SVGSVGElement>(null)
  const callStack = useExecutionStore(selectCallStack)
  const heap = useExecutionStore(selectHeap)
  const heapEntries = useMemo(() => Object.values(heap), [heap])

  const { frameLayouts, heapLayouts, arrows, totalHeight } = useMemo(() => {
    const frames: FrameLayout[] = []
    let frameY = 16

    // Layout stack frames (bottom-up display: reverse so deepest frame is at top)
    const reversedStack = [...callStack].reverse()
    for (const frame of reversedStack) {
      const height = computeFrameHeight(frame)
      const varPositions = new Map<string, Position>()

      let rowIndex = 0
      const allVarNames = [...frame.parameters.order, ...frame.locals.order]
      for (const name of allVarNames) {
        varPositions.set(name, {
          x: STACK_X + FRAME_WIDTH,
          y: frameY + FRAME_HEADER_HEIGHT + FRAME_PADDING + rowIndex * ROW_HEIGHT + ROW_HEIGHT / 2,
        })
        rowIndex++
      }

      frames.push({
        frame,
        x: STACK_X,
        y: frameY,
        width: FRAME_WIDTH,
        height,
        variablePositions: varPositions,
      })
      frameY += height + FRAME_GAP
    }

    // Layout heap objects
    const heapObjects: HeapLayout[] = []
    const heapPositionMap = new Map<HeapAddress, Position>()
    let heapY = 16

    for (const obj of heapEntries) {
      const height = computeHeapHeight(obj)
      const layout: HeapLayout = {
        object: obj,
        x: STACK_X + HEAP_X_OFFSET,
        y: heapY,
        width: HEAP_OBJ_WIDTH,
        height,
      }
      heapObjects.push(layout)
      heapPositionMap.set(obj.address, {
        x: layout.x,
        y: heapY + height / 2,
      })
      heapY += height + HEAP_GAP
    }

    // Build arrows: stack refs -> heap
    const arrowList: Arrow[] = []
    for (const fl of frames) {
      const allVars = [
        ...fl.frame.parameters.order.map((n) => ({ name: n, variable: fl.frame.parameters.variables[n] })),
        ...fl.frame.locals.order.map((n) => ({ name: n, variable: fl.frame.locals.variables[n] })),
      ]
      for (const { name, variable } of allVars) {
        if (!variable) continue
        const refs = collectRefs(variable.value)
        for (const addr of refs) {
          const fromPos = fl.variablePositions.get(name)
          const toPos = heapPositionMap.get(addr)
          if (fromPos && toPos) {
            arrowList.push({ from: fromPos, to: toPos, id: `${fl.frame.frameId}-${name}-${addr}` })
          }
        }
      }
    }

    const maxHeight = Math.max(frameY, heapY, 200)
    return { frameLayouts: frames, heapLayouts: heapObjects, arrows: arrowList, totalHeight: maxHeight }
  }, [callStack, heapEntries])

  if (callStack.length === 0 && heapEntries.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-8 text-sm text-[#858585]">
        No memory to display. Run code to see memory layout.
      </div>
    )
  }

  const totalWidth = STACK_X + HEAP_X_OFFSET + HEAP_OBJ_WIDTH + 40

  return (
    <div className="h-full overflow-auto p-2">
      <div className="mb-2 flex gap-4 text-[10px] text-[#858585]">
        <span className="flex items-center gap-1">
          <span className="inline-block h-2 w-2 rounded-sm bg-[#264f78]" /> Stack Frame
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-2 w-2 rounded-sm bg-[#4ec9b0]/20" /> Heap Object
        </span>
        <span className="flex items-center gap-1">
          <svg width="16" height="8"><line x1="0" y1="4" x2="16" y2="4" stroke={ARROW_COLOR} strokeWidth="1.5" /></svg>
          {' '}Reference
        </span>
      </div>
      <svg
        ref={svgRef}
        width={totalWidth}
        height={totalHeight + 16}
        className="select-none"
      >
        <defs>
          <marker
            id="arrowhead"
            markerWidth={ARROW_HEAD_SIZE}
            markerHeight={ARROW_HEAD_SIZE}
            refX={ARROW_HEAD_SIZE}
            refY={ARROW_HEAD_SIZE / 2}
            orient="auto"
          >
            <polygon
              points={`0 0, ${ARROW_HEAD_SIZE} ${ARROW_HEAD_SIZE / 2}, 0 ${ARROW_HEAD_SIZE}`}
              fill={ARROW_COLOR}
            />
          </marker>
        </defs>

        {/* Arrows (render behind everything) */}
        {arrows.map((arrow) => (
          <ArrowPath key={arrow.id} arrow={arrow} />
        ))}

        {/* Stack Frames */}
        <text x={STACK_X} y={10} className="fill-[#858585] text-[10px] uppercase" fontWeight="600">
          Stack
        </text>
        {frameLayouts.map((fl) => (
          <StackFrameSVG key={fl.frame.frameId} layout={fl} />
        ))}

        {/* Heap Objects */}
        {heapLayouts.length > 0 && (
          <>
            <text x={STACK_X + HEAP_X_OFFSET} y={10} className="fill-[#858585] text-[10px] uppercase" fontWeight="600">
              Heap
            </text>
            {heapLayouts.map((hl) => (
              <HeapObjectSVG key={hl.object.address} layout={hl} />
            ))}
          </>
        )}
      </svg>
    </div>
  )
}

function ArrowPath({ arrow }: { readonly arrow: Arrow }) {
  const midX = (arrow.from.x + arrow.to.x) / 2
  const d = `M ${arrow.from.x} ${arrow.from.y} C ${midX} ${arrow.from.y}, ${midX} ${arrow.to.y}, ${arrow.to.x} ${arrow.to.y}`
  return (
    <path
      d={d}
      fill="none"
      stroke={ARROW_COLOR}
      strokeWidth={1.5}
      strokeDasharray="4 2"
      markerEnd="url(#arrowhead)"
      opacity={0.7}
    />
  )
}

function StackFrameSVG({ layout }: { readonly layout: FrameLayout }) {
  const { frame, x, y, width, height } = layout
  const allVars = [
    ...frame.parameters.order.map((n) => ({ name: n, variable: frame.parameters.variables[n], isParam: true })),
    ...frame.locals.order.map((n) => ({ name: n, variable: frame.locals.variables[n], isParam: false })),
  ]

  return (
    <g>
      {/* Frame background */}
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        rx={4}
        fill="#1e1e1e"
        stroke="#264f78"
        strokeWidth={1.5}
      />
      {/* Frame header */}
      <rect
        x={x}
        y={y}
        width={width}
        height={FRAME_HEADER_HEIGHT}
        rx={4}
        fill="#264f78"
      />
      <rect
        x={x}
        y={y + FRAME_HEADER_HEIGHT - 4}
        width={width}
        height={4}
        fill="#264f78"
      />
      <text
        x={x + 8}
        y={y + FRAME_HEADER_HEIGHT / 2 + 4}
        fill="#dcdcaa"
        fontSize={12}
        fontWeight="600"
        fontFamily="monospace"
      >
        {frame.functionName}()
      </text>

      {/* Variables */}
      {allVars.map(({ name, variable, isParam }, i) => {
        if (!variable) return null
        const rowY = y + FRAME_HEADER_HEIGHT + FRAME_PADDING + i * ROW_HEIGHT
        const isRef = variable.value.kind === 'ref'
        return (
          <g key={name}>
            {variable.changed && (
              <rect
                x={x + 2}
                y={rowY}
                width={width - 4}
                height={ROW_HEIGHT}
                fill="rgba(0, 255, 0, 0.06)"
                rx={2}
              />
            )}
            {/* Variable name */}
            <text
              x={x + 10}
              y={rowY + ROW_HEIGHT / 2 + 4}
              fill={isParam ? '#c586c0' : '#9cdcfe'}
              fontSize={11}
              fontFamily="monospace"
            >
              {name}
            </text>
            {/* Value or ref indicator */}
            {isRef ? (
              <g>
                <circle
                  cx={x + width - 20}
                  cy={rowY + ROW_HEIGHT / 2}
                  r={5}
                  fill={ARROW_COLOR}
                  opacity={0.8}
                />
              </g>
            ) : (
              <text
                x={x + width - 10}
                y={rowY + ROW_HEIGHT / 2 + 4}
                fill="#ce9178"
                fontSize={11}
                fontFamily="monospace"
                textAnchor="end"
              >
                {formatValue(variable.value).slice(0, 20)}
              </text>
            )}
          </g>
        )
      })}
    </g>
  )
}

function HeapObjectSVG({ layout }: { readonly layout: HeapLayout }) {
  const { object: obj, x, y, width, height } = layout
  const borderColor = obj.freed ? '#f44747' : '#4ec9b0'
  const bgColor = obj.freed ? 'rgba(244, 71, 71, 0.05)' : 'rgba(78, 201, 176, 0.05)'

  return (
    <g>
      {/* Object background */}
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        rx={4}
        fill={bgColor}
        stroke={borderColor}
        strokeWidth={1}
        strokeOpacity={0.5}
      />
      {/* Object header */}
      <rect
        x={x}
        y={y}
        width={width}
        height={FRAME_HEADER_HEIGHT}
        rx={4}
        fill={`${borderColor}20`}
      />
      <rect
        x={x}
        y={y + FRAME_HEADER_HEIGHT - 4}
        width={width}
        height={4}
        fill={`${borderColor}20`}
      />
      <text
        x={x + 8}
        y={y + FRAME_HEADER_HEIGHT / 2 + 4}
        fill={borderColor}
        fontSize={11}
        fontWeight="600"
        fontFamily="monospace"
      >
        {obj.type}
      </text>
      <text
        x={x + width - 8}
        y={y + FRAME_HEADER_HEIGHT / 2 + 4}
        fill="#555"
        fontSize={9}
        fontFamily="monospace"
        textAnchor="end"
      >
        {obj.address}
      </text>
      {obj.freed && (
        <text
          x={x + width / 2}
          y={y + FRAME_HEADER_HEIGHT / 2 + 4}
          fill="#f44747"
          fontSize={9}
          fontWeight="bold"
          textAnchor="middle"
        >
          FREED
        </text>
      )}

      {/* Content */}
      <HeapContentSVG content={obj.content} x={x} y={y + FRAME_HEADER_HEIGHT + FRAME_PADDING} width={width} />
    </g>
  )
}

function HeapContentSVG({
  content,
  x,
  y,
  width,
}: {
  readonly content: HeapObject['content']
  readonly x: number
  readonly y: number
  readonly width: number
}) {
  switch (content.kind) {
    case 'sequence':
      return (
        <g>
          {content.elements.map((el, i) => (
            <g key={i}>
              <text
                x={x + 10}
                y={y + i * ROW_HEIGHT + ROW_HEIGHT / 2 + 4}
                fill="#858585"
                fontSize={10}
                fontFamily="monospace"
              >
                [{i}]
              </text>
              <text
                x={x + 40}
                y={y + i * ROW_HEIGHT + ROW_HEIGHT / 2 + 4}
                fill="#ce9178"
                fontSize={11}
                fontFamily="monospace"
              >
                {formatValue(el).slice(0, 25)}
              </text>
            </g>
          ))}
        </g>
      )
    case 'mapping':
      return (
        <g>
          {content.entries.map((entry, i) => (
            <g key={i}>
              <text
                x={x + 10}
                y={y + i * ROW_HEIGHT + ROW_HEIGHT / 2 + 4}
                fill="#9cdcfe"
                fontSize={11}
                fontFamily="monospace"
              >
                {formatValue(entry.key).slice(0, 12)}
              </text>
              <text
                x={x + width / 2}
                y={y + i * ROW_HEIGHT + ROW_HEIGHT / 2 + 4}
                fill="#ce9178"
                fontSize={11}
                fontFamily="monospace"
              >
                {formatValue(entry.value).slice(0, 15)}
              </text>
            </g>
          ))}
        </g>
      )
    case 'fields':
      return (
        <g>
          {content.entries.map((entry, i) => (
            <g key={i}>
              <text
                x={x + 10}
                y={y + i * ROW_HEIGHT + ROW_HEIGHT / 2 + 4}
                fill="#9cdcfe"
                fontSize={11}
                fontFamily="monospace"
              >
                {entry.name}
              </text>
              <text
                x={x + width - 10}
                y={y + i * ROW_HEIGHT + ROW_HEIGHT / 2 + 4}
                fill="#ce9178"
                fontSize={11}
                fontFamily="monospace"
                textAnchor="end"
              >
                {formatValue(entry.value).slice(0, 18)}
              </text>
            </g>
          ))}
        </g>
      )
    case 'set_entries':
      return (
        <g>
          {content.elements.map((el, i) => (
            <text
              key={i}
              x={x + 10}
              y={y + i * ROW_HEIGHT + ROW_HEIGHT / 2 + 4}
              fill="#ce9178"
              fontSize={11}
              fontFamily="monospace"
            >
              {formatValue(el).slice(0, 30)}
            </text>
          ))}
        </g>
      )
    case 'raw_bytes':
      return (
        <text
          x={x + 10}
          y={y + ROW_HEIGHT / 2 + 4}
          fill="#858585"
          fontSize={10}
          fontFamily="monospace"
        >
          {content.hex.slice(0, 40)}
        </text>
      )
  }
}
