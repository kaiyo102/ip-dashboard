// src/utils/siteLabels.js
// Tên tiếng Việt các giá trị mã (check constraint) của nhóm Hiện trường:
// CCDC & máy, Giám sát, Khảo sát cải tạo, Thiết kế mẫu (xem docs/BaoCao_CSDL_ip_database.xlsx).

// tools.kind
export const TOOL_KIND = {
  hand_tool: 'CCDC',
  machine: 'Máy thi công',
  measuring: 'Thiết bị đo, thí nghiệm',
  ppe: 'Bảo hộ lao động',
}

// tools.condition
export const TOOL_CONDITION = {
  good: 'Tốt',
  needs_maintenance: 'Cần bảo dưỡng',
  broken: 'Hỏng',
  lost: 'Mất',
}
export const TOOL_CONDITION_TONE = { good: 'green', needs_maintenance: 'amber', broken: 'red', lost: 'gray' }

// tool_handovers.return_condition
export const RETURN_CONDITION = { good: 'Tốt', damaged: 'Hư hỏng', lost: 'Mất' }
export const RETURN_CONDITION_TONE = { good: 'green', damaged: 'amber', lost: 'red' }

// inspections.kind
export const INSPECTION_KIND = {
  site_check: 'Kiểm tra hiện trường',
  material_acceptance: 'Nghiệm thu vật liệu',
  work_acceptance: 'Nghiệm thu công việc',
  stage_acceptance: 'Nghiệm thu giai đoạn',
  completion_acceptance: 'Nghiệm thu hoàn thành',
}

// inspections.result
export const INSPECTION_RESULT = { pass: 'Đạt', conditional: 'Đạt có điều kiện', fail: 'Không đạt' }
export const INSPECTION_RESULT_TONE = { pass: 'green', conditional: 'amber', fail: 'red' }

// inspections.fix_status
export const FIX_STATUS = { na: 'Không cần', open: 'Chưa khắc phục', fixed: 'Đã khắc phục' }
export const FIX_STATUS_TONE = { na: 'gray', open: 'amber', fixed: 'green' }

// Cạnh tường / phía (survey_openings.side, survey_walls.side, survey_rooms.anchor_side)
export const SIDE = { front: 'Trước', back: 'Sau', left: 'Trái', right: 'Phải' }
export const ANCHOR_SIDE = { right: 'Bên phải', back: 'Phía sau', left: 'Bên trái', front: 'Phía trước' }

// survey_openings.kind
export const OPENING_KIND = { door: 'Cửa đi', window: 'Cửa sổ', rolling_door: 'Cửa cuốn', opening: 'Lỗ mở' }

// survey_openings.action
export const OPENING_ACTION = { keep: 'Giữ nguyên', replace: 'Thay mới', new: 'Làm mới', seal: 'Bịt lại' }
export const OPENING_ACTION_TONE = { keep: 'gray', replace: 'amber', new: 'green', seal: 'red' }

// survey_walls.kind
export const WALL_KIND = { demolish: 'Phá dỡ', build: 'Xây mới' }
export const WALL_KIND_TONE = { demolish: 'red', build: 'green' }

// survey_items.unit
export const SURVEY_UNITS = ['m²', 'm', 'm³', 'cái', 'bộ', 'điểm', 'gói']

// survey_items.source
export const SURVEY_ITEM_SOURCE = { manual: 'Nhập tay', auto_walls: 'Tạo từ tường-cửa', quick_room: 'Tính nhanh theo phòng' }
