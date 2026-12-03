// Màn hình "Hiện trường › CCDC & máy":
//   Tab "Tại công trình": phiếu giao / nhận lại CCDC của công trình đang xem (tool_handovers)
//   Tab "Kho CCDC & máy": kho CCDC chung của công ty (tools) – số đang cho công trình nào mượn,
//   số còn trong kho, hạn kiểm định. Mượn = phiếu giao (tool_handovers) ghi công trình sử dụng.
// Trigger CSDL chặn giao vượt số lượng / máy hỏng / hết kiểm định; client chỉ kiểm tra để báo sớm.
import { useMemo, useState } from 'react'
import { Archive, ArchiveRestore, CircleCheck, Download, HardHat, Pencil, Plus, RefreshCw, Search, Trash2, Undo2, Wrench } from 'lucide-react'
import StatCard from '../../components/StatCard'
import SiteProjectBar, { NoProject } from '../../components/site/SiteProjectBar'
import { HandoverDialog, ReturnDialog, ToolDialog } from '../../components/site/ToolDialogs'
import { Badge, ConfirmDialog, ErrorBanner, TableState, Tabs, useToast } from '../../components/ui'
import { useAsync } from '../../hooks/useAsync'
import { toMessage } from '../../hooks/errors'
import { useSiteLookups, useSiteModule, useSiteProject } from '../../hooks/site'
import { deleteHandover, fetchHandovers, fetchTools, setToolDisposed, updateHandover } from '../../services/site'
import { employeeLabel } from '../../utils/labels'
import { RETURN_CONDITION, RETURN_CONDITION_TONE, TOOL_CONDITION, TOOL_CONDITION_TONE, TOOL_KIND } from '../../utils/siteLabels'
import { csvNumber, downloadCsv, fmtDate, fmtMoney, matches, todayISO } from '../../utils/format'
import '../../assets/css/site.css'

const DUE_SOON_DAYS = 30 // hạn kiểm định trong 30 ngày tới -> cảnh báo

function addDays(iso, days) {
  const d = new Date(`${iso}T00:00:00`)
  d.setDate(d.getDate() + days)
  return todayISO(d)
}

export default function SiteTools({ params }) {
  const lookups = useSiteLookups()
  const { projectId, project, projects, selectProject } = useSiteProject(params, lookups)
  const perm = useSiteModule('CCDC & máy', ['tools'], /tool|ccdc/)
  const [toast, showToast] = useToast()
  const [tab, setTab] = useState(params?.tab || 'site')

  const tools = useAsync(() => fetchTools(), [])
  const openAll = useAsync(() => fetchHandovers({ open: true }), [])
  const handovers = useAsync(() => (projectId ? fetchHandovers({ projectId }) : null), [projectId])

  // Số đang giao (mọi công trình xem được) -> số sẵn có của từng CCDC
  const toolRows = useMemo(() => {
    const out = new Map()
    for (const h of openAll.data || []) {
      const cur = out.get(h.tool_id) || { qty: 0, projects: new Map() }
      cur.qty += h.quantity
      cur.projects.set(h.project_id, (cur.projects.get(h.project_id) || 0) + h.quantity)
      out.set(h.tool_id, cur)
    }
    return (tools.data || []).map((t) => {
      const o = out.get(t.id)
      return { ...t, outQty: o?.qty || 0, outProjects: [...(o?.projects || new Map())].map(([projectId, qty]) => ({ projectId, qty })), availableQty: Math.max(t.total_qty - (o?.qty || 0), 0) }
    })
  }, [tools.data, openAll.data])

  function reloadAll() {
    lookups.reload()
    tools.reload()
    openAll.reload()
    handovers.reload()
  }

  const noAccess = !perm.loading && !perm.unknown && !perm.can('select')

  return (
    <div className="dashboard ui-page">
      {toast}
      <div className="page-heading">
        <div>
          <p className="date-line">Hiện trường · CCDC &amp; máy</p>
          <h1>CCDC &amp; máy thi công</h1>
        </div>
        <div className="heading-actions">
          <button type="button" className="export-button" onClick={reloadAll}>
            <RefreshCw size={15} /> Tải lại
          </button>
        </div>
      </div>

      {noAccess && <ErrorBanner message="Tài khoản chưa được cấp quyền xem module CCDC & máy. Liên hệ quản trị viên." />}
      <ErrorBanner message={lookups.error || tools.error || openAll.error} onRetry={reloadAll} />

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'site', label: 'Tại công trình', icon: HardHat },
          { value: 'catalog', label: 'Kho CCDC & máy', icon: Wrench, count: (tools.data || []).length },
        ]}
      />

      {tab === 'site' ? (
        <SiteTab
          lookups={lookups}
          perm={perm}
          projects={projects}
          projectId={projectId}
          project={project}
          selectProject={selectProject}
          handovers={handovers}
          toolRows={toolRows}
          showToast={showToast}
          onChanged={() => {
            handovers.reload()
            openAll.reload()
          }}
        />
      ) : (
        <CatalogTab
          lookups={lookups}
          perm={perm}
          tools={tools}
          toolRows={toolRows}
          showToast={showToast}
          onChanged={() => {
            tools.reload()
            openAll.reload()
          }}
        />
      )}
    </div>
  )
}

// ---------------------------------------------------------------------
// Tại công trình: giao / nhận lại
// ---------------------------------------------------------------------
function SiteTab({ lookups, perm, projects, projectId, project, selectProject, handovers, toolRows, showToast, onChanged }) {
  const [status, setStatus] = useState('open')
  const [search, setSearch] = useState('')
  const [dialog, setDialog] = useState(null) // { kind: 'new' | 'edit' | 'return' | 'delete', row }
  const today = todayISO()
  const toolById = useMemo(() => new Map(toolRows.map((t) => [t.id, t])), [toolRows])

  const rows = (handovers.data || []).map((h) => {
    const tool = toolById.get(h.tool_id)
    const open = !h.returned_on
    return {
      ...h,
      tool,
      open,
      overdue: open && h.return_due_on && h.return_due_on < today,
      unsettled: !open && h.return_condition && h.return_condition !== 'good' && !h.loss_settled,
      receiver: employeeLabel(lookups.employeeById.get(h.receiver_employee_id)),
      giver: employeeLabel(lookups.employeeById.get(h.giver_employee_id)),
    }
  })
  const visible = rows
    .filter((r) => status === 'all' || (status === 'open' ? r.open : !r.open))
    .filter((r) => matches(`${r.tool?.name || ''} ${r.tool?.asset_code || ''} ${r.receiver} ${r.note || ''}`, search))

  const openRows = rows.filter((r) => r.open)
  const stats = [
    { label: 'Đang giữ tại công trình', value: String(openRows.reduce((s, r) => s + r.quantity, 0)), note: `${openRows.length} phiếu giao chưa trả` },
    { label: 'Quá hạn trả', value: String(rows.filter((r) => r.overdue).length), note: 'Phiếu đã quá hạn trả mà chưa nhận lại' },
    { label: 'Đã trả', value: String(rows.length - openRows.length), note: 'Phiếu đã nhận lại' },
    { label: 'Mất / hỏng chưa xử lý', value: String(rows.filter((r) => r.unsettled).length), note: 'Cần giảm số lượng hoặc bồi thường' },
  ]

  function done(message) {
    setDialog(null)
    onChanged()
    showToast(message)
  }

  async function markSettled(row) {
    try {
      await updateHandover(row.id, { loss_settled: true })
      done('Đã đánh dấu xử lý mất / hỏng.')
    } catch (err) {
      showToast(toMessage(err), 'error')
    }
  }

  return (
    <>
      <SiteProjectBar projects={projects} projectId={projectId} project={project} onChange={selectProject}>
        {perm.can('insert') && projectId && (
          <button type="button" className="ui-btn primary" onClick={() => setDialog({ kind: 'new' })}>
            <Plus size={15} /> Giao CCDC / máy
          </button>
        )}
      </SiteProjectBar>

      {!projectId ? (
        <NoProject loading={lookups.loading} />
      ) : (
        <>
          <section className="stats-grid">
            {stats.map((item) => (
              <StatCard item={item} key={item.label} />
            ))}
          </section>

          <section className="panel">
            <div className="ui-toolbar">
              <label className="ui-search">
                <Search size={15} />
                <input type="search" placeholder="Tên, mã tài sản, người nhận..." value={search} onChange={(e) => setSearch(e.target.value)} />
              </label>
              <select className="ui-select" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Trạng thái">
                <option value="open">Đang giữ (chưa trả)</option>
                <option value="returned">Đã trả</option>
                <option value="all">Tất cả phiếu</option>
              </select>
            </div>
            <ErrorBanner message={handovers.error} onRetry={handovers.reload} />
            <div className="table-scroll">
              <table className="ui-table">
                <thead>
                  <tr>
                    <th>Ngày giao</th>
                    <th>CCDC / máy</th>
                    <th className="num">SL</th>
                    <th>Người nhận</th>
                    <th>Hạn trả</th>
                    <th>Trả lại</th>
                    <th>Ghi chú</th>
                    <th aria-label="Thao tác" />
                  </tr>
                </thead>
                <tbody>
                  <TableState colSpan={8} loading={handovers.loading && !handovers.data} empty={!handovers.loading && visible.length === 0}>
                    {status === 'open' ? 'Công trình không có CCDC nào đang giữ.' : 'Không có phiếu phù hợp.'}
                  </TableState>
                  {visible.map((r) => (
                    <tr key={r.id}>
                      <td className="nowrap">{fmtDate(r.handed_on)}</td>
                      <td>
                        <strong>{r.tool?.name || '(CCDC không xem được)'}</strong>
                        <span className="sub">{[r.tool?.asset_code, TOOL_KIND[r.tool?.kind]].filter(Boolean).join(' · ')}</span>
                      </td>
                      <td className="num nowrap">
                        {r.quantity} <span className="muted">{r.tool?.unit}</span>
                      </td>
                      <td>
                        {r.receiver || '—'}
                        {r.giver && <span className="sub">Giao: {r.giver}</span>}
                      </td>
                      <td className="nowrap">
                        {r.return_due_on ? fmtDate(r.return_due_on) : <span className="muted">—</span>}
                        {r.overdue && (
                          <span className="sub">
                            <Badge tone="red">Quá hạn</Badge>
                          </span>
                        )}
                      </td>
                      <td className="nowrap">
                        {r.open ? (
                          <Badge tone="blue">Đang giữ</Badge>
                        ) : (
                          <>
                            {fmtDate(r.returned_on)}{' '}
                            <Badge tone={RETURN_CONDITION_TONE[r.return_condition]}>{RETURN_CONDITION[r.return_condition] || '—'}</Badge>
                            {r.unsettled && <span className="sub text-danger">Chưa xử lý mất / hỏng</span>}
                          </>
                        )}
                      </td>
                      <td className="ui-cell-text" title={r.note || ''}>
                        {r.note || ''}
                      </td>
                      <td className="ui-actions">
                        {r.open && perm.can('update') && (
                          <>
                            <button type="button" className="ui-icon-btn" title="Nhận lại" onClick={() => setDialog({ kind: 'return', row: r })}>
                              <Undo2 size={15} />
                            </button>
                            <button type="button" className="ui-icon-btn" title="Sửa phiếu" onClick={() => setDialog({ kind: 'edit', row: r })}>
                              <Pencil size={15} />
                            </button>
                          </>
                        )}
                        {r.unsettled && perm.can('update') && (
                          <button type="button" className="ui-icon-btn" title="Đã xử lý mất / hỏng" onClick={() => markSettled(r)}>
                            <CircleCheck size={15} />
                          </button>
                        )}
                        {perm.can('delete') && (
                          <button type="button" className="ui-icon-btn danger" title="Xoá phiếu (nhập nhầm)" onClick={() => setDialog({ kind: 'delete', row: r })}>
                            <Trash2 size={15} />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="ui-footnote">
              {visible.length} / {rows.length} phiếu. Giao vượt số sẵn có, giao máy hỏng hoặc hết kiểm định sẽ bị CSDL từ chối.
            </p>
          </section>
        </>
      )}

      {(dialog?.kind === 'new' || dialog?.kind === 'edit') && (
        <HandoverDialog
          handover={dialog.kind === 'edit' ? dialog.row : null}
          project={project}
          tools={toolRows}
          employees={lookups.employees}
          employeeById={lookups.employeeById}
          myEmployeeId={lookups.myEmployeeId}
          onClose={() => setDialog(null)}
          onSaved={() => done(dialog.kind === 'new' ? 'Đã ghi phiếu giao CCDC.' : 'Đã lưu thay đổi.')}
        />
      )}
      {dialog?.kind === 'return' && (
        <ReturnDialog
          handover={dialog.row}
          tool={dialog.row.tool}
          receiverName={dialog.row.receiver}
          onClose={() => setDialog(null)}
          onSaved={() => done('Đã nhận lại CCDC.')}
        />
      )}
      {dialog?.kind === 'delete' && (
        <ConfirmDialog
          title="Xoá phiếu giao CCDC"
          message={`Xoá hẳn phiếu giao ${dialog.row.quantity} ${dialog.row.tool?.unit || ''} "${dialog.row.tool?.name || ''}" cho ${dialog.row.receiver || '?'} ngày ${fmtDate(dialog.row.handed_on)}? Chỉ dùng khi nhập nhầm; trả lại CCDC thì dùng "Nhận lại".`}
          confirmLabel="Xoá"
          danger
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            try {
              await deleteHandover(dialog.row.id)
              done('Đã xoá phiếu giao.')
              return null
            } catch (err) {
              return toMessage(err)
            }
          }}
        />
      )}
    </>
  )
}

// ---------------------------------------------------------------------
// Danh mục CCDC & máy (toàn công ty)
// ---------------------------------------------------------------------
function CatalogTab({ lookups, perm, tools, toolRows, showToast, onChanged }) {
  const [search, setSearch] = useState('')
  const [kind, setKind] = useState('all')
  const [condition, setCondition] = useState('all')
  const [lentTo, setLentTo] = useState('all') // 'all' | 'in_store' | project_id
  const [showDisposed, setShowDisposed] = useState(false)
  const [dialog, setDialog] = useState(null) // { kind: 'new' | 'edit' | 'dispose', row }
  const disposed = useAsync(() => (showDisposed ? fetchTools({ disposed: true }) : null), [showDisposed])
  const today = todayISO()
  const soon = addDays(today, DUE_SOON_DAYS)

  const source = showDisposed ? (disposed.data || []).map((t) => ({ ...t, outQty: 0, outProjects: [], availableQty: 0 })) : toolRows
  const rows = source
    .filter((t) => kind === 'all' || t.kind === kind)
    .filter((t) => condition === 'all' || t.condition === condition)
    .filter((t) =>
      lentTo === 'all' ? true : lentTo === 'in_store' ? t.availableQty > 0 : t.outProjects.some((o) => o.projectId === lentTo),
    )
    .filter((t) => matches(`${t.asset_code} ${t.name} ${t.spec || ''}`, search))
    .map((t) => ({
      ...t,
      expired: t.inspection_due_on && t.inspection_due_on < today,
      dueSoon: t.inspection_due_on && t.inspection_due_on >= today && t.inspection_due_on <= soon,
    }))

  const loading = showDisposed ? disposed.loading && !disposed.data : tools.loading && !tools.data
  const projectName = (id) => lookups.projectById.get(id)?.name || '(công trình không xem được)'
  // Công trình đang mượn CCDC (để lọc)
  const lendingProjects = [...new Set(toolRows.flatMap((t) => t.outProjects.map((o) => o.projectId)))]
    .map((id) => ({ id, name: projectName(id) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'vi'))

  function done(message) {
    setDialog(null)
    onChanged()
    if (showDisposed) disposed.reload()
    showToast(message)
  }

  function exportCsv() {
    downloadCsv(
      `ccdc-may_${today}`,
      ['Mã tài sản', 'Tên', 'Loại', 'Quy cách', 'ĐVT', 'Tổng SL', 'Đang cho mượn', 'Đang cho mượn tại', 'Còn trong kho', 'Tình trạng', 'Hạn kiểm định', 'Nguyên giá'],
      rows.map((t) => [
        t.asset_code,
        t.name,
        TOOL_KIND[t.kind],
        t.spec || '',
        t.unit,
        csvNumber(t.total_qty),
        csvNumber(t.outQty),
        t.outProjects.map((o) => `${projectName(o.projectId)}: ${o.qty}`).join('; '),
        csvNumber(t.availableQty),
        TOOL_CONDITION[t.condition],
        fmtDate(t.inspection_due_on),
        t.unit_cost === null ? '' : csvNumber(t.unit_cost),
      ]),
    )
  }

  return (
    <section className="panel">
      <div className="ui-toolbar">
        <label className="ui-search">
          <Search size={15} />
          <input type="search" placeholder="Mã tài sản, tên, quy cách..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <select className="ui-select" value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Loại">
          <option value="all">Mọi loại</option>
          {Object.entries(TOOL_KIND).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <select className="ui-select" value={condition} onChange={(e) => setCondition(e.target.value)} aria-label="Tình trạng">
          <option value="all">Mọi tình trạng</option>
          {Object.entries(TOOL_CONDITION).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        {!showDisposed && (
          <select className="ui-select" value={lentTo} onChange={(e) => setLentTo(e.target.value)} aria-label="Đang ở đâu">
            <option value="all">Mọi nơi</option>
            <option value="in_store">Còn trong kho</option>
            {lendingProjects.map((p) => (
              <option key={p.id} value={p.id}>
                Đang cho mượn tại: {p.name}
              </option>
            ))}
          </select>
        )}
        <label className="ui-check">
          <input type="checkbox" checked={showDisposed} onChange={(e) => setShowDisposed(e.target.checked)} />
          Đã thanh lý
        </label>
        <div className="ui-toolbar-right">
          {perm.can('export') && (
            <button type="button" className="ui-btn ghost" onClick={exportCsv} disabled={!rows.length}>
              <Download size={15} /> CSV
            </button>
          )}
          {perm.can('insert') && !showDisposed && (
            <button type="button" className="ui-btn primary" onClick={() => setDialog({ kind: 'new' })}>
              <Plus size={15} /> Thêm CCDC / máy
            </button>
          )}
        </div>
      </div>
      <ErrorBanner message={showDisposed ? disposed.error : tools.error} onRetry={showDisposed ? disposed.reload : tools.reload} />

      <div className="table-scroll">
        <table className="ui-table">
          <thead>
            <tr>
              <th>Mã</th>
              <th>CCDC / máy</th>
              <th>Loại</th>
              <th className="num">Tổng</th>
              <th>Đang cho mượn tại</th>
              <th className="num">Còn trong kho</th>
              <th>Tình trạng</th>
              <th>Hạn kiểm định</th>
              <th className="num">Nguyên giá</th>
              <th aria-label="Thao tác" />
            </tr>
          </thead>
          <tbody>
            <TableState colSpan={10} loading={loading} empty={!loading && rows.length === 0}>
              {showDisposed ? 'Chưa có CCDC nào thanh lý.' : 'Không có CCDC / máy phù hợp.'}
            </TableState>
            {rows.map((t) => (
              <tr key={t.id} className={t.deleted_at ? 'is-void' : ''}>
                <td className="nowrap strong">{t.asset_code}</td>
                <td>
                  <strong>{t.name}</strong>
                  {t.spec && <span className="sub">{t.spec}</span>}
                </td>
                <td>{TOOL_KIND[t.kind]}</td>
                <td className="num nowrap">
                  {t.total_qty} <span className="muted">{t.unit}</span>
                </td>
                <td>
                  {t.outProjects.length === 0 ? (
                    <span className="muted">—</span>
                  ) : (
                    t.outProjects.map((o) => (
                      <span key={o.projectId} className="sub" style={{ color: '#142130', fontSize: 12 }}>
                        {projectName(o.projectId)}: <b>{o.qty}</b> {t.unit}
                      </span>
                    ))
                  )}
                </td>
                <td className={`num strong ${t.availableQty === 0 && !t.deleted_at ? 'text-danger' : ''}`}>{t.availableQty}</td>
                <td>
                  <Badge tone={TOOL_CONDITION_TONE[t.condition]}>{TOOL_CONDITION[t.condition]}</Badge>
                </td>
                <td className="nowrap">
                  {t.inspection_due_on ? fmtDate(t.inspection_due_on) : <span className="muted">—</span>}
                  {t.expired && (
                    <span className="sub">
                      <Badge tone="red">Hết hạn</Badge>
                    </span>
                  )}
                  {t.dueSoon && (
                    <span className="sub">
                      <Badge tone="amber">Sắp hết hạn</Badge>
                    </span>
                  )}
                </td>
                <td className="num">{t.unit_cost === null ? <span className="muted">—</span> : fmtMoney(t.unit_cost)}</td>
                <td className="ui-actions">
                  {perm.can('update') && !t.deleted_at && (
                    <button type="button" className="ui-icon-btn" title="Sửa" onClick={() => setDialog({ kind: 'edit', row: t })}>
                      <Pencil size={15} />
                    </button>
                  )}
                  {perm.can('delete') && (
                    <button
                      type="button"
                      className="ui-icon-btn"
                      title={t.deleted_at ? 'Khôi phục' : 'Thanh lý'}
                      disabled={!t.deleted_at && t.outQty > 0}
                      onClick={() => setDialog({ kind: 'dispose', row: t })}
                    >
                      {t.deleted_at ? <ArchiveRestore size={15} /> : <Archive size={15} />}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="ui-footnote">
        {rows.length} CCDC / máy. Cho mượn: vào tab "Tại công trình", chọn công trình rồi bấm "Giao CCDC / máy"; trả về kho bằng "Nhận lại".
        Số đang cho mượn tính theo các công trình bạn được xem.
      </p>

      {(dialog?.kind === 'new' || dialog?.kind === 'edit') && (
        <ToolDialog
          tool={dialog.kind === 'edit' ? dialog.row : null}
          outQty={dialog.row?.outQty || 0}
          onClose={() => setDialog(null)}
          onSaved={() => done(dialog.kind === 'new' ? 'Đã thêm CCDC / máy.' : 'Đã lưu thay đổi.')}
        />
      )}
      {dialog?.kind === 'dispose' && (
        <ConfirmDialog
          title={dialog.row.deleted_at ? 'Khôi phục CCDC / máy' : 'Thanh lý CCDC / máy'}
          message={
            dialog.row.deleted_at
              ? `Đưa "${dialog.row.name}" (${dialog.row.asset_code}) trở lại danh mục đang sở hữu?`
              : `Thanh lý "${dialog.row.name}" (${dialog.row.asset_code})? CCDC sẽ ẩn khỏi danh mục và không giao được nữa; lịch sử giao nhận vẫn giữ nguyên.`
          }
          confirmLabel={dialog.row.deleted_at ? 'Khôi phục' : 'Thanh lý'}
          danger={!dialog.row.deleted_at}
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            try {
              await setToolDisposed(dialog.row.id, !dialog.row.deleted_at)
              done(dialog.row.deleted_at ? 'Đã khôi phục CCDC.' : 'Đã thanh lý CCDC.')
              return null
            } catch (err) {
              return toMessage(err)
            }
          }}
        />
      )}
    </section>
  )
}
