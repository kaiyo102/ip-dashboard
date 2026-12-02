// Màn hình "Tổng kho": số liệu tổng hợp kho mọi công trình + báo cáo nhập – xuất – tồn.
import { useMemo, useState } from 'react'
import { ChevronRight, Download, FileSpreadsheet, LayoutDashboard, RefreshCw } from 'lucide-react'
import StatCard from '../../components/StatCard'
import { Badge, ErrorBanner, ProjectSelect, TableState, Tabs } from '../../components/ui'
import { useAsync } from '../../hooks/useAsync'
import { useModulePermissions } from '../../hooks/permissions'
import { avgPrice, useWarehouseLookups } from '../../hooks/warehouse'
import { projectLabel } from '../../utils/labels'
import { fetchMovements, reportStockNxt } from '../../services/warehouse'
import { csvNumber, downloadCsv, fmtDate, fmtMoney, fmtMoneyShort, fmtQty, num, startOfMonthISO, todayISO } from '../../utils/format'
import '../../assets/css/warehouse.css'

export default function WarehouseOverview({ onNavigate }) {
  const perm = useModulePermissions('materials')
  const lookups = useWarehouseLookups()
  const [tab, setTab] = useState('overview')
  const noAccess = !perm.loading && !perm.error && !perm.can('select')

  return (
    <div className="dashboard ui-page">
      <div className="page-heading">
        <div>
          <p className="date-line">Kho · Tổng kho</p>
          <h1>Tổng kho</h1>
        </div>
        <div className="heading-actions">
          <button type="button" className="export-button" onClick={lookups.reloadAll}>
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
          { value: 'overview', label: 'Tổng quan', icon: LayoutDashboard },
          { value: 'nxt', label: 'Báo cáo nhập – xuất – tồn', icon: FileSpreadsheet },
        ]}
      />

      {tab === 'overview' ? <Overview lookups={lookups} onNavigate={onNavigate} /> : <NxtReport lookups={lookups} perm={perm} />}
    </div>
  )
}

// ---------------------------------------------------------------------
// Tổng quan
// ---------------------------------------------------------------------
function Overview({ lookups, onNavigate }) {
  const recent = useAsync(() => fetchMovements({ status: 'posted', limit: 8 }), [])

  const { stats, byProject, alerts } = useMemo(() => {
    const stock = lookups.stock
    const groups = new Map()
    let stockValue = 0
    let receiptValue = 0
    let needValue = 0
    for (const s of stock) {
      const value = Math.max(num(s.stock_qty), 0) * avgPrice(s)
      stockValue += value
      receiptValue += num(s.receipt_value)
      needValue += num(s.need_to_buy_qty) * num(s.estimate_unit_price)
      const g = groups.get(s.project_id) || { projectId: s.project_id, items: 0, inStock: 0, value: 0, receipt: 0, low: 0, over: 0 }
      g.items += 1
      g.inStock += num(s.stock_qty) > 0 ? 1 : 0
      g.value += value
      g.receipt += num(s.receipt_value)
      g.low += s.is_low ? 1 : 0
      g.over += s.is_over_norm ? 1 : 0
      groups.set(s.project_id, g)
    }
    const low = stock.filter((s) => s.is_low)
    const over = stock.filter((s) => s.is_over_norm)
    const projectsWithStock = [...groups.values()].filter((g) => g.inStock > 0).length

    return {
      stats: [
        { label: 'Giá trị tồn kho', value: fmtMoneyShort(stockValue), note: `${stock.length} mã vật tư · ${projectsWithStock} công trình còn tồn` },
        { label: 'Giá trị vật tư đã nhập', value: fmtMoneyShort(receiptValue), note: 'Gồm cả vật tư nhận chuyển kho' },
        { label: 'Tồn dưới mức tối thiểu', value: String(low.length), note: low.length ? 'Cần nhập bổ sung' : 'Không có cảnh báo' },
        { label: 'Vượt định mức', value: String(over.length), note: `Cần mua thêm theo dự toán: ${fmtMoneyShort(needValue)}` },
      ],
      byProject: [...groups.values()]
        .map((g) => ({ ...g, project: lookups.projectById.get(g.projectId) }))
        .sort((a, b) => b.value - a.value),
      alerts: [
        ...over.map((s) => ({ ...s, level: 'red', title: 'Vượt định mức', text: `Đã dùng ${fmtQty(s.used_qty)}/${fmtQty(s.plan_qty)} ${s.unit} (${fmtQty(s.usage_pct)}%)` })),
        ...low.map((s) => ({ ...s, level: 'orange', title: 'Tồn thấp', text: `Còn ${fmtQty(s.stock_qty)} ${s.unit}, tối thiểu ${fmtQty(s.min_stock)}` })),
      ],
    }
  }, [lookups.stock, lookups.projectById])

  const recentRows = (recent.data || []).map((m) => {
    const pm = lookups.stockByPm.get(m.project_material_id)
    return { ...m, materialName: pm?.material_name || '—', unit: pm?.unit || '', project: lookups.projectById.get(m.project_id) }
  })

  return (
    <>
      <section className="stats-grid">
        {stats.map((item) => <StatCard item={item} key={item.label} />)}
      </section>

      <div className="content-grid">
        <div className="ui-stack">
          <section className="panel">
            <div className="panel-heading">
              <div>
                <h2>Tồn kho theo công trình</h2>
                <span className="count">{byProject.length}</span>
              </div>
              <a href="#" onClick={(e) => { e.preventDefault(); onNavigate('wh-materials') }}>
                Kho vật tư <ChevronRight size={15} />
              </a>
            </div>
            <div className="table-scroll">
              <table className="ui-table">
                <thead>
                  <tr>
                    <th>Công trình</th>
                    <th className="num">Mã vật tư</th>
                    <th className="num">Còn tồn</th>
                    <th className="num">Giá trị đã nhập</th>
                    <th className="num">Giá trị tồn</th>
                    <th>Cảnh báo</th>
                    <th aria-label="Xem" />
                  </tr>
                </thead>
                <tbody>
                  <TableState colSpan={7} loading={lookups.loading && !lookups.stock.length} empty={!lookups.loading && byProject.length === 0}>
                    Chưa có công trình nào có vật tư.
                  </TableState>
                  {byProject.map((g) => (
                    <tr key={g.projectId} className="clickable" onClick={() => onNavigate('wh-materials', { projectId: g.projectId })}>
                      <td>
                        <strong>{g.project?.name || '—'}</strong>
                        <span className="sub">{g.project?.code || ''}</span>
                      </td>
                      <td className="num">{g.items}</td>
                      <td className="num">{g.inStock}</td>
                      <td className="num">{fmtMoney(g.receipt)}</td>
                      <td className="num strong">{fmtMoney(g.value)}</td>
                      <td>
                        {g.low > 0 && <Badge tone="amber">{g.low} tồn thấp</Badge>}
                        {g.over > 0 && <Badge tone="red">{g.over} vượt ĐM</Badge>}
                        {!g.low && !g.over && <span className="muted">—</span>}
                      </td>
                      <td className="muted">
                        <ChevronRight size={15} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel">
            <div className="panel-heading">
              <div>
                <h2>Phiếu kho gần đây</h2>
              </div>
              <a href="#" onClick={(e) => { e.preventDefault(); onNavigate('wh-receipts') }}>
                Nhập kho <ChevronRight size={15} />
              </a>
            </div>
            <ErrorBanner message={recent.error} onRetry={recent.reload} />
            <div className="table-scroll">
              <table className="ui-table">
                <thead>
                  <tr>
                    <th>Ngày</th>
                    <th>Loại</th>
                    <th>Số phiếu</th>
                    <th>Công trình</th>
                    <th>Vật tư</th>
                    <th className="num">Số lượng</th>
                  </tr>
                </thead>
                <tbody>
                  <TableState colSpan={6} loading={recent.loading} empty={!recent.loading && recentRows.length === 0}>
                    Chưa có phiếu kho.
                  </TableState>
                  {recentRows.map((m) => (
                    <tr key={m.id}>
                      <td className="nowrap">{fmtDate(m.movement_date)}</td>
                      <td>{m.movement_type === 'receipt' ? <Badge tone="green">Nhập</Badge> : <Badge tone="blue">Xuất</Badge>}</td>
                      <td className="nowrap">{m.doc_no || '—'}</td>
                      <td className="ui-cell-project">{m.project?.name || '—'}</td>
                      <td className="strong">{m.materialName}</td>
                      <td className="num nowrap">
                        {fmtQty(m.quantity)} <span className="muted">{m.unit}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <section className="panel alert-panel">
          <div className="panel-heading">
            <div>
              <h2>Cảnh báo kho</h2>
              <span className="alert-count">{alerts.length}</span>
            </div>
            {alerts.length > 0 && (
              <a href="#" onClick={(e) => { e.preventDefault(); onNavigate('wh-materials', { onlyAlerts: true }) }}>
                Xem hết <ChevronRight size={15} />
              </a>
            )}
          </div>
          <div className="alert-list">
            {alerts.length === 0 && <div className="ui-empty">Không có vật tư nào dưới tồn tối thiểu hoặc vượt định mức.</div>}
            {alerts.slice(0, 12).map((a) => (
              <article
                className={`alert-item ${a.level} clickable`}
                key={`${a.level}-${a.project_material_id}`}
                onClick={() => onNavigate('wh-materials', { projectId: a.project_id, onlyAlerts: true })}
              >
                <strong>
                  {a.title}: {a.material_name}
                </strong>
                <p>{a.text}</p>
                <span>{lookups.projectById.get(a.project_id)?.name || ''}</span>
              </article>
            ))}
          </div>
        </section>
      </div>
    </>
  )
}

// ---------------------------------------------------------------------
// Báo cáo nhập – xuất – tồn trong kỳ (RPC report_stock_nxt)
// ---------------------------------------------------------------------
function NxtReport({ lookups, perm }) {
  const [from, setFrom] = useState(startOfMonthISO())
  const [to, setTo] = useState(todayISO())
  const [projectId, setProjectId] = useState(null)
  const [hideIdle, setHideIdle] = useState(true)

  const invalidRange = from && to && from > to
  const report = useAsync(
    () => (from && to && !invalidRange ? reportStockNxt(from, to, projectId) : null),
    [from, to, projectId, invalidRange],
  )

  const rows = useMemo(
    () =>
      (report.data || [])
        .filter((r) => !hideIdle || num(r.opening_qty) || num(r.receipt_qty) || num(r.issue_qty) || num(r.closing_qty))
        .map((r) => ({ ...r, project: lookups.projectById.get(r.project_id) })),
    [report.data, hideIdle, lookups.projectById],
  )
  const totalValue = rows.reduce((s, r) => s + num(r.receipt_value), 0)
  const showProject = !projectId

  function exportCsv() {
    const project = lookups.projectById.get(projectId)
    downloadCsv(
      `nhap-xuat-ton_${project?.code || 'tat-ca'}_${from}_${to}`,
      ['Công trình', 'Vật tư', 'ĐVT', 'Tồn đầu kỳ', 'Nhập trong kỳ', 'Xuất trong kỳ', 'Tồn cuối kỳ', 'Giá trị nhập trong kỳ'],
      rows.map((r) => [
        projectLabel(r.project),
        r.material_name,
        r.unit,
        csvNumber(r.opening_qty),
        csvNumber(r.receipt_qty),
        csvNumber(r.issue_qty),
        csvNumber(r.closing_qty),
        csvNumber(Math.round(num(r.receipt_value))),
      ]),
    )
  }

  return (
    <section className="panel">
      <div className="ui-toolbar">
        <ProjectSelect projects={lookups.projects} value={projectId} onChange={setProjectId} allLabel="Tất cả công trình" />
        <label className="ui-inline">
          Từ
          <input type="date" className="ui-input" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="ui-inline">
          đến
          <input type="date" className="ui-input" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <label className="ui-check">
          <input type="checkbox" checked={hideIdle} onChange={(e) => setHideIdle(e.target.checked)} />
          Ẩn vật tư không phát sinh
        </label>
        <div className="ui-toolbar-right">
          {perm.can('export') && (
            <button type="button" className="ui-btn ghost" onClick={exportCsv} disabled={!rows.length}>
              <Download size={15} /> Xuất Excel (CSV)
            </button>
          )}
          <button type="button" className="ui-btn ghost" onClick={() => window.print()}>
            In báo cáo
          </button>
        </div>
      </div>

      {invalidRange && <ErrorBanner message="Ngày bắt đầu phải trước hoặc bằng ngày kết thúc." />}
      <ErrorBanner message={report.error} onRetry={report.reload} />

      <div className="print-only wh-print-title">
        <h2>BÁO CÁO NHẬP – XUẤT – TỒN VẬT TƯ</h2>
        <p>
          {projectId ? projectLabel(lookups.projectById.get(projectId)) : 'Tất cả công trình'} · Từ {fmtDate(from)} đến {fmtDate(to)}
        </p>
      </div>

      <div className="table-scroll">
        <table className="ui-table">
          <thead>
            <tr>
              {showProject && <th>Công trình</th>}
              <th>Vật tư</th>
              <th>ĐVT</th>
              <th className="num">Tồn đầu kỳ</th>
              <th className="num">Nhập trong kỳ</th>
              <th className="num">Xuất trong kỳ</th>
              <th className="num">Tồn cuối kỳ</th>
              <th className="num">Giá trị nhập</th>
            </tr>
          </thead>
          <tbody>
            <TableState colSpan={showProject ? 8 : 7} loading={report.loading} empty={!report.loading && rows.length === 0}>
              Không có phát sinh trong kỳ.
            </TableState>
            {!report.loading &&
              rows.map((r) => (
                <tr key={r.project_material_id}>
                  {showProject && <td className="ui-cell-project">{r.project?.name || '—'}</td>}
                  <td className="strong">{r.material_name}</td>
                  <td>{r.unit}</td>
                  <td className="num">{fmtQty(r.opening_qty)}</td>
                  <td className="num text-green">{num(r.receipt_qty) ? `+${fmtQty(r.receipt_qty)}` : '0'}</td>
                  <td className="num text-danger">{num(r.issue_qty) ? `−${fmtQty(r.issue_qty)}` : '0'}</td>
                  <td className="num strong">{fmtQty(r.closing_qty)}</td>
                  <td className="num">{fmtMoney(r.receipt_value)}</td>
                </tr>
              ))}
          </tbody>
          {!report.loading && rows.length > 0 && (
            <tfoot>
              <tr>
                <td colSpan={showProject ? 7 : 6}>Tổng giá trị nhập trong kỳ ({rows.length} dòng)</td>
                <td className="num strong">{fmtMoney(totalValue)}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      <p className="ui-footnote">
        Số lượng gồm cả phiếu chuyển kho và điều chỉnh kiểm kê; chỉ tính phiếu đã ghi sổ (không tính phiếu huỷ). Giá trị nhập dùng đơn giá thực tế, thiếu thì lấy đơn giá dự toán.
      </p>
    </section>
  )
}
