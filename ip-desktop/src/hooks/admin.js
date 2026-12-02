// src/hooks/admin.js
// Dữ liệu dùng chung cho trang Quản trị: tài khoản, vai trò, nhân sự, phòng ban
// và thông tin người đang đăng nhập (để chặn tự sửa mình, nhận biết quản trị hệ thống).

import { useMemo } from 'react'
import { useAsync } from './useAsync.js'
import { fetchAccounts, fetchRoles } from '../services/admin.js'
import { fetchDepartments, fetchEmployees, fetchMyContext } from '../services/common.js'

const byKey = (rows, key = 'id') => new Map((rows || []).map((r) => [r[key], r]))

export function useAdminData() {
  const accounts = useAsync(fetchAccounts, [])
  const roles = useAsync(fetchRoles, [])
  const employees = useAsync(() => fetchEmployees(), []) // nhân sự đang làm việc
  const departments = useAsync(fetchDepartments, [])
  const context = useAsync(fetchMyContext, [])

  const { reload: reloadAccounts } = accounts
  const { reload: reloadRoles } = roles
  const { reload: reloadEmployees } = employees

  return useMemo(() => {
    const accountList = accounts.data || []
    const roleList = roles.data || []
    const roleById = byKey(roleList)
    const myRoles = context.data?.roles || []
    return {
      loading: accounts.loading || roles.loading,
      error: accounts.error || roles.error || employees.error || departments.error,
      accounts: accountList,
      roles: roleList,
      roleById,
      roleByCode: byKey(roleList, 'code'),
      employees: employees.data || [],
      departments: (departments.data || []).filter((d) => d.is_active),
      departmentById: byKey(departments.data),
      myUserId: context.data?.user_id || null,
      myRoleCodes: myRoles,
      isSystemAdmin: myRoles.includes('system_admin'),
      // Nhân sự đã gắn với tài khoản nào: employee_id -> account
      accountByEmployee: new Map(accountList.filter((a) => a.employee_id).map((a) => [a.employee_id, a])),
      // Vai trò đang hiệu lực của một tài khoản
      rolesOf: (account) => (account?.grants || []).map((g) => roleById.get(g.role_id)).filter(Boolean),
      reloadAccounts,
      reloadRoles,
      reloadAll: () => {
        reloadAccounts()
        reloadRoles()
        reloadEmployees()
      },
    }
  }, [
    accounts.data, accounts.loading, accounts.error,
    roles.data, roles.loading, roles.error,
    employees.data, employees.error,
    departments.data, departments.error,
    context.data, reloadAccounts, reloadRoles, reloadEmployees,
  ])
}

// Tên hiển thị của tài khoản: hồ sơ nhân sự -> tên khi tạo -> email
export function accountName(account) {
  return account?.employee?.full_name || account?.display_name || account?.email || '(không tên)'
}

// Có vai trò đặc quyền (VD quản trị hệ thống) -> chỉ quản trị hệ thống được quản lý
export function isPrivilegedAccount(account, admin) {
  return admin.rolesOf(account).some((r) => r.is_privileged)
}

// Lý do không được quản lý tài khoản này (null = được phép). Khớp private.assert_can_manage_user.
export function manageBlockReason(account, admin, canManage) {
  if (!canManage) return 'Bạn không có quyền quản trị tài khoản'
  if (account.id === admin.myUserId) return 'Không được tự thay đổi tài khoản của chính mình'
  if (!admin.isSystemAdmin && isPrivilegedAccount(account, admin)) return 'Chỉ quản trị hệ thống được thay đổi tài khoản có vai trò đặc quyền'
  return null
}
