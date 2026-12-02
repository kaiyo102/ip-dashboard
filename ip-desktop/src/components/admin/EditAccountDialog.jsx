// Hộp thoại sửa tài khoản / duyệt tài khoản chờ duyệt (approve = true).
// Chỉ chạy các bước có thay đổi: tên & SĐT -> email / mật khẩu -> hồ sơ nhân sự
// -> thu hồi vai trò -> gán vai trò -> trạng thái.
import { useMemo, useRef, useState } from 'react'
import {
  createEmployee,
  grantRole,
  linkEmployee,
  revokeRole,
  runSteps,
  setAccountStatus,
  updateLogin,
  updateProfile,
} from '../../services/admin'
import { toMessage } from '../../hooks/errors'
import { accountName } from '../../hooks/admin'
import { ACCOUNT_STATUS, employeeLabel } from '../../utils/labels'
import { Badge, ErrorBanner, Field, Modal } from '../ui'
import { CredentialBox, EmployeeSection, PasswordField, RoleChecklist, StepList, employeeProblem, passwordProblem } from './AccountParts'

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
const PHONE_RE = /^[0-9+ .()-]{8,20}$/

export default function EditAccountDialog({ account, admin, canCreateEmployee, approve = false, onDone, onClose }) {
  const currentRoles = useMemo(() => new Set(admin.rolesOf(account).map((r) => r.code)), [account, admin])
  const [form, setForm] = useState({
    displayName: account.display_name || '',
    phone: account.phone || '',
    email: account.email || '',
    password: '',
    status: approve ? 'active' : account.account_status,
    reason: '',
  })
  const [employee, setEmployee] = useState({
    mode: account.employee_id ? 'existing' : approve ? 'existing' : 'none',
    employeeId: account.employee_id || '',
    fullName: account.display_name || '',
    position: '',
    departmentId: '',
  })
  const [roles, setRoles] = useState(() => new Set(currentRoles))
  const [steps, setSteps] = useState([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null) // { passwordChanged }
  const createdEmployeeId = useRef(null)

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))
  const toggleRole = (code) =>
    setRoles((prev) => {
      const next = new Set(prev)
      if (next.has(code)) next.delete(code)
      else next.add(code)
      return next
    })

  // Hồ sơ nhân sự hiện tại đã nghỉ việc / không còn trong danh sách nhân sự đang làm
  const linkedTerminated = account.employee && account.employee.employment_status === 'terminated'

  function changes() {
    const profileChanged = form.displayName.trim() !== (account.display_name || '') || form.phone.trim() !== (account.phone || '')
    const emailChanged = !approve && form.email.trim().toLowerCase() !== (account.email || '').toLowerCase()
    const targetEmployee = employee.mode === 'none' ? null : employee.mode === 'new' ? 'new' : employee.employeeId
    const employeeChanged = targetEmployee === 'new' || (targetEmployee || null) !== (account.employee_id || null)
    const grant = [...roles].filter((c) => !currentRoles.has(c))
    const revoke = [...currentRoles].filter((c) => !roles.has(c))
    const statusChanged = form.status !== account.account_status
    return { profileChanged, emailChanged, passwordChanged: Boolean(form.password), employeeChanged, targetEmployee, grant, revoke, statusChanged }
  }

  function validate(c) {
    if (c.profileChanged) {
      if (form.displayName.trim().length > 120) return 'Tên hiển thị tối đa 120 ký tự.'
      if (form.phone.trim() && !PHONE_RE.test(form.phone.trim())) return 'Số điện thoại không hợp lệ (8–20 ký tự gồm số, dấu cách, + . ( ) -).'
    }
    if (c.emailChanged && !EMAIL_RE.test(form.email.trim())) return 'Email không hợp lệ.'
    if (c.passwordChanged) {
      const pw = passwordProblem(form.password)
      if (pw) return pw
    }
    if (c.employeeChanged) {
      const emp = employeeProblem(employee)
      if (emp) return emp
    }
    if (form.status === 'active' && employee.mode === 'none') return 'Phải gắn hồ sơ nhân sự trước khi kích hoạt.'
    if (c.statusChanged && ['locked', 'disabled'].includes(form.status) && !form.reason.trim()) return 'Nhập lý do khoá / vô hiệu hoá.'
    return null
  }

  async function submit(e) {
    e.preventDefault()
    const c = changes()
    const invalid = validate(c)
    if (invalid) return setError(invalid)
    if (!c.profileChanged && !c.emailChanged && !c.passwordChanged && !c.employeeChanged && !c.grant.length && !c.revoke.length && !c.statusChanged) {
      return setError('Chưa có thay đổi nào.')
    }
    setSaving(true)
    setError('')
    const note = approve ? 'Duyệt tài khoản' : 'Sửa tài khoản'

    const plan = []
    if (c.profileChanged) {
      plan.push({ key: 'profile', label: 'Cập nhật tên, số điện thoại', run: () => updateProfile(account.id, form.displayName.trim(), form.phone.trim()) })
    }
    if (c.emailChanged || c.passwordChanged) {
      plan.push({
        key: 'login',
        label: c.passwordChanged ? 'Cập nhật email / đặt mật khẩu mới' : 'Cập nhật email',
        run: () => updateLogin(account.id, { email: c.emailChanged ? form.email : undefined, password: form.password || undefined }),
      })
    }
    if (c.employeeChanged) {
      if (c.targetEmployee === 'new' && !createdEmployeeId.current) {
        plan.push({
          key: 'create_employee',
          label: 'Tạo hồ sơ nhân sự',
          run: async () => {
            const emp = await createEmployee({ fullName: employee.fullName, position: employee.position, departmentId: employee.departmentId })
            createdEmployeeId.current = emp.id
          },
        })
      }
      plan.push({
        key: 'link',
        label: c.targetEmployee ? 'Gắn hồ sơ nhân sự' : 'Gỡ hồ sơ nhân sự',
        run: () => linkEmployee(account.id, c.targetEmployee === 'new' ? createdEmployeeId.current : c.targetEmployee),
      })
    }
    for (const code of c.revoke) {
      plan.push({ key: `revoke_${code}`, label: `Thu hồi vai trò "${admin.roleByCode.get(code)?.name || code}"`, run: () => revokeRole(account.id, code, note) })
    }
    for (const code of c.grant) {
      plan.push({ key: `grant_${code}`, label: `Gán vai trò "${admin.roleByCode.get(code)?.name || code}"`, run: () => grantRole(account.id, code, note) })
    }
    if (c.statusChanged) {
      plan.push({
        key: 'status',
        label: `Chuyển trạng thái sang "${ACCOUNT_STATUS[form.status]}"`,
        run: () => setAccountStatus(account.id, form.status, form.reason.trim() || note),
      })
    }

    try {
      await runSteps(plan, setSteps)
      if (c.passwordChanged) setResult({ passwordChanged: true })
      else onDone(approve ? `Đã duyệt tài khoản ${accountName(account)}.` : 'Đã lưu thay đổi tài khoản.')
    } catch (err) {
      setError(`${err.stepLabel ? `Lỗi ở bước "${err.stepLabel}": ` : ''}${toMessage(err)} Các bước đã xong được giữ nguyên; sửa rồi bấm Lưu để chạy lại.`)
      setSaving(false)
    }
  }

  if (result?.passwordChanged) {
    return (
      <Modal
        title="Đã đặt mật khẩu mới"
        onClose={() => onDone('Đã lưu thay đổi tài khoản.')}
        footer={
          <button type="button" className="ui-btn primary" onClick={() => onDone('Đã lưu thay đổi tài khoản.')}>
            Xong
          </button>
        }
      >
        <div className="ui-note">Người dùng đã bị đăng xuất khỏi mọi thiết bị. Gửi thông tin dưới đây để họ đăng nhập lại.</div>
        <CredentialBox email={form.email.trim().toLowerCase()} password={form.password} />
      </Modal>
    )
  }

  return (
    <Modal
      title={approve ? 'Duyệt tài khoản' : 'Sửa tài khoản'}
      subtitle={`${accountName(account)} · ${account.email || ''}`}
      onClose={() => (steps.some((s) => s.status === 'done') ? onDone() : onClose())}
      wide
      footer={
        <>
          <button type="button" className="ui-btn ghost" onClick={() => (steps.some((s) => s.status === 'done') ? onDone() : onClose())} disabled={saving}>
            Đóng
          </button>
          <button type="submit" form="edit-account-form" className="ui-btn primary" disabled={saving}>
            {saving ? 'Đang lưu...' : approve ? 'Duyệt & kích hoạt' : 'Lưu'}
          </button>
        </>
      }
    >
      <form id="edit-account-form" className="ui-form-grid" onSubmit={submit} autoComplete="off">
        {approve && (
          <div className="full ui-note">
            Tài khoản tự đăng ký đang chờ duyệt. Gắn đúng hồ sơ nhân sự, chọn vai trò rồi kích hoạt. Tên đăng ký: <b>{account.display_name || '(trống)'}</b>.
          </div>
        )}

        <h4 className="full ui-section-title">Thông tin</h4>
        <Field label="Tên hiển thị">
          <input className="ui-input" value={form.displayName} maxLength={120} onChange={set('displayName')} />
        </Field>
        <Field label="Số điện thoại">
          <input className="ui-input" value={form.phone} maxLength={20} onChange={set('phone')} />
        </Field>

        {!approve && (
          <>
            <h4 className="full ui-section-title">Đăng nhập</h4>
            <Field label="Email" hint="Đổi email có hiệu lực ngay, không cần xác nhận lại.">
              <input className="ui-input" type="email" value={form.email} onChange={set('email')} />
            </Field>
            <PasswordField
              label="Đặt mật khẩu mới"
              value={form.password}
              onChange={(v) => setForm((f) => ({ ...f, password: v }))}
              hint="Để trống = giữ mật khẩu cũ. Đặt mới sẽ đăng xuất người dùng khỏi mọi thiết bị."
            />
          </>
        )}

        <h4 className="full ui-section-title">
          Hồ sơ nhân sự
          {account.employee && (
            <span className="ui-section-sub">
              Đang gắn: {employeeLabel(account.employee)}
              {linkedTerminated && <Badge tone="red">Đã nghỉ việc</Badge>}
            </span>
          )}
        </h4>
        <EmployeeSection
          value={employee}
          onChange={setEmployee}
          admin={admin}
          currentAccountId={account.id}
          canCreateEmployee={canCreateEmployee}
          allowNone={!approve}
          noneLabel={account.employee_id ? 'Gỡ hồ sơ' : 'Chưa gắn'}
        />

        <h4 className="full ui-section-title">Vai trò</h4>
        <RoleChecklist roles={admin.roles} selected={roles} onToggle={toggleRole} canGrantPrivileged={admin.isSuperAdmin} />

        {!approve && (
          <>
            <h4 className="full ui-section-title">Trạng thái</h4>
            <Field label="Trạng thái tài khoản">
              <select className="ui-select" value={form.status} onChange={set('status')}>
                {Object.entries(ACCOUNT_STATUS).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label="Lý do"
              required={['locked', 'disabled'].includes(form.status) && form.status !== account.account_status}
              hint={['locked', 'disabled'].includes(form.status) ? 'Khoá / vô hiệu hoá sẽ đăng xuất người dùng ngay.' : null}
            >
              <input className="ui-input" value={form.reason} maxLength={500} onChange={set('reason')} />
            </Field>
          </>
        )}

        <div className="full">
          <StepList steps={steps} />
          <ErrorBanner message={error} />
        </div>
      </form>
    </Modal>
  )
}
