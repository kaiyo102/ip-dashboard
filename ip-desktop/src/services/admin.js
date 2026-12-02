// src/services/admin.js
// Tầng truy cập dữ liệu của trang Quản trị: tài khoản, vai trò, phân quyền.
//
// Nguyên tắc của CSDL (migrations 05, 06, 13):
//   * Client KHÔNG ghi trực tiếp profiles / user_roles / role_permissions:
//     mọi thay đổi đi qua RPC admin_* (SECURITY DEFINER, tự kiểm tra quyền).
//   * Tạo tài khoản, đổi email / mật khẩu cần Auth Admin API (service_role) nên đi qua
//     Edge Function "admin-users"; function kiểm tra quyền NGƯỜI GỌI trước khi làm.
//   * Quy tắc an toàn do CSDL chặn: không tự sửa tài khoản của mình, tài khoản có vai trò
//     quản trị (hệ thống / tối cao) chỉ quản trị tối cao quản lý, luôn còn ít nhất một quản trị
//     tối cao hoạt động, quyền của quản trị tối cao cố định (migration 17),
//     phải gắn hồ sơ nhân sự đang làm việc trước khi kích hoạt.
//   * Mỗi thao tác gồm nhiều bước (mỗi bước một RPC, không chung giao dịch). Bước nào cũng
//     chạy lại an toàn, nên lỗi giữa chừng chỉ cần sửa nguyên nhân rồi lưu lại.

import { supabase } from './supabase.js'
import { selectAll, unwrap } from './db.js'

// ---------------------------------------------------------------------
// Đọc dữ liệu (RLS: cần quyền access_control.select phạm vi toàn công ty)
// ---------------------------------------------------------------------

// Tài khoản kèm hồ sơ nhân sự và các vai trò đang hiệu lực
export async function fetchAccounts() {
  const [profiles, grants] = await Promise.all([
    selectAll((from, to) =>
      supabase
        .from('profiles')
        .select(
          'id, email, display_name, phone, account_status, status_reason, status_changed_at, last_sign_in_at, created_at, employee_id, ' +
            'employee:employees!employee_id(id, full_name, title_prefix, position, employment_status, department_id)',
        )
        .order('created_at', { ascending: false })
        .order('id')
        .range(from, to),
    ),
    selectAll((from, to) =>
      supabase
        .from('user_roles')
        .select('id, user_id, role_id, granted_at, expires_at, note')
        .is('revoked_at', null)
        .order('granted_at')
        .order('id')
        .range(from, to),
    ),
  ])

  const now = Date.now()
  const rolesByUser = new Map()
  for (const g of grants) {
    if (g.expires_at && new Date(g.expires_at).getTime() <= now) continue // hết hạn = không còn hiệu lực
    rolesByUser.set(g.user_id, [...(rolesByUser.get(g.user_id) || []), g])
  }
  return profiles.map((p) => ({ ...p, grants: rolesByUser.get(p.id) || [] }))
}

export async function fetchRoles() {
  return unwrap(
    await supabase.from('roles').select('id, code, name, description, is_system, is_privileged, created_at').order('created_at').order('code'),
  )
}

export async function fetchModules() {
  return unwrap(await supabase.from('modules').select('code, name, is_project_scoped, sort_order, is_active').order('sort_order'))
}

export async function fetchPermissions() {
  return unwrap(await supabase.from('permissions').select('id, module_code, action'))
}

export async function fetchRolePermissions() {
  return selectAll((from, to) =>
    supabase.from('role_permissions').select('role_id, permission_id, scope').order('role_id').order('permission_id').range(from, to),
  )
}

// ---------------------------------------------------------------------
// Edge Function admin-users: tạo tài khoản, đổi email / mật khẩu
// ---------------------------------------------------------------------

const FUNCTION_UNREACHABLE =
  'Không gọi được chức năng "admin-users" trên máy chủ. Kiểm tra mạng hoặc liên hệ người triển khai Supabase.'

function serverError(message) {
  const err = new Error(message)
  err.userMessage = message
  return err
}

async function callAdminUsers(body) {
  const { data, error } = await supabase.functions.invoke('admin-users', { body })
  if (!error && data?.user_id) return data.user_id

  // Function trả lỗi HTTP: đọc thông báo tiếng Việt trong body { error }
  const res = error?.context
  if (res && typeof res.json === 'function') {
    const payload = await res.json().catch(() => null)
    if (typeof payload?.error === 'string') throw serverError(payload.error)
    if (res.status === 404) throw serverError(FUNCTION_UNREACHABLE)
    if (res.status === 401) throw serverError('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.')
    throw serverError(`Chức năng "admin-users" báo lỗi (mã ${res.status}).`)
  }
  if (error) throw serverError(FUNCTION_UNREACHABLE)
  throw serverError('Máy chủ không trả về tài khoản.')
}

// Tạo tài khoản đăng nhập (email đã xác nhận, đăng nhập được ngay). Trạng thái ban đầu: chờ duyệt.
export function createLogin({ email, password, displayName }) {
  return callAdminUsers({ action: 'create', email: email.trim().toLowerCase(), password, display_name: displayName || '' })
}

// Đổi email và / hoặc đặt mật khẩu mới (đặt mật khẩu mới sẽ đăng xuất người đó khỏi mọi thiết bị)
export function updateLogin(userId, { email, password }) {
  const body = { action: 'update', user_id: userId }
  if (email) body.email = email.trim().toLowerCase()
  if (password) body.password = password
  return callAdminUsers(body)
}

// ---------------------------------------------------------------------
// RPC quản trị tài khoản
// ---------------------------------------------------------------------

async function rpc(name, args) {
  unwrap(await supabase.rpc(name, args))
}

export const linkEmployee = (userId, employeeId) => rpc('admin_link_employee', { p_user: userId, p_employee: employeeId })

export const grantRole = (userId, roleCode, note = null, expiresAt = null) =>
  rpc('admin_grant_role', { p_user: userId, p_role_code: roleCode, p_expires_at: expiresAt, p_note: note })

export const revokeRole = (userId, roleCode, note = null) =>
  rpc('admin_revoke_role', { p_user: userId, p_role_code: roleCode, p_note: note })

// status: 'pending' | 'active' | 'locked' | 'disabled'. Khoá / vô hiệu hoá sẽ đăng xuất người đó ngay.
export const setAccountStatus = (userId, status, reason = null) =>
  rpc('admin_set_account_status', { p_user: userId, p_status: status, p_reason: reason })

export const updateProfile = (userId, displayName, phone) =>
  rpc('admin_update_profile', { p_user: userId, p_display_name: displayName, p_phone: phone || null })

// Xoá vĩnh viễn tài khoản đăng nhập. Hồ sơ nhân sự và mọi chứng từ giữ nguyên.
export const deleteAccount = (userId) => rpc('admin_delete_user', { p_user: userId })

// Đăng xuất tài khoản khỏi mọi thiết bị
export const revokeSessions = (userId) => rpc('admin_revoke_sessions', { p_user: userId })

// Tạo hồ sơ nhân sự (cần quyền "Nhân sự" thêm mới phạm vi toàn công ty)
export async function createEmployee({ fullName, position, departmentId }) {
  return unwrap(
    await supabase
      .from('employees')
      .insert({ full_name: fullName.trim(), position: position?.trim() || null, department_id: departmentId || null })
      .select('id, full_name, title_prefix, position, employment_status, department_id')
      .single(),
  )
}

// ---------------------------------------------------------------------
// Vai trò & phân quyền
// ---------------------------------------------------------------------

// Tạo mới (mã chưa có) hoặc sửa tên / mô tả vai trò
export async function upsertRole(code, name, description) {
  return unwrap(
    await supabase.rpc('admin_upsert_role', { p_code: code, p_name: name.trim(), p_description: description?.trim() || null }),
    { 23514: 'Mã vai trò chỉ gồm chữ thường không dấu, số và dấu gạch dưới (bắt đầu bằng chữ, 2–41 ký tự).' },
  )
}

// scope: 'all' | 'department' | 'assigned' | 'own' | null (null = gỡ quyền)
export const setRolePermission = (roleCode, moduleCode, action, scope) =>
  rpc('admin_set_role_permission', { p_role_code: roleCode, p_module: moduleCode, p_action: action, p_scope: scope })

// ---------------------------------------------------------------------
// Chạy nhiều bước, báo tiến trình từng bước
// ---------------------------------------------------------------------

// steps: [{ key, label, run: async () => any }]
// onProgress(list): list = [{ key, label, status: 'pending'|'running'|'done'|'error', error? }]
// Lỗi ở bước nào thì dừng, ném lỗi kèm err.stepLabel.
export async function runSteps(steps, onProgress) {
  const state = steps.map((s) => ({ key: s.key, label: s.label, status: 'pending' }))
  const emit = () => onProgress?.(state.map((s) => ({ ...s })))
  emit()
  const results = {}
  for (let i = 0; i < steps.length; i += 1) {
    state[i].status = 'running'
    emit()
    try {
      results[steps[i].key] = await steps[i].run(results)
      state[i].status = 'done'
      emit()
    } catch (err) {
      state[i].status = 'error'
      emit()
      err.stepLabel = steps[i].label
      throw err
    }
  }
  return results
}
