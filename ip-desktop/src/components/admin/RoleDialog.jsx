// Hộp thoại thêm / sửa vai trò (RPC admin_upsert_role).
// Thêm mới có thể sao chép toàn bộ quyền của một vai trò có sẵn (admin_set_role_permission từng quyền).
import { useState } from 'react'
import { runSteps, setRolePermission, upsertRole } from '../../services/admin'
import { toMessage } from '../../hooks/errors'
import { normalize } from '../../utils/format'
import { ErrorBanner, Field, Modal } from '../ui'
import { StepList } from './AccountParts'

const CODE_RE = /^[a-z][a-z0-9_]{1,40}$/

// "Kỹ sư giám sát" -> "ky_su_giam_sat"
function toCode(name) {
  return normalize(name)
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/^[0-9_]+/, '')
    .slice(0, 41)
}

export default function RoleDialog({ role, roles, permissionsOf, onDone, onClose }) {
  const isEdit = Boolean(role)
  const [form, setForm] = useState({ code: role?.code || '', name: role?.name || '', description: role?.description || '', copyFrom: '' })
  const [codeTouched, setCodeTouched] = useState(isEdit)
  const [steps, setSteps] = useState([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function submit(e) {
    e.preventDefault()
    const name = form.name.trim()
    if (name.length < 2 || name.length > 120) return setError('Tên vai trò từ 2 đến 120 ký tự.')
    if (!CODE_RE.test(form.code)) return setError('Mã vai trò: chữ thường không dấu, số, dấu gạch dưới; bắt đầu bằng chữ (2–41 ký tự).')
    if (!isEdit && roles.some((r) => r.code === form.code)) return setError('Mã vai trò đã tồn tại.')

    const plan = [{ key: 'upsert', label: isEdit ? 'Lưu tên và mô tả' : 'Tạo vai trò', run: () => upsertRole(form.code, name, form.description) }]
    if (!isEdit && form.copyFrom) {
      for (const p of permissionsOf(form.copyFrom)) {
        plan.push({
          key: `${p.module_code}.${p.action}`,
          label: `Quyền ${p.module_code}.${p.action}`,
          run: () => setRolePermission(form.code, p.module_code, p.action, p.scope),
        })
      }
    }

    setSaving(true)
    setError('')
    try {
      await runSteps(plan, plan.length > 3 ? (list) => setSteps(summarize(list)) : setSteps)
      onDone(isEdit ? 'Đã lưu vai trò.' : `Đã tạo vai trò "${name}".`, form.code)
    } catch (err) {
      setError(`${err.stepLabel ? `Lỗi ở bước "${err.stepLabel}": ` : ''}${toMessage(err)}`)
      setSaving(false)
    }
  }

  return (
    <Modal
      title={isEdit ? 'Sửa vai trò' : 'Thêm vai trò'}
      subtitle={isEdit ? `${role.name} (${role.code})` : 'Sau khi tạo, chọn vai trò để đặt quyền trong ma trận.'}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="ui-btn ghost" onClick={onClose} disabled={saving}>
            Đóng
          </button>
          <button type="submit" form="role-form" className="ui-btn primary" disabled={saving}>
            {saving ? 'Đang lưu...' : 'Lưu'}
          </button>
        </>
      }
    >
      <form id="role-form" className="ui-form-grid" onSubmit={submit}>
        <Field label="Tên vai trò" required full>
          <input
            className="ui-input"
            value={form.name}
            maxLength={120}
            autoFocus
            onChange={(e) => {
              const name = e.target.value
              setForm((f) => ({ ...f, name, code: codeTouched ? f.code : toCode(name) }))
            }}
          />
        </Field>
        <Field label="Mã vai trò" required full hint={isEdit ? 'Mã không đổi được sau khi tạo.' : 'Dùng trong hệ thống; tự gợi ý từ tên.'}>
          <input
            className="ui-input mono"
            value={form.code}
            maxLength={41}
            disabled={isEdit}
            onChange={(e) => {
              setCodeTouched(true)
              setForm((f) => ({ ...f, code: e.target.value.toLowerCase() }))
            }}
          />
        </Field>
        <Field label="Mô tả" full>
          <textarea className="ui-input" rows={2} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
        </Field>
        {!isEdit && (
          <Field label="Sao chép quyền từ" full hint="Tuỳ chọn: bắt đầu từ bộ quyền của một vai trò có sẵn rồi chỉnh tiếp.">
            <select className="ui-select" value={form.copyFrom} onChange={(e) => setForm((f) => ({ ...f, copyFrom: e.target.value }))}>
              <option value="">— Không sao chép (vai trò trống) —</option>
              {roles
                .filter((r) => !r.is_privileged)
                .map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.name} ({permissionsOf(r.code).length} quyền)
                  </option>
                ))}
            </select>
          </Field>
        )}
        <div className="full">
          <StepList steps={steps} />
          <ErrorBanner message={error} />
        </div>
      </form>
    </Modal>
  )
}

// Gộp nhiều bước "Quyền ..." thành 1 dòng tiến trình cho gọn
function summarize(list) {
  const [first, ...rest] = list
  if (!rest.length) return list
  const done = rest.filter((s) => s.status === 'done').length
  const status = rest.some((s) => s.status === 'error') ? 'error' : done === rest.length ? 'done' : rest.some((s) => s.status !== 'pending') ? 'running' : 'pending'
  return [first, { key: 'copy', label: `Sao chép quyền (${done}/${rest.length})`, status }]
}
