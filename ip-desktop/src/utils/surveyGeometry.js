// src/utils/surveyGeometry.js
// Hình học mặt bằng khảo sát (đơn vị mét):
//   X = khoảng cách từ mép trái, Y = khoảng cách từ mặt tiền (đi vào sâu).
//   Phòng: góc trước-trái tại (pos_x, pos_y), rộng width_m theo X, sâu depth_m theo Y.
//   Cạnh trước/sau đo từ góc trái; cạnh trái/phải đo từ góc trước (khớp offset_m, from_m của CSDL).
import { num } from './format.js'

export const DEFAULT_HEIGHT = 3 // cao trần giả định khi phòng chưa nhập chiều cao
// Chiều cao cửa giả định khi chưa nhập (m)
const DEFAULT_OPENING_HEIGHT = { door: 2.2, window: 1.2, rolling_door: 3, opening: 2.2 }

const round2 = (n) => Math.round(n * 100) / 100

// Cạnh của phòng: { x1, y1, x2, y2, length }
export function roomEdge(room, side) {
  const x = num(room.pos_x)
  const y = num(room.pos_y)
  const w = num(room.width_m)
  const d = num(room.depth_m)
  switch (side) {
    case 'front':
      return { x1: x, y1: y, x2: x + w, y2: y, length: w }
    case 'back':
      return { x1: x, y1: y + d, x2: x + w, y2: y + d, length: w }
    case 'left':
      return { x1: x, y1: y, x2: x, y2: y + d, length: d }
    default: // right
      return { x1: x + w, y1: y, x2: x + w, y2: y + d, length: d }
  }
}

// Đoạn [from, to] (m) trên một cạnh phòng; to = null -> hết cạnh
export function edgeSegment(room, side, from, to) {
  const e = roomEdge(room, side)
  const a = Math.min(Math.max(num(from), 0), e.length)
  const b = to === null || to === undefined || to === '' ? e.length : Math.min(Math.max(num(to), a), e.length)
  const horizontal = side === 'front' || side === 'back'
  return horizontal
    ? { x1: e.x1 + a, y1: e.y1, x2: e.x1 + b, y2: e.y1, length: b - a }
    : { x1: e.x1, y1: e.y1 + a, x2: e.x1, y2: e.y1 + b, length: b - a }
}

// Đoạn vẽ của cửa / lỗ mở
export function openingSegment(opening, room) {
  if (!room) return null
  return edgeSegment(room, opening.side, opening.offset_m, num(opening.offset_m) + num(opening.width_m))
}

// Đoạn vẽ của tường phá / xây: theo cạnh phòng hoặc theo toạ độ hai đầu
export function wallSegment(wall, roomById) {
  if (wall.room_id && wall.side) {
    const room = roomById.get(wall.room_id)
    return room ? edgeSegment(room, wall.side, wall.from_m, wall.to_m) : null
  }
  if ([wall.x1, wall.y1, wall.x2, wall.y2].some((v) => v === null || v === undefined)) return null
  const s = { x1: num(wall.x1), y1: num(wall.y1), x2: num(wall.x2), y2: num(wall.y2) }
  return { ...s, length: Math.hypot(s.x2 - s.x1, s.y2 - s.y1) }
}

// Vị trí phòng mới đặt cạnh phòng neo (anchor_side, anchor_shift_m)
export function anchoredPosition(anchor, side, shift, width, depth) {
  const ax = num(anchor.pos_x)
  const ay = num(anchor.pos_y)
  const s = num(shift)
  switch (side) {
    case 'right':
      return { x: round2(ax + num(anchor.width_m)), y: round2(ay + s) }
    case 'left':
      return { x: round2(ax - num(width)), y: round2(ay + s) }
    case 'back':
      return { x: round2(ax + s), y: round2(ay + num(anchor.depth_m)) }
    default: // front
      return { x: round2(ax + s), y: round2(ay - num(depth)) }
  }
}

export function openingHeight(opening) {
  return num(opening.height_m) || DEFAULT_OPENING_HEIGHT[opening.kind] || 2.2
}

export function openingArea(opening) {
  return num(opening.width_m) * openingHeight(opening)
}

export function roomHeight(room) {
  return num(room?.height_m) || DEFAULT_HEIGHT
}

// Diện tích sàn, tường (trừ cửa) của phòng
export function roomAreas(room, roomOpenings = []) {
  const w = num(room.width_m)
  const d = num(room.depth_m)
  const h = roomHeight(room)
  const openings = roomOpenings.reduce((s, o) => s + openingArea(o), 0)
  return {
    floor: round2(w * d),
    perimeter: round2(2 * (w + d)),
    wall: round2(Math.max(2 * (w + d) * h - openings, 0)),
    openings: round2(openings),
    height: h,
    assumedHeight: !num(room.height_m),
  }
}

// Khung bao các hình (để đặt viewBox SVG): [{x1,y1,x2,y2}] -> { minX, minY, maxX, maxY }
export function bounds(shapes) {
  if (!shapes.length) return { minX: 0, minY: 0, maxX: 10, maxY: 10 }
  return shapes.reduce(
    (b, s) => ({
      minX: Math.min(b.minX, s.x1, s.x2),
      minY: Math.min(b.minY, s.y1, s.y2),
      maxX: Math.max(b.maxX, s.x1, s.x2),
      maxY: Math.max(b.maxY, s.y1, s.y2),
    }),
    { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity },
  )
}

export { round2 }
