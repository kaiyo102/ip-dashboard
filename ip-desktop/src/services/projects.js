// src/services/projects.js
// Tầng truy cập dữ liệu của trang Công trình và trang Tổng quan (Supabase).
//
// Bảng / RPC dùng tới (xem docs/BaoCao_CSDL_ip_database.xlsx):
//   projects                  Công trình (không xoá cứng: lưu trữ bằng deleted_at)
//   project_financials        Giá trị HĐ, dự toán chi phí (1-1, trigger tự tạo; cần quyền "Lợi nhuận")
//   project_members           Phân công nhân sự vào công trình
//   project_precontract_docs  Hồ sơ đã có khi làm trước chưa ký HĐ
//   precontract_doc_types     Danh mục loại hồ sơ làm trước
//   project_status_history    Lịch sử đổi trạng thái (chỉ trigger ghi)
//   mark_contract_signed()    Đánh dấu đã ký hợp đồng
//   project_progress()        % hoàn thành / % kế hoạch từng công trình
//   project_metrics()         Doanh thu, chi phí, lợi nhuận từng công trình (chỉ người có quyền "Lợi nhuận")
//   get_alerts()              Cảnh báo cho trang Tổng quan
//
// Trigger của CSDL tự làm: đặt progress_mode, xoá ngày ký khi đổi tình trạng HĐ,
// điền completed_on khi hoàn thành, tạo dòng project_financials, ghi lịch sử trạng thái.

import { supabase } from './supabase.js'
import { selectAll, unwrap } from './db.js'

const PROJECT_COLUMNS =
  'id, code, name, project_type, progress_mode, client_id, address, department_id, status, contract_status, ' +
  'signed_on, sign_due_on, work_basis, start_date, end_date, completed_on, note, created_at, updated_at, deleted_at'

const PROJECT_ERRORS = { 23505: 'Mã công trình đã tồn tại. Vui lòng dùng mã khác.' }

// ---------------------------------------------------------------------
// Công trình
// ---------------------------------------------------------------------

// archived = true: chỉ công trình đã lưu trữ; false: chỉ công trình đang dùng
export async function fetchProjectList({ archived = false } = {}) {
  return selectAll((from, to) => {
    let q = supabase.from('projects').select(PROJECT_COLUMNS)
    q = archived ? q.not('deleted_at', 'is', null) : q.is('deleted_at', null)
    return q.order('created_at', { ascending: false }).order('id').range(from, to)
  })
}

export async function createProject(row) {
  return unwrap(await supabase.from('projects').insert(row).select(PROJECT_COLUMNS).single(), PROJECT_ERRORS)
}

export async function updateProject(id, patch) {
  return unwrap(await supabase.from('projects').update(patch).eq('id', id).select(PROJECT_COLUMNS).single(), PROJECT_ERRORS)
}

// Lưu trữ / khôi phục (trigger kiểm tra quyền "xoá" của module Công trình)
export async function setProjectArchived(id, archived) {
  return updateProject(id, { deleted_at: archived ? new Date().toISOString() : null })
}

export async function markContractSigned(projectId, signedOn, contractValue = null) {
  unwrap(
    await supabase.rpc('mark_contract_signed', {
      p_project: projectId,
      p_signed_on: signedOn,
      p_contract_value: contractValue,
    }),
  )
}

// Gợi ý mã kế tiếp: CT-2026-001, CT-2026-002... (tiền tố theo mảng)
export async function suggestProjectCode(prefix, year = new Date().getFullYear()) {
  const head = `${prefix}-${year}-`
  const rows = unwrap(await supabase.from('projects').select('code').like('code', `${head}%`).limit(1000))
  const max = rows.reduce((acc, r) => {
    const n = Number(String(r.code).slice(head.length))
    return Number.isFinite(n) ? Math.max(acc, n) : acc
  }, 0)
  return `${head}${String(max + 1).padStart(3, '0')}`
}

// ---------------------------------------------------------------------
// Tài chính (project_financials) – RLS: chỉ người có quyền "Lợi nhuận"
// ---------------------------------------------------------------------

export async function fetchFinancials() {
  return selectAll((from, to) =>
    supabase.from('project_financials').select('project_id, contract_value, budget_cost, currency').order('project_id').range(from, to),
  )
}

// Tài chính của một công trình (null nếu không có quyền xem)
export async function fetchProjectFinancial(projectId) {
  return unwrap(
    await supabase
      .from('project_financials')
      .select('project_id, contract_value, budget_cost, currency, updated_at')
      .eq('project_id', projectId)
      .maybeSingle(),
  )
}

export async function updateFinancials(projectId, { contractValue, budgetCost }) {
  return unwrap(
    await supabase
      .from('project_financials')
      .update({ contract_value: contractValue, budget_cost: budgetCost })
      .eq('project_id', projectId)
      .select('project_id, contract_value, budget_cost')
      .single(),
  )
}

// ---------------------------------------------------------------------
// Nhân sự phân công (project_members)
// ---------------------------------------------------------------------

const MEMBER_COLUMNS = 'id, project_id, employee_id, member_role, is_primary, assigned_from, assigned_to, note'

export async function fetchMembers(projectId) {
  return unwrap(
    await supabase.from('project_members').select(MEMBER_COLUMNS).eq('project_id', projectId).order('assigned_from', { ascending: false }),
  )
}

// Tất cả phân công còn hiệu lực (để hiện chỉ huy trưởng trong danh sách công trình)
export async function fetchActiveManagers() {
  return selectAll((from, to) =>
    supabase
      .from('project_members')
      .select('project_id, employee_id, is_primary')
      .eq('member_role', 'manager')
      .is('assigned_to', null)
      .order('project_id')
      .range(from, to),
  )
}

export async function addMember(row) {
  return unwrap(await supabase.from('project_members').insert(row).select(MEMBER_COLUMNS).single())
}

export async function updateMember(id, patch) {
  return unwrap(await supabase.from('project_members').update(patch).eq('id', id).select(MEMBER_COLUMNS).single())
}

export async function deleteMember(id) {
  unwrap(await supabase.from('project_members').delete().eq('id', id))
}

// ---------------------------------------------------------------------
// Hồ sơ làm trước khi ký HĐ
// ---------------------------------------------------------------------

export async function fetchDocTypes() {
  return unwrap(await supabase.from('precontract_doc_types').select('code, name, sort_order, is_active').order('sort_order'))
}

export async function fetchPrecontractDocs(projectId) {
  return unwrap(
    await supabase
      .from('project_precontract_docs')
      .select('project_id, doc_type_code, note, confirmed_at, confirmed_by')
      .eq('project_id', projectId),
  )
}

export async function addPrecontractDoc(projectId, docTypeCode, note) {
  return unwrap(
    await supabase
      .from('project_precontract_docs')
      .insert({ project_id: projectId, doc_type_code: docTypeCode, note: note || null })
      .select('project_id, doc_type_code, note, confirmed_at, confirmed_by')
      .single(),
  )
}

export async function updatePrecontractDocNote(projectId, docTypeCode, note) {
  unwrap(
    await supabase
      .from('project_precontract_docs')
      .update({ note: note || null })
      .eq('project_id', projectId)
      .eq('doc_type_code', docTypeCode),
  )
}

export async function removePrecontractDoc(projectId, docTypeCode) {
  unwrap(await supabase.from('project_precontract_docs').delete().eq('project_id', projectId).eq('doc_type_code', docTypeCode))
}

// ---------------------------------------------------------------------
// Lịch sử trạng thái
// ---------------------------------------------------------------------

export async function fetchStatusHistory(projectId) {
  return unwrap(
    await supabase
      .from('project_status_history')
      .select('id, from_status, to_status, from_contract_status, to_contract_status, reason, changed_at, changed_by')
      .eq('project_id', projectId)
      .order('changed_at', { ascending: false })
      .order('id', { ascending: false }),
  )
}

// ---------------------------------------------------------------------
// Số liệu tổng hợp (Tổng quan)
// ---------------------------------------------------------------------

// [{ project_id, progress_pct, plan_pct, phase_count }] – cần quyền xem Tổng quan hoặc Tiến độ
export async function fetchProjectProgress() {
  return selectAll((from, to) => supabase.rpc('project_progress').range(from, to))
}

// [{ project_id, contract_value, budget_cost, revenue, total_cost, profit, margin_pct, income,
//    receivable, est_final_cost, forecast_profit, precontract_exposure, ... }] – chỉ khi có quyền "Lợi nhuận"
export async function fetchProjectMetrics() {
  return selectAll((from, to) => supabase.rpc('project_metrics').range(from, to))
}

// [{ severity: 'bad'|'warn', kind, message, project_id, module_code }]
export async function fetchAlerts(projectId = null) {
  return selectAll((from, to) => supabase.rpc('get_alerts', { p_project: projectId }).range(from, to))
}
