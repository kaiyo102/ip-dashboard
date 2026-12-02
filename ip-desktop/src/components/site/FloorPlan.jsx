// Mặt bằng hiện trạng một tầng (SVG, đơn vị mét): phòng, cửa / lỗ mở, tường phá / xây, ghim ảnh.
// Mặt tiền ở phía trên (Y = 0), đi vào sâu xuống dưới. Bấm vào phòng để chọn.
import { OPENING_ACTION } from '../../utils/siteLabels'
import { bounds, openingSegment, wallSegment } from '../../utils/surveyGeometry'
import { fmtQty, num } from '../../utils/format'

const ACTION_COLOR = { keep: '#657386', replace: '#ef8b18', new: '#087443', seal: '#c72b2b' }
const WALL_COLOR = { demolish: '#c72b2b', build: '#087443' }

export default function FloorPlan({ rooms, openings, walls, photos, roomById, selectedRoomId, onSelectRoom }) {
  const roomShapes = rooms.map((r) => ({
    room: r,
    x1: num(r.pos_x),
    y1: num(r.pos_y),
    x2: num(r.pos_x) + num(r.width_m),
    y2: num(r.pos_y) + num(r.depth_m),
  }))
  const openingShapes = openings.map((o) => ({ o, seg: openingSegment(o, roomById.get(o.room_id)) })).filter((s) => s.seg)
  const wallShapes = walls.map((w) => ({ w, seg: wallSegment(w, roomById) })).filter((s) => s.seg)
  const pins = photos.filter((p) => p.pin_x !== null && p.pin_y !== null)

  const b = bounds([
    ...roomShapes,
    ...wallShapes.map((s) => s.seg),
    ...pins.map((p) => ({ x1: num(p.pin_x), y1: num(p.pin_y), x2: num(p.pin_x), y2: num(p.pin_y) })),
    { x1: b0(roomShapes, 'x1'), y1: 0, x2: b0(roomShapes, 'x1'), y2: 0 }, // luôn thấy mặt tiền
  ])
  const pad = 1.2
  const minX = b.minX - pad
  const minY = b.minY - pad
  const width = b.maxX - b.minX + pad * 2
  const height = b.maxY - b.minY + pad * 2
  const fs = Math.max(width, height) / 42 // cỡ chữ theo kích thước bản vẽ

  return (
    <div className="site-plan">
      <div className="site-plan-toolbar">
        {Object.entries(OPENING_ACTION).map(([k, l]) => (
          <span key={k} className="site-plan-legend">
            <i style={{ background: ACTION_COLOR[k] }} /> Cửa: {l}
          </span>
        ))}
        <span className="site-plan-legend">
          <i style={{ background: WALL_COLOR.demolish }} /> Tường phá dỡ
        </span>
        <span className="site-plan-legend">
          <i style={{ background: WALL_COLOR.build }} /> Tường xây mới
        </span>
        <span className="site-plan-legend">
          <i style={{ background: '#ef8b18', height: 8, width: 8, borderRadius: 8 }} /> Ảnh
        </span>
      </div>
      <svg viewBox={`${minX} ${minY} ${width} ${height}`} role="img" aria-label="Mặt bằng khảo sát">
        <line className="facade" x1={minX} y1={0} x2={minX + width} y2={0} vectorEffect="non-scaling-stroke" strokeWidth={1} />
        <text className="facade-label" x={minX + fs * 0.4} y={-fs * 0.4} fontSize={fs * 0.8}>
          MẶT TIỀN
        </text>

        {roomShapes.map(({ room, x1, y1, x2, y2 }) => (
          <g key={room.id} onClick={() => onSelectRoom?.(room.id)} style={{ cursor: onSelectRoom ? 'pointer' : 'default' }}>
            <rect
              className={`room ${room.id === selectedRoomId ? 'selected' : ''}`}
              x={x1}
              y={y1}
              width={x2 - x1}
              height={y2 - y1}
              vectorEffect="non-scaling-stroke"
              strokeWidth={1.5}
            />
            <text className="room-label" x={(x1 + x2) / 2} y={(y1 + y2) / 2} fontSize={fs} textAnchor="middle">
              {room.name}
            </text>
            <text className="room-size" x={(x1 + x2) / 2} y={(y1 + y2) / 2 + fs * 1.2} fontSize={fs * 0.75} textAnchor="middle">
              {fmtQty(room.width_m)} × {fmtQty(room.depth_m)} m
            </text>
          </g>
        ))}

        {wallShapes.map(({ w, seg }) => (
          <line
            key={w.id}
            x1={seg.x1}
            y1={seg.y1}
            x2={seg.x2}
            y2={seg.y2}
            stroke={WALL_COLOR[w.kind]}
            strokeWidth={6}
            strokeDasharray={w.kind === 'demolish' ? '6 4' : undefined}
            vectorEffect="non-scaling-stroke"
            strokeLinecap="butt"
          >
            <title>{`${w.kind === 'demolish' ? 'Phá dỡ' : 'Xây mới'} ${fmtQty(seg.length)} m`}</title>
          </line>
        ))}

        {openingShapes.map(({ o, seg }) => (
          <line
            key={o.id}
            x1={seg.x1}
            y1={seg.y1}
            x2={seg.x2}
            y2={seg.y2}
            stroke={ACTION_COLOR[o.action]}
            strokeWidth={5}
            vectorEffect="non-scaling-stroke"
          >
            <title>{`${fmtQty(o.width_m)} m – ${OPENING_ACTION[o.action]}`}</title>
          </line>
        ))}

        {pins.map((p) => (
          <circle key={p.id} className="pin" cx={num(p.pin_x)} cy={num(p.pin_y)} r={fs * 0.45} vectorEffect="non-scaling-stroke" strokeWidth={1.5}>
            <title>{p.note || p.attachments?.original_name || 'Ảnh'}</title>
          </circle>
        ))}
      </svg>
    </div>
  )
}

// Toạ độ X nhỏ nhất của các phòng (0 nếu chưa có phòng)
function b0(shapes, key) {
  return shapes.length ? Math.min(...shapes.map((s) => s[key])) : 0
}
