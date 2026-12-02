// src/services/common.js
// Danh mục dùng chung cho nhiều màn hình: công trình, nhân sự, đối tác, phòng ban,
// quyền và thông tin của người đang đăng nhập. RLS của CSDL đã lọc theo quyền.

import { supabase } from './supabase.js'
import { selectAll, unwrap } from './db.js'

// Công trình còn hoạt động (chưa lưu trữ) – dùng cho ô chọn công trình
export async function fetchProjects() {
  return unwrap(
    await supabase
      .from('projects')
      .select('id, code, name, status, project_type')
      .is('deleted_at', null)
      .order('name'),
  )
}

// Nhân sự. includeTerminated = true: lấy cả người đã nghỉ (để hiện tên trong lịch sử)
export async function fetchEmployees({ includeTerminated = false } = {}) {
  let q = supabase
    .from('employees')
    .select('id, full_name, title_prefix, position, department_id, employment_status')
    .is('deleted_at', null)
  if (!includeTerminated) q = q.neq('employment_status', 'terminated')
  return unwrap(await q.order('full_name'))
}

// Đối tác (chủ đầu tư, nhà cung cấp, thầu phụ) chưa xoá
export async function fetchPartners() {
  return selectAll((from, to) =>
    supabase
      .from('partners')
      .select('id, name, is_client, is_supplier, is_subcontractor, is_active')
      .is('deleted_at', null)
      .order('name')
      .order('id')
      .range(from, to),
  )
}

export async function fetchDepartments() {
  return unwrap(
    await supabase.from('departments').select('id, code, name, is_active, sort_order').order('sort_order').order('name'),
  )
}

// Quyền của người đang đăng nhập: [{ module_code, action, scope }]
export async function fetchMyPermissions() {
  return unwrap(await supabase.rpc('my_permissions'))
}

// Thông tin người đang đăng nhập: { display_name, employee: {...}, department: {...}, roles: [...] }
export async function fetchMyContext() {
  return unwrap(await supabase.rpc('my_context'))
}
