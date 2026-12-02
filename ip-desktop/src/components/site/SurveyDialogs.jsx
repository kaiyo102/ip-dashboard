// Hộp thoại module Khảo sát cải tạo:
//   SurveyDialog         đợt khảo sát (surveys)
//   RoomDialog           phòng (survey_rooms) – nhập toạ độ hoặc đặt cạnh phòng đã có
//   OpeningDialog        cửa / lỗ mở (survey_openings)
//   WallDialog           tường phá dỡ / xây mới (survey_walls)
//   ItemDialog           hạng mục cải tạo nhập tay (survey_items)
//   PhotoDialog          tải ảnh hiện trạng (Storage + attachments + survey_photos)
//   GenerateItemsDialog  tự tạo hạng mục từ phòng, tường, cửa
import { useMemo, useState } from 'react'
import {
  createSurvey,
  createSurveyChild,
  createSurveyItems,
  updateSurvey,
  updateSurveyChild,
  uploadProjectFile,
} from '../../services/site'
import { toMessage } from '../../hooks/errors'
import { employeeLabel, projectLabel } from '../../utils/labels'
import { ANCHOR_SIDE, OPENING_ACTION, OPENING_KIND, SIDE, SURVEY_UNITS, WALL_KIND } from '../../utils/siteLabels'
import { anchoredPosition, edgeSegment, openingArea, roomAreas, roomEdge, roomHeight, round2, wallSegment } from '../../utils/surveyGeometry'
import { fmtMoney, fmtQty, normalize, num, todayISO } from '../../utils/format'
import { ErrorBanner, Field, Modal } from '../ui'

// ---------- Phần dùng chung ----------
function Footer({ formId, saving, onClose, label, savingLabel = 'Đang lưu...' }) {
  return (
    <>
      <button type="button" className="ui-btn ghost" onClick={onClose} disabled={saving}>
        Đóng
      </button>
      <button type="submit" form={formId} className="ui-btn primary" disabled={saving}>
        {saving ? savingLabel : label}
      </button>
    </>
  )
}

function FloorSelect({ count, value, onChange, disabled }) {
  return (
    <select className="ui-select" value={value} onChange={(e) => onChange(Number(e.target.value))} disabled={disabled}>
      {Array.from({ length: Math.max(num(count), 1) }, (_, i) => i + 1).map((n) => (
        <option key={n} value={n}>
          Tầng {n}
        </option>
      ))}
    </select>
  )
}

function Options({ map }) {
  return Object.entries(map).map(([v, l]) => (
    <option key={v} value={v}>
      {l}
    </option>
  ))
}

const roomLabel = (r) => `Tầng ${r.floor_no} · ${r.name}`
const toNum = (v) => (v === '' || v === null || v === undefined ? null : Number(v))
const str = (v) => (v === null || v === undefined ? '' : String(v))

// Lưu: gọi save(), lỗi thì hiện trong hộp thoại
function useSaver(onSaved) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  async function run(save) {
    setSaving(true)
    setError('')
    try {
      const result = await save()
      onSaved(result)
    } catch (err) {
      setError(toMessage(err))
      setSaving(false)
    }
  }
  return { saving, error, setError, run }
}

// ---------------------------------------------------------------------
// Đợt khảo sát
// ---------------------------------------------------------------------
export function SurveyDialog({ survey, project, employees, employeeById, myEmployeeId, onSaved, onClose }) {
  const isEdit = Boolean(survey)
  const [form, setForm] = useState({
    name: survey?.name || 'Khảo sát hiện trạng',
    date: survey?.survey_date || todayISO(),
    surveyorId: survey?.surveyor_employee_id || myEmployeeId || '',
    floors: survey ? String(survey.floor_count) : '1',
    note: survey?.note || '',
  })
  const { saving, error, setError, run } = useSaver(onSaved)
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))
  const surveyorOptions =
    form.surveyorId && !employees.some((e) => e.id === form.surveyorId) && employeeById.get(form.surveyorId)
      ? [...employees, employeeById.get(form.surveyorId)]
      : employees

  function submit(e) {
    e.preventDefault()
    const floors = Number(form.floors)
    if (form.name.trim().length < 2) return setError('Tên đợt khảo sát tối thiểu 2 ký tự.')
    if (!form.date) return setError('Vui lòng chọn ngày khảo sát.')
    if (!Number.isInteger(floors) || floors < 1 || floors > 100) return setError('Số tầng từ 1 đến 100.')
    const row = {
      name: form.name.trim(),
      survey_date: form.date,
      surveyor_employee_id: form.surveyorId || null,
      floor_count: floors,
      note: form.note.trim() || null,
    }
    run(() => (isEdit ? updateSurvey(survey.id, row) : createSurvey({ ...row, project_id: project.id })))
  }

  return (
    <Modal
      title={isEdit ? 'Sửa đợt khảo sát' : 'Thêm đợt khảo sát'}
      subtitle={projectLabel(project)}
      onClose={onClose}
      footer={<Footer formId="survey-form" saving={saving} onClose={onClose} label={isEdit ? 'Lưu thay đổi' : 'Thêm đợt khảo sát'} />}
    >
      <form id="survey-form" className="ui-form-grid" onSubmit={submit}>
        <Field label="Tên đợt khảo sát" required full>
          <input className="ui-input" value={form.name} maxLength={250} onChange={set('name')} autoFocus />
        </Field>
        <Field label="Ngày khảo sát" required>
          <input type="date" className="ui-input" value={form.date} onChange={set('date')} />
        </Field>
        <Field label="Số tầng khảo sát" required>
          <input type="number" className="ui-input" min="1" max="100" step="1" value={form.floors} onChange={set('floors')} />
        </Field>
        <Field label="Người khảo sát" full>
          <select className="ui-select" value={form.surveyorId} onChange={set('surveyorId')}>
            <option value="">— Không chọn —</option>
            {surveyorOptions.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {employeeLabel(emp)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Yêu cầu của khách / tình trạng chung" full>
          <textarea className="ui-input" rows={3} value={form.note} onChange={set('note')} />
        </Field>
        <div className="full">
          <ErrorBanner message={error} />
        </div>
      </form>
    </Modal>
  )
}

// ---------------------------------------------------------------------
// Phòng
// ---------------------------------------------------------------------
export function RoomDialog({ survey, room, rooms, floor, onSaved, onClose }) {
  const isEdit = Boolean(room)
  const [form, setForm] = useState({
    floor: room?.floor_no || floor || 1,
    name: room?.name || '',
    width: str(room?.width_m),
    depth: str(room?.depth_m),
    height: str(room?.height_m),
    mode: room ? (room.anchor_room_id ? 'anchor' : 'xy') : rooms.some((r) => r.floor_no === (floor || 1)) ? 'anchor' : 'xy',
    x: str(room?.pos_x ?? 0),
    y: str(room?.pos_y ?? 0),
    anchorId: room?.anchor_room_id || '',
    anchorSide: room?.anchor_side || 'right',
    shift: str(room?.anchor_shift_m ?? 0),
  })
  const { saving, error, setError, run } = useSaver(onSaved)
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))

  const anchors = rooms.filter((r) => r.floor_no === form.floor && r.id !== room?.id)
  const anchor = anchors.find((r) => r.id === form.anchorId)
  const pos =
    form.mode === 'anchor' && anchor
      ? anchoredPosition(anchor, form.anchorSide, form.shift, form.width, form.depth)
      : { x: num(form.x), y: num(form.y) }

  function submit(e) {
    e.preventDefault()
    if (!form.name.trim()) return setError('Vui lòng nhập tên phòng.')
    if (!(num(form.width) > 0) || !(num(form.depth) > 0)) return setError('Chiều rộng và chiều sâu phải lớn hơn 0.')
    if (form.height !== '' && !(num(form.height) > 0)) return setError('Chiều cao trần phải lớn hơn 0.')
    if (form.mode === 'anchor' && !anchor) return setError('Chọn phòng neo, hoặc chuyển sang nhập toạ độ.')
    const row = {
      floor_no: form.floor,
      name: form.name.trim(),
      width_m: num(form.width),
      depth_m: num(form.depth),
      height_m: toNum(form.height),
      pos_x: pos.x,
      pos_y: pos.y,
      anchor_room_id: form.mode === 'anchor' ? anchor.id : null,
      anchor_side: form.mode === 'anchor' ? form.anchorSide : null,
      anchor_shift_m: form.mode === 'anchor' ? num(form.shift) : null,
    }
    run(() =>
      isEdit ? updateSurveyChild('rooms', room.id, row) : createSurveyChild('rooms', { ...row, survey_id: survey.id, project_id: survey.project_id }),
    )
  }

  return (
    <Modal
      title={isEdit ? `Sửa phòng: ${room.name}` : 'Thêm phòng'}
      subtitle="Rộng theo mặt tiền, sâu đi vào trong. Toạ độ tính từ mép trái và mặt tiền (m)."
      onClose={onClose}
      wide
      footer={<Footer formId="room-form" saving={saving} onClose={onClose} label={isEdit ? 'Lưu thay đổi' : 'Thêm phòng'} />}
    >
      <form id="room-form" className="ui-form-grid" onSubmit={submit}>
        <Field label="Tầng" required>
          <FloorSelect count={survey.floor_count} value={form.floor} onChange={(v) => setForm((f) => ({ ...f, floor: v, anchorId: '' }))} />
        </Field>
        <Field label="Tên phòng" required>
          <input className="ui-input" value={form.name} maxLength={120} onChange={set('name')} autoFocus placeholder="VD: Phòng khách, WC1" />
        </Field>
        <Field label="Chiều rộng (m)" required>
          <input type="number" className="ui-input" min="0" step="0.01" value={form.width} onChange={set('width')} />
        </Field>
        <Field label="Chiều sâu (m)" required>
          <input type="number" className="ui-input" min="0" step="0.01" value={form.depth} onChange={set('depth')} />
        </Field>
        <Field label="Chiều cao trần (m)" hint="Để trống: tính khối lượng với 3 m.">
          <input type="number" className="ui-input" min="0" step="0.01" value={form.height} onChange={set('height')} />
        </Field>
        <Field label="Cách đặt phòng">
          <div className="ui-segment">
            <button type="button" className={form.mode === 'anchor' ? 'active' : ''} onClick={() => setForm((f) => ({ ...f, mode: 'anchor' }))} disabled={!anchors.length}>
              Cạnh phòng đã có
            </button>
            <button type="button" className={form.mode === 'xy' ? 'active' : ''} onClick={() => setForm((f) => ({ ...f, mode: 'xy' }))}>
              Nhập toạ độ
            </button>
          </div>
        </Field>

        {form.mode === 'anchor' ? (
          <>
            <Field label="Phòng neo" required>
              <select className="ui-select" value={form.anchorId} onChange={set('anchorId')}>
                <option value="">— Chọn phòng —</option>
                {anchors.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Nằm ở phía">
              <select className="ui-select" value={form.anchorSide} onChange={set('anchorSide')}>
                <Options map={ANCHOR_SIDE} />
              </select>
            </Field>
            <Field label="Lệch so với góc phòng neo (m)" hint="Trái / phải: lệch theo chiều sâu; trước / sau: lệch theo chiều rộng.">
              <input type="number" className="ui-input" step="0.01" value={form.shift} onChange={set('shift')} />
            </Field>
            <Field label="Toạ độ tính được">
              <input className="ui-input" readOnly value={`X = ${fmtQty(pos.x)} m · Y = ${fmtQty(pos.y)} m`} />
            </Field>
          </>
        ) : (
          <>
            <Field label="X – cách mép trái (m)">
              <input type="number" className="ui-input" step="0.01" value={form.x} onChange={set('x')} />
            </Field>
            <Field label="Y – cách mặt tiền (m)">
              <input type="number" className="ui-input" step="0.01" value={form.y} onChange={set('y')} />
            </Field>
          </>
        )}
        {isEdit && <div className="full ui-note">Đổi kích thước / vị trí phòng này không tự dời các phòng khác đang đặt cạnh nó.</div>}
        <div className="full">
          <ErrorBanner message={error} />
        </div>
      </form>
    </Modal>
  )
}

// ---------------------------------------------------------------------
// Cửa / lỗ mở
// ---------------------------------------------------------------------
export function OpeningDialog({ survey, opening, rooms, roomId, onSaved, onClose }) {
  const isEdit = Boolean(opening)
  const [form, setForm] = useState({
    roomId: opening?.room_id || roomId || rooms[0]?.id || '',
    side: opening?.side || 'front',
    kind: opening?.kind || 'door',
    offset: str(opening?.offset_m ?? 0),
    width: str(opening?.width_m),
    height: str(opening?.height_m),
    action: opening?.action || 'keep',
  })
  const { saving, error, setError, run } = useSaver(onSaved)
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))
  const room = rooms.find((r) => r.id === form.roomId)
  const edge = room ? roomEdge(room, form.side) : null

  function submit(e) {
    e.preventDefault()
    if (!room) return setError('Vui lòng chọn phòng.')
    if (num(form.offset) < 0) return setError('Khoảng cách từ góc không được âm.')
    if (!(num(form.width) > 0)) return setError('Chiều rộng cửa phải lớn hơn 0.')
    if (form.height !== '' && !(num(form.height) > 0)) return setError('Chiều cao cửa phải lớn hơn 0.')
    if (num(form.offset) + num(form.width) > edge.length + 0.001)
      return setError(`Cửa vượt quá cạnh tường (cạnh dài ${fmtQty(edge.length)} m).`)
    const row = {
      room_id: room.id,
      side: form.side,
      kind: form.kind,
      offset_m: num(form.offset),
      width_m: num(form.width),
      height_m: toNum(form.height),
      action: form.action,
    }
    run(() =>
      isEdit ? updateSurveyChild('openings', opening.id, row) : createSurveyChild('openings', { ...row, survey_id: survey.id, project_id: survey.project_id }),
    )
  }

  return (
    <Modal
      title={isEdit ? 'Sửa cửa / lỗ mở' : 'Thêm cửa / lỗ mở'}
      onClose={onClose}
      wide
      footer={<Footer formId="opening-form" saving={saving} onClose={onClose} label={isEdit ? 'Lưu thay đổi' : 'Thêm'} />}
    >
      <form id="opening-form" className="ui-form-grid" onSubmit={submit}>
        <Field label="Phòng" required>
          <select className="ui-select" value={form.roomId} onChange={set('roomId')} autoFocus>
            <option value="">— Chọn phòng —</option>
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {roomLabel(r)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Cạnh tường" required hint={edge ? `Cạnh dài ${fmtQty(edge.length)} m` : null}>
          <select className="ui-select" value={form.side} onChange={set('side')}>
            <Options map={SIDE} />
          </select>
        </Field>
        <Field label="Loại" required>
          <select className="ui-select" value={form.kind} onChange={set('kind')}>
            <Options map={OPENING_KIND} />
          </select>
        </Field>
        <Field label="Phương án xử lý" required>
          <select className="ui-select" value={form.action} onChange={set('action')}>
            <Options map={OPENING_ACTION} />
          </select>
        </Field>
        <Field label="Khoảng cách từ góc (m)" required hint="Cạnh trước / sau: tính từ góc trái; cạnh trái / phải: tính từ góc trước.">
          <input type="number" className="ui-input" min="0" step="0.01" value={form.offset} onChange={set('offset')} />
        </Field>
        <Field label="Chiều rộng (m)" required>
          <input type="number" className="ui-input" min="0" step="0.01" value={form.width} onChange={set('width')} />
        </Field>
        <Field label="Chiều cao (m)">
          <input type="number" className="ui-input" min="0" step="0.01" value={form.height} onChange={set('height')} />
        </Field>
        <div className="full">
          <ErrorBanner message={error} />
        </div>
      </form>
    </Modal>
  )
}

// ---------------------------------------------------------------------
// Tường phá dỡ / xây mới
// ---------------------------------------------------------------------
export function WallDialog({ survey, wall, rooms, floor, onSaved, onClose }) {
  const isEdit = Boolean(wall)
  const [form, setForm] = useState({
    floor: wall?.floor_no || floor || 1,
    kind: wall?.kind || 'demolish',
    mode: wall ? (wall.room_id ? 'room' : 'xy') : 'room',
    roomId: wall?.room_id || '',
    side: wall?.side || 'front',
    from: str(wall?.from_m ?? 0),
    to: str(wall?.to_m),
    x1: str(wall?.x1),
    y1: str(wall?.y1),
    x2: str(wall?.x2),
    y2: str(wall?.y2),
    thickness: str(wall?.thickness_m ?? 0.1),
    height: str(wall?.height_m),
    note: wall?.note || '',
  })
  const { saving, error, setError, run } = useSaver(onSaved)
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))
  const floorRooms = rooms.filter((r) => r.floor_no === form.floor)
  const room = floorRooms.find((r) => r.id === form.roomId)
  const edge = room ? roomEdge(room, form.side) : null
  const seg =
    form.mode === 'room'
      ? room
        ? edgeSegment(room, form.side, form.from, form.to === '' ? null : form.to)
        : null
      : wallSegment({ x1: toNum(form.x1), y1: toNum(form.y1), x2: toNum(form.x2), y2: toNum(form.y2) }, new Map())

  function submit(e) {
    e.preventDefault()
    const t = num(form.thickness)
    if (!(t > 0) || t > 2) return setError('Độ dày tường từ trên 0 đến 2 m.')
    if (form.height !== '' && !(num(form.height) > 0)) return setError('Chiều cao tường phải lớn hơn 0.')
    if (form.mode === 'room') {
      if (!room) return setError('Chọn phòng có cạnh tường cần phá / xây, hoặc chuyển sang nhập toạ độ.')
      if (num(form.from) < 0) return setError('Vị trí "từ" không được âm.')
      if (form.to !== '' && num(form.to) <= num(form.from)) return setError('Vị trí "đến" phải lớn hơn "từ".')
    } else if (!seg || !(seg.length > 0)) {
      return setError('Nhập đủ toạ độ hai đầu tường (hai điểm khác nhau).')
    }
    const row = {
      floor_no: form.floor,
      kind: form.kind,
      room_id: form.mode === 'room' ? room.id : null,
      side: form.mode === 'room' ? form.side : null,
      from_m: form.mode === 'room' ? num(form.from) : null,
      to_m: form.mode === 'room' ? toNum(form.to) : null,
      x1: form.mode === 'xy' ? num(form.x1) : null,
      y1: form.mode === 'xy' ? num(form.y1) : null,
      x2: form.mode === 'xy' ? num(form.x2) : null,
      y2: form.mode === 'xy' ? num(form.y2) : null,
      thickness_m: t,
      height_m: toNum(form.height),
      note: form.note.trim() || null,
    }
    run(() =>
      isEdit ? updateSurveyChild('walls', wall.id, row) : createSurveyChild('walls', { ...row, survey_id: survey.id, project_id: survey.project_id }),
    )
  }

  return (
    <Modal
      title={isEdit ? 'Sửa tường' : 'Thêm tường phá dỡ / xây mới'}
      onClose={onClose}
      wide
      footer={<Footer formId="wall-form" saving={saving} onClose={onClose} label={isEdit ? 'Lưu thay đổi' : 'Thêm'} />}
    >
      <form id="wall-form" className="ui-form-grid" onSubmit={submit}>
        <Field label="Tầng" required>
          <FloorSelect count={survey.floor_count} value={form.floor} onChange={(v) => setForm((f) => ({ ...f, floor: v, roomId: '' }))} />
        </Field>
        <Field label="Loại" required>
          <div className="ui-segment">
            {Object.entries(WALL_KIND).map(([v, l]) => (
              <button key={v} type="button" className={form.kind === v ? 'active' : ''} onClick={() => setForm((f) => ({ ...f, kind: v }))}>
                {l}
              </button>
            ))}
          </div>
        </Field>
        <Field label="Vị trí tường" full>
          <div className="ui-segment">
            <button type="button" className={form.mode === 'room' ? 'active' : ''} onClick={() => setForm((f) => ({ ...f, mode: 'room' }))}>
              Theo cạnh phòng
            </button>
            <button type="button" className={form.mode === 'xy' ? 'active' : ''} onClick={() => setForm((f) => ({ ...f, mode: 'xy' }))}>
              Nhập toạ độ hai đầu
            </button>
          </div>
        </Field>

        {form.mode === 'room' ? (
          <>
            <Field label="Phòng" required hint={floorRooms.length ? null : 'Tầng này chưa có phòng.'}>
              <select className="ui-select" value={form.roomId} onChange={set('roomId')}>
                <option value="">— Chọn phòng —</option>
                {floorRooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Cạnh phòng" required hint={edge ? `Cạnh dài ${fmtQty(edge.length)} m` : null}>
              <select className="ui-select" value={form.side} onChange={set('side')}>
                <Options map={SIDE} />
              </select>
            </Field>
            <Field label="Từ vị trí (m)">
              <input type="number" className="ui-input" min="0" step="0.01" value={form.from} onChange={set('from')} />
            </Field>
            <Field label="Đến vị trí (m)" hint="Để trống = hết cạnh.">
              <input type="number" className="ui-input" min="0" step="0.01" value={form.to} onChange={set('to')} />
            </Field>
          </>
        ) : (
          <>
            <Field label="Điểm đầu X / Y (m)">
              <div className="ui-input-group">
                <input type="number" className="ui-input" step="0.01" value={form.x1} onChange={set('x1')} placeholder="X1" />
                <input type="number" className="ui-input" step="0.01" value={form.y1} onChange={set('y1')} placeholder="Y1" />
              </div>
            </Field>
            <Field label="Điểm cuối X / Y (m)">
              <div className="ui-input-group">
                <input type="number" className="ui-input" step="0.01" value={form.x2} onChange={set('x2')} placeholder="X2" />
                <input type="number" className="ui-input" step="0.01" value={form.y2} onChange={set('y2')} placeholder="Y2" />
              </div>
            </Field>
          </>
        )}

        <Field label="Độ dày (m)" required hint="VD: 0,1 (tường 10), 0,2 (tường 20)">
          <input type="number" className="ui-input" min="0" max="2" step="0.005" value={form.thickness} onChange={set('thickness')} />
        </Field>
        <Field label="Chiều cao (m)" hint="Để trống = cao trần.">
          <input type="number" className="ui-input" min="0" step="0.01" value={form.height} onChange={set('height')} />
        </Field>
        <Field label="Ghi chú" full hint={seg ? `Chiều dài tường ≈ ${fmtQty(round2(seg.length))} m` : null}>
          <input className="ui-input" value={form.note} onChange={set('note')} />
        </Field>
        <div className="full">
          <ErrorBanner message={error} />
        </div>
      </form>
    </Modal>
  )
}

// ---------------------------------------------------------------------
// Hạng mục cải tạo (nhập tay)
// ---------------------------------------------------------------------
export function ItemDialog({ survey, item, rooms, categories, floor, onSaved, onClose }) {
  const isEdit = Boolean(item)
  const defaultCategory = categories.find((c) => c.code === 'other')?.code || categories[0]?.code || 'other'
  const [form, setForm] = useState({
    floor: item?.floor_no || floor || 1,
    roomId: item?.room_id || '',
    category: item?.category_code || defaultCategory,
    description: item?.description || '',
    quantity: str(item?.quantity),
    unit: item?.unit || 'm²',
    price: str(item?.unit_price ?? 0),
  })
  const { saving, error, setError, run } = useSaver(onSaved)
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))
  const floorRooms = rooms.filter((r) => r.floor_no === form.floor)
  // Nhóm đang dùng đã ngừng -> vẫn hiện để sửa
  const categoryOptions = categories.filter((c) => c.is_active || c.code === form.category)

  function submit(e) {
    e.preventDefault()
    if (form.description.trim().length < 2) return setError('Vui lòng mô tả hạng mục (tối thiểu 2 ký tự).')
    if (form.quantity === '' || num(form.quantity) < 0) return setError('Khối lượng phải ≥ 0.')
    if (num(form.price) < 0) return setError('Đơn giá không được âm.')
    const row = {
      floor_no: form.floor,
      room_id: form.roomId || null,
      category_code: form.category,
      description: form.description.trim(),
      quantity: num(form.quantity),
      unit: form.unit,
      unit_price: num(form.price),
    }
    run(() =>
      isEdit
        ? updateSurveyChild('items', item.id, row)
        : createSurveyChild('items', { ...row, source: 'manual', survey_id: survey.id, project_id: survey.project_id }),
    )
  }

  return (
    <Modal
      title={isEdit ? 'Sửa hạng mục' : 'Thêm hạng mục cải tạo'}
      onClose={onClose}
      wide
      footer={<Footer formId="item-form" saving={saving} onClose={onClose} label={isEdit ? 'Lưu thay đổi' : 'Thêm hạng mục'} />}
    >
      <form id="item-form" className="ui-form-grid" onSubmit={submit}>
        <Field label="Hạng mục cải tạo" required full>
          <input className="ui-input" value={form.description} onChange={set('description')} autoFocus placeholder="VD: Đục bỏ gạch ốp tường WC" />
        </Field>
        <Field label="Nhóm hạng mục" required>
          <select className="ui-select" value={form.category} onChange={set('category')}>
            {categoryOptions.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Tầng / phòng">
          <div className="ui-input-group">
            <FloorSelect count={survey.floor_count} value={form.floor} onChange={(v) => setForm((f) => ({ ...f, floor: v, roomId: '' }))} />
            <select className="ui-select" value={form.roomId} onChange={set('roomId')}>
              <option value="">— Cả tầng —</option>
              {floorRooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
        </Field>
        <Field label="Khối lượng" required>
          <input type="number" className="ui-input" min="0" step="0.001" value={form.quantity} onChange={set('quantity')} />
        </Field>
        <Field label="Đơn vị" required>
          <select className="ui-select" value={form.unit} onChange={set('unit')}>
            {SURVEY_UNITS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Đơn giá (đ)">
          <input type="number" className="ui-input" min="0" step="any" value={form.price} onChange={set('price')} />
        </Field>
        <Field label="Thành tiền">
          <input className="ui-input" readOnly value={`${fmtMoney(num(form.quantity) * num(form.price))} đ`} />
        </Field>
        <div className="full">
          <ErrorBanner message={error} />
        </div>
      </form>
    </Modal>
  )
}

// ---------------------------------------------------------------------
// Ảnh hiện trạng
// ---------------------------------------------------------------------
export function PhotoDialog({ survey, moduleCode, rooms, floor, onSaved, onClose }) {
  const [files, setFiles] = useState([])
  const [form, setForm] = useState({ floor: floor || 1, roomId: '', pinX: '', pinY: '', note: '' })
  const [progress, setProgress] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))
  const floorRooms = rooms.filter((r) => r.floor_no === form.floor)

  async function submit(e) {
    e.preventDefault()
    if (!moduleCode) return setError('Chưa xác định được mã module Khảo sát để lưu ảnh. Liên hệ quản trị viên.')
    if (!files.length) return setError('Chọn ít nhất một ảnh.')
    if ((form.pinX === '') !== (form.pinY === '')) return setError('Nhập đủ cả X và Y để ghim ảnh, hoặc để trống cả hai.')
    setSaving(true)
    setError('')
    let done = 0
    try {
      for (const file of files) {
        setProgress(`Đang tải ${done + 1}/${files.length}: ${file.name}`)
        const attachment = await uploadProjectFile({ projectId: survey.project_id, moduleCode, file, description: form.note.trim() || null })
        await createSurveyChild('photos', {
          survey_id: survey.id,
          project_id: survey.project_id,
          floor_no: form.floor,
          room_id: form.roomId || null,
          attachment_id: attachment.id,
          pin_x: toNum(form.pinX),
          pin_y: toNum(form.pinY),
          note: form.note.trim() || null,
        })
        done += 1
      }
      onSaved(done)
    } catch (err) {
      setError(`${done ? `Đã lưu ${done}/${files.length} ảnh. ` : ''}${toMessage(err)}`)
      setProgress('')
      setSaving(false)
      if (done) setFiles((list) => list.slice(done))
    }
  }

  return (
    <Modal
      title="Thêm ảnh hiện trạng"
      subtitle="Ảnh lưu trong kho file của công trình (tối đa 50 MB / ảnh)."
      onClose={onClose}
      wide
      footer={<Footer formId="photo-form" saving={saving} onClose={onClose} label={`Tải lên${files.length ? ` ${files.length} ảnh` : ''}`} savingLabel="Đang tải..." />}
    >
      <form id="photo-form" className="ui-form-grid" onSubmit={submit}>
        <Field label="Ảnh" required full hint={files.length ? files.map((f) => f.name).join(', ') : 'Chọn được nhiều ảnh một lần.'}>
          <input className="ui-input" type="file" accept="image/*" multiple onChange={(e) => setFiles([...e.target.files])} />
        </Field>
        <Field label="Tầng / phòng">
          <div className="ui-input-group">
            <FloorSelect count={survey.floor_count} value={form.floor} onChange={(v) => setForm((f) => ({ ...f, floor: v, roomId: '' }))} />
            <select className="ui-select" value={form.roomId} onChange={set('roomId')}>
              <option value="">— Không chọn phòng —</option>
              {floorRooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
        </Field>
        <Field label="Ghim trên mặt bằng X / Y (m)" hint="Tuỳ chọn: vị trí chụp trên mặt bằng.">
          <div className="ui-input-group">
            <input type="number" className="ui-input" step="0.01" value={form.pinX} onChange={set('pinX')} placeholder="X" />
            <input type="number" className="ui-input" step="0.01" value={form.pinY} onChange={set('pinY')} placeholder="Y" />
          </div>
        </Field>
        <Field label="Ghi chú ảnh" full>
          <input className="ui-input" value={form.note} onChange={set('note')} placeholder="Hiện trạng, hư hỏng, yêu cầu của khách..." />
        </Field>
        {progress && <div className="full ui-note">{progress}</div>}
        <div className="full">
          <ErrorBanner message={error} />
        </div>
      </form>
    </Modal>
  )
}

// ---------------------------------------------------------------------
// Tạo hạng mục tự động từ phòng / tường / cửa
// ---------------------------------------------------------------------
// Đoán nhóm hạng mục theo từ khoá trong tên nhóm (không dấu)
function guessCategory(categories, keywords) {
  const active = categories.filter((c) => c.is_active)
  for (const k of keywords) {
    const hit = active.find((c) => normalize(c.name).includes(k) || c.code.includes(k))
    if (hit) return hit.code
  }
  return active.find((c) => c.code === 'other')?.code || active[0]?.code || 'other'
}

function buildProposals({ rooms, openings, walls, categories, existing }) {
  const roomById = new Map(rooms.map((r) => [r.id, r]))
  const has = new Set(existing.map((i) => normalize(i.description)))
  const list = []
  const push = (p) => list.push({ ...p, key: `${p.source}-${list.length}`, exists: has.has(normalize(p.description)) })

  // Tường phá / xây: diện tích = dài × cao
  for (const w of walls) {
    const seg = wallSegment(w, roomById)
    if (!seg || !(seg.length > 0)) continue
    const room = roomById.get(w.room_id)
    const h = num(w.height_m) || roomHeight(room)
    const where = room ? `${room.name}, cạnh ${SIDE[w.side]?.toLowerCase()}` : `tầng ${w.floor_no}`
    const demolish = w.kind === 'demolish'
    push({
      source: 'auto_walls',
      floor_no: w.floor_no,
      room_id: w.room_id || null,
      category_code: guessCategory(categories, demolish ? ['pha', 'do'] : ['xay', 'tuong']),
      description: `${demolish ? 'Phá dỡ' : 'Xây mới'} tường dày ${fmtQty(w.thickness_m)} m (${where})`,
      quantity: round2(seg.length * h),
      unit: 'm²',
      checked: true,
    })
  }

  // Cửa cần xử lý
  for (const o of openings) {
    if (o.action === 'keep') continue
    const room = roomById.get(o.room_id)
    const size = num(o.height_m) > 0 ? `${fmtQty(o.width_m)}×${fmtQty(o.height_m)}` : fmtQty(o.width_m)
    const name = `${OPENING_KIND[o.kind].toLowerCase()} ${size} m`
    const where = room ? ` (${room.name}, cạnh ${SIDE[o.side]?.toLowerCase()})` : ''
    if (o.action === 'seal') {
      push({
        source: 'auto_walls',
        floor_no: room?.floor_no || 1,
        room_id: o.room_id,
        category_code: guessCategory(categories, ['xay', 'tuong']),
        description: `Bịt ${name}${where}`,
        quantity: round2(openingArea(o)),
        unit: 'm²',
        checked: true,
      })
    } else {
      push({
        source: 'auto_walls',
        floor_no: room?.floor_no || 1,
        room_id: o.room_id,
        category_code: guessCategory(categories, ['cua']),
        description: `${o.action === 'replace' ? 'Thay mới' : 'Làm mới'} ${name}${where}`,
        quantity: 1,
        unit: 'bộ',
        checked: true,
      })
    }
  }

  // Tính nhanh theo phòng: sàn, trần, tường
  for (const r of rooms) {
    const a = roomAreas(r, openings.filter((o) => o.room_id === r.id))
    const note = a.assumedHeight ? ', giả định cao 3 m' : ''
    push({ source: 'quick_room', floor_no: r.floor_no, room_id: r.id, category_code: guessCategory(categories, ['son', 'ba']), description: `Sơn bả tường ${r.name}${note}`, quantity: a.wall, unit: 'm²', checked: false })
    push({ source: 'quick_room', floor_no: r.floor_no, room_id: r.id, category_code: guessCategory(categories, ['tran']), description: `Hoàn thiện trần ${r.name}`, quantity: a.floor, unit: 'm²', checked: false })
    push({ source: 'quick_room', floor_no: r.floor_no, room_id: r.id, category_code: guessCategory(categories, ['san', 'lat', 'op']), description: `Hoàn thiện sàn ${r.name}`, quantity: a.floor, unit: 'm²', checked: false })
  }

  return list.map((p) => ({ ...p, checked: p.checked && !p.exists, unit_price: '' }))
}

export function GenerateItemsDialog({ survey, rooms, openings, walls, categories, existing, onSaved, onClose }) {
  const initial = useMemo(() => buildProposals({ rooms, openings, walls, categories, existing }), [rooms, openings, walls, categories, existing])
  const [lines, setLines] = useState(initial)
  const { saving, error, setError, run } = useSaver(onSaved)
  const activeCategories = categories.filter((c) => c.is_active)
  const update = (key, patch) => setLines((list) => list.map((l) => (l.key === key ? { ...l, ...patch } : l)))
  const chosen = lines.filter((l) => l.checked)

  function submit(e) {
    e.preventDefault()
    if (!chosen.length) return setError('Chọn ít nhất một hạng mục.')
    if (chosen.some((l) => l.description.trim().length < 2)) return setError('Mô tả hạng mục tối thiểu 2 ký tự.')
    if (chosen.some((l) => num(l.quantity) < 0 || num(l.unit_price) < 0)) return setError('Khối lượng và đơn giá không được âm.')
    run(() =>
      createSurveyItems(
        chosen.map((l) => ({
          survey_id: survey.id,
          project_id: survey.project_id,
          floor_no: l.floor_no,
          room_id: l.room_id,
          category_code: l.category_code,
          description: l.description.trim(),
          quantity: num(l.quantity),
          unit: l.unit,
          unit_price: num(l.unit_price),
          source: l.source,
        })),
      ),
    )
  }

  return (
    <Modal
      title="Tạo hạng mục tự động"
      subtitle="Từ tường phá / xây, cửa cần xử lý và kích thước phòng. Sửa lại mô tả, khối lượng, đơn giá trước khi thêm."
      onClose={onClose}
      wide
      footer={<Footer formId="gen-form" saving={saving} onClose={onClose} label={`Thêm ${chosen.length} hạng mục`} />}
    >
      <form id="gen-form" onSubmit={submit}>
        {lines.length === 0 ? (
          <div className="ui-empty">Chưa có phòng, tường hay cửa nào để tính khối lượng.</div>
        ) : (
          <div className="site-gen-list">
            <table className="ui-table">
              <thead>
                <tr>
                  <th aria-label="Chọn" />
                  <th>Hạng mục</th>
                  <th>Nhóm</th>
                  <th className="num">Khối lượng</th>
                  <th className="num">Đơn giá (đ)</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((l) => (
                  <tr key={l.key}>
                    <td>
                      <input type="checkbox" checked={l.checked} onChange={(e) => update(l.key, { checked: e.target.checked })} aria-label={l.description} />
                    </td>
                    <td>
                      <input className="ui-input" value={l.description} onChange={(e) => update(l.key, { description: e.target.value })} />
                      <span className="sub">
                        Tầng {l.floor_no}
                        {l.exists ? ' · đã có hạng mục cùng tên' : ''}
                      </span>
                    </td>
                    <td>
                      <select className="ui-select" value={l.category_code} onChange={(e) => update(l.key, { category_code: e.target.value })}>
                        {activeCategories.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="num nowrap">
                      <input
                        type="number"
                        className="ui-input"
                        style={{ width: 90 }}
                        min="0"
                        step="0.001"
                        value={l.quantity}
                        onChange={(e) => update(l.key, { quantity: e.target.value })}
                      />{' '}
                      {l.unit}
                    </td>
                    <td className="num">
                      <input
                        type="number"
                        className="ui-input"
                        style={{ width: 110 }}
                        min="0"
                        step="any"
                        value={l.unit_price}
                        placeholder="0"
                        onChange={(e) => update(l.key, { unit_price: e.target.value })}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <ErrorBanner message={error} />
      </form>
    </Modal>
  )
}
