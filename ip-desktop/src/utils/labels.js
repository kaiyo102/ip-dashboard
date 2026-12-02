// src/utils/labels.js
// Tên tiếng Việt của các giá trị mã trong CSDL (check constraint) + cách hiển thị tên.

// projects.status
export const PROJECT_STATUS = {
  preparing: 'Chuẩn bị',
  in_progress: 'Đang thi công',
  paused: 'Tạm dừng',
  completed: 'Hoàn thành',
  cancelled: 'Huỷ',
}
// Màu nhãn trạng thái (class ui-badge)
export const PROJECT_STATUS_TONE = {
  preparing: 'gray',
  in_progress: 'blue',
  paused: 'amber',
  completed: 'green',
  cancelled: 'red',
}
// Công trình "đang theo dõi" = chưa kết thúc
export const ACTIVE_STATUSES = ['preparing', 'in_progress', 'paused']

// projects.project_type
export const PROJECT_TYPE = {
  construction: 'Thi công',
  design_consulting: 'Tư vấn thiết kế',
  supervision: 'Giám sát',
}
// Tiền tố gợi ý mã công trình theo mảng
export const PROJECT_CODE_PREFIX = {
  construction: 'CT',
  design_consulting: 'TK',
  supervision: 'GS',
}

// projects.contract_status
export const CONTRACT_STATUS = {
  signed: 'Đã ký HĐ',
  unsigned_working: 'Chưa ký – làm trước',
}

// project_members.member_role
export const MEMBER_ROLE = {
  manager: 'Chỉ huy trưởng',
  site_engineer: 'Cán bộ kỹ thuật',
  storekeeper: 'Thủ kho',
  designer: 'Thiết kế',
  supervisor: 'Giám sát',
  accountant: 'Kế toán',
  member: 'Thành viên',
}

export function projectLabel(project) {
  if (!project) return '—'
  return project.code ? `${project.code} · ${project.name}` : project.name
}

export function employeeLabel(employee) {
  if (!employee) return ''
  return employee.title_prefix ? `${employee.title_prefix} ${employee.full_name}` : employee.full_name
}
