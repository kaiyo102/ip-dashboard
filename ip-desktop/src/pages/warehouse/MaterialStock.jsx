// Màn hình "Kho vật tư": tồn kho từng công trình, danh mục vật tư, chuyển kho, đề xuất mua.
import { useState } from 'react'
import { ArrowLeftRight, BookOpen, Boxes, RefreshCw, ShoppingCart, Warehouse } from 'lucide-react'
import StockTable from '../../components/warehouse/StockTable'
import { ErrorBanner, Tabs, useToast } from '../../components/ui'
import { useAsync } from '../../hooks/useAsync'
import { useModulePermissions } from '../../hooks/permissions'
import { useCentralStore, useWarehouseLookups } from '../../hooks/warehouse'
import { fetchCatalog } from '../../services/warehouse'
import CatalogTab from './CatalogTab'
import TransfersTab from './TransfersTab'
import PurchaseTab from './PurchaseTab'
import '../../assets/css/warehouse.css'

export default function MaterialStock({ params }) {
  const perm = useModulePermissions('materials')
  const lookups = useWarehouseLookups()
  const catalog = useAsync(fetchCatalog, [])
  const [toast, showToast] = useToast()
  const [tab, setTab] = useState(params?.tab || 'stock')
  const [projectId, setProjectId] = useState(params?.projectId || null)
  const central = useCentralStore()

  const noAccess = !perm.loading && !perm.error && !perm.can('select')
  const tabProps = { lookups, perm, catalog, projectId, setProjectId, showToast }

  return (
    <div className="dashboard ui-page">
      {toast}
      <div className="page-heading">
        <div>
          <p className="date-line">Kho · Kho vật tư</p>
          <h1>Kho vật tư</h1>
        </div>
        <div className="heading-actions">
          <button
            type="button"
            className="export-button"
            onClick={() => {
              lookups.reloadAll()
              catalog.reload()
            }}
          >
            <RefreshCw size={15} /> Tải lại
          </button>
          {central.store && (
            <button
              type="button"
              className="export-button"
              title="Xem tồn kho chung của công ty"
              onClick={() => {
                setTab('stock')
                setProjectId(central.store.project_id)
              }}
            >
              <Warehouse size={15} /> {central.store.name}
            </button>
          )}
        </div>
      </div>

      {noAccess && <ErrorBanner message="Tài khoản chưa được cấp quyền xem module Vật tư / Kho. Liên hệ quản trị viên." />}
      <ErrorBanner message={lookups.error} onRetry={lookups.reloadAll} />

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'stock', label: 'Tồn kho công trình', icon: Boxes },
          { value: 'catalog', label: 'Danh mục vật tư', icon: BookOpen },
          { value: 'transfers', label: 'Chuyển kho', icon: ArrowLeftRight },
          { value: 'purchase', label: 'Đề xuất mua', icon: ShoppingCart },
        ]}
      />

      {tab === 'stock' && <StockTable {...tabProps} onlyAlerts={params?.onlyAlerts} />}
      {tab === 'catalog' && <CatalogTab {...tabProps} />}
      {tab === 'transfers' && <TransfersTab {...tabProps} />}
      {tab === 'purchase' && <PurchaseTab {...tabProps} />}
    </div>
  )
}
