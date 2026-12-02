// Hộp thoại phân công / sửa phân công nhân sự vào công trình (bảng project_members).
// Lưu ý: phân công quyết định ai được xem công trình (phạm vi quyền "assigned").
import { useState } from 'react'
import { addMember, updateMember } from '../../services/projects'
import { toMessage } from '../../hooks/errors'
import { MEMBER_ROLE, employeeLabel } from '../../utils/labels'
import { todayISO } from '../../utils/format'
import { ErrorBanner, Field, Modal } from '../ui'

export default function MemberDialog({ projectId, member, employees, employeeById, onSaved, onClose }) {
  const isEdit = Boolean(member)
  const [form, setForm] = useState({
    employeeId: member?.employee_id || '',
    role: member?.member_role || 'site_engineer',
    isPrimary: member?.is_primary || false,
    from: member?.assigned_from || todayISO(),
    to: member?.assigned_to || '',
    note: member?.note || '',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))

  // Người đã nghỉ việc vẫn hiện khi sửa phân công cũ của họ
  const options = isEdit && !employees.some((e) => e.id === form.employeeId)
    ? [...employees, employeeById.get(form.employeeId)].filter(Boolean)
    : employees

  async function submit(e) {
    e.preventDefault()
    if (!form.employeeId) return setError('Vui lòng chọn nhân sự.')
    if (!form.from) return setError('Vui lòng chọn ngày bắt đầu.')
    if (form.to && form.to < form.from) return setError('Ngày kết thúc phải sau ngày bắt đầu.')
    setSaving(true)
    setError('')
    const row = {
      employee_id: form.employeeId,
      member_role: form.role,
      is_primary: form.isPrimary,
      assigned_from: form.from,
      assigned_to: form.to || null,
      note: form.note.trim() || null,
    }
    try {
      if (isEdit) await updateMember(member.id, row)
      else await addMember({ ...row, project_id: projectId })
      onSaved()
    } catch (err) {
      setError(toMessage(err))
      setSaving(false)
    }
  }

  return (
    <Modal
      title={isEdit ? 'Sửa phân công' : 'Phân công nhân sự'}
      subtitle="Nhân sự được phân công sẽ thấy công trình này theo quyền của vai trò."
      onClose={onClose}
      footer={
        <>
          <button type="button" className="ui-btn ghost" onClick={onClose} disabled={saving}>
            Đóng
          </button>
          <button type="submit" form="member-form" className="ui-btn primary" disabled={saving}>
            {saving ? 'Đang lưu...' : 'Lưu'}
          </button>
        </>
      }
    >
      <form id="member-form" className="ui-form-grid" onSubmit={submit}>
        <Field label="Nhân sự" required full>
          <select className="ui-select" value={form.employeeId} onChange={set('employeeId')} autoFocus>
            <option value="">— Chọn nhân sự —</option>
            {options.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {employeeLabel(emp)}
                {emp.position ? ` · ${emp.position}` : ''}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Vai trò" required>
          <select className="ui-select" value={form.role} onChange={set('role')}>
            {Object.entries(MEMBER_ROLE).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Phụ trách chính">
          <label className="ui-check ui-check-box">
            <input type="checkbox" checked={form.isPrimary} onChange={(e) => setForm((f) => ({ ...f, isPrimary: e.target.checked }))} />
            Người phụ trách chính của vai trò
          </label>
        </Field>
        <Field label="Từ ngày" required>
          <input type="date" className="ui-input" value={form.from} onChange={set('from')} />
        </Field>
        <Field label="Đến ngày" hint="Để trống = đang phân công.">
          <input type="date" className="ui-input" value={form.to} min={form.from || undefined} onChange={set('to')} />
        </Field>
        <Field label="Ghi chú" full>
          <input className="ui-input" value={form.note} onChange={set('note')} />
        </Field>
        <div className="full">
          <ErrorBanner message={error} />
        </div>
      </form>
    </Modal>
  )
}
