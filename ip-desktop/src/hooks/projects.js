// src/hooks/projects.js
// Dữ liệu tra cứu cho trang Công trình: đối tác (chủ đầu tư), phòng ban, nhân sự,
// và phòng ban của người đang đăng nhập (mặc định khi tạo công trình).

import { useMemo } from 'react'
import { useAsync } from './useAsync.js'
import { fetchDepartments, fetchEmployees, fetchMyContext, fetchPartners } from '../services/common.js'

const byId = (rows) => new Map((rows || []).map((r) => [r.id, r]))

export function useProjectLookups() {
  const partners = useAsync(fetchPartners, [])
  const departments = useAsync(fetchDepartments, [])
  // Lấy cả nhân sự đã nghỉ để vẫn hiện tên trong lịch sử / phân công cũ
  const employees = useAsync(() => fetchEmployees({ includeTerminated: true }), [])
  const context = useAsync(fetchMyContext, [])

  const { reload: reloadPartners } = partners
  const { reload: reloadDepartments } = departments
  const { reload: reloadEmployees } = employees

  return useMemo(() => {
    const allEmployees = employees.data || []
    return {
      loading: partners.loading || departments.loading || employees.loading,
      error: partners.error || departments.error || employees.error,
      clients: (partners.data || []).filter((p) => p.is_client && p.is_active),
      partnerById: byId(partners.data),
      departments: (departments.data || []).filter((d) => d.is_active),
      departmentById: byId(departments.data),
      employees: allEmployees.filter((e) => e.employment_status !== 'terminated'),
      employeeById: byId(allEmployees),
      myDepartmentId: context.data?.department?.id || null,
      reload: () => {
        reloadPartners()
        reloadDepartments()
        reloadEmployees()
      },
    }
  }, [
    partners.data, partners.loading, partners.error,
    departments.data, departments.loading, departments.error,
    employees.data, employees.loading, employees.error,
    context.data, reloadPartners, reloadDepartments, reloadEmployees,
  ])
}
