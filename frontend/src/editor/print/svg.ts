import { isKnownKind, OBJECT_COLORS } from '../model/objects'
import { doorLength, DOOR_THICKNESS_FRACTION } from '../model/doors'
import { gridPoints } from '../model/coverage'
import type { MapModel } from '../model/types'
import {
  CANVAS_BACKGROUND_COLOR,
  DOOR_FILL_COLOR,
  EMPTY_GRID_POINT_COLOR,
  EMPTY_GRID_POINT_RADIUS_SCALE,
  FALLBACK_OBJECT_COLOR,
  GRID_LINE_COLOR,
  GRID_LINE_UNDERLAY_COLOR,
  GRID_LINE_UNDERLAY_WIDTH,
  GRID_LINE_WIDTH,
  GRID_POINT_COLOR,
  GRID_POINT_RADIUS_RATIO,
  LIGHT_GLOW_COLOR,
  LIGHT_MARKER_COLOR,
  OBJECT_OUTLINE_COLOR,
  STAIRS_FILL_COLOR,
  STAIRS_OUTLINE_COLOR,
  STAIRS_STEP_COLOR,
  TEXT_FILL_COLOR,
  TEXT_OUTLINE_COLOR,
  TILE_COLORS,
  WALL_COLOR,
} from '../render/colors'
import { cellCenterAt, DOOR_GAP_CLEARANCE, stairsStepSegments, wallRuns } from '../render/geometry'
import { TEXT_CHAR_WIDTH_RATIO, TEXT_LINE_HEIGHT, splitTextLines } from '../model/text'
import {
  TEXT_FONT_STACKS,
  TEXT_OUTLINE_WIDTH_RATIO,
  TEXT_UNDERLINE_OFFSET_RATIO,
  TEXT_UNDERLINE_WIDTH_RATIO,
} from '../render/renderMap'
import type { MapText } from '../model/text'

/** Единица координат SVG: толщины стен/дверей остаются пропорциональными. */
export const SVG_UNITS_PER_CELL = 64

/** Фиксированный формат чисел: float-координаты не должны ломать детерминизм. */
const SVG_DECIMALS = 3

export interface BuildSvgOptions {
  /** Печатать источники света (по умолчанию нет — портят чёрно-белую печать). */
  readonly includeLight?: boolean
}

function fmt(n: number): string {
  const formatted = n.toFixed(SVG_DECIMALS).replace(/\.?0+$/, '')
  if (formatted === '' || formatted === '-' || formatted === '-0') return '0'
  return formatted
}

/** Экранирование пользовательского текста для XML/SVG. */
function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function textFillXml(text: MapText, s: number): string {
  const lines = splitTextLines(text.content)
  if (lines.length === 0) return ''
  // В SVG 1 клетка = SVG_UNITS_PER_CELL (64) единиц — совпадает с базовой
  // клеткой размера шрифта, поэтому fontSize сразу в единицах SVG.
  const fontSize = (text.style.fontSize * s) / SVG_UNITS_PER_CELL
  const lineHeight = fontSize * TEXT_LINE_HEIGHT
  const anchorX = text.x * s
  const anchorY = text.y * s
  const top = anchorY - ((lines.length - 1) * lineHeight) / 2
  const outlineWidth = Math.max(2 * (s / SVG_UNITS_PER_CELL), fontSize * TEXT_OUTLINE_WIDTH_RATIO)
  const underlineWidth = Math.max(1, fontSize * TEXT_UNDERLINE_WIDTH_RATIO)
  const underlineOffset = fontSize * TEXT_UNDERLINE_OFFSET_RATIO
  const boldFactor = text.style.bold ? 1.05 : 1
  const textAnchor =
    text.style.align === 'center' ? 'middle' : text.style.align === 'right' ? 'end' : 'start'
  const fontStyle = text.style.italic ? 'italic' : 'normal'
  const fontWeight = text.style.bold ? '700' : '400'
  const family = escapeXml(TEXT_FONT_STACKS[text.style.fontFamily])
  const parts: string[] = []

  lines.forEach((line, index) => {
    if (line.length === 0) return
    const y = top + index * lineHeight
    parts.push(
      `<text x="${fmt(anchorX)}" y="${fmt(y)}" text-anchor="${textAnchor}" dominant-baseline="central" font-family="${family}" font-size="${fmt(fontSize)}" font-weight="${fontWeight}" font-style="${fontStyle}" fill="${TEXT_FILL_COLOR}" stroke="${TEXT_OUTLINE_COLOR}" stroke-width="${fmt(outlineWidth)}" stroke-linejoin="miter" stroke-miterlimit="2" paint-order="stroke">${escapeXml(line)}</text>`,
    )
    if (text.style.underline) {
      const width = Array.from(line).length * fontSize * TEXT_CHAR_WIDTH_RATIO * boldFactor
      const left =
        text.style.align === 'center'
          ? anchorX - width / 2
          : text.style.align === 'right'
            ? anchorX - width
            : anchorX
      const underlineY = y + underlineOffset
      parts.push(
        `<line x1="${fmt(left)}" y1="${fmt(underlineY)}" x2="${fmt(left + width)}" y2="${fmt(underlineY)}" stroke="${TEXT_OUTLINE_COLOR}" stroke-width="${fmt(outlineWidth)}"/>`,
      )
      parts.push(
        `<line x1="${fmt(left)}" y1="${fmt(underlineY)}" x2="${fmt(left + width)}" y2="${fmt(underlineY)}" stroke="${TEXT_FILL_COLOR}" stroke-width="${fmt(underlineWidth)}"/>`,
      )
    }
  })
  return parts.join('\n')
}

/**
 * Векторная печать карты: чистая функция модель → строка SVG без DOM.
 * Слои повторяют порядок renderMap: фон → регионы (по zOrder) → лестницы →
 * линии сетки → точки сетки → объекты → стены → двери; свет — только с
 * includeLight. Спрайтовый режим игнорируется: SVG всегда цветной векторный.
 */
export function buildSvg(model: MapModel, options?: BuildSvgOptions): string {
  const s = SVG_UNITS_PER_CELL
  const width = Math.ceil(model.grid.width * s)
  const height = Math.ceil(model.grid.height * s)

  const parts: string[] = []
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">`,
  )
  parts.push(
    `<rect x="0" y="0" width="${width}" height="${height}" fill="${CANVAS_BACKGROUND_COLOR}"/>`,
  )

  const sortedRegions = [...model.regions].sort((a, b) => a.zOrder - b.zOrder)
  for (const region of sortedRegions) {
    const points = region.polygon.map((p) => `${fmt(p.x * s)},${fmt(p.y * s)}`).join(' ')
    parts.push(`<polygon points="${points}" fill="${TILE_COLORS[region.tileType]}"/>`)
  }

  model.stairs.forEach((entry, index) => {
    const points = entry.polygon.map((p) => `${fmt(p.x * s)},${fmt(p.y * s)}`).join(' ')
    const clipId = `stairs-${index}`
    parts.push(`<clipPath id="${clipId}"><polygon points="${points}"/></clipPath>`)
    // Полупрозрачная заливка первой — ступени и контур рисуются поверх.
    parts.push(`<polygon points="${points}" fill="${STAIRS_FILL_COLOR}"/>`)
    const steps = stairsStepSegments(entry.polygon)
      .map(
        (segment) =>
          `M${fmt(segment.a.x * s)} ${fmt(segment.a.y * s)}L${fmt(segment.b.x * s)} ${fmt(segment.b.y * s)}`,
      )
      .join('')
    parts.push(
      `<path d="${steps}" clip-path="url(#${clipId})" fill="none" stroke="${STAIRS_STEP_COLOR}" stroke-width="${fmt(Math.max(1, s * 0.05))}"/>`,
    )
    parts.push(
      `<polygon points="${points}" fill="none" stroke="${STAIRS_OUTLINE_COLOR}" stroke-width="${fmt(Math.max(1.5, s * 0.06))}" stroke-linejoin="round"/>`,
    )
  })

  // Линии сетки (этап 29): белая подложка шире, тёмная линия поверх — паритет
  // с canvas (белая под чёрной, стыки перекрыты). Под точками сетки и объектами.
  const gridUnderlayWidth = fmt(GRID_LINE_UNDERLAY_WIDTH)
  const gridLineWidth = fmt(GRID_LINE_WIDTH)
  const gridLineElements = (color: string, lineWidth: string): string[] => {
    const elements: string[] = []
    for (let col = 0; col <= model.grid.width; col += 1) {
      const x = fmt(col * s)
      elements.push(
        `<line x1="${x}" y1="0" x2="${x}" y2="${fmt(height)}" stroke="${color}" stroke-width="${lineWidth}"/>`,
      )
    }
    for (let row = 0; row <= model.grid.height; row += 1) {
      const y = fmt(row * s)
      elements.push(
        `<line x1="0" y1="${y}" x2="${fmt(width)}" y2="${y}" stroke="${color}" stroke-width="${lineWidth}"/>`,
      )
    }
    return elements
  }
  parts.push(...gridLineElements(GRID_LINE_UNDERLAY_COLOR, gridUnderlayWidth))
  parts.push(...gridLineElements(GRID_LINE_COLOR, gridLineWidth))

  const pointRadius = fmt(s * GRID_POINT_RADIUS_RATIO)
  const emptyPointRadius = fmt(s * GRID_POINT_RADIUS_RATIO * EMPTY_GRID_POINT_RADIUS_SCALE)
  const gridRange = {
    firstCol: 0,
    lastCol: model.grid.width - 1,
    firstRow: 0,
    lastRow: model.grid.height - 1,
  }
  const { covered, empty } = gridPoints(model, gridRange)
  for (const point of covered) {
    parts.push(
      `<circle cx="${fmt(point.x * s)}" cy="${fmt(point.y * s)}" r="${pointRadius}" fill="${GRID_POINT_COLOR}"/>`,
    )
  }
  for (const point of empty) {
    parts.push(
      `<circle cx="${fmt(point.x * s)}" cy="${fmt(point.y * s)}" r="${emptyPointRadius}" fill="${EMPTY_GRID_POINT_COLOR}"/>`,
    )
  }

  for (const object of model.objects) {
    const scaleX = object.scale?.w ?? 1
    const scaleY = object.scale?.h ?? 1
    // x/y — float-координата левого-верхнего угла (как в renderMap.drawObject).
    const centerX = object.x * s + (scaleX * s) / 2
    const centerY = object.y * s + (scaleY * s) / 2
    const rotation = object.rotation ?? 0
    const fill = isKnownKind(object.kindId) ? OBJECT_COLORS[object.kindId] : FALLBACK_OBJECT_COLOR
    const rx = fmt(Math.max(3, s * 0.3) * scaleX)
    const ry = fmt(Math.max(3, s * 0.3) * scaleY)
    const transform =
      rotation !== 0 ? ` transform="rotate(${rotation} ${fmt(centerX)} ${fmt(centerY)})"` : ''
    parts.push(
      `<ellipse cx="${fmt(centerX)}" cy="${fmt(centerY)}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${OBJECT_OUTLINE_COLOR}" stroke-width="1"${transform}/>`,
    )
  }

  if (model.walls.length > 0) {
    const byThickness = new Map<number, string>()
    for (const wall of model.walls) {
      if (wall.points.length < 2) continue
      const runs = wallRuns(wall, model.doors, DOOR_GAP_CLEARANCE)
      const seg: string[] = []
      for (const run of runs) {
        const first = run[0]
        const last = run[run.length - 1]
        const closedRun = first.x === last.x && first.y === last.y
        const limit = closedRun ? run.length - 1 : run.length
        seg.push(`M${fmt(first.x * s)} ${fmt(first.y * s)}`)
        for (let i = 1; i < limit; i += 1) {
          seg.push(`L${fmt(run[i].x * s)} ${fmt(run[i].y * s)}`)
        }
        if (closedRun) seg.push('Z')
      }
      byThickness.set(wall.thickness, (byThickness.get(wall.thickness) ?? '') + seg.join(''))
    }
    for (const [thickness, path] of byThickness) {
      const bodyWidth = fmt(Math.max(2, thickness * s))
      const join = 'stroke-linecap="round" stroke-linejoin="round"'
      parts.push(
        `<path d="${path}" fill="none" stroke="${WALL_COLOR}" stroke-width="${bodyWidth}" ${join}/>`,
      )
    }
  }

  for (const door of model.doors) {
    const length = doorLength(door) * s
    const thickness = Math.max(4, s * DOOR_THICKNESS_FRACTION)
    const angleDeg = (Math.atan2(door.b.y - door.a.y, door.b.x - door.a.x) * 180) / Math.PI
    const transform = `translate(${fmt(door.a.x * s)} ${fmt(door.a.y * s)}) rotate(${fmt(angleDeg)})`
    parts.push(
      `<rect x="0" y="${fmt(-thickness / 2)}" width="${fmt(length)}" height="${fmt(thickness)}" fill="${DOOR_FILL_COLOR}" transform="${transform}"/>`,
    )
  }

  if (options?.includeLight) {
    const markerRadius = Math.max(3, Math.round(s * 0.12))
    for (const light of model.lights) {
      const center = cellCenterAt(light.x, light.y, s)
      parts.push(
        `<circle cx="${fmt(center.x)}" cy="${fmt(center.y)}" r="${fmt(light.radius * s)}" fill="${LIGHT_GLOW_COLOR}"/>`,
      )
      parts.push(
        `<circle cx="${fmt(center.x)}" cy="${fmt(center.y)}" r="${markerRadius}" fill="${LIGHT_MARKER_COLOR}"/>`,
      )
    }
  }

  // Надписи — поверх всех слоёв (и поверх света при includeLight), как в canvas.
  for (const text of model.texts) {
    const xml = textFillXml(text, s)
    if (xml) parts.push(xml)
  }

  parts.push('</svg>')
  return parts.join('\n')
}
