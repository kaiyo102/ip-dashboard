// Tab "Tài khoản": danh sách tài khoản + thêm, sửa, duyệt, từ chối, khoá / mở khoá,
// đăng xuất mọi thiết bị, xoá.
import { useMemo, useState } from 'react'
import { Lock, LockOpen, LogOut, Pencil, Search, Trash2, UserCheck, UserPlus, UserX } from 'lucide-react'
import StatCard from '../../components/StatCard'
import CreateAccountDialog from '../../components/admin/CreateAccountDialog'
import EditAccountDialog from '../../components/admin/EditAccountDialog'
import { RoleIcon } from '../../components/admin/AccountParts'
import { Badge, ConfirmDialog, ErrorBanner, Field, Modal, ReasonDialog, TableState } from '../../components/ui'
import { accountName, isPrivilegedAccount, manageBlockReason } from '../../hooks/admin'
import { toMessage } from '../../hooks/errors'
import { deleteAccount, revokeSessions, setAccountStatus } from '../../services/admin'
import { ACCOUNT_STATUS, ACCOUNT_STATUS_TONE, employeeLabel } from '../../utils/labels'
import { matches } from '../../utils/format'

const STATUS_ORDER = { pending: 0, active: 1, locked: 2, disabled: 3 }
const fmtDateTime = (iso) => (iso ? new Date(iso).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : '')

export default function AccountsTab({ admin, canManage, canCreateEmployee, showToast }) {
  const [filters, setFilters] = useState({ search: '', status: 'all', role: 'all' })
  const setFilter = (key) => (e) => setFilters((f) => ({ ...f, [key]: e.target.value }))
  const [dialog, setDialog] = useState(null) // { kind, account }

  const rows = useMemo(
    () =>
      admin.accounts
        .map((a) => ({ ...a, roleList: admin.rolesOf(a), name: accountName(a) }))
        .filter((a) => filters.status === 'all' || a.account_status === filters.status)
        .filter((a) => filters.role === 'all' || (filters.role === 'none' ? a.roleList.length === 0 : a.roleList.some((r) => r.code === filters.role)))
        .filter((a) => matches(`${a.name} ${a.email || ''} ${a.display_name || ''} ${a.phone || ''} ${a.employee?.position || ''}`, filters.search))
        .sort((a, b) => STATUS_ORDER[a.account_status] - STATUS_ORDER[b.account_status] || a.name.localeCompare(b.name, 'vi')),
    [admin, filters],
  )

  const count = (s) => admin.accounts.filter((a) => a.account_status === s).length
  const stats = [
    { label: 'Tổng tài khoản', value: String(admin.accounts.length), note: `${admin.accounts.filter((a) => !a.employee_id).length} chưa gắn nhân sự` },
    { label: 'Đang hoạt động', value: String(count('active')), note: 'Đăng nhập và làm việc theo vai trò' },
    { label: 'Chờ duyệt', value: String(count('pending')), note: count('pending') ? 'Cần gắn nhân sự, gán vai trò, kích hoạt' : 'Không có tài khoản chờ duyệt' },
    { label: 'Khoá / vô hiệu hoá', value: `${count('locked')} / ${count('disabled')}`, note: 'Không đăng nhập được' },
  ]

  function finish(message) {
    setDialog(null)
    admin.reloadAll()
    if (message) showToast(message)
  }

  // Chạy một thao tác nhanh, trả về chuỗi lỗi cho hộp thoại (null = xong)
  const act = (fn, message) => async (...args) => {
    try {
      await fn(...args)
      finish(message)
      return null
    } catch (err) {
      return toMessage(err)
    }
  }

  const close = () => setDialog(null)
  const target = dialog?.account

  return (
    <>
      <section className="stats-grid">
        {stats.map((item) => (
          <StatCard item={item} key={item.label} />
        ))}
      </section>

      <section className="panel">
        <div className="ui-toolbar">
          <label className="ui-search">
            <Search size={15} />
            <input type="search" placeholder="Tên, email, số điện thoại, chức danh..." value={filters.search} onChange={setFilter('search')} />
          </label>
          <select className="ui-select" value={filters.status} onChange={setFilter('status')} aria-label="Trạng thái">
            <option value="all">Mọi trạng thái</option>
            {Object.entries(ACCOUNT_STATUS).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
          <select className="ui-select" value={filters.role} onChange={setFilter('role')} aria-label="Vai trò">
            <option value="all">Mọi vai trò</option>
            {admin.roles.map((r) => (
              <option key={r.code} value={r.code}>
                {r.name}
              </option>
            ))}
            <option value="none">Chưa có vai trò</option>
          </select>
          <div className="ui-toolbar-right">
            {canManage && (
              <button type="button" className="ui-btn primary" onClick={() => setDialog({ kind: 'create' })}>
                <UserPlus size={15} /> Thêm tài khoản
              </button>
            )}
          </div>
        </div>

        <div className="table-scroll">
          <table className="ui-table">
            <thead>
              <tr>
                <th>Tài khoản</th>
                <th>Hồ sơ nhân sự</th>
                <th>Vai trò</th>
                <th>Trạng thái</th>
                <th>Đăng nhập gần nhất</th>
                <th aria-label="Thao tác" />
              </tr>
            </thead>
            <tbody>
              <TableState colSpan={6} loading={admin.loading && !admin.accounts.length} empty={!admin.loading && rows.length === 0}>
                Không có tài khoản phù hợp.
              </TableState>
              {rows.map((a) => {
                const blocked = manageBlockReason(a, admin, canManage)
                const self = a.id === admin.myUserId
                const dept = admin.departmentById.get(a.employee?.department_id)?.name
                return (
                  <tr key={a.id} className={a.account_status === 'disabled' ? 'is-void' : ''}>
                    <td className="ui-cell-main">
                      <strong>
                        {a.name}
                        {self && <Badge tone="blue">Bạn</Badge>}
                      </strong>
                      <span className="sub">
                        {a.email}
                        {a.phone ? ` · ${a.phone}` : ''}
                      </span>
                    </td>
                    <td>
                      {a.employee ? (
                        <>
                          {employeeLabel(a.employee)}
                          {a.employee.employment_status === 'terminated' && <Badge tone="red">Đã nghỉ việc</Badge>}
                          <span className="sub">{[a.employee.position, dept].filter(Boolean).join(' · ')}</span>
                        </>
                      ) : (
                        <Badge tone="amber">Chưa gắn nhân sự</Badge>
                      )}
                    </td>
                    <td className="ui-cell-roles">
                      {a.roleList.length ? (
                        a.roleList.map((r) => (
                          <Badge key={r.code} tone={r.is_privileged ? 'red' : 'gray'} title={r.description || r.code}>
                            <RoleIcon role={r} size={10} className="" /> {r.name}
                          </Badge>
                        ))
                      ) : (
                        <span className="muted">Chưa có vai trò</span>
                      )}
                    </td>
                    <td>
                      <Badge tone={ACCOUNT_STATUS_TONE[a.account_status]}>{ACCOUNT_STATUS[a.account_status]}</Badge>
                      {a.status_reason && a.account_status !== 'active' && <span className="sub" title={a.status_reason}>{a.status_reason}</span>}
                    </td>
                    <td className="nowrap">{a.last_sign_in_at ? fmtDateTime(a.last_sign_in_at) : <span className="muted">Chưa đăng nhập</span>}</td>
                    <td className="ui-actions">
                      {blocked ? (
                        <span className="muted ui-blocked" title={blocked}>
                          {self ? 'Tài khoản của bạn' : isPrivilegedAccount(a, admin) ? 'Tài khoản quản trị' : ''}
                        </span>
                      ) : (
                        <>
                          {a.account_status === 'pending' && (
                            <>
                              <button type="button" className="ui-btn primary sm" onClick={() => setDialog({ kind: 'approve', account: a })}>
                                <UserCheck size={14} /> Duyệt
                              </button>
                              <button type="button" className="ui-icon-btn danger" title="Từ chối (vô hiệu hoá)" onClick={() => setDialog({ kind: 'reject', account: a })}>
                                <UserX size={15} />
                              </button>
                            </>
                          )}
                          <button type="button" className="ui-icon-btn" title="Sửa tài khoản, vai trò" onClick={() => setDialog({ kind: 'edit', account: a })}>
                            <Pencil size={15} />
                          </button>
                          {a.account_status === 'active' && (
                            <button type="button" className="ui-icon-btn" title="Tạm khoá" onClick={() => setDialog({ kind: 'lock', account: a })}>
                              <Lock size={15} />
                            </button>
                          )}
                          {['locked', 'disabled'].includes(a.account_status) && (
                            <button type="button" className="ui-icon-btn" title="Mở khoá (kích hoạt lại)" onClick={() => setDialog({ kind: 'unlock', account: a })}>
                              <LockOpen size={15} />
                            </button>
                          )}
                          <button type="button" className="ui-icon-btn" title="Đăng xuất khỏi mọi thiết bị" onClick={() => setDialog({ kind: 'signout', account: a })}>
                            <LogOut size={15} />
                          </button>
                          <button type="button" className="ui-icon-btn danger" title="Xoá tài khoản" onClick={() => setDialog({ kind: 'delete', account: a })}>
                            <Trash2 size={15} />
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <p className="ui-footnote">
          {rows.length} / {admin.accounts.length} tài khoản. Tài khoản tự đăng ký luôn ở trạng thái "Chờ duyệt" và không có quyền nào cho tới khi được duyệt.
        </p>
      </section>

      {dialog?.kind === 'create' && (
        <CreateAccountDialog admin={admin} canCreateEmployee={canCreateEmployee} onClose={close} onDone={() => finish('Đã tạo tài khoản.')} />
      )}
      {(dialog?.kind === 'edit' || dialog?.kind === 'approve') && (
        <EditAccountDialog
          account={target}
          admin={admin}
          approve={dialog.kind === 'approve'}
          canCreateEmployee={canCreateEmployee}
          onClose={close}
          onDone={(message) => finish(message)}
        />
      )}
      {dialog?.kind === 'reject' && (
        <ReasonDialog
          title={`Từ chối tài khoản ${accountName(target)}`}
          description="Tài khoản sẽ bị vô hiệu hoá (không đăng nhập được). Có thể kích hoạt lại sau nếu cần."
          confirmLabel="Từ chối"
          onConfirm={act((reason) => setAccountStatus(target.id, 'disabled', reason), `Đã từ chối tài khoản ${accountName(target)}.`)}
          onClose={close}
        />
      )}
      {dialog?.kind === 'lock' && (
        <ReasonDialog
          title={`Tạm khoá ${accountName(target)}`}
          description="Người dùng bị đăng xuất ngay và không đăng nhập được cho tới khi mở khoá. Vai trò và dữ liệu giữ nguyên."
          confirmLabel="Khoá tài khoản"
          onConfirm={act((reason) => setAccountStatus(target.id, 'locked', reason), `Đã khoá tài khoản ${accountName(target)}.`)}
          onClose={close}
        />
      )}
      {dialog?.kind === 'unlock' && (
        <ConfirmDialog
          title={`Mở khoá ${accountName(target)}`}
          message={
            target.employee_id
              ? 'Kích hoạt lại tài khoản: người dùng đăng nhập và làm việc được theo các vai trò hiện có.'
              : 'Tài khoản chưa gắn hồ sơ nhân sự nên CSDL sẽ từ chối kích hoạt. Hãy dùng "Sửa" để gắn nhân sự trước.'
          }
          confirmLabel="Mở khoá"
          onConfirm={act(() => setAccountStatus(target.id, 'active', 'Mở khoá'), `Đã mở khoá tài khoản ${accountName(target)}.`)}
          onClose={close}
        />
      )}
      {dialog?.kind === 'signout' && (
        <ConfirmDialog
          title="Đăng xuất khỏi mọi thiết bị"
          message={`${accountName(target)} sẽ phải đăng nhập lại trên mọi máy. Dùng khi nghi lộ mật khẩu hoặc máy bị mất.`}
          confirmLabel="Đăng xuất"
          onConfirm={act(() => revokeSessions(target.id), `Đã đăng xuất ${accountName(target)} khỏi mọi thiết bị.`)}
          onClose={close}
        />
      )}
      {dialog?.kind === 'delete' && (
        <DeleteAccountDialog account={target} onConfirm={act(() => deleteAccount(target.id), `Đã xoá tài khoản ${target.email}.`)} onClose={close} />
      )}
    </>
  )
}

// Xoá vĩnh viễn: bắt gõ lại email để tránh bấm nhầm
function DeleteAccountDialog({ account, onConfirm, onClose }) {
  const [typed, setTyped] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const matched = typed.trim().toLowerCase() === (account.email || '').toLowerCase()

  async function confirm() {
    setSaving(true)
    setError('')
    const message = await onConfirm()
    if (message) {
      setError(message)
      setSaving(false)
    }
  }

  return (
    <Modal
      title="Xoá vĩnh viễn tài khoản"
      subtitle={accountName(account)}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="ui-btn ghost" onClick={onClose} disabled={saving}>
            Đóng
          </button>
          <button type="button" className="ui-btn danger" onClick={confirm} disabled={!matched || saving}>
            {saving ? 'Đang xoá...' : 'Xoá tài khoản'}
          </button>
        </>
      }
    >
      <div className="ui-note">
        Xoá tài khoản đăng nhập <b>{account.email}</b> cùng các vai trò của nó. <b>Hồ sơ nhân sự và mọi chứng từ vẫn giữ nguyên</b>, có thể gắn hồ sơ đó
        cho tài khoản mới. Không hoàn tác được; nếu chỉ muốn chặn đăng nhập, hãy dùng "Tạm khoá".
      </div>
      <Field label={`Gõ lại email ${account.email} để xác nhận`} full>
        <input className="ui-input" value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus />
      </Field>
      <ErrorBanner message={error} />
    </Modal>
  )
}
