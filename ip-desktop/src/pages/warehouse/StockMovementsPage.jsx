// Màn hình "Nhập kho" (type = 'receipt') và "Xuất kho" (type = 'issue').
// Danh sách phiếu stock_movements + tạo / sửa / huỷ phiếu.
import { useMemo, useState } from 'react'
import { ArrowLeftRight, Ban, Download, Pencil, Plus, RefreshCw, Search } from 'lucide-react'
import StatCard from '../../components/StatCard'
import MovementDialog from '../../components/warehouse/MovementDialog'
import { Badge, ErrorBanner, ProjectSelect, ReasonDialog, TableState, useToast } from '../../components/ui'
import { useAsync } from '../../hooks/useAsync'
import { useModulePermissions } from '../../hooks/permissions'
import { useWarehouseLookups } from '../../hooks/warehouse'
import { employeeLabel, projectLabel } from '../../utils/labels'
import { toMessage } from '../../hooks/errors'
import { fetchMovements, STOCKTAKE_PREFIX, voidMovement, voidTransfer } from '../../services/warehouse'
import {
  csvNumber,
  downloadCsv,
  fmtDate,
  fmtMoney,
  fmtMoneyShort,
  fmtQty,
  matches,
  num,
  startOfYearISO,
  todayISO,
} from '../../utils/format'
import '../../assets/css/warehouse.css'

const CONFIG = {
  receipt: { title: 'Nhập kho', create: 'Tạo phiếu nhập', noun: 'phiếu nhập', counterpart: 'NCC / Người giao' },
  issue: { title: 'Xuất kho', create: 'Tạo phiếu xuất', noun: 'phiếu xuất', counterpart: 'Người nhận' },
}

export default function StockMovementsPage({ type, params }) {
  const cfg = CONFIG[type]
  const isReceipt = type === 'receipt'
  const perm = useModulePermissions('materials')
  const lookups = useWarehouseLookups()
  const [toast, showToast] = useToast()

  const [filters, setFilters] = useState({
    projectId: params?.projectId || null,
    from: startOfYearISO(),
    to: todayISO(),
    status: 'posted',
    search: '',
  })
  const setFilter = (key, value) => setFilters((f) => ({ ...f, [key]: value }))

  const list = useAsync(
    () => fetchMovements({ type, projectId: filters.projectId, from: filters.from, to: filters.to, status: filters.status }),
    [type, filters.projectId, filters.from, filters.to, filters.status],
  )

  const [editing, setEditing] = useState(null) // null | 'new' | movement
  const [voiding, setVoiding] = useState(null)

  // Gắn tên công trình, vật tư, NCC, người giao nhận vào từng phiếu
  const rows = useMemo(() => {
    return (list.data || []).map((m) => {
      const pm = lookups.stockByPm.get(m.project_material_id)
      const price = m.unit_price ?? pm?.estimate_unit_price ?? 0
      const supplier = lookups.supplierById.get(m.supplier_id)
      const handler = lookups.employeeById.get(m.handler_employee_id)
      return {
        ...m,
        project: lookups.projectById.get(m.project_id),
        materialName: pm?.material_name || '(vật tư không xem được)',
        unit: pm?.unit || '',
        price,
        priceIsEstimate: m.unit_price === null,
        value: num(m.quantity) * num(price),
        counterpart: [supplier?.name, employeeLabel(handler), m.handler_name].filter(Boolean).join(' · '),
        isStocktake: (m.doc_no || '').startsWith(STOCKTAKE_PREFIX),
      }
    })
  }, [list.data, lookups])

  const visible = useMemo(
    () =>
      rows.filter((r) =>
        matches(`${r.doc_no} ${r.materialName} ${r.note} ${r.counterpart} ${r.project?.name} ${r.project?.code}`, filters.search),
      ),
    [rows, filters.search],
  )

  const posted = visible.filter((r) => r.status === 'posted')
  const stats = [
    { label: `Số ${cfg.noun}`, value: String(posted.length), note: `${new Set(posted.map((r) => r.project_material_id)).size} mã vật tư · ${new Set(posted.map((r) => r.project_id)).size} công trình` },
    isReceipt
      ? { label: 'Giá trị nhập', value: fmtMoneyShort(posted.reduce((s, r) => s + r.value, 0)), note: 'Đơn giá thực tế, thiếu thì lấy đơn giá dự toán' }
      : { label: 'Xuất cho thi công', value: String(posted.filter((r) => !r.transfer_id && !r.isStocktake).length), note: 'Phiếu xuất dùng tại công trình' },
    { label: 'Chuyển kho', value: String(posted.filter((r) => r.transfer_id).length), note: isReceipt ? 'Phiếu nhận từ công trình khác' : 'Phiếu chuyển sang công trình khác' },
    { label: 'Điều chỉnh kiểm kê', value: String(posted.filter((r) => r.isStocktake).length), note: isReceipt ? 'Hàng thừa khi kiểm kê' : 'Hàng thiếu / hao hụt khi kiểm kê' },
  ]

  const canCreate = perm.can('insert')
  const canEdit = perm.can('update')
  const canVoid = perm.can('update') && perm.can('delete')

  function afterChange(message) {
    setEditing(null)
    setVoiding(null)
    list.reload()
    lookups.reloadStock()
    showToast(message)
  }

  async function confirmVoid(reason) {
    try {
      if (voiding.transfer_id) await voidTransfer(voiding.transfer_id, reason)
      else await voidMovement(voiding.id, reason)
      afterChange(voiding.transfer_id ? 'Đã huỷ chứng từ chuyển kho (cả phiếu xuất và phiếu nhập).' : `Đã huỷ ${cfg.noun}.`)
      return null
    } catch (err) {
      return toMessage(err)
    }
  }

  function exportCsv() {
    const headers = ['Ngày', 'Số phiếu', 'Công trình', 'Vật tư', 'ĐVT', 'Số lượng']
    if (isReceipt) headers.push('Đơn giá', 'Thành tiền')
    headers.push(cfg.counterpart, 'Ghi chú', 'Trạng thái', 'Lý do huỷ')
    const data = visible.map((r) => {
      const row = [fmtDate(r.movement_date), r.doc_no || '', projectLabel(r.project), r.materialName, r.unit, csvNumber(r.quantity)]
      if (isReceipt) row.push(csvNumber(r.price), csvNumber(Math.round(r.value)))
      row.push(r.counterpart, r.note || '', r.status === 'void' ? 'Đã huỷ' : 'Đã ghi sổ', r.void_reason || '')
      return row
    })
    downloadCsv(`${isReceipt ? 'nhap-kho' : 'xuat-kho'}_${filters.from}_${filters.to}`, headers, data)
  }

  const colCount = isReceipt ? 11 : 9
  const noAccess = !perm.loading && !perm.error && !perm.can('select')

  return (
    <div className="dashboard ui-page">
      {toast}
      <div className="page-heading">
        <div>
          <p className="date-line">Kho · {cfg.title}</p>
          <h1>{cfg.title}</h1>
        </div>
        <div className="heading-actions">
          <button type="button" className="export-button" onClick={() => { list.reload(); lookups.reloadAll() }}>
            <RefreshCw size={15} /> Tải lại
          </button>
          {perm.can('export') && (
            <button type="button" className="export-button" onClick={exportCsv} disabled={!visible.length}>
              <Download size={15} /> Xuất Excel (CSV)
            </button>
          )}
          {canCreate && (
            <button type="button" className="ui-btn primary lg" onClick={() => setEditing('new')}>
              <Plus size={16} /> {cfg.create}
            </button>
          )}
        </div>
      </div>

      {noAccess && <ErrorBanner message="Tài khoản chưa được cấp quyền xem module Vật tư / Kho. Liên hệ quản trị viên." />}
      <ErrorBanner message={lookups.error} onRetry={lookups.reloadAll} />

      <section className="stats-grid">
        {stats.map((item) => <StatCard item={item} key={item.label} />)}
      </section>

      <section className="panel">
        <div className="ui-toolbar">
          <ProjectSelect projects={lookups.projects} value={filters.projectId} onChange={(v) => setFilter('projectId', v)} allLabel="Tất cả công trình" />
          <label className="ui-inline">
            Từ
            <input type="date" className="ui-input" value={filters.from} onChange={(e) => setFilter('from', e.target.value)} />
          </label>
          <label className="ui-inline">
            đến
            <input type="date" className="ui-input" value={filters.to} onChange={(e) => setFilter('to', e.target.value)} />
          </label>
          <select className="ui-select" value={filters.status} onChange={(e) => setFilter('status', e.target.value)} aria-label="Trạng thái">
            <option value="posted">Đã ghi sổ</option>
            <option value="void">Đã huỷ</option>
            <option value="all">Tất cả trạng thái</option>
          </select>
          <label className="ui-search">
            <Search size={15} />
            <input
              type="search"
              placeholder="Số phiếu, vật tư, ghi chú..."
              value={filters.search}
              onChange={(e) => setFilter('search', e.target.value)}
            />
          </label>
        </div>

        <ErrorBanner message={list.error} onRetry={list.reload} />

        <div className="table-scroll">
          <table className="ui-table">
            <thead>
              <tr>
                <th>Ngày</th>
                <th>Số phiếu</th>
                <th>Công trình</th>
                <th>Vật tư</th>
                <th className="num">Số lượng</th>
                {isReceipt && <th className="num">Đơn giá</th>}
                {isReceipt && <th className="num">Thành tiền</th>}
                <th>{cfg.counterpart}</th>
                <th>Ghi chú</th>
                <th>Trạng thái</th>
                <th aria-label="Thao tác" />
              </tr>
            </thead>
            <tbody>
              <TableState colSpan={colCount} loading={list.loading && !list.data} empty={!list.loading && visible.length === 0}>
                Không có {cfg.noun} nào trong khoảng thời gian đã chọn.
              </TableState>
              {visible.map((r) => (
                <tr key={r.id} className={r.status === 'void' ? 'is-void' : ''}>
                  <td className="nowrap">{fmtDate(r.movement_date)}</td>
                  <td className="nowrap strong">{r.doc_no || '—'}</td>
                  <td className="ui-cell-project" title={projectLabel(r.project)}>{r.project?.name || '—'}</td>
                  <td>
                    <strong>{r.materialName}</strong>
                    {r.transfer_id && (
                      <Badge tone="blue" title="Thuộc chứng từ chuyển kho">
                        <ArrowLeftRight size={11} /> Chuyển kho
                      </Badge>
                    )}
                    {r.isStocktake && <Badge tone="amber">Kiểm kê</Badge>}
                  </td>
                  <td className="num nowrap">
                    {fmtQty(r.quantity)} <span className="muted">{r.unit}</span>
                  </td>
                  {isReceipt && (
                    <td className="num nowrap" title={r.priceIsEstimate ? 'Chưa nhập đơn giá thực tế: đang lấy đơn giá dự toán' : undefined}>
                      {fmtMoney(r.price)}
                      {r.priceIsEstimate && <sup className="muted"> DT</sup>}
                    </td>
                  )}
                  {isReceipt && <td className="num nowrap strong">{fmtMoney(r.value)}</td>}
                  <td className="ui-cell-text">{r.counterpart || '—'}</td>
                  <td className="ui-cell-text" title={r.note || ''}>{r.note || ''}</td>
                  <td>
                    {r.status === 'void' ? (
                      <Badge tone="red" title={r.void_reason || ''}>Đã huỷ</Badge>
                    ) : (
                      <Badge tone="green">Đã ghi sổ</Badge>
                    )}
                  </td>
                  <td className="ui-actions">
                    {r.status === 'posted' && canEdit && !r.transfer_id && (
                      <button type="button" className="ui-icon-btn" title="Sửa phiếu" onClick={() => setEditing(r)}>
                        <Pencil size={15} />
                      </button>
                    )}
                    {r.status === 'posted' && canVoid && (
                      <button
                        type="button"
                        className="ui-icon-btn danger"
                        title={r.transfer_id ? 'Huỷ chứng từ chuyển kho (huỷ cả 2 đầu)' : 'Huỷ phiếu'}
                        onClick={() => setVoiding(r)}
                      >
                        <Ban size={15} />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {list.data && list.data.length >= 10000 && (
          <p className="ui-footnote">Chỉ hiển thị 10.000 phiếu mới nhất. Thu hẹp khoảng thời gian để xem đầy đủ.</p>
        )}
      </section>

      {editing && (
        <MovementDialog
          type={type}
          movement={editing === 'new' ? null : editing}
          lookups={lookups}
          defaultProjectId={filters.projectId}
          onClose={() => setEditing(null)}
          onSaved={() => afterChange(editing === 'new' ? `Đã ghi ${cfg.noun}.` : 'Đã lưu thay đổi.')}
        />
      )}

      {voiding && (
        <ReasonDialog
          title={voiding.transfer_id ? 'Huỷ chứng từ chuyển kho' : `Huỷ ${cfg.noun} ${voiding.doc_no || ''}`}
          description={
            voiding.transfer_id
              ? 'Phiếu này thuộc chứng từ chuyển kho: huỷ sẽ huỷ cả phiếu xuất ở công trình đi và phiếu nhập ở công trình đến.'
              : `${voiding.materialName}: ${fmtQty(voiding.quantity)} ${voiding.unit}. Phiếu đã huỷ không tính vào tồn kho và không sửa lại được.`
          }
          onConfirm={confirmVoid}
          onClose={() => setVoiding(null)}
        />
      )}
    </div>
  )
}
