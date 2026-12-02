// Hộp thoại thêm / sửa công trình (bảng projects).
// Khi thêm mới và có quyền sửa "Lợi nhuận": nhập luôn giá trị HĐ + dự toán (bảng project_financials,
// dòng này do trigger tự tạo khi thêm công trình).
import { useEffect, useState } from 'react'
import { Wand2 } from 'lucide-react'
import { createProject, suggestProjectCode, updateFinancials, updateProject } from '../../services/projects'
import { toMessage } from '../../hooks/errors'
import { CONTRACT_STATUS, PROJECT_CODE_PREFIX, PROJECT_STATUS, PROJECT_TYPE } from '../../utils/labels'
import { fmtMoney, num } from '../../utils/format'
import { ErrorBanner, Field, Modal } from '../ui'

const CODE_PATTERN = /^[A-Z0-9][A-Z0-9._-]{1,30}$/

export default function ProjectDialog({ project, lookups, canChangeDepartment, canEditMoney, onSaved, onClose }) {
  const isEdit = Boolean(project)
  const [form, setForm] = useState(() => ({
    code: project?.code || '',
    name: project?.name || '',
    projectType: project?.project_type || 'construction',
    clientId: project?.client_id || '',
    address: project?.address || '',
    departmentId: project?.department_id || lookups.myDepartmentId || '',
    status: project?.status || 'in_progress',
    contractStatus: project?.contract_status || 'signed',
    signedOn: project?.signed_on || '',
    signDueOn: project?.sign_due_on || '',
    workBasis: project?.work_basis || '',
    startDate: project?.start_date || '',
    endDate: project?.end_date || '',
    note: project?.note || '',
    contractValue: '',
    budgetCost: '',
  }))
  const [codeTouched, setCodeTouched] = useState(isEdit)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))

  // Gợi ý mã theo mảng (CT- / TK- / GS-năm-số) khi thêm mới, nếu người dùng chưa tự gõ mã
  useEffect(() => {
    if (codeTouched) return
    let active = true
    suggestProjectCode(PROJECT_CODE_PREFIX[form.projectType])
      .then((code) => active && setForm((f) => ({ ...f, code })))
      .catch(() => {})
    return () => {
      active = false
    }
  }, [form.projectType, codeTouched])

  // Phòng ban hiện tại đã ngừng dùng thì vẫn giữ trong danh sách chọn
  const departments = lookups.departments.some((d) => d.id === form.departmentId) || !form.departmentId
    ? lookups.departments
    : [...lookups.departments, lookups.departmentById.get(form.departmentId)].filter(Boolean)
  const clients = lookups.clients.some((c) => c.id === form.clientId) || !form.clientId
    ? lookups.clients
    : [...lookups.clients, lookups.partnerById.get(form.clientId)].filter(Boolean)

  function validate() {
    const name = form.name.trim()
    if (name.length < 3 || name.length > 250) return 'Tên công trình từ 3 đến 250 ký tự.'
    if (form.code && !CODE_PATTERN.test(form.code)) return 'Mã công trình chỉ gồm chữ in hoa, số và . _ - (2–31 ký tự).'
    if (form.startDate && form.endDate && form.endDate < form.startDate) return 'Ngày hoàn thành dự kiến phải sau ngày khởi công.'
    if (num(form.contractValue) < 0 || num(form.budgetCost) < 0) return 'Giá trị không được âm.'
    return null
  }

  async function submit(e) {
    e.preventDefault()
    const invalid = validate()
    if (invalid) return setError(invalid)

    const signed = form.contractStatus === 'signed'
    const row = {
      code: form.code.trim() || null,
      name: form.name.trim(),
      project_type: form.projectType,
      client_id: form.clientId || null,
      address: form.address.trim() || null,
      department_id: form.departmentId || null,
      status: form.status,
      contract_status: form.contractStatus,
      signed_on: signed ? form.signedOn || null : null,
      sign_due_on: signed ? null : form.signDueOn || null,
      work_basis: signed ? null : form.workBasis.trim() || null,
      start_date: form.startDate || null,
      end_date: form.endDate || null,
      note: form.note.trim() || null,
    }

    setSaving(true)
    setError('')
    try {
      const saved = isEdit ? await updateProject(project.id, row) : await createProject(row)
      let warning = null
      if (!isEdit && canEditMoney && (form.contractValue !== '' || form.budgetCost !== '')) {
        try {
          await updateFinancials(saved.id, { contractValue: num(form.contractValue), budgetCost: num(form.budgetCost) })
        } catch (err) {
          warning = `Đã tạo công trình nhưng chưa lưu được giá trị HĐ: ${toMessage(err)}`
        }
      }
      onSaved(saved, warning)
    } catch (err) {
      setError(toMessage(err))
      setSaving(false)
    }
  }

  return (
    <Modal
      title={isEdit ? `Sửa công trình` : 'Thêm công trình'}
      subtitle={isEdit ? project.name : 'Lịch sử trạng thái và dòng tài chính được tạo tự động.'}
      onClose={onClose}
      wide
      footer={
        <>
          <button type="button" className="ui-btn ghost" onClick={onClose} disabled={saving}>
            Đóng
          </button>
          <button type="submit" form="project-form" className="ui-btn primary" disabled={saving}>
            {saving ? 'Đang lưu...' : isEdit ? 'Lưu thay đổi' : 'Thêm công trình'}
          </button>
        </>
      }
    >
      <form id="project-form" className="ui-form-grid" onSubmit={submit}>
        <Field label="Tên công trình / dự án" required full>
          <input className="ui-input" value={form.name} maxLength={250} onChange={set('name')} autoFocus />
        </Field>

        <Field label="Mảng" required>
          <select className="ui-select" value={form.projectType} onChange={set('projectType')}>
            {Object.entries(PROJECT_TYPE).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Mã công trình" hint="Chữ in hoa, số, dấu . _ -. Để trống nếu chưa có mã.">
          <div className="ui-input-group">
            <input
              className="ui-input"
              value={form.code}
              maxLength={31}
              onChange={(e) => {
                setCodeTouched(true)
                setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))
              }}
            />
            <button
              type="button"
              className="ui-icon-btn"
              title="Gợi ý mã kế tiếp"
              onClick={() => suggestProjectCode(PROJECT_CODE_PREFIX[form.projectType]).then((code) => setForm((f) => ({ ...f, code }))).catch(() => {})}
            >
              <Wand2 size={15} />
            </button>
          </div>
        </Field>

        <Field label="Chủ đầu tư">
          <select className="ui-select" value={form.clientId} onChange={set('clientId')}>
            <option value="">— Chưa chọn —</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>

        <Field
          label="Phòng phụ trách"
          hint={isEdit && !canChangeDepartment ? 'Cần quyền sửa công trình toàn công ty để đổi phòng.' : null}
        >
          <select className="ui-select" value={form.departmentId} onChange={set('departmentId')} disabled={isEdit && !canChangeDepartment}>
            <option value="">— Chưa phân phòng —</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Địa điểm" full>
          <input className="ui-input" value={form.address} maxLength={500} onChange={set('address')} />
        </Field>

        <Field label="Trạng thái" required>
          <select className="ui-select" value={form.status} onChange={set('status')}>
            {Object.entries(PROJECT_STATUS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Hợp đồng" required>
          <div className="ui-segment">
            {Object.entries(CONTRACT_STATUS).map(([value, label]) => (
              <button
                key={value}
                type="button"
                className={form.contractStatus === value ? 'active' : ''}
                onClick={() => setForm((f) => ({ ...f, contractStatus: value }))}
              >
                {label}
              </button>
            ))}
          </div>
        </Field>

        {form.contractStatus === 'signed' ? (
          <Field label="Ngày ký hợp đồng">
            <input type="date" className="ui-input" value={form.signedOn} onChange={set('signedOn')} />
          </Field>
        ) : (
          <Field label="Hạn ký hợp đồng dự kiến" hint="Quá hạn hoặc sắp đến hạn sẽ có cảnh báo trên Tổng quan.">
            <input type="date" className="ui-input" value={form.signDueOn} onChange={set('signDueOn')} />
          </Field>
        )}
        <div className="ui-field-spacer" />

        {form.contractStatus === 'unsigned_working' && (
          <Field label="Căn cứ làm trước" full hint="Báo giá, thư giao việc, email xác nhận của chủ đầu tư...">
            <textarea className="ui-input" rows={2} value={form.workBasis} maxLength={2000} onChange={set('workBasis')} />
          </Field>
        )}

        <Field label="Ngày khởi công">
          <input type="date" className="ui-input" value={form.startDate} onChange={set('startDate')} />
        </Field>
        <Field label="Hoàn thành dự kiến">
          <input type="date" className="ui-input" value={form.endDate} min={form.startDate || undefined} onChange={set('endDate')} />
        </Field>

        {!isEdit && canEditMoney && (
          <>
            <Field
              label={form.contractStatus === 'signed' ? 'Giá trị hợp đồng (đ)' : 'Giá trị tạm tính theo báo giá (đ)'}
              hint={form.contractValue !== '' ? `${fmtMoney(form.contractValue)} đ` : null}
            >
              <input type="number" className="ui-input" min="0" step="any" value={form.contractValue} onChange={set('contractValue')} />
            </Field>
            <Field label="Dự toán chi phí (đ)" hint={form.budgetCost !== '' ? `${fmtMoney(form.budgetCost)} đ` : null}>
              <input type="number" className="ui-input" min="0" step="any" value={form.budgetCost} onChange={set('budgetCost')} />
            </Field>
          </>
        )}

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
