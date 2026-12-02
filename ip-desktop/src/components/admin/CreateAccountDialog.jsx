// Hộp thoại "Thêm tài khoản".
// Các bước: tạo tài khoản đăng nhập (Edge Function admin-users) -> tạo hồ sơ nhân sự (nếu chọn)
// -> gắn nhân sự -> gán vai trò -> kích hoạt.
// Lỗi giữa chừng: các bước đã xong được giữ lại (tài khoản / nhân sự đã tạo không tạo lại),
// sửa nguyên nhân rồi bấm "Thử lại" để chạy tiếp các bước còn thiếu.
import { useRef, useState } from 'react'
import { createEmployee, createLogin, grantRole, linkEmployee, runSteps, setAccountStatus } from '../../services/admin'
import { toMessage } from '../../hooks/errors'
import { ErrorBanner, Field, Modal } from '../ui'
import { CredentialBox, EmployeeSection, PasswordField, RoleChecklist, StepList, employeeProblem, passwordProblem } from './AccountParts'

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

export default function CreateAccountDialog({ admin, canCreateEmployee, onDone, onClose }) {
  const [form, setForm] = useState({ email: '', displayName: '', password: '', activate: true })
  const [employee, setEmployee] = useState({ mode: 'existing', employeeId: '', fullName: '', position: '', departmentId: '' })
  const [roles, setRoles] = useState(() => new Set())
  const [steps, setSteps] = useState([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  // Kết quả các bước đã xong (để thử lại không làm lại)
  const created = useRef({ userId: null, employeeId: null, linked: false, granted: new Set(), activated: false })
  const started = created.current.userId !== null

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))
  const toggleRole = (code) =>
    setRoles((prev) => {
      const next = new Set(prev)
      if (next.has(code)) next.delete(code)
      else next.add(code)
      return next
    })

  function validate() {
    if (!EMAIL_RE.test(form.email.trim())) return 'Email không hợp lệ.'
    const pw = passwordProblem(form.password)
    if (pw) return pw
    const emp = employeeProblem(employee)
    if (emp) return emp
    if (form.activate && employee.mode === 'none') return 'Muốn kích hoạt ngay thì phải gắn hồ sơ nhân sự.'
    return null
  }

  async function submit(e) {
    e.preventDefault()
    const invalid = validate()
    if (invalid) return setError(invalid)
    setSaving(true)
    setError('')

    const c = created.current
    const selectedEmployee = admin.employees.find((x) => x.id === employee.employeeId)
    const displayName = form.displayName.trim() || (employee.mode === 'new' ? employee.fullName.trim() : selectedEmployee?.full_name) || ''
    const note = 'Tạo tài khoản'

    const plan = []
    if (!c.userId) {
      plan.push({
        key: 'create_user',
        label: 'Tạo tài khoản đăng nhập',
        run: async () => {
          c.userId = await createLogin({ email: form.email, password: form.password, displayName })
        },
      })
    }
    if (employee.mode === 'new' && !c.employeeId) {
      plan.push({
        key: 'create_employee',
        label: 'Tạo hồ sơ nhân sự',
        run: async () => {
          const emp = await createEmployee({ fullName: employee.fullName, position: employee.position, departmentId: employee.departmentId })
          c.employeeId = emp.id
        },
      })
    }
    if (employee.mode !== 'none' && !c.linked) {
      plan.push({
        key: 'link_employee',
        label: 'Gắn hồ sơ nhân sự',
        run: async () => {
          await linkEmployee(c.userId, employee.mode === 'new' ? c.employeeId : employee.employeeId)
          c.linked = true
        },
      })
    }
    for (const code of roles) {
      if (c.granted.has(code)) continue
      plan.push({
        key: `grant_${code}`,
        label: `Gán vai trò "${admin.roleByCode.get(code)?.name || code}"`,
        run: async () => {
          await grantRole(c.userId, code, note)
          c.granted.add(code)
        },
      })
    }
    if (form.activate && !c.activated) {
      plan.push({
        key: 'activate',
        label: 'Kích hoạt tài khoản',
        run: async () => {
          await setAccountStatus(c.userId, 'active', note)
          c.activated = true
        },
      })
    }

    try {
      await runSteps(plan, setSteps)
      setDone(true)
    } catch (err) {
      setError(`${err.stepLabel ? `Lỗi ở bước "${err.stepLabel}": ` : ''}${toMessage(err)}`)
    } finally {
      setSaving(false)
    }
  }

  if (done) {
    return (
      <Modal
        title="Đã tạo tài khoản"
        onClose={onDone}
        footer={
          <button type="button" className="ui-btn primary" onClick={onDone}>
            Xong
          </button>
        }
      >
        <div className="ui-note">
          {form.activate
            ? 'Tài khoản đã được kích hoạt và đăng nhập được ngay. Hãy gửi thông tin dưới đây cho người dùng và nhắc họ đổi mật khẩu sau lần đăng nhập đầu.'
            : 'Tài khoản đang ở trạng thái "Chờ duyệt": người dùng đăng nhập được nhưng chưa thấy dữ liệu cho tới khi được kích hoạt.'}
        </div>
        <CredentialBox email={form.email.trim().toLowerCase()} password={form.password} />
        <StepList steps={steps} />
      </Modal>
    )
  }

  return (
    <Modal
      title="Thêm tài khoản"
      subtitle="Tài khoản đăng nhập bằng email + mật khẩu do quản trị đặt."
      onClose={() => (started ? onDone() : onClose())}
      wide
      footer={
        <>
          <button type="button" className="ui-btn ghost" onClick={() => (started ? onDone() : onClose())} disabled={saving}>
            Đóng
          </button>
          <button type="submit" form="create-account-form" className="ui-btn primary" disabled={saving}>
            {saving ? 'Đang tạo...' : started ? 'Thử lại các bước còn lại' : 'Tạo tài khoản'}
          </button>
        </>
      }
    >
      <form id="create-account-form" className="ui-form-grid" onSubmit={submit} autoComplete="off">
        <h4 className="full ui-section-title">Đăng nhập</h4>
        <Field label="Email" required hint={started ? 'Tài khoản đã được tạo, không đổi email ở đây nữa.' : null}>
          <input className="ui-input" type="email" value={form.email} onChange={set('email')} disabled={started} autoFocus />
        </Field>
        <Field label="Tên hiển thị" hint="Để trống = lấy theo họ tên nhân sự.">
          <input className="ui-input" value={form.displayName} maxLength={120} onChange={set('displayName')} disabled={started} />
        </Field>
        <div className="full">
          <PasswordField label="Mật khẩu" required value={form.password} onChange={(v) => setForm((f) => ({ ...f, password: v }))} />
        </div>

        <h4 className="full ui-section-title">Hồ sơ nhân sự</h4>
        <EmployeeSection
          value={employee}
          onChange={setEmployee}
          admin={admin}
          canCreateEmployee={canCreateEmployee}
          noneLabel="Gắn sau"
        />

        <h4 className="full ui-section-title">Vai trò</h4>
        <RoleChecklist roles={admin.roles} selected={roles} onToggle={toggleRole} canGrantPrivileged={admin.isSuperAdmin} />

        <label className="full ui-check">
          <input type="checkbox" checked={form.activate} onChange={(e) => setForm((f) => ({ ...f, activate: e.target.checked }))} />
          Kích hoạt ngay (bỏ chọn = để ở trạng thái "Chờ duyệt")
        </label>

        <div className="full">
          <StepList steps={steps} />
          <ErrorBanner message={error} />
        </div>
      </form>
    </Modal>
  )
}
