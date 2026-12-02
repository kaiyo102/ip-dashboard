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

// profiles.account_status
export const ACCOUNT_STATUS = {
  pending: 'Chờ duyệt',
  active: 'Hoạt động',
  locked: 'Tạm khoá',
  disabled: 'Vô hiệu hoá',
}
export const ACCOUNT_STATUS_TONE = {
  pending: 'amber',
  active: 'green',
  locked: 'red',
  disabled: 'gray',
}

// permissions.action – thứ tự cột trong ma trận phân quyền
export const PERMISSION_ACTIONS = [
  ['select', 'Xem'],
  ['insert', 'Thêm'],
  ['update', 'Sửa'],
  ['delete', 'Xoá / huỷ'],
  ['approve', 'Duyệt'],
  ['export', 'Xuất file'],
  ['view_report', 'Xem báo cáo'],
]

// role_permissions.scope – phạm vi dữ liệu của quyền
export const PERMISSION_SCOPE = {
  all: 'Toàn công ty',
  department: 'Phòng ban',
  assigned: 'Được phân công',
  own: 'Tự tạo',
}
// Nhãn ngắn trong ô ma trận
export const PERMISSION_SCOPE_SHORT = {
  all: 'Toàn CT',
  department: 'Phòng',
  assigned: 'Phân công',
  own: 'Tự tạo',
}
