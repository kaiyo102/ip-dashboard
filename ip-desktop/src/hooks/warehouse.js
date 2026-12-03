// src/hooks/warehouse.js
// Dữ liệu tra cứu dùng chung cho các màn hình Kho: công trình, nhân sự, nhà cung cấp
// và tồn kho mọi công trình (để biết project_material_id là vật tư gì, của công trình nào).

import { useMemo } from 'react'
import { useAsync } from './useAsync.js'
import { fetchEmployees, fetchPartners, fetchProjects } from '../services/common.js'
import { fetchCentralStore, fetchStock } from '../services/warehouse.js'

// Nhà cung cấp còn giao dịch
const fetchSuppliers = async () => (await fetchPartners()).filter((p) => p.is_supplier && p.is_active)

// Đơn giá bình quân nhập của một dòng v_material_stock (chưa nhập thì lấy đơn giá dự toán)
export function avgPrice(stockRow) {
  if (!stockRow) return 0
  const qty = Number(stockRow.receipt_qty)
  return qty > 0 ? Number(stockRow.receipt_value) / qty : Number(stockRow.estimate_unit_price)
}

const byId = (rows) => new Map((rows || []).map((r) => [r.id, r]))

// options.stock = false: không tải tồn kho (màn hình không cần)
export function useWarehouseLookups({ stock = true } = {}) {
  const projects = useAsync(fetchProjects, [])
  const employees = useAsync(fetchEmployees, [])
  const suppliers = useAsync(fetchSuppliers, [])
  const stockRows = useAsync(() => (stock ? fetchStock() : []), [stock])

  const loading = projects.loading || employees.loading || suppliers.loading || stockRows.loading
  const error = projects.error || stockRows.error || employees.error || suppliers.error
  // reload() của useAsync ổn định (useCallback) nên có thể đưa vào deps
  const { reload: reloadProjects } = projects
  const { reload: reloadEmployees } = employees
  const { reload: reloadSuppliers } = suppliers
  const { reload: reloadStock } = stockRows

  return useMemo(() => {
    const stockList = stockRows.data || []
    return {
      loading,
      error,
      projects: projects.data || [],
      employees: employees.data || [],
      suppliers: suppliers.data || [],
      stock: stockList,
      projectById: byId(projects.data),
      employeeById: byId(employees.data),
      supplierById: byId(suppliers.data),
      stockByPm: new Map(stockList.map((r) => [r.project_material_id, r])),
      reloadStock,
      reloadAll: () => {
        reloadProjects()
        reloadEmployees()
        reloadSuppliers()
        reloadStock()
      },
    }
  }, [loading, error, projects.data, employees.data, suppliers.data, stockRows.data, reloadProjects, reloadEmployees, reloadSuppliers, reloadStock])
}

// Kho chung của công ty: { store, missing, loading, error, reload }
//   store   = { id, project_id, name } hoặc null
//   missing = true khi CSDL chưa chạy migration kho chung
export function useCentralStore() {
  const query = useAsync(fetchCentralStore, [])
  const data = query.data
  return {
    store: data && !data.missing ? data : null,
    missing: Boolean(data?.missing),
    loading: query.loading,
    error: query.error,
    reload: query.reload,
  }
}
