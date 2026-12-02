// Màn hình "Kho vật tư": tồn kho từng công trình, danh mục vật tư, chuyển kho, đề xuất mua.
import { useMemo, useState } from 'react'
import { ArrowLeftRight, BookOpen, Boxes, Download, PackageMinus, PackagePlus, Pencil, Plus, RefreshCw, Search, ShoppingCart, Trash2 } from 'lucide-react'
import MovementDialog from '../../components/warehouse/MovementDialog'
import ProjectMaterialDialog from '../../components/warehouse/ProjectMaterialDialog'
import { Badge, ErrorBanner, Modal, ProjectSelect, TableState, Tabs, UsageBar, useToast } from '../../components/ui'
import { useAsync } from '../../hooks/useAsync'
import { useModulePermissions } from '../../hooks/permissions'
import { avgPrice, useWarehouseLookups } from '../../hooks/warehouse'
import { projectLabel } from '../../utils/labels'
import { toMessage } from '../../hooks/errors'
import { deleteProjectMaterial, fetchCatalog, fetchProjectMaterial } from '../../services/warehouse'
import { csvNumber, downloadCsv, fmtMoney, fmtQty, matches, num } from '../../utils/format'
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

      {tab === 'stock' && <StockTab {...tabProps} onlyAlerts={params?.onlyAlerts} />}
      {tab === 'catalog' && <CatalogTab {...tabProps} />}
      {tab === 'transfers' && <TransfersTab {...tabProps} />}
      {tab === 'purchase' && <PurchaseTab {...tabProps} />}
    </div>
  )
}

// ---------------------------------------------------------------------
// Tab "Tồn kho công trình" (v_material_stock + project_materials)
// ---------------------------------------------------------------------
function StockTab({ lookups, perm, catalog, projectId, setProjectId, showToast, onlyAlerts: initialOnlyAlerts }) {
  const [search, setSearch] = useState('')
  const [onlyAlerts, setOnlyAlerts] = useState(Boolean(initialOnlyAlerts))
  const [dialog, setDialog] = useState(null) // { kind: 'add' | 'edit' | 'receipt' | 'issue' | 'delete', row }
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')

  const rows = useMemo(
    () =>
      lookups.stock
        .filter((s) => !projectId || s.project_id === projectId)
        .filter((s) => !onlyAlerts || s.is_low || s.is_over_norm)
        .filter((s) => matches(`${s.material_name} ${s.norm_code || ''}`, search))
        .map((s) => ({ ...s, stockValue: Math.max(num(s.stock_qty), 0) * avgPrice(s), project: lookups.projectById.get(s.project_id) }))
        .sort((a, b) => (a.project?.name || '').localeCompare(b.project?.name || '', 'vi') || a.material_name.localeCompare(b.material_name, 'vi')),
    [lookups.stock, lookups.projectById, projectId, onlyAlerts, search],
  )
  const totals = rows.reduce(
    (acc, r) => ({ value: acc.value + r.stockValue, receipt: acc.receipt + num(r.receipt_value), low: acc.low + (r.is_low ? 1 : 0), over: acc.over + (r.is_over_norm ? 1 : 0) }),
    { value: 0, receipt: 0, low: 0, over: 0 },
  )
  const usedMaterialIds = useMemo(
    () => new Set(lookups.stock.filter((s) => s.project_id === projectId).map((s) => s.material_id)),
    [lookups.stock, projectId],
  )
  const project = lookups.projectById.get(projectId)
  const showProject = !projectId

  function afterChange(message) {
    setDialog(null)
    lookups.reloadStock()
    showToast(message)
  }

  // NCC chính, ghi chú chỉ có ở bảng project_materials -> đọc lại dòng đó trước khi sửa
  async function openEdit(row) {
    try {
      const detail = await fetchProjectMaterial(row.project_material_id)
      setDialog({ kind: 'edit', row: { ...row, ...detail } })
    } catch (err) {
      showToast(toMessage(err), 'error')
    }
  }

  async function confirmDelete() {
    setDeleting(true)
    setDeleteError('')
    try {
      await deleteProjectMaterial(dialog.row.project_material_id)
      setDeleting(false)
      afterChange(`Đã xoá ${dialog.row.material_name} khỏi công trình.`)
    } catch (err) {
      setDeleteError(toMessage(err))
      setDeleting(false)
    }
  }

  function exportCsv() {
    downloadCsv(
      `ton-kho_${project?.code || project?.name || 'tat-ca'}`,
      ['Công trình', 'Vật tư', 'Mã dự toán', 'ĐVT', 'Định mức', 'Đã nhập', 'Đã dùng', 'Tồn', 'Tồn tối thiểu', '% dùng định mức', 'Đơn giá BQ', 'Giá trị tồn', 'Cảnh báo'],
      rows.map((r) => [
        projectLabel(r.project),
        r.material_name,
        r.norm_code || '',
        r.unit,
        csvNumber(r.plan_qty),
        csvNumber(r.receipt_qty),
        csvNumber(r.used_qty),
        csvNumber(r.stock_qty),
        csvNumber(r.min_stock),
        csvNumber(r.usage_pct),
        csvNumber(Math.round(avgPrice(r))),
        csvNumber(Math.round(r.stockValue)),
        [r.is_low && 'Tồn thấp', r.is_over_norm && 'Vượt định mức'].filter(Boolean).join(', '),
      ]),
    )
  }

  const colCount = showProject ? 12 : 11

  return (
    <section className="panel">
      <div className="ui-toolbar">
        <ProjectSelect projects={lookups.projects} value={projectId} onChange={setProjectId} allLabel="Tất cả công trình" />
        <label className="ui-search">
          <Search size={15} />
          <input type="search" placeholder="Tìm vật tư, mã dự toán..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <label className="ui-check">
          <input type="checkbox" checked={onlyAlerts} onChange={(e) => setOnlyAlerts(e.target.checked)} />
          Chỉ vật tư cần chú ý
        </label>
        <div className="ui-toolbar-right">
          {perm.can('export') && (
            <button type="button" className="ui-btn ghost" onClick={exportCsv} disabled={!rows.length}>
              <Download size={15} /> CSV
            </button>
          )}
          {perm.can('insert') && (
            <button
              type="button"
              className="ui-btn primary"
              disabled={!projectId}
              title={projectId ? undefined : 'Chọn một công trình trước'}
              onClick={() => setDialog({ kind: 'add' })}
            >
              <Plus size={15} /> Thêm vật tư
            </button>
          )}
        </div>
      </div>

      <div className="ui-summary">
        <span>
          <b>{rows.length}</b> vật tư
        </span>
        <span>
          Giá trị tồn <b>{fmtMoney(totals.value)} đ</b>
        </span>
        <span>
          Đã nhập <b>{fmtMoney(totals.receipt)} đ</b>
        </span>
        {totals.low > 0 && <Badge tone="amber">{totals.low} tồn thấp</Badge>}
        {totals.over > 0 && <Badge tone="red">{totals.over} vượt định mức</Badge>}
      </div>

      <div className="table-scroll">
        <table className="ui-table">
          <thead>
            <tr>
              {showProject && <th>Công trình</th>}
              <th>Vật tư</th>
              <th className="num">Định mức</th>
              <th className="num">Đã nhập</th>
              <th className="num">Đã dùng</th>
              <th className="num">Tồn kho</th>
              <th className="num">Tối thiểu</th>
              <th>Dùng định mức</th>
              <th className="num">Đơn giá BQ</th>
              <th className="num">Giá trị tồn</th>
              <th>Cảnh báo</th>
              <th aria-label="Thao tác" />
            </tr>
          </thead>
          <tbody>
            <TableState colSpan={colCount} loading={lookups.loading && !lookups.stock.length} empty={!lookups.loading && rows.length === 0}>
              {projectId ? 'Công trình chưa có vật tư phù hợp.' : 'Không có vật tư phù hợp.'}
            </TableState>
            {rows.map((r) => (
              <tr key={r.project_material_id}>
                {showProject && (
                  <td className="ui-cell-project" title={projectLabel(r.project)}>
                    {r.project?.name || '—'}
                  </td>
                )}
                <td>
                  <strong>{r.material_name}</strong>
                  <span className="sub">
                    {r.unit}
                    {r.norm_code ? ` · ${r.norm_code}` : ''}
                  </span>
                </td>
                <td className="num">{fmtQty(r.plan_qty)}</td>
                <td className="num">{fmtQty(r.receipt_qty)}</td>
                <td className="num">{fmtQty(r.used_qty)}</td>
                <td className={`num strong ${r.is_low ? 'text-danger' : ''}`}>{fmtQty(r.stock_qty)}</td>
                <td className="num muted">{num(r.min_stock) > 0 ? fmtQty(r.min_stock) : '—'}</td>
                <td>{num(r.plan_qty) > 0 ? <UsageBar pct={r.usage_pct} /> : <span className="muted">Chưa có định mức</span>}</td>
                <td className="num">{fmtMoney(avgPrice(r))}</td>
                <td className="num strong">{fmtMoney(r.stockValue)}</td>
                <td>
                  {r.is_low && <Badge tone="amber">Tồn thấp</Badge>}
                  {r.is_over_norm && <Badge tone="red">Vượt ĐM</Badge>}
                  {!r.is_low && !r.is_over_norm && <span className="muted">—</span>}
                </td>
                <td className="ui-actions">
                  {perm.can('insert') && (
                    <>
                      <button type="button" className="ui-icon-btn" title="Nhập kho" onClick={() => setDialog({ kind: 'receipt', row: r })}>
                        <PackagePlus size={15} />
                      </button>
                      <button
                        type="button"
                        className="ui-icon-btn"
                        title="Xuất kho"
                        disabled={num(r.stock_qty) <= 0}
                        onClick={() => setDialog({ kind: 'issue', row: r })}
                      >
                        <PackageMinus size={15} />
                      </button>
                    </>
                  )}
                  {perm.can('update') && (
                    <button
                      type="button"
                      className="ui-icon-btn"
                      title="Sửa định mức, đơn giá..."
                      onClick={() => openEdit(r)}
                    >
                      <Pencil size={15} />
                    </button>
                  )}
                  {perm.can('delete') && (
                    <button
                      type="button"
                      className="ui-icon-btn danger"
                      title="Xoá khỏi công trình (chỉ khi chưa có phiếu kho)"
                      disabled={num(r.receipt_qty) > 0 || num(r.issue_qty) > 0}
                      onClick={() => {
                        setDeleteError('')
                        setDialog({ kind: 'delete', row: r })
                      }}
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!projectId && perm.can('insert') && <p className="ui-footnote">Chọn một công trình để thêm vật tư mới vào công trình đó.</p>}

      {(dialog?.kind === 'add' || dialog?.kind === 'edit') && (
        <ProjectMaterialDialog
          projectId={projectId}
          projectName={projectLabel(dialog.kind === 'edit' ? dialog.row.project : project)}
          editing={dialog.kind === 'edit' ? dialog.row : null}
          catalog={catalog.data || []}
          usedMaterialIds={usedMaterialIds}
          suppliers={lookups.suppliers}
          canCreateCatalog={perm.can('insert')}
          onClose={() => setDialog(null)}
          onSaved={() => {
            if (dialog.kind === 'add') catalog.reload()
            afterChange(dialog.kind === 'add' ? 'Đã thêm vật tư vào công trình.' : 'Đã lưu thay đổi.')
          }}
        />
      )}

      {(dialog?.kind === 'receipt' || dialog?.kind === 'issue') && (
        <MovementDialog
          type={dialog.kind}
          lookups={lookups}
          defaultProjectId={dialog.row.project_id}
          defaultProjectMaterialId={dialog.row.project_material_id}
          onClose={() => setDialog(null)}
          onSaved={() => afterChange(dialog.kind === 'receipt' ? 'Đã ghi phiếu nhập kho.' : 'Đã ghi phiếu xuất kho.')}
        />
      )}

      {dialog?.kind === 'delete' && (
        <Modal
          title="Xoá vật tư khỏi công trình"
          onClose={() => setDialog(null)}
          footer={
            <>
              <button type="button" className="ui-btn ghost" onClick={() => setDialog(null)} disabled={deleting}>
                Đóng
              </button>
              <button type="button" className="ui-btn danger" onClick={confirmDelete} disabled={deleting}>
                {deleting ? 'Đang xoá...' : 'Xoá'}
              </button>
            </>
          }
        >
          <p className="ui-note">
            Xoá <b>{dialog.row.material_name}</b> khỏi danh sách vật tư của <b>{dialog.row.project?.name}</b>? Vật tư vẫn còn trong danh mục chung.
          </p>
          <ErrorBanner message={deleteError} />
        </Modal>
      )}
    </section>
  )
}
