// Hộp thoại module CCDC & máy:
//   ToolDialog      thêm / sửa CCDC trong danh mục (tools)
//   HandoverDialog  giao CCDC cho cán bộ tại công trình (tool_handovers)
//   ReturnDialog    nhận lại CCDC đã giao
import { useState } from 'react'
import { createHandover, createTool, updateHandover, updateTool } from '../../services/site'
import { toMessage } from '../../hooks/errors'
import { employeeLabel, projectLabel } from '../../utils/labels'
import { RETURN_CONDITION, TOOL_CONDITION, TOOL_KIND } from '../../utils/siteLabels'
import { fmtDate, fmtMoney, num, todayISO } from '../../utils/format'
import { ErrorBanner, Field, Modal } from '../ui'

const ASSET_CODE = /^[A-Za-z0-9._-]{2,30}$/

// Hàng nút cuối hộp thoại
function Footer({ formId, saving, onClose, label }) {
  return (
    <>
      <button type="button" className="ui-btn ghost" onClick={onClose} disabled={saving}>
        Đóng
      </button>
      <button type="submit" form={formId} className="ui-btn primary" disabled={saving}>
        {saving ? 'Đang lưu...' : label}
      </button>
    </>
  )
}

function EmployeeOptions({ employees }) {
  return employees.map((emp) => (
    <option key={emp.id} value={emp.id}>
      {employeeLabel(emp)}
      {emp.position ? ` · ${emp.position}` : ''}
    </option>
  ))
}

// ---------------------------------------------------------------------
// Danh mục CCDC
// ---------------------------------------------------------------------
export function ToolDialog({ tool, outQty = 0, onSaved, onClose }) {
  const isEdit = Boolean(tool)
  const [form, setForm] = useState({
    assetCode: tool?.asset_code || '',
    kind: tool?.kind || 'hand_tool',
    name: tool?.name || '',
    spec: tool?.spec || '',
    unit: tool?.unit || 'cái',
    totalQty: tool ? String(tool.total_qty) : '1',
    unitCost: tool?.unit_cost ?? '',
    condition: tool?.condition || 'good',
    inspectionDueOn: tool?.inspection_due_on || '',
    note: tool?.note || '',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))

  function validate() {
    if (!ASSET_CODE.test(form.assetCode.trim())) return 'Mã tài sản 2–30 ký tự, chỉ gồm chữ, số và . _ -'
    if (form.name.trim().length < 2) return 'Tên công cụ / máy tối thiểu 2 ký tự.'
    if (!form.unit.trim()) return 'Vui lòng nhập đơn vị tính.'
    const total = Number(form.totalQty)
    if (!Number.isInteger(total) || total < 0) return 'Tổng số lượng phải là số nguyên ≥ 0.'
    if (total < outQty) return `Đang giao ${outQty} tại công trình: tổng số lượng không được nhỏ hơn.`
    if (form.unitCost !== '' && num(form.unitCost) < 0) return 'Nguyên giá không được âm.'
    return null
  }

  async function submit(e) {
    e.preventDefault()
    const invalid = validate()
    if (invalid) return setError(invalid)
    setSaving(true)
    setError('')
    const row = {
      asset_code: form.assetCode.trim(),
      kind: form.kind,
      name: form.name.trim(),
      spec: form.spec.trim() || null,
      unit: form.unit.trim(),
      total_qty: Number(form.totalQty),
      unit_cost: form.unitCost === '' ? null : num(form.unitCost),
      condition: form.condition,
      inspection_due_on: form.inspectionDueOn || null,
      note: form.note.trim() || null,
    }
    try {
      if (isEdit) await updateTool(tool.id, row)
      else await createTool(row)
      onSaved()
    } catch (err) {
      setError(toMessage(err))
      setSaving(false)
    }
  }

  return (
    <Modal
      title={isEdit ? 'Sửa CCDC / máy' : 'Thêm CCDC / máy'}
      subtitle="Danh mục tài sản dùng chung toàn công ty."
      onClose={onClose}
      wide
      footer={<Footer formId="tool-form" saving={saving} onClose={onClose} label={isEdit ? 'Lưu thay đổi' : 'Thêm'} />}
    >
      <form id="tool-form" className="ui-form-grid" onSubmit={submit}>
        <Field label="Tên công cụ / máy" required full>
          <input className="ui-input" value={form.name} maxLength={250} onChange={set('name')} autoFocus />
        </Field>
        <Field label="Mã tài sản" required hint="VD: MK-001, MAY-TRON-02">
          <input className="ui-input" value={form.assetCode} maxLength={30} onChange={set('assetCode')} />
        </Field>
        <Field label="Loại" required>
          <select className="ui-select" value={form.kind} onChange={set('kind')}>
            {Object.entries(TOOL_KIND).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Quy cách / số serial" full>
          <input className="ui-input" value={form.spec} onChange={set('spec')} />
        </Field>
        <Field label="Tổng số lượng" required hint={outQty ? `Đang giao tại công trình: ${outQty}` : null}>
          <input type="number" className="ui-input" min="0" step="1" value={form.totalQty} onChange={set('totalQty')} />
        </Field>
        <Field label="Đơn vị tính" required>
          <input className="ui-input" value={form.unit} maxLength={20} onChange={set('unit')} />
        </Field>
        <Field label="Nguyên giá / đơn vị (đ)" hint={form.unitCost !== '' ? `${fmtMoney(form.unitCost)} đ` : null}>
          <input type="number" className="ui-input" min="0" step="any" value={form.unitCost} onChange={set('unitCost')} />
        </Field>
        <Field label="Tình trạng" required>
          <select className="ui-select" value={form.condition} onChange={set('condition')}>
            {Object.entries(TOOL_CONDITION).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Hạn kiểm định / hiệu chuẩn" hint="Máy, thiết bị đo hết hạn kiểm định sẽ không giao được.">
          <input type="date" className="ui-input" value={form.inspectionDueOn} onChange={set('inspectionDueOn')} />
        </Field>
        <Field label="Ghi chú" full>
          <textarea className="ui-input" rows={2} value={form.note} onChange={set('note')} />
        </Field>
        <div className="full">
          <ErrorBanner message={error} />
        </div>
      </form>
    </Modal>
  )
}

// ---------------------------------------------------------------------
// Giao CCDC tại công trình
// ---------------------------------------------------------------------
// tools: CCDC đang sở hữu kèm availableQty (tổng − đang giao)
export function HandoverDialog({ handover, project, tools, employees, employeeById, myEmployeeId, onSaved, onClose }) {
  const isEdit = Boolean(handover)
  const [form, setForm] = useState({
    toolId: handover?.tool_id || '',
    quantity: handover ? String(handover.quantity) : '1',
    receiverId: handover?.receiver_employee_id || '',
    giverId: handover?.giver_employee_id || myEmployeeId || '',
    handedOn: handover?.handed_on || todayISO(),
    returnDueOn: handover?.return_due_on || '',
    note: handover?.note || '',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))

  const tool = tools.find((t) => t.id === form.toolId)
  // Khi sửa: số đang giao của chính phiếu này được cộng lại vào số sẵn có
  const available = tool ? tool.availableQty + (isEdit && handover.tool_id === tool.id ? handover.quantity : 0) : 0
  const qty = Number(form.quantity)

  // Người nhận / giao đã nghỉ việc vẫn hiện khi sửa phiếu cũ
  const withCurrent = (id) =>
    id && !employees.some((e) => e.id === id) && employeeById.get(id) ? [...employees, employeeById.get(id)] : employees

  function validate() {
    if (!form.toolId) return 'Vui lòng chọn CCDC / máy.'
    if (!Number.isInteger(qty) || qty <= 0) return 'Số lượng giao phải là số nguyên > 0.'
    if (qty > available) return `Chỉ còn ${available} ${tool.unit} sẵn có để giao.`
    if (['broken', 'lost'].includes(tool.condition)) return `CCDC đang ở tình trạng "${TOOL_CONDITION[tool.condition]}", không giao được.`
    if (tool.inspection_due_on && tool.inspection_due_on < form.handedOn) return `CCDC đã hết hạn kiểm định (${fmtDate(tool.inspection_due_on)}).`
    if (!form.receiverId) return 'Vui lòng chọn người nhận.'
    if (!form.handedOn) return 'Vui lòng chọn ngày giao.'
    if (form.returnDueOn && form.returnDueOn < form.handedOn) return 'Hạn trả phải sau ngày giao.'
    return null
  }

  async function submit(e) {
    e.preventDefault()
    const invalid = validate()
    if (invalid) return setError(invalid)
    setSaving(true)
    setError('')
    const row = {
      tool_id: form.toolId,
      quantity: qty,
      receiver_employee_id: form.receiverId,
      giver_employee_id: form.giverId || null,
      handed_on: form.handedOn,
      return_due_on: form.returnDueOn || null,
      note: form.note.trim() || null,
    }
    try {
      if (isEdit) await updateHandover(handover.id, row)
      else await createHandover({ ...row, project_id: project.id })
      onSaved()
    } catch (err) {
      setError(toMessage(err))
      setSaving(false)
    }
  }

  return (
    <Modal
      title={isEdit ? 'Sửa phiếu giao CCDC' : 'Giao CCDC / máy'}
      subtitle={projectLabel(project)}
      onClose={onClose}
      wide
      footer={<Footer formId="handover-form" saving={saving} onClose={onClose} label={isEdit ? 'Lưu thay đổi' : 'Ghi phiếu giao'} />}
    >
      <form id="handover-form" className="ui-form-grid" onSubmit={submit}>
        <Field
          label="CCDC / máy"
          required
          full
          hint={
            tool
              ? `Sẵn có ${available}/${tool.total_qty} ${tool.unit} · ${TOOL_CONDITION[tool.condition]}` +
                (tool.inspection_due_on ? ` · hạn kiểm định ${fmtDate(tool.inspection_due_on)}` : '')
              : null
          }
        >
          <select className="ui-select" value={form.toolId} onChange={set('toolId')} disabled={isEdit} autoFocus>
            <option value="">— Chọn CCDC / máy —</option>
            {tools.map((t) => (
              <option key={t.id} value={t.id} disabled={!isEdit && t.availableQty <= 0}>
                {t.asset_code} · {t.name} — sẵn có {t.availableQty} {t.unit}
                {t.condition !== 'good' ? ` (${TOOL_CONDITION[t.condition]})` : ''}
              </option>
            ))}
          </select>
        </Field>
        <Field label={`Số lượng${tool ? ` (${tool.unit})` : ''}`} required>
          <input type="number" className="ui-input" min="1" step="1" value={form.quantity} onChange={set('quantity')} />
        </Field>
        <Field label="Người nhận (cán bộ)" required>
          <select className="ui-select" value={form.receiverId} onChange={set('receiverId')}>
            <option value="">— Chọn người nhận —</option>
            <EmployeeOptions employees={withCurrent(form.receiverId)} />
          </select>
        </Field>
        <Field label="Ngày giao" required>
          <input type="date" className="ui-input" value={form.handedOn} onChange={set('handedOn')} />
        </Field>
        <Field label="Hạn trả" hint="Để trống nếu dùng đến hết công trình.">
          <input type="date" className="ui-input" value={form.returnDueOn} min={form.handedOn || undefined} onChange={set('returnDueOn')} />
        </Field>
        <Field label="Người giao (thủ kho)">
          <select className="ui-select" value={form.giverId} onChange={set('giverId')}>
            <option value="">— Không chọn —</option>
            <EmployeeOptions employees={withCurrent(form.giverId)} />
          </select>
        </Field>
        <Field label="Mục đích sử dụng / ghi chú" full>
          <textarea className="ui-input" rows={2} value={form.note} onChange={set('note')} />
        </Field>
        <div className="full">
          <ErrorBanner message={error} />
        </div>
      </form>
    </Modal>
  )
}

// ---------------------------------------------------------------------
// Nhận lại CCDC
// ---------------------------------------------------------------------
export function ReturnDialog({ handover, tool, receiverName, onSaved, onClose }) {
  const [returnedOn, setReturnedOn] = useState(todayISO())
  const [condition, setCondition] = useState('good')
  const [settled, setSettled] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function submit(e) {
    e.preventDefault()
    if (!returnedOn) return setError('Vui lòng chọn ngày trả.')
    if (returnedOn < handover.handed_on) return setError('Ngày trả phải sau ngày giao.')
    setSaving(true)
    setError('')
    try {
      await updateHandover(handover.id, {
        returned_on: returnedOn,
        return_condition: condition,
        loss_settled: condition === 'good' ? false : settled,
      })
      onSaved()
    } catch (err) {
      setError(toMessage(err))
      setSaving(false)
    }
  }

  return (
    <Modal
      title="Nhận lại CCDC / máy"
      subtitle={`${tool?.name || ''} · ${handover.quantity} ${tool?.unit || ''} · ${receiverName}`}
      onClose={onClose}
      footer={<Footer formId="return-form" saving={saving} onClose={onClose} label="Xác nhận nhận lại" />}
    >
      <form id="return-form" className="ui-form-grid" onSubmit={submit}>
        <Field label="Ngày trả" required>
          <input type="date" className="ui-input" value={returnedOn} min={handover.handed_on} max={todayISO()} onChange={(e) => setReturnedOn(e.target.value)} />
        </Field>
        <Field label="Tình trạng khi trả" required>
          <select className="ui-select" value={condition} onChange={(e) => setCondition(e.target.value)}>
            {Object.entries(RETURN_CONDITION).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </Field>
        {condition !== 'good' && (
          <>
            <div className="full ui-note">
              CCDC {condition === 'lost' ? 'bị mất' : 'bị hư hỏng'}: cần xử lý (giảm tổng số lượng / cập nhật tình trạng trong danh mục, hoặc yêu cầu
              bồi thường). Tích "Đã xử lý" khi xong để hết cảnh báo.
            </div>
            <Field label="Xử lý mất / hỏng" full>
              <label className="ui-check ui-check-box">
                <input type="checkbox" checked={settled} onChange={(e) => setSettled(e.target.checked)} />
                Đã xử lý (giảm số lượng hoặc đã bồi thường)
              </label>
            </Field>
          </>
        )}
        <div className="full">
          <ErrorBanner message={error} />
        </div>
      </form>
    </Modal>
  )
}
