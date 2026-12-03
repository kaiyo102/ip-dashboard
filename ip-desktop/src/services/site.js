// src/services/site.js
// Tầng truy cập dữ liệu nhóm Hiện trường (Supabase): CCDC & máy, Giám sát,
// Khảo sát cải tạo, Thiết kế mẫu. (Vật tư hiện trường dùng services/warehouse.js.)
//
// Bảng dùng tới (xem docs/BaoCao_CSDL_ip_database.xlsx):
//   tools, tool_handovers                 CCDC & máy (trigger chặn giao vượt số lượng / máy hỏng / hết kiểm định)
//   inspections                           Biên bản giám sát / nghiệm thu, theo dõi khắc phục
//   surveys + survey_rooms / _openings / _walls / _photos / _items, survey_item_categories
//                                         Khảo sát cải tạo (xoá đợt khảo sát -> xoá kéo theo dữ liệu con)
//   design_options                        Phương án thiết kế mẫu (mỗi dự án tối đa 1 phương án được chọn)
//   attachments + Storage bucket "project-files"   File ảnh khảo sát
//
// Quy ước như services/warehouse.js: trả dữ liệu hoặc ném lỗi (hooks/errors.js -> toMessage()).
// Lệnh sửa / xoá kiểm tra số dòng bị ảnh hưởng: RLS chặn thì Supabase không báo lỗi mà chỉ
// không đụng dòng nào -> báo rõ cho người dùng thay vì báo "thành công".

import { supabase } from './supabase.js'
import { selectAll, unwrap } from './db.js'

const NOT_AFFECTED = 'Không thực hiện được: bạn không có quyền với bản ghi này hoặc bản ghi đã bị thay đổi. Vui lòng tải lại.'
const ROW_ERRORS = { PGRST116: NOT_AFFECTED }

// Lệnh delete / update không .single(): báo lỗi nếu không có dòng nào bị ảnh hưởng
function mustAffect(rows) {
  if (!rows || rows.length === 0) {
    const error = new Error(NOT_AFFECTED)
    error.userMessage = NOT_AFFECTED
    throw error
  }
  return rows
}

async function deleteById(table, id) {
  mustAffect(unwrap(await supabase.from(table).delete().eq('id', id).select('id')))
}

// ---------------------------------------------------------------------
// Module (để tìm mã quyền của từng màn hình)
// ---------------------------------------------------------------------

// [{ code, name, ui_tab }]; RLS không cho đọc thì trả [] (hooks/site.js tự đoán mã)
export async function fetchModules() {
  const { data, error } = await supabase.from('modules').select('code, name, ui_tab')
  return error ? [] : data || []
}

// ---------------------------------------------------------------------
// CCDC & máy (tools, tool_handovers)
// ---------------------------------------------------------------------

const TOOL_COLUMNS = 'id, asset_code, kind, name, spec, unit, total_qty, unit_cost, condition, inspection_due_on, note, updated_at, deleted_at'
const TOOL_ERRORS = { ...ROW_ERRORS, 23505: 'Mã tài sản đã tồn tại. Vui lòng dùng mã khác.' }

// disposed = true: chỉ CCDC đã thanh lý; false: chỉ CCDC đang sở hữu
export async function fetchTools({ disposed = false } = {}) {
  return selectAll((from, to) => {
    let q = supabase.from('tools').select(TOOL_COLUMNS)
    q = disposed ? q.not('deleted_at', 'is', null) : q.is('deleted_at', null)
    return q.order('name').order('id').range(from, to)
  })
}

export async function createTool(row) {
  return unwrap(await supabase.from('tools').insert(row).select(TOOL_COLUMNS).single(), TOOL_ERRORS)
}

export async function updateTool(id, patch) {
  return unwrap(await supabase.from('tools').update(patch).eq('id', id).select(TOOL_COLUMNS).single(), TOOL_ERRORS)
}

// Thanh lý (xoá mềm) / khôi phục
export async function setToolDisposed(id, disposed) {
  return updateTool(id, { deleted_at: disposed ? new Date().toISOString() : null })
}

const HANDOVER_COLUMNS =
  'id, project_id, tool_id, quantity, receiver_employee_id, giver_employee_id, handed_on, return_due_on, ' +
  'returned_on, return_condition, loss_settled, note, created_at'

// filters: { projectId, open: true = đang giữ (chưa trả) | false = đã trả | undefined = tất cả }
export async function fetchHandovers({ projectId, open } = {}) {
  return selectAll((from, to) => {
    let q = supabase.from('tool_handovers').select(HANDOVER_COLUMNS)
    if (projectId) q = q.eq('project_id', projectId)
    if (open === true) q = q.is('returned_on', null)
    if (open === false) q = q.not('returned_on', 'is', null)
    return q.order('handed_on', { ascending: false }).order('created_at', { ascending: false }).range(from, to)
  })
}

export async function createHandover(row) {
  return unwrap(await supabase.from('tool_handovers').insert(row).select(HANDOVER_COLUMNS).single(), ROW_ERRORS)
}

export async function updateHandover(id, patch) {
  return unwrap(await supabase.from('tool_handovers').update(patch).eq('id', id).select(HANDOVER_COLUMNS).single(), ROW_ERRORS)
}

export async function deleteHandover(id) {
  await deleteById('tool_handovers', id)
}

// ---------------------------------------------------------------------
// Giám sát / nghiệm thu (inspections)
// ---------------------------------------------------------------------

const INSPECTION_COLUMNS =
  'id, project_id, inspection_date, doc_no, kind, result, item, issue_text, fix_due_on, fix_status, ' +
  'fixed_on, fixed_by, created_at, created_by'

export async function fetchInspections(projectId) {
  return selectAll((from, to) =>
    supabase
      .from('inspections')
      .select(INSPECTION_COLUMNS)
      .eq('project_id', projectId)
      .order('inspection_date', { ascending: false })
      .order('created_at', { ascending: false })
      .range(from, to),
  )
}

export async function createInspection(row) {
  return unwrap(await supabase.from('inspections').insert(row).select(INSPECTION_COLUMNS).single(), ROW_ERRORS)
}

export async function updateInspection(id, patch) {
  return unwrap(await supabase.from('inspections').update(patch).eq('id', id).select(INSPECTION_COLUMNS).single(), ROW_ERRORS)
}

export async function deleteInspection(id) {
  await deleteById('inspections', id)
}

// Số biên bản kế tiếp trong công trình: BB-001, BB-002...
export async function suggestInspectionNo(projectId) {
  const rows = unwrap(
    await supabase.from('inspections').select('doc_no').eq('project_id', projectId).like('doc_no', 'BB-%'),
  )
  const max = rows.reduce((acc, r) => {
    const m = /^BB-(\d+)$/.exec(r.doc_no || '')
    return m ? Math.max(acc, Number(m[1])) : acc
  }, 0)
  return `BB-${String(max + 1).padStart(3, '0')}`
}

// ---------------------------------------------------------------------
// Khảo sát cải tạo (surveys + bảng con)
// ---------------------------------------------------------------------

const SURVEY_COLUMNS = 'id, project_id, name, survey_date, surveyor_employee_id, floor_count, note, created_at, updated_at'

export async function fetchSurveys(projectId) {
  return unwrap(
    await supabase
      .from('surveys')
      .select(SURVEY_COLUMNS)
      .eq('project_id', projectId)
      .order('survey_date', { ascending: false })
      .order('created_at', { ascending: false }),
  )
}

export async function createSurvey(row) {
  return unwrap(await supabase.from('surveys').insert(row).select(SURVEY_COLUMNS).single(), ROW_ERRORS)
}

export async function updateSurvey(id, patch) {
  return unwrap(await supabase.from('surveys').update(patch).eq('id', id).select(SURVEY_COLUMNS).single(), ROW_ERRORS)
}

// Xoá cả phòng, cửa, tường, ảnh, hạng mục của đợt (cascade trong CSDL)
export async function deleteSurvey(id) {
  await deleteById('surveys', id)
}

export async function fetchSurveyCategories() {
  return unwrap(await supabase.from('survey_item_categories').select('code, name, sort_order, is_active').order('sort_order'))
}

// Các bảng con của đợt khảo sát và cột đọc về
export const SURVEY_CHILDREN = {
  rooms: {
    table: 'survey_rooms',
    columns: 'id, survey_id, floor_no, name, pos_x, pos_y, width_m, depth_m, height_m, anchor_room_id, anchor_side, anchor_shift_m',
    order: ['floor_no', 'name'],
  },
  openings: {
    table: 'survey_openings',
    columns: 'id, survey_id, room_id, side, kind, offset_m, width_m, height_m, action',
    order: ['room_id', 'side'],
  },
  walls: {
    table: 'survey_walls',
    columns: 'id, survey_id, floor_no, kind, room_id, side, from_m, to_m, x1, y1, x2, y2, thickness_m, height_m, note',
    order: ['floor_no', 'kind'],
  },
  photos: {
    table: 'survey_photos',
    columns: 'id, survey_id, floor_no, room_id, attachment_id, pin_x, pin_y, note, created_at, attachments(object_path, original_name, mime_type, size_bytes)',
    order: ['floor_no', 'created_at'],
  },
  items: {
    table: 'survey_items',
    columns: 'id, survey_id, floor_no, room_id, category_code, description, quantity, unit, unit_price, amount, source, pushed_to_bid_at, created_at',
    order: ['floor_no', 'created_at'],
  },
}

// Toàn bộ dữ liệu một đợt khảo sát: { rooms, openings, walls, photos, items }
export async function fetchSurveyDetail(surveyId) {
  const entries = await Promise.all(
    Object.entries(SURVEY_CHILDREN).map(async ([key, def]) => {
      let q = supabase.from(def.table).select(def.columns).eq('survey_id', surveyId)
      for (const col of def.order) q = q.order(col)
      return [key, unwrap(await q)]
    }),
  )
  return Object.fromEntries(entries)
}

// kind: 'rooms' | 'openings' | 'walls' | 'photos' | 'items'. project_id phải khớp đợt khảo sát (khoá ngoại phức hợp)
export async function createSurveyChild(kind, row) {
  const def = SURVEY_CHILDREN[kind]
  return unwrap(await supabase.from(def.table).insert(row).select(def.columns).single(), ROW_ERRORS)
}

export async function updateSurveyChild(kind, id, patch) {
  const def = SURVEY_CHILDREN[kind]
  return unwrap(await supabase.from(def.table).update(patch).eq('id', id).select(def.columns).single(), ROW_ERRORS)
}

export async function deleteSurveyChild(kind, id) {
  await deleteById(SURVEY_CHILDREN[kind].table, id)
}

// Thêm nhiều hạng mục một lần (VD tính nhanh theo phòng) – ghi hết hoặc không ghi dòng nào
export async function createSurveyItems(rows) {
  return unwrap(await supabase.from('survey_items').insert(rows).select(SURVEY_CHILDREN.items.columns))
}

// ---------------------------------------------------------------------
// File đính kèm (attachments + Storage bucket project-files)
// ---------------------------------------------------------------------

const BUCKET = 'project-files'
export const MAX_FILE_BYTES = 52428800 // 50 MB – giới hạn của attachments.size_bytes

function newUuid() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID()
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16)
  })
}

// Tải file lên Storage rồi ghi dòng attachments. Đường dẫn theo quy ước của CSDL:
// <project_id>/<module>/<yyyy>/<uuid>.<ext>. Ghi attachments lỗi thì xoá file vừa tải.
export async function uploadProjectFile({ projectId, moduleCode, file, description }) {
  if (file.size > MAX_FILE_BYTES) {
    const error = new Error('File vượt quá 50 MB.')
    error.userMessage = error.message
    throw error
  }
  const ext = (/\.([a-z0-9]{2,5})$/i.exec(file.name)?.[1] || 'bin').toLowerCase()
  const path = `${projectId}/${moduleCode}/${new Date().getFullYear()}/${newUuid()}.${ext}`
  const mime = /^[a-z]+\/[a-z0-9.+-]+$/.test(file.type || '') ? file.type : 'application/octet-stream'

  unwrap(await supabase.storage.from(BUCKET).upload(path, file, { contentType: mime, upsert: false }))
  try {
    return unwrap(
      await supabase
        .from('attachments')
        .insert({
          bucket_id: BUCKET,
          object_path: path,
          project_id: projectId,
          module_code: moduleCode,
          original_name: file.name.slice(0, 255),
          mime_type: mime,
          size_bytes: file.size,
          description: description || null,
        })
        .select('id, object_path, original_name, mime_type, size_bytes')
        .single(),
    )
  } catch (err) {
    await supabase.storage.from(BUCKET).remove([path])
    throw err
  }
}

// { object_path: signedUrl } – link xem ảnh có hạn 1 giờ (bucket không công khai)
export async function signFileUrls(paths) {
  if (!paths.length) return {}
  const data = unwrap(await supabase.storage.from(BUCKET).createSignedUrls(paths, 3600))
  return Object.fromEntries(data.filter((d) => d.signedUrl).map((d) => [d.path, d.signedUrl]))
}

// Ẩn file (xoá mềm attachments). File vẫn còn trong Storage để giữ lịch sử.
export async function archiveAttachment(id) {
  unwrap(await supabase.from('attachments').update({ deleted_at: new Date().toISOString() }).eq('id', id))
}

// ---------------------------------------------------------------------
// Thiết kế mẫu (design_options)
// ---------------------------------------------------------------------

const DESIGN_COLUMNS = 'id, project_id, name, option_date, is_chosen, chosen_on, params, note, created_at, updated_at'

export async function fetchDesignOptions(projectId) {
  return unwrap(
    await supabase
      .from('design_options')
      .select(DESIGN_COLUMNS)
      .eq('project_id', projectId)
      .order('option_date', { ascending: false })
      .order('created_at', { ascending: false }),
  )
}

export async function createDesignOption(row) {
  return unwrap(await supabase.from('design_options').insert(row).select(DESIGN_COLUMNS).single(), ROW_ERRORS)
}

export async function updateDesignOption(id, patch) {
  return unwrap(await supabase.from('design_options').update(patch).eq('id', id).select(DESIGN_COLUMNS).single(), ROW_ERRORS)
}

export async function deleteDesignOption(id) {
  await deleteById('design_options', id)
}

// Đánh dấu phương án khách chọn. CSDL chỉ cho mỗi dự án 1 phương án được chọn
// -> bỏ chọn phương án cũ trước rồi mới chọn phương án mới.
export async function chooseDesignOption(projectId, optionId, chosenOn) {
  unwrap(
    await supabase
      .from('design_options')
      .update({ is_chosen: false, chosen_on: null })
      .eq('project_id', projectId)
      .eq('is_chosen', true)
      .neq('id', optionId),
  )
  return updateDesignOption(optionId, { is_chosen: true, chosen_on: chosenOn })
}
