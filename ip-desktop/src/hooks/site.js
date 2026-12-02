// src/hooks/site.js
// Hook dùng chung cho các màn hình Hiện trường.
//
//   useSiteLookups()            công trình, nhân sự, nhân sự của người đang đăng nhập
//   useSiteProject(params, lookups, filter?)  công trình đang xem (nhớ trên máy, dùng chung mọi trang Hiện trường)
//   useSiteModule(name, guesses)  quyền của module khi chưa chắc mã module trong CSDL

import { useMemo, useState } from 'react'
import { useAsync } from './useAsync.js'
import { fetchEmployees, fetchMyContext, fetchMyPermissions, fetchProjects } from '../services/common.js'
import { fetchModules } from '../services/site.js'
import { fetchCentralStore } from '../services/warehouse.js'
import { normalize } from '../utils/format.js'

const byId = (rows) => new Map((rows || []).map((r) => [r.id, r]))

export function useSiteLookups() {
  const projects = useAsync(fetchProjects, [])
  // Lấy cả nhân sự đã nghỉ để vẫn hiện tên trong phiếu / biên bản cũ
  const employees = useAsync(() => fetchEmployees({ includeTerminated: true }), [])
  const context = useAsync(fetchMyContext, [])
  // "Công trình kho" của kho chung không phải công trường -> ẩn khỏi các màn hình Hiện trường
  const store = useAsync(fetchCentralStore, [])
  const storeProjectId = store.data?.project_id || null

  const { reload: reloadProjects } = projects
  const { reload: reloadEmployees } = employees

  return useMemo(() => {
    const allEmployees = employees.data || []
    return {
      loading: projects.loading || employees.loading || store.loading,
      error: projects.error || employees.error,
      projects: (projects.data || []).filter((p) => p.id !== storeProjectId),
      projectById: byId(projects.data),
      employees: allEmployees.filter((e) => e.employment_status !== 'terminated'),
      employeeById: byId(allEmployees),
      myEmployeeId: context.data?.employee?.id || null,
      reload: () => {
        reloadProjects()
        reloadEmployees()
      },
    }
  }, [projects.data, projects.loading, projects.error, employees.data, employees.loading, employees.error, context.data, store.loading, storeProjectId, reloadProjects, reloadEmployees])
}

// ---------------------------------------------------------------------
// Công trình đang xem
// ---------------------------------------------------------------------
const LAST_PROJECT_KEY = 'site:project'

function readLastProject() {
  try {
    return localStorage.getItem(LAST_PROJECT_KEY)
  } catch {
    return null
  }
}

function saveLastProject(id) {
  try {
    if (id) localStorage.setItem(LAST_PROJECT_KEY, id)
    else localStorage.removeItem(LAST_PROJECT_KEY)
  } catch {
    // localStorage bị chặn: chỉ mất tính năng nhớ công trình
  }
}

// Trả về { projectId, project, projects, selectProject }.
// filter(project) -> true: chỉ các công trình phù hợp trang (VD Thiết kế mẫu chỉ dự án tư vấn thiết kế).
// Không có công trình đã chọn (hoặc không còn xem được) -> công trình đang thi công đầu tiên.
export function useSiteProject(params, lookups, filter) {
  const [chosenId, setChosenId] = useState(() => params?.projectId || readLastProject())

  const projects = useMemo(() => (filter ? lookups.projects.filter(filter) : lookups.projects), [lookups.projects, filter])

  const projectId = useMemo(() => {
    if (chosenId && (lookups.loading || projects.some((p) => p.id === chosenId))) return chosenId
    return (projects.find((p) => p.status === 'in_progress') || projects[0])?.id || null
  }, [chosenId, projects, lookups.loading])

  function selectProject(id) {
    setChosenId(id)
    saveLastProject(id)
  }

  return { projectId, project: lookups.projectById.get(projectId), projects, selectProject }
}

// ---------------------------------------------------------------------
// Quyền theo module
// ---------------------------------------------------------------------
// Mã module của các màn hình Hiện trường chưa được ghi trong tài liệu CSDL nên tìm theo thứ tự:
//   1. mã đoán trước (guesses) có trong bảng modules hoặc trong quyền của người dùng
//   2. module có tên trùng tên màn hình (không phân biệt dấu / hoa thường)
//   3. mã khớp mẫu pattern (RegExp), VD /survey/ cho Khảo sát cải tạo
// Không tìm ra (VD RLS không cho đọc bảng modules) -> unknown = true: hiện nút thao tác
// và để CSDL (RLS) quyết định; CSDL từ chối thì toMessage() báo "không có quyền".
export function useSiteModule(name, guesses = [], pattern = null) {
  const modules = useAsync(fetchModules, [])
  const grantsQuery = useAsync(fetchMyPermissions, [])
  const guessKey = guesses.join(',')
  const patternKey = pattern ? pattern.source : ''

  return useMemo(() => {
    const list = modules.data || []
    const allGrants = grantsQuery.data || []
    const known = new Set([...list.map((m) => m.code), ...allGrants.map((g) => g.module_code)])
    const re = patternKey ? new RegExp(patternKey) : null
    const code =
      guessKey.split(',').find((g) => g && known.has(g)) ||
      list.find((m) => normalize(m.name) === normalize(name))?.code ||
      (re && [...known].find((c) => re.test(c))) ||
      null

    const loading = modules.loading || grantsQuery.loading
    const unknown = !loading && !code
    const grants = allGrants.filter((g) => g.module_code === code)
    const can = (action) => unknown || grants.some((g) => g.action === action)
    const canAll = (action) => unknown || grants.some((g) => g.action === action && g.scope === 'all')
    return { code, loading, unknown, error: grantsQuery.error, can, canAll, grants }
  }, [modules.data, modules.loading, grantsQuery.data, grantsQuery.loading, grantsQuery.error, name, guessKey, patternKey])
}
