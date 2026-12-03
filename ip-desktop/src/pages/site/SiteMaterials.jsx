// Màn hình "Hiện trường › Vật tư": vật tư của MỘT công trình, nhìn từ công trường
// (chỉ huy trưởng, thủ kho): tồn kho + định mức, nhập / xuất nhanh, phiếu gần đây, cảnh báo.
//
// Không có bảng riêng: dùng chung dữ liệu module "materials" với nhóm Kho
// (v_material_stock, project_materials, stock_movements – xem services/warehouse.js).
// Công trình đang xem được nhớ trên máy (localStorage) cho lần mở sau.
//
// Kho chung (material_stores): công trình thiếu -> lấy từ kho chung, dư -> trả về kho chung.
// Kho chung là một "công trình kho" nên bị ẩn khỏi ô chọn công trình ở đây.
import { useMemo, useState } from 'react'
import {
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpFromLine,
  ClipboardCheck,
  PackageMinus,
  PackagePlus,
  RefreshCw,
  ShoppingCart,
  SquareArrowDown,
  SquareArrowUp,
  Warehouse,
} from 'lucide-react'
import StatCard from '../../components/StatCard'
import StockTable from '../../components/warehouse/StockTable'
import MovementDialog from '../../components/warehouse/MovementDialog'
import StoreMoveDialog from '../../components/warehouse/StoreMoveDialog'
import { Badge, ErrorBanner, ProjectSelect, TableState, useToast } from '../../components/ui'
import { useAsync } from '../../hooks/useAsync'
import { useModulePermissions } from '../../hooks/permissions'
import { avgPrice, useCentralStore, useWarehouseLookups } from '../../hooks/warehouse'
import { PROJECT_STATUS, PROJECT_STATUS_TONE, employeeLabel } from '../../utils/labels'
import { fetchCatalog, fetchMovements, STOCKTAKE_PREFIX, STORE_NOT_MIGRATED } from '../../services/warehouse'
import { fmtDate, fmtMoneyShort, fmtQty, num } from '../../utils/format'
import '../../assets/css/warehouse.css'

const LAST_PROJECT_KEY = 'site-materials:project'
const RECENT_LIMIT = 15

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

export default function SiteMaterials({ params, onNavigate }) {
  const perm = useModulePermissions('materials')
  const lookups = useWarehouseLookups()
  const catalog = useAsync(fetchCatalog, [])
  const [toast, showToast] = useToast()
  const [chosenId, setChosenId] = useState(() => params?.projectId || readLastProject())
  const [creating, setCreating] = useState(null) // null | { type: 'receipt' | 'issue', pmId? }
  const [moving, setMoving] = useState(null) // null | { direction: 'from_store' | 'to_store', materialId? }
  const central = useCentralStore()
  const store = central.store
  const storeProjectId = store?.project_id || null

  // Công trình thi công (bỏ "công trình kho" của kho chung)
  const siteProjects = useMemo(() => lookups.projects.filter((p) => p.id !== storeProjectId), [lookups.projects, storeProjectId])

  // Tồn kho chung theo vật tư (material_id). Rỗng nếu chưa được xem kho chung.
  const storeStock = useMemo(
    () => new Map(lookups.stock.filter((s) => s.project_id === storeProjectId).map((s) => [s.material_id, s])),
    [lookups.stock, storeProjectId],
  )
  const storeInStock = [...storeStock.values()].filter((s) => num(s.stock_qty) > 0).length

  // Công trình đang xem: công trình đã chọn (nếu vẫn xem được), không thì công trình đang thi công đầu tiên
  const projectId = useMemo(() => {
    const list = siteProjects
    if (chosenId && (lookups.loading || central.loading || list.some((p) => p.id === chosenId))) return chosenId
    return (list.find((p) => p.status === 'in_progress') || list[0])?.id || null
  }, [chosenId, siteProjects, lookups.loading, central.loading])

  function selectProject(id) {
    setChosenId(id)
    saveLastProject(id)
  }

  const recent = useAsync(
    () => (projectId ? fetchMovements({ projectId, status: 'posted', limit: RECENT_LIMIT }) : null),
    [projectId],
  )

  const project = lookups.projectById.get(projectId)
  const canInsert = perm.can('insert')
  const noAccess = !perm.loading && !perm.error && !perm.can('select')

  // ---------- Số liệu + cảnh báo của công trình ----------
  const { stats, alerts } = useMemo(() => {
    const items = lookups.stock.filter((s) => s.project_id === projectId)
    let stockValue = 0
    let receiptValue = 0
    let needValue = 0
    for (const s of items) {
      stockValue += Math.max(num(s.stock_qty), 0) * avgPrice(s)
      receiptValue += num(s.receipt_value)
      needValue += num(s.need_to_buy_qty) * num(s.estimate_unit_price)
    }
    const inStock = items.filter((s) => num(s.stock_qty) > 0).length
    const noNorm = items.filter((s) => !(num(s.plan_qty) > 0)).length
    const low = items.filter((s) => s.is_low)
    const over = items.filter((s) => s.is_over_norm)

    return {
      stats: [
        { label: 'Vật tư công trình', value: String(items.length), note: `${inStock} còn tồn · ${noNorm} chưa có định mức` },
        { label: 'Giá trị tồn kho', value: fmtMoneyShort(stockValue), note: `Đã nhập ${fmtMoneyShort(receiptValue)}` },
        { label: 'Tồn dưới mức tối thiểu', value: String(low.length), note: low.length ? 'Cần nhập bổ sung' : 'Không có cảnh báo' },
        { label: 'Vượt định mức', value: String(over.length), note: `Cần mua thêm theo dự toán ≈ ${fmtMoneyShort(needValue)}` },
      ],
      alerts: [
        ...over.map((s) => ({
          key: `over-${s.project_material_id}`,
          level: 'red',
          title: `Vượt định mức: ${s.material_name}`,
          text: `Đã dùng ${fmtQty(s.used_qty)}/${fmtQty(s.plan_qty)} ${s.unit} (${fmtQty(s.usage_pct)}%)`,
        })),
        ...low.map((s) => {
          const inStore = num(storeStock.get(s.material_id)?.stock_qty)
          return {
            key: `low-${s.project_material_id}`,
            level: 'orange',
            title: `Tồn thấp: ${s.material_name}`,
            text: `Còn ${fmtQty(s.stock_qty)} ${s.unit}, tối thiểu ${fmtQty(s.min_stock)}${inStore > 0 ? ` · kho chung còn ${fmtQty(inStore)}` : ''}`,
            pmId: s.project_material_id,
            materialId: s.material_id,
            inStore,
          }
        }),
      ],
    }
  }, [lookups.stock, projectId, storeStock])

  // ---------- Phiếu gần đây ----------
  const recentRows = (recent.data || []).map((m) => {
    const pm = lookups.stockByPm.get(m.project_material_id)
    const handler = lookups.employeeById.get(m.handler_employee_id)
    return {
      ...m,
      materialName: pm?.material_name || '(vật tư không xem được)',
      unit: pm?.unit || '',
      counterpart: [lookups.supplierById.get(m.supplier_id)?.name, employeeLabel(handler), m.handler_name].filter(Boolean).join(' · '),
      isStocktake: (m.doc_no || '').startsWith(STOCKTAKE_PREFIX),
    }
  })

  function reloadAll() {
    lookups.reloadAll()
    catalog.reload()
    recent.reload()
    central.reload()
  }

  function afterStoreMove(direction, info) {
    setMoving(null)
    lookups.reloadStock()
    recent.reload()
    showToast(
      direction === 'from_store'
        ? `Đã lấy ${fmtQty(info.qty)} ${info.unit} ${info.name} từ kho chung.`
        : `Đã trả ${fmtQty(info.qty)} ${info.unit} ${info.name} về kho chung.`,
    )
  }

  const canMove = Boolean(store && canInsert && projectId)
  const storeEmpty = (materialId) => storeStock.size > 0 && !(num(storeStock.get(materialId)?.stock_qty) > 0)
  // Nút lấy / trả kho chung trên từng dòng vật tư
  const storeRowActions = canMove
    ? (r) => (
        <>
          <button
            type="button"
            className="ui-icon-btn"
            title={storeEmpty(r.material_id) ? 'Kho chung hết vật tư này' : 'Lấy từ kho chung'}
            disabled={storeEmpty(r.material_id)}
            onClick={() => setMoving({ direction: 'from_store', materialId: r.material_id })}
          >
            <ArrowDownToLine size={15} />
          </button>
          <button
            type="button"
            className="ui-icon-btn"
            title="Trả phần dư về kho chung"
            disabled={num(r.stock_qty) <= 0}
            onClick={() => setMoving({ direction: 'to_store', materialId: r.material_id })}
          >
            <ArrowUpFromLine size={15} />
          </button>
        </>
      )
    : undefined

  function afterMovement(message) {
    setCreating(null)
    lookups.reloadStock()
    recent.reload()
    showToast(message)
  }

  const go = (page, extra = {}) => onNavigate?.(page, { projectId, ...extra })

  return (
    <div className="dashboard ui-page">
      {toast}
      <div className="page-heading">
        <div>
          <p className="date-line">Hiện trường · Vật tư</p>
          <h1>Vật tư công trình</h1>
        </div>
        <div className="heading-actions">
          <button type="button" className="export-button" onClick={reloadAll}>
            <RefreshCw size={15} /> Tải lại
          </button>
          {canMove && (
            <>
              <button type="button" className="export-button" onClick={() => setMoving({ direction: 'to_store' })}>
                <ArrowUpFromLine size={15} /> Trả về kho chung
              </button>
              <button type="button" className="export-button" onClick={() => setMoving({ direction: 'from_store' })}>
                <ArrowDownToLine size={15} /> Lấy từ kho chung
              </button>
            </>
          )}
          {canInsert && (
            <>
              <button
                type="button"
                className="export-button"
                disabled={!projectId}
                onClick={() => setCreating({ type: 'issue' })}
              >
                <PackageMinus size={15} /> Xuất vật tư
              </button>
              <button
                type="button"
                className="ui-btn primary lg"
                disabled={!projectId}
                onClick={() => setCreating({ type: 'receipt' })}
              >
                <PackagePlus size={16} /> Nhập vật tư
              </button>
            </>
          )}
        </div>
      </div>

      {noAccess && <ErrorBanner message="Tài khoản chưa được cấp quyền xem module Vật tư / Kho. Liên hệ quản trị viên." />}
      <ErrorBanner message={lookups.error} onRetry={lookups.reloadAll} />

      {/* Chọn công trình + lối tắt sang các màn hình Kho của đúng công trình này */}
      <section className="panel">
        <div className="ui-toolbar">
          <ProjectSelect projects={siteProjects} value={projectId} onChange={selectProject} />
          {project && (
            <span className="ui-toolbar-hint muted">
              <Badge tone={PROJECT_STATUS_TONE[project.status]}>{PROJECT_STATUS[project.status]}</Badge>
              {project.code ? ` ${project.code}` : ''}
            </span>
          )}
          {projectId && (
            <div className="ui-toolbar-right">
              <button type="button" className="ui-btn ghost sm" onClick={() => go('wh-receipts')}>
                <SquareArrowDown size={14} /> Phiếu nhập
              </button>
              <button type="button" className="ui-btn ghost sm" onClick={() => go('wh-issues')}>
                <SquareArrowUp size={14} /> Phiếu xuất
              </button>
              <button type="button" className="ui-btn ghost sm" onClick={() => go('wh-materials', { tab: 'transfers' })}>
                <ArrowLeftRight size={14} /> Chuyển kho
              </button>
              <button type="button" className="ui-btn ghost sm" onClick={() => go('wh-materials', { tab: 'purchase' })}>
                <ShoppingCart size={14} /> Đề xuất mua
              </button>
              <button type="button" className="ui-btn ghost sm" onClick={() => go('wh-stocktake')}>
                <ClipboardCheck size={14} /> Kiểm kê
              </button>
            </div>
          )}
        </div>
        {projectId && (
          <StoreLine
            central={central}
            project={project}
            storeInStock={storeInStock}
            storeVisible={storeStock.size > 0}
            onOpen={() => onNavigate?.('wh-materials', { projectId: storeProjectId })}
          />
        )}
      </section>

      {!projectId ? (
        <section className="panel">
          <div className="ui-empty">
            {lookups.loading ? 'Đang tải danh sách công trình...' : 'Chưa có công trình nào bạn được xem. Chọn công trình ở ô phía trên.'}
          </div>
        </section>
      ) : (
        <>
          <section className="stats-grid">
            {stats.map((item) => (
              <StatCard item={item} key={item.label} />
            ))}
          </section>

          <StockTable
            key={projectId}
            lookups={lookups}
            perm={perm}
            catalog={catalog}
            projectId={projectId}
            setProjectId={selectProject}
            showToast={showToast}
            lockProject
            onChanged={recent.reload}
            rowActions={storeRowActions}
          />

          <div className="content-grid">
            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h2>Phiếu kho gần đây</h2>
                  <span className="count">{RECENT_LIMIT} phiếu mới nhất</span>
                </div>
              </div>
              <ErrorBanner message={recent.error} onRetry={recent.reload} />
              <div className="table-scroll">
                <table className="ui-table">
                  <thead>
                    <tr>
                      <th>Ngày</th>
                      <th>Loại</th>
                      <th>Số phiếu</th>
                      <th>Vật tư</th>
                      <th className="num">Số lượng</th>
                      <th>Giao / nhận</th>
                    </tr>
                  </thead>
                  <tbody>
                    <TableState colSpan={6} loading={recent.loading && !recent.data} empty={!recent.loading && recentRows.length === 0}>
                      Công trình chưa có phiếu kho.
                    </TableState>
                    {recentRows.map((m) => (
                      <tr key={m.id}>
                        <td className="nowrap">{fmtDate(m.movement_date)}</td>
                        <td className="nowrap">
                          {m.movement_type === 'receipt' ? <Badge tone="green">Nhập</Badge> : <Badge tone="blue">Xuất</Badge>}
                          {m.transfer_id && <Badge tone="gray">Chuyển kho</Badge>}
                          {m.isStocktake && <Badge tone="amber">Kiểm kê</Badge>}
                        </td>
                        <td className="nowrap strong">{m.doc_no || '—'}</td>
                        <td>{m.materialName}</td>
                        <td className="num nowrap">
                          {fmtQty(m.quantity)} <span className="muted">{m.unit}</span>
                        </td>
                        <td className="ui-cell-text" title={m.note || ''}>
                          {m.counterpart || <span className="muted">—</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="panel alert-panel">
              <div className="panel-heading">
                <div>
                  <h2>Cần chú ý</h2>
                  <span className="alert-count">{alerts.length}</span>
                </div>
              </div>
              <div className="alert-list">
                {alerts.length === 0 && <div className="ui-empty">Không có vật tư nào dưới tồn tối thiểu hoặc vượt định mức.</div>}
                {alerts.map((a) => {
                  const clickable = Boolean(a.pmId && canInsert)
                  const fromStore = clickable && canMove && a.inStore > 0
                  return (
                    <article
                      key={a.key}
                      className={`alert-item ${a.level} ${clickable ? 'clickable' : ''}`}
                      title={clickable ? (fromStore ? 'Bấm để lấy vật tư này từ kho chung' : 'Bấm để tạo phiếu nhập cho vật tư này') : undefined}
                      onClick={
                        clickable
                          ? () =>
                              fromStore
                                ? setMoving({ direction: 'from_store', materialId: a.materialId })
                                : setCreating({ type: 'receipt', pmId: a.pmId })
                          : undefined
                      }
                    >
                      <strong>{a.title}</strong>
                      <p>{a.text}</p>
                      {clickable && <span>{fromStore ? 'Bấm để lấy từ kho chung' : 'Bấm để nhập kho'}</span>}
                    </article>
                  )
                })}
              </div>
            </section>
          </div>
        </>
      )}

      {creating && (
        <MovementDialog
          type={creating.type}
          lookups={lookups}
          defaultProjectId={projectId}
          defaultProjectMaterialId={creating.pmId}
          onClose={() => setCreating(null)}
          onSaved={() => afterMovement(creating.type === 'receipt' ? 'Đã ghi phiếu nhập kho.' : 'Đã ghi phiếu xuất kho.')}
        />
      )}
      {moving && store && project && (
        <StoreMoveDialog
          direction={moving.direction}
          project={project}
          store={store}
          stock={lookups.stock}
          catalog={catalog.data}
          defaultMaterialId={moving.materialId}
          onClose={() => setMoving(null)}
          onSaved={(info) => afterStoreMove(moving.direction, info)}
        />
      )}
    </div>
  )
}

// Dòng "kho của công trình / kho chung" dưới ô chọn công trình
function StoreLine({ central, project, storeInStock, storeVisible, onOpen }) {
  if (central.loading) return null
  if (central.missing) {
    return (
      <div className="wh-store-line wh-store-warning">
        <Warehouse size={15} /> {STORE_NOT_MIGRATED}
      </div>
    )
  }
  if (central.error) return <div className="wh-store-line wh-store-warning">Không đọc được thông tin kho chung.</div>
  return (
    <div className="wh-store-line">
      <Warehouse size={15} />
      <span>
        Kho công trình: <b>{project?.name || '—'}</b>
      </span>
      <span className="muted">·</span>
      {central.store ? (
        <>
          <span>
            Thiếu lấy từ / dư trả về: <b>{central.store.name}</b>
            {storeVisible ? ` (${storeInStock} vật tư còn tồn)` : ' (bạn chưa được phân công xem tồn kho chung)'}
          </span>
          {storeVisible && (
            <button type="button" className="ui-btn ghost sm" onClick={onOpen}>
              Xem tồn kho chung
            </button>
          )}
        </>
      ) : (
        <span className="wh-store-warning">Chưa tạo kho chung.</span>
      )}
    </div>
  )
}
