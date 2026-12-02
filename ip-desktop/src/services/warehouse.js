// src/services/warehouse.js
// Tầng truy cập dữ liệu của module Kho (Supabase).
//
// Bảng / view / RPC dùng tới (xem docs/BaoCao_CSDL_ip_database.xlsx):
//   material_catalog     Danh mục vật tư dùng chung
//   project_materials    Vật tư của từng công trình (định mức, đơn giá dự toán, tồn tối thiểu)
//   stock_movements      Phiếu nhập / xuất kho (không xoá: huỷ bằng status = 'void')
//   material_transfers   Chứng từ chuyển vật tư giữa công trình (chỉ ghi qua RPC)
//   v_material_stock     View tồn kho theo vật tư công trình
//   report_stock_nxt()   Báo cáo nhập – xuất – tồn trong kỳ
//   report_purchase_suggestion()  Đề xuất mua vật tư theo dự toán
//   transfer_material() / void_material_transfer()  Chuyển kho / huỷ chuyển kho
//   material_stores      Kho chung công ty (gắn với một "công trình kho") – docs/sql/17_kho_chung.sql
//   move_material_store()  Lấy từ / trả về kho chung, tự thêm vật tư vào kho bên nhận
//
// Quy ước: mọi hàm trả dữ liệu hoặc ném lỗi (lỗi của Supabase giữ nguyên để
// hooks/errors.js -> toMessage() đổi sang tiếng Việt).
// Phân quyền + tồn kho âm do CSDL kiểm tra (RLS, trigger); client chỉ kiểm tra để báo sớm.

import { supabase } from './supabase.js'
import { PAGE_SIZE, selectAll, unwrap } from './db.js'

// ---------------------------------------------------------------------
// Danh mục vật tư (material_catalog)
// ---------------------------------------------------------------------

const CATALOG_ERRORS = { 23505: 'Đã có vật tư cùng tên và đơn vị tính trong danh mục.' }

export async function fetchCatalog() {
  return selectAll((from, to) =>
    supabase
      .from('material_catalog')
      .select('id, code, name, unit, spec, is_active, updated_at')
      .order('name')
      .order('id')
      .range(from, to),
  )
}

export async function createCatalogItem({ code, name, unit, spec }) {
  return unwrap(
    await supabase
      .from('material_catalog')
      .insert({ code: code || null, name: name.trim(), unit: unit.trim(), spec: spec || null })
      .select()
      .single(),
    CATALOG_ERRORS,
  )
}

export async function updateCatalogItem(id, patch) {
  return unwrap(
    await supabase.from('material_catalog').update(patch).eq('id', id).select().single(),
    CATALOG_ERRORS,
  )
}

// ---------------------------------------------------------------------
// Tồn kho (v_material_stock) + vật tư công trình (project_materials)
// ---------------------------------------------------------------------

// Tồn kho theo vật tư công trình; projectId = null -> mọi công trình được xem
export async function fetchStock(projectId = null) {
  return selectAll((from, to) => {
    let q = supabase.from('v_material_stock').select('*')
    if (projectId) q = q.eq('project_id', projectId)
    return q.order('material_name').order('project_material_id').range(from, to)
  })
}

// Một dòng vật tư công trình (có NCC chính, ghi chú – view tồn kho không có)
export async function fetchProjectMaterial(id) {
  return unwrap(
    await supabase
      .from('project_materials')
      .select('id, project_id, material_id, plan_qty, estimate_unit_price, min_stock, norm_code, supplier_id, note')
      .eq('id', id)
      .single(),
  )
}

const PM_ERRORS = { 23505: 'Vật tư này đã có trong danh sách của công trình.' }

export async function createProjectMaterial(row) {
  return unwrap(await supabase.from('project_materials').insert(row).select().single(), PM_ERRORS)
}

export async function updateProjectMaterial(id, patch) {
  return unwrap(await supabase.from('project_materials').update(patch).eq('id', id).select().single(), PM_ERRORS)
}

export async function deleteProjectMaterial(id) {
  unwrap(await supabase.from('project_materials').delete().eq('id', id), {
    23503: 'Không xoá được: vật tư đã có phiếu kho (kể cả phiếu đã huỷ). Có thể đặt định mức về 0 thay vì xoá.',
  })
}

// ---------------------------------------------------------------------
// Phiếu nhập / xuất kho (stock_movements)
// ---------------------------------------------------------------------

const MOVEMENT_COLUMNS =
  'id, project_id, project_material_id, movement_type, movement_date, quantity, unit_price, transfer_id, doc_no, ' +
  'handler_employee_id, handler_name, supplier_id, note, status, void_reason, voided_at, created_at'

const MOVEMENT_ERRORS = { 23505: 'Số phiếu đã tồn tại trong công trình này. Vui lòng dùng số khác.' }

// filters: { type: 'receipt'|'issue', projectId, from, to, status: 'posted'|'void'|'all', docPrefix, limit }
export async function fetchMovements({ type, projectId, from, to, status = 'all', docPrefix, limit } = {}) {
  const build = (start, end) => {
    let q = supabase.from('stock_movements').select(MOVEMENT_COLUMNS)
    if (type) q = q.eq('movement_type', type)
    if (projectId) q = q.eq('project_id', projectId)
    if (from) q = q.gte('movement_date', from)
    if (to) q = q.lte('movement_date', to)
    if (status !== 'all') q = q.eq('status', status)
    if (docPrefix) q = q.like('doc_no', `${docPrefix}%`)
    return q
      .order('movement_date', { ascending: false })
      .order('created_at', { ascending: false })
      .range(start, end)
  }
  if (limit) return unwrap(await build(0, limit - 1))
  return selectAll(build, 10000)
}

// Số phiếu kế tiếp trong công trình: PN-001, PN-002... (nhập) / PX-001... (xuất)
export async function suggestDocNo(projectId, type) {
  const prefix = type === 'receipt' ? 'PN-' : 'PX-'
  if (!projectId) return `${prefix}001`
  const rows = unwrap(
    await supabase
      .from('stock_movements')
      .select('doc_no')
      .eq('project_id', projectId)
      .eq('movement_type', type)
      .like('doc_no', `${prefix}%`)
      .limit(PAGE_SIZE),
  )
  const max = rows.reduce((acc, r) => {
    const m = /^P[NX]-(\d+)$/.exec(r.doc_no || '')
    return m ? Math.max(acc, Number(m[1])) : acc
  }, 0)
  return `${prefix}${String(max + 1).padStart(3, '0')}`
}

export async function createMovement(row) {
  return unwrap(await supabase.from('stock_movements').insert(row).select(MOVEMENT_COLUMNS).single(), MOVEMENT_ERRORS)
}

export async function updateMovement(id, patch) {
  return unwrap(
    await supabase.from('stock_movements').update(patch).eq('id', id).select(MOVEMENT_COLUMNS).single(),
    MOVEMENT_ERRORS,
  )
}

// Huỷ phiếu: trigger tự ghi voided_at / voided_by và kiểm tra quyền "xoá" + tồn kho âm
export async function voidMovement(id, reason) {
  return unwrap(
    await supabase
      .from('stock_movements')
      .update({ status: 'void', void_reason: reason.trim() })
      .eq('id', id)
      .select(MOVEMENT_COLUMNS)
      .single(),
  )
}

// ---------------------------------------------------------------------
// Chuyển kho giữa công trình (material_transfers – chỉ ghi qua RPC)
// ---------------------------------------------------------------------

export async function fetchTransfers({ from, to, status = 'all' } = {}) {
  return selectAll((start, end) => {
    let q = supabase
      .from('material_transfers')
      .select('id, from_project_material_id, to_project_material_id, quantity, unit_price, transfer_date, note, status, created_at')
    if (from) q = q.gte('transfer_date', from)
    if (to) q = q.lte('transfer_date', to)
    if (status !== 'all') q = q.eq('status', status)
    return q.order('transfer_date', { ascending: false }).order('created_at', { ascending: false }).range(start, end)
  })
}

// Một giao dịch sinh 3 bản ghi: chứng từ chuyển + phiếu xuất ở công trình đi + phiếu nhập ở công trình đến
export async function transferMaterial({ fromProjectMaterialId, toProjectMaterialId, quantity, date, note }) {
  return unwrap(
    await supabase.rpc('transfer_material', {
      p_from_project_material: fromProjectMaterialId,
      p_to_project_material: toProjectMaterialId,
      p_quantity: quantity,
      p_transfer_date: date,
      p_note: note || null,
    }),
  )
}

export async function voidTransfer(transferId, reason) {
  unwrap(await supabase.rpc('void_material_transfer', { p_transfer: transferId, p_reason: reason.trim() }))
}

// ---------------------------------------------------------------------
// Báo cáo
// ---------------------------------------------------------------------

export async function reportStockNxt(from, to, projectId = null) {
  return selectAll((start, end) =>
    supabase.rpc('report_stock_nxt', { p_from: from, p_to: to, p_project: projectId }).range(start, end),
  )
}

export async function reportPurchaseSuggestion(projectId) {
  return unwrap(await supabase.rpc('report_purchase_suggestion', { p_project: projectId }))
}

// ---------------------------------------------------------------------
// Kiểm kê: ghi phiếu điều chỉnh chênh lệch giữa tồn sổ sách và thực tế
// ---------------------------------------------------------------------

export const STOCKTAKE_PREFIX = 'KK-'

// "2026-12-01" -> "KK-261201-"
function stocktakeDocPrefix(date) {
  const [y, m, d] = date.split('-')
  return `${STOCKTAKE_PREFIX}${y.slice(2)}${m}${d}-`
}

// lines: [{ projectMaterialId, bookQty, actualQty }]
// Thừa -> phiếu nhập (đơn giá 0: hàng thừa không phải hàng mua, không tính thêm chi phí)
// Thiếu -> phiếu xuất (hao hụt, tính vào lượng đã dùng)
// Ghi tất cả trong MỘT lệnh insert -> CSDL ghi hết hoặc không ghi dòng nào.
export async function postStocktake({ projectId, date, handlerEmployeeId, note, lines }) {
  const round3 = (n) => Math.round(n * 1000) / 1000
  const adjustments = lines
    .map((l) => ({ ...l, diff: round3(l.actualQty - l.bookQty) }))
    .filter((l) => l.diff !== 0)
  if (adjustments.length === 0) return []

  // Tiếp nối số thứ tự nếu trong ngày đã có đợt kiểm kê khác
  const prefix = stocktakeDocPrefix(date)
  const existing = unwrap(
    await supabase.from('stock_movements').select('doc_no').eq('project_id', projectId).like('doc_no', `${prefix}%`),
  )
  let seq = existing.reduce((acc, r) => Math.max(acc, Number(r.doc_no.slice(prefix.length)) || 0), 0)

  const label = `Kiểm kê ${date.split('-').reverse().join('/')}`
  const rows = adjustments.map((l) => {
    const diff = l.diff
    seq += 1
    return {
      project_id: projectId,
      project_material_id: l.projectMaterialId,
      movement_type: diff > 0 ? 'receipt' : 'issue',
      movement_date: date,
      quantity: Math.abs(diff),
      unit_price: diff > 0 ? 0 : null,
      doc_no: `${prefix}${String(seq).padStart(2, '0')}`,
      handler_employee_id: handlerEmployeeId || null,
      note: `${label}: sổ sách ${l.bookQty}, thực tế ${l.actualQty} (${diff > 0 ? 'thừa' : 'thiếu'} ${Math.abs(diff)})${note ? ` · ${note}` : ''}`,
    }
  })

  return unwrap(await supabase.from('stock_movements').insert(rows).select(MOVEMENT_COLUMNS), MOVEMENT_ERRORS)
}

export function fetchStocktakeHistory(projectId) {
  return fetchMovements({ projectId, docPrefix: STOCKTAKE_PREFIX, limit: 500 })
}

// ---------------------------------------------------------------------
// Kho chung (material_stores + RPC move_material_store – docs/sql/17_kho_chung.sql)
// ---------------------------------------------------------------------

// Mã lỗi khi CSDL chưa chạy migration 17 (chưa có bảng / hàm)
const NOT_MIGRATED = new Set(['42P01', 'PGRST205', 'PGRST202', '42883'])
export const STORE_NOT_MIGRATED = 'CSDL chưa có kho chung. Quản trị CSDL cần chạy file docs/sql/17_kho_chung.sql trên Supabase.'

// Kho chung: { id, project_id, name } | null (chưa tạo) | { missing: true } (chưa chạy migration)
export async function fetchCentralStore() {
  const { data, error } = await supabase.from('material_stores').select('id, project_id, name').eq('kind', 'central').maybeSingle()
  if (error) {
    if (NOT_MIGRATED.has(error.code)) return { missing: true }
    throw error
  }
  return data
}

// direction: 'from_store' (công trình thiếu, lấy từ kho chung) | 'to_store' (công trình dư, trả về kho chung)
// Một giao dịch: tự thêm vật tư vào kho bên nhận nếu chưa có + chứng từ chuyển + phiếu xuất / nhập.
export async function moveMaterialStore({ projectId, materialId, direction, quantity, date, note }) {
  unwrap(
    await supabase.rpc('move_material_store', {
      p_project: projectId,
      p_material: materialId,
      p_direction: direction,
      p_quantity: quantity,
      p_date: date,
      p_note: note || null,
    }),
    { PGRST202: STORE_NOT_MIGRATED, 42883: STORE_NOT_MIGRATED },
  )
}
