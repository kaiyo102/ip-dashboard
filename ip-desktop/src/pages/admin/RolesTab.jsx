// Tab "Vai trò & phân quyền": danh sách vai trò, thêm / sửa vai trò, ma trận quyền
// (module × hành động × phạm vi) của từng vai trò. Sửa trong ma trận rồi bấm "Lưu phân quyền":
// mỗi ô thay đổi gọi RPC admin_set_role_permission.
import { useMemo, useState } from 'react'
import { Pencil, Plus, Save, Undo2, Users } from 'lucide-react'
import RoleDialog from '../../components/admin/RoleDialog'
import { RoleIcon } from '../../components/admin/AccountParts'
import { Badge, ErrorBanner, TableState } from '../../components/ui'
import { accountName } from '../../hooks/admin'
import { useAsync } from '../../hooks/useAsync'
import { toMessage } from '../../hooks/errors'
import { fetchModules, fetchPermissions, fetchRolePermissions, setRolePermission } from '../../services/admin'
import { ACCOUNT_STATUS, PERMISSION_ACTIONS, PERMISSION_SCOPE, PERMISSION_SCOPE_SHORT } from '../../utils/labels'

const key = (module, action) => `${module}.${action}`

// Module không gắn công trình (Dữ liệu, Phân quyền, Nhân sự, Đối tác): phạm vi phòng / phân công không có nghĩa
const scopesFor = (module) => (module.is_project_scoped ? ['all', 'department', 'assigned', 'own'] : ['all', 'own'])

export default function RolesTab({ admin, canManage, showToast }) {
  const modules = useAsync(fetchModules, [])
  const permissions = useAsync(fetchPermissions, [])
  const rolePerms = useAsync(fetchRolePermissions, [])

  const [selectedCode, setSelectedCode] = useState(null)
  const [draft, setDraft] = useState({}) // { 'module.action': scope | null } – chỉ ô đã sửa
  const [saving, setSaving] = useState(null) // { done, total }
  const [error, setError] = useState('')
  const [dialog, setDialog] = useState(null) // 'new' | role

  const role = admin.roleByCode.get(selectedCode) || admin.roles[0] || null

  // permission_id -> { module_code, action }
  const permById = useMemo(() => new Map((permissions.data || []).map((p) => [p.id, p])), [permissions.data])
  // role_id -> Map('module.action' -> scope)
  const grantsByRole = useMemo(() => {
    const map = new Map()
    for (const rp of rolePerms.data || []) {
      const p = permById.get(rp.permission_id)
      if (!p) continue
      if (!map.has(rp.role_id)) map.set(rp.role_id, new Map())
      map.get(rp.role_id).set(key(p.module_code, p.action), rp.scope)
    }
    return map
  }, [rolePerms.data, permById])

  const permissionsOf = (roleCode) => {
    const r = admin.roleByCode.get(roleCode)
    const grants = (r && grantsByRole.get(r.id)) || new Map()
    return [...grants].map(([k, scope]) => {
      const [module_code, action] = k.split('.')
      return { module_code, action, scope }
    })
  }

  const current = (role && grantsByRole.get(role.id)) || new Map()
  const valueOf = (k) => (k in draft ? draft[k] : current.get(k) ?? null)
  const changed = Object.entries(draft).filter(([k, v]) => (current.get(k) ?? null) !== v)
  const dirty = changed.length > 0

  // Người đang giữ vai trò
  const holders = role ? admin.accounts.filter((a) => a.grants.some((g) => g.role_id === role.id)) : []
  const iHoldIt = role ? admin.myRoleCodes.includes(role.code) : false

  // Lý do chỉ xem (null = được sửa). Khớp các kiểm tra trong admin_set_role_permission.
  let readOnly = null
  if (!canManage) readOnly = 'Bạn không có quyền quản trị phân quyền.'
  else if (role?.code === 'super_admin') readOnly = 'Quản trị tối cao luôn giữ toàn quyền hệ thống; quyền này cố định để không ai tự khoá hệ thống.'
  else if (role?.is_privileged && !admin.isSuperAdmin) readOnly = 'Chỉ quản trị tối cao được sửa quyền của vai trò này.'
  else if (iHoldIt && !admin.isSystemAdmin) readOnly = 'Bạn đang giữ vai trò này nên không được tự sửa quyền của nó.'
  const rowLocked = (module) => role?.is_system && module.code === 'access_control' && !admin.isSystemAdmin

  function selectRole(code) {
    if (code === role?.code) return
    if (dirty && !window.confirm('Bỏ các thay đổi phân quyền chưa lưu?')) return
    setDraft({})
    setError('')
    setSelectedCode(code)
  }

  function setCell(module, action, scope) {
    setDraft((d) => ({ ...d, [key(module, action)]: scope || null }))
  }

  function setRow(module, scope) {
    setDraft((d) => {
      const next = { ...d }
      for (const [action] of PERMISSION_ACTIONS) next[key(module.code, action)] = scope === 'none' ? null : scope
      return next
    })
  }

  async function save() {
    setError('')
    setSaving({ done: 0, total: changed.length })
    let done = 0
    const remaining = { ...draft }
    try {
      for (const [k, scope] of changed) {
        const [module, action] = k.split('.')
        await setRolePermission(role.code, module, action, scope)
        delete remaining[k]
        done += 1
        setSaving({ done, total: changed.length })
      }
      setDraft({})
      showToast(`Đã lưu ${done} thay đổi phân quyền của "${role.name}".`)
    } catch (err) {
      setDraft(remaining)
      setError(`Đã lưu ${done}/${changed.length} thay đổi. Lỗi: ${toMessage(err)}`)
    } finally {
      setSaving(null)
      rolePerms.reload()
    }
  }

  const moduleList = (modules.data || []).filter((m) => m.is_active)
  const loadError = modules.error || permissions.error || rolePerms.error

  return (
    <div className="ui-roles-layout">
      {/* ---------- Danh sách vai trò ---------- */}
      <section className="panel ui-role-list">
        <div className="panel-heading">
          <div>
            <h2>Vai trò</h2>
            <span className="count">{admin.roles.length}</span>
          </div>
          {canManage && (
            <button type="button" className="ui-btn ghost sm" onClick={() => setDialog('new')}>
              <Plus size={14} /> Thêm
            </button>
          )}
        </div>
        {admin.roles.map((r) => {
          const users = admin.accounts.filter((a) => a.grants.some((g) => g.role_id === r.id)).length
          const perms = grantsByRole.get(r.id)?.size || 0
          return (
            <button key={r.code} type="button" className={`ui-role-item ${role?.code === r.code ? 'active' : ''}`} onClick={() => selectRole(r.code)}>
              <strong>
                {r.name}
                <RoleIcon role={r} />
              </strong>
              <small>
                {users} tài khoản · {perms} quyền{r.is_system ? ' · hệ thống' : ''}
              </small>
            </button>
          )
        })}
      </section>

      {/* ---------- Chi tiết + ma trận quyền ---------- */}
      <div className="ui-stack">
        {role && (
          <section className="panel">
            <div className="ui-role-head">
              <div>
                <h3>
                  {role.name} <code className="ui-code">{role.code}</code>
                </h3>
                <p>{role.description || <span className="muted">Chưa có mô tả</span>}</p>
                <div>
                  {role.is_system && <Badge tone="blue">Vai trò hệ thống</Badge>}
                  {role.code === 'super_admin' ? (
                    <Badge tone="red">Cấp cao nhất · toàn quyền</Badge>
                  ) : (
                    role.is_privileged && <Badge tone="red">Đặc quyền · chỉ quản trị tối cao quản lý</Badge>
                  )}
                  {iHoldIt && <Badge tone="amber">Bạn đang giữ</Badge>}
                </div>
              </div>
              {canManage && (!role.is_system || admin.isSystemAdmin) && (!role.is_privileged || admin.isSuperAdmin) && (
                <button type="button" className="ui-btn ghost" onClick={() => setDialog(role)}>
                  <Pencil size={15} /> Sửa tên, mô tả
                </button>
              )}
            </div>
            <div className="ui-holders">
              <Users size={14} />
              {holders.length ? (
                holders.map((a) => (
                  <span key={a.id} className="ui-holder" title={`${a.email} · ${ACCOUNT_STATUS[a.account_status]}`}>
                    {accountName(a)}
                  </span>
                ))
              ) : (
                <span className="muted">Chưa có tài khoản nào giữ vai trò này.</span>
              )}
            </div>
          </section>
        )}

        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Ma trận quyền</h2>
              {role && <span className="count">{current.size} quyền</span>}
            </div>
            {dirty && !readOnly && (
              <div className="ui-save-bar">
                <span>{changed.length} thay đổi chưa lưu</span>
                <button type="button" className="ui-btn ghost sm" onClick={() => setDraft({})} disabled={Boolean(saving)}>
                  <Undo2 size={14} /> Huỷ
                </button>
                <button type="button" className="ui-btn primary sm" onClick={save} disabled={Boolean(saving)}>
                  <Save size={14} /> {saving ? `Đang lưu ${saving.done}/${saving.total}...` : 'Lưu phân quyền'}
                </button>
              </div>
            )}
          </div>
          {readOnly && <div className="ui-note ui-note-inset">{readOnly}</div>}
          <ErrorBanner message={loadError || error} onRetry={loadError ? () => { modules.reload(); permissions.reload(); rolePerms.reload() } : undefined} />

          <div className="table-scroll">
            <table className="ui-table ui-matrix">
              <thead>
                <tr>
                  <th>Module</th>
                  {PERMISSION_ACTIONS.map(([action, label]) => (
                    <th key={action}>{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <TableState colSpan={PERMISSION_ACTIONS.length + 1} loading={(modules.loading && !modules.data) || (rolePerms.loading && !rolePerms.data)} empty={!modules.loading && moduleList.length === 0} />
                {moduleList.map((m) => {
                  const locked = Boolean(readOnly) || rowLocked(m)
                  const scopes = scopesFor(m)
                  return (
                    <tr key={m.code}>
                      <td className="ui-matrix-module">
                        <strong>{m.name}</strong>
                        <span className="sub">{m.is_project_scoped ? 'Theo công trình' : 'Toàn hệ thống'}</span>
                        {!locked && (
                          <select className="ui-matrix-row" value="" onChange={(e) => e.target.value && setRow(m, e.target.value)} aria-label={`Đặt cả hàng ${m.name}`}>
                            <option value="">Đặt cả hàng…</option>
                            {scopes.map((s) => (
                              <option key={s} value={s}>
                                Tất cả: {PERMISSION_SCOPE[s]}
                              </option>
                            ))}
                            <option value="none">Bỏ hết quyền</option>
                          </select>
                        )}
                      </td>
                      {PERMISSION_ACTIONS.map(([action, label]) => {
                        const k = key(m.code, action)
                        const value = valueOf(k)
                        const isChanged = k in draft && (current.get(k) ?? null) !== draft[k]
                        return (
                          <td key={action} className={isChanged ? 'changed' : ''}>
                            {locked ? (
                              <span className={`ui-scope ${value || 'none'}`}>{value ? PERMISSION_SCOPE_SHORT[value] : '—'}</span>
                            ) : (
                              <select
                                className={`ui-scope-select ${value || 'none'}`}
                                value={value || ''}
                                onChange={(e) => setCell(m.code, action, e.target.value)}
                                aria-label={`${m.name} – ${label}`}
                                title={value ? PERMISSION_SCOPE[value] : 'Không có quyền'}
                              >
                                <option value="">—</option>
                                {/* giữ phạm vi đang có kể cả khi không nằm trong danh sách gợi ý */}
                                {[...new Set([...scopes, ...(value ? [value] : [])])].map((s) => (
                                  <option key={s} value={s}>
                                    {PERMISSION_SCOPE_SHORT[s]}
                                  </option>
                                ))}
                              </select>
                            )}
                          </td>
                        )
                      })}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <p className="ui-footnote">
            Phạm vi: <b>Toàn công ty</b> mọi dữ liệu · <b>Phòng ban</b> công trình của phòng mình · <b>Được phân công</b> công trình mình được phân công ·{' '}
            <b>Tự tạo</b> bản ghi do mình tạo. Người giữ nhiều vai trò được cộng dồn quyền. Thay đổi có hiệu lực ngay ở lần thao tác kế tiếp của người dùng.
          </p>
        </section>
      </div>

      {dialog && (
        <RoleDialog
          role={dialog === 'new' ? null : dialog}
          roles={admin.roles}
          permissionsOf={permissionsOf}
          onClose={() => setDialog(null)}
          onDone={(message, code) => {
            setDialog(null)
            admin.reloadRoles()
            rolePerms.reload()
            setDraft({})
            setSelectedCode(code)
            showToast(message)
          }}
        />
      )}
    </div>
  )
}
