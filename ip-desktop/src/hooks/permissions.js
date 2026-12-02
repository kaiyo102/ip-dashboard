// src/hooks/permissions.js
// Đọc quyền của người đang đăng nhập (RPC my_permissions) để ẩn / hiện nút thao tác.
//
//   const perm = useModulePermissions('materials')
//   perm.can('insert')     -> có quyền thêm ở bất kỳ phạm vi nào (toàn công ty / phòng / được phân công / tự tạo)
//   perm.canAll('update')  -> có quyền sửa phạm vi toàn công ty
//
// Đây chỉ là lớp giao diện: CSDL (RLS + trigger) vẫn là nơi quyết định cuối cùng,
// VD có quyền "insert" phạm vi "assigned" thì chỉ nhập kho được ở công trình được phân công.

import { useMemo } from 'react'
import { useAsync } from './useAsync.js'
import { fetchMyPermissions } from '../services/common.js'

export function useModulePermissions(moduleCode) {
  const { data, loading, error } = useAsync(fetchMyPermissions, [])

  return useMemo(() => {
    const grants = (data || []).filter((g) => g.module_code === moduleCode)
    const can = (action) => grants.some((g) => g.action === action)
    const canAll = (action) => grants.some((g) => g.action === action && g.scope === 'all')
    return { loading, error, can, canAll, grants }
  }, [data, loading, error, moduleCode])
}

export default useModulePermissions
