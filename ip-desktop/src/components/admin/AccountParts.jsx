// Các phần dùng chung của hộp thoại tài khoản: mật khẩu, chọn nhân sự, chọn vai trò, tiến trình.
import { useState } from 'react'
import { Check, Copy, Crown, Eye, EyeOff, LoaderCircle, RefreshCw, ShieldAlert, X } from 'lucide-react'
import { Field } from '../ui'
import { employeeLabel } from '../../utils/labels'

// ---------- Mật khẩu ----------
// Khớp quy tắc của Edge Function admin-users: ≥ 10 ký tự, có cả chữ và số.
export function passwordProblem(password) {
  if (password.length < 10) return 'Mật khẩu cần ít nhất 10 ký tự.'
  if (!/\p{L}/u.test(password) || !/\d/.test(password)) return 'Mật khẩu cần có cả chữ và số.'
  return null
}

// Mật khẩu ngẫu nhiên 12 ký tự, luôn có chữ hoa, chữ thường, số; bỏ ký tự dễ nhầm (0 O 1 l I)
export function generatePassword() {
  const sets = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnpqrstuvwxyz', '23456789']
  const all = sets.join('')
  const random = (n) => {
    const buf = new Uint32Array(1)
    crypto.getRandomValues(buf)
    return buf[0] % n
  }
  const chars = sets.map((s) => s[random(s.length)])
  while (chars.length < 12) chars.push(all[random(all.length)])
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = random(i + 1)
    ;[chars[i], chars[j]] = [chars[j], chars[i]]
  }
  return chars.join('')
}

export function PasswordField({ label, value, onChange, required, hint }) {
  const [show, setShow] = useState(false)
  const problem = value ? passwordProblem(value) : null
  return (
    <Field label={label} required={required} error={problem} hint={hint || 'Ít nhất 10 ký tự, có cả chữ và số.'}>
      <div className="ui-input-group">
        <input
          className="ui-input"
          type={show ? 'text' : 'password'}
          value={value}
          autoComplete="new-password"
          onChange={(e) => onChange(e.target.value)}
        />
        <button type="button" className="ui-icon-btn" title={show ? 'Ẩn' : 'Hiện'} onClick={() => setShow((s) => !s)}>
          {show ? <EyeOff size={15} /> : <Eye size={15} />}
        </button>
        <button
          type="button"
          className="ui-icon-btn"
          title="Tạo mật khẩu ngẫu nhiên"
          onClick={() => {
            onChange(generatePassword())
            setShow(true)
          }}
        >
          <RefreshCw size={15} />
        </button>
      </div>
    </Field>
  )
}

// ---------- Chọn hồ sơ nhân sự ----------
// value: { mode: 'existing' | 'new' | 'none', employeeId, fullName, position, departmentId }
export function EmployeeSection({ value, onChange, admin, currentAccountId, canCreateEmployee, allowNone = true, noneLabel }) {
  const set = (patch) => onChange({ ...value, ...patch })
  // Nhân sự chưa gắn với tài khoản khác
  const options = admin.employees.filter((e) => {
    const owner = admin.accountByEmployee.get(e.id)
    return !owner || owner.id === currentAccountId
  })

  return (
    <div className="full ui-subsection">
      <div className="ui-segment">
        <button type="button" className={value.mode === 'existing' ? 'active' : ''} onClick={() => set({ mode: 'existing' })}>
          Nhân sự có sẵn
        </button>
        {canCreateEmployee && (
          <button type="button" className={value.mode === 'new' ? 'active' : ''} onClick={() => set({ mode: 'new' })}>
            Tạo hồ sơ mới
          </button>
        )}
        {allowNone && (
          <button type="button" className={value.mode === 'none' ? 'active' : ''} onClick={() => set({ mode: 'none' })}>
            {noneLabel || 'Chưa gắn'}
          </button>
        )}
      </div>

      {value.mode === 'existing' && (
        <Field label="Hồ sơ nhân sự" hint={`${options.length} nhân sự đang làm việc chưa có tài khoản`}>
          <select className="ui-select" value={value.employeeId || ''} onChange={(e) => set({ employeeId: e.target.value })}>
            <option value="">— Chọn nhân sự —</option>
            {options.map((e) => (
              <option key={e.id} value={e.id}>
                {employeeLabel(e)}
                {e.position ? ` · ${e.position}` : ''}
                {e.department_id && admin.departmentById.get(e.department_id) ? ` · ${admin.departmentById.get(e.department_id).name}` : ''}
              </option>
            ))}
          </select>
        </Field>
      )}

      {value.mode === 'new' && (
        <div className="ui-form-grid">
          <Field label="Họ tên" required>
            <input className="ui-input" value={value.fullName || ''} maxLength={120} onChange={(e) => set({ fullName: e.target.value })} />
          </Field>
          <Field label="Chức danh">
            <input className="ui-input" value={value.position || ''} maxLength={120} onChange={(e) => set({ position: e.target.value })} />
          </Field>
          <Field label="Phòng ban" full>
            <select className="ui-select" value={value.departmentId || ''} onChange={(e) => set({ departmentId: e.target.value })}>
              <option value="">— Chưa phân phòng —</option>
              {admin.departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
      )}

      {value.mode === 'none' && (
        <p className="ui-note">Tài khoản chưa gắn nhân sự thì chưa kích hoạt được (CSDL yêu cầu gắn hồ sơ nhân sự đang làm việc).</p>
      )}
    </div>
  )
}

// Kiểm tra phần nhân sự, trả về thông báo lỗi hoặc null
export function employeeProblem(value) {
  if (value.mode === 'existing' && !value.employeeId) return 'Vui lòng chọn hồ sơ nhân sự.'
  if (value.mode === 'new' && (value.fullName || '').trim().length < 2) return 'Họ tên nhân sự tối thiểu 2 ký tự.'
  return null
}

// ---------- Biểu tượng cấp quản trị ----------
// Vương miện: quản trị tối cao. Khiên: vai trò đặc quyền khác (quản trị hệ thống). Vai trò thường: không có.
export function RoleIcon({ role, size = 12, className = 'ui-role-priv' }) {
  if (role?.code === 'super_admin') return <Crown size={size} className={className} />
  if (role?.is_privileged) return <ShieldAlert size={size} className={className} />
  return null
}

// ---------- Chọn vai trò ----------
// Vai trò đặc quyền (quản trị hệ thống / tối cao) chỉ quản trị tối cao được gán hoặc gỡ.
export function RoleChecklist({ roles, selected, onToggle, canGrantPrivileged }) {
  return (
    <div className="full ui-role-grid">
      {roles.map((r) => {
        const locked = r.is_privileged && !canGrantPrivileged
        return (
          <label key={r.code} className={`ui-role-option ${selected.has(r.code) ? 'checked' : ''} ${locked ? 'locked' : ''}`} title={locked ? 'Chỉ quản trị tối cao được gán hoặc gỡ vai trò này' : r.description || ''}>
            <input type="checkbox" checked={selected.has(r.code)} disabled={locked} onChange={() => onToggle(r.code)} />
            <span>
              <strong>
                {r.name}
                <RoleIcon role={r} />
              </strong>
              <small>{r.description || r.code}</small>
            </span>
          </label>
        )
      })}
    </div>
  )
}

// ---------- Tiến trình các bước ----------
export function StepList({ steps }) {
  if (!steps?.length) return null
  return (
    <ol className="ui-steps">
      {steps.map((s, i) => (
        <li key={`${s.key}-${i}`} className={s.status}>
          {s.status === 'running' && <LoaderCircle size={14} className="ui-spin" />}
          {s.status === 'done' && <Check size={14} />}
          {s.status === 'error' && <X size={14} />}
          {s.status === 'pending' && <span className="ui-step-dot" />}
          {s.label}
        </li>
      ))}
    </ol>
  )
}

// ---------- Hiện thông tin đăng nhập vừa tạo / vừa đặt lại ----------
export function CredentialBox({ email, password }) {
  const [copied, setCopied] = useState(false)
  const text = `Email: ${email}\nMật khẩu: ${password}`
  return (
    <div className="ui-credential">
      <div>
        <small>Email đăng nhập</small>
        <strong>{email}</strong>
      </div>
      <div>
        <small>Mật khẩu</small>
        <strong className="mono">{password}</strong>
      </div>
      <button
        type="button"
        className="ui-btn ghost sm"
        onClick={() => navigator.clipboard?.writeText(text).then(() => setCopied(true)).catch(() => {})}
      >
        {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Đã sao chép' : 'Sao chép'}
      </button>
    </div>
  )
}
