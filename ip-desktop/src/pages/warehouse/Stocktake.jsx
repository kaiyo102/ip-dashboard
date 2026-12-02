// Màn hình "Kiểm kê": đối chiếu tồn sổ sách với số đếm thực tế tại một ngày,
// ghi phiếu điều chỉnh chênh lệch vào stock_movements (thừa -> phiếu nhập, thiếu -> phiếu xuất),
// số phiếu dạng KK-yymmdd-NN để nhận biết.
//
// Tồn sổ sách lấy từ report_stock_nxt(ngày, ngày) -> đúng tồn tại cuối ngày kiểm kê,
// kể cả khi kiểm kê lùi ngày. Số đếm được lưu nháp trên máy (localStorage) cho tới khi ghi sổ.
import { useEffect, useMemo, useState } from 'react'
import { Ban, ClipboardCheck, Download, Eraser, ListChecks, Printer, RefreshCw, Search } from 'lucide-react'
import StatCard from '../../components/StatCard'
import { Badge, ErrorBanner, Field, Modal, ProjectSelect, ReasonDialog, TableState, useToast } from '../../components/ui'
import { useAsync } from '../../hooks/useAsync'
import { useModulePermissions } from '../../hooks/permissions'
import { avgPrice, useWarehouseLookups } from '../../hooks/warehouse'
import { employeeLabel, projectLabel } from '../../utils/labels'
import { toMessage } from '../../hooks/errors'
import { fetchStocktakeHistory, postStocktake, reportStockNxt, voidMovement } from '../../services/warehouse'
import { csvNumber, downloadCsv, fmtDate, fmtMoney, fmtQty, matches, num, todayISO } from '../../utils/format'
import '../../assets/css/warehouse.css'

const round3 = (n) => Math.round(n * 1000) / 1000

// ---------- Nháp số đếm (localStorage) ----------
function readDraft(key) {
  if (!key) return {}
  try {
    return JSON.parse(localStorage.getItem(key)) || {}
  } catch {
    return {}
  }
}
function writeDraft(key, value) {
  if (!key) return
  try {
    if (Object.keys(value).length) localStorage.setItem(key, JSON.stringify(value))
    else localStorage.removeItem(key)
  } catch {
    // Hết dung lượng / bị chặn: bỏ qua, chỉ mất tính năng lưu nháp
  }
}

export default function Stocktake({ params }) {
  const perm = useModulePermissions('materials')
  const lookups = useWarehouseLookups()
  const [toast, showToast] = useToast()

  const [projectId, setProjectId] = useState(params?.projectId || null)
  const [date, setDate] = useState(todayISO())
  const [handlerId, setHandlerId] = useState('')
  const [note, setNote] = useState('')
  const [search, setSearch] = useState('')
  const [onlyDiff, setOnlyDiff] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [voiding, setVoiding] = useState(null)

  // Số đếm thực tế: { project_material_id: "chuỗi người dùng gõ" }, nạp lại nháp khi đổi công trình / ngày
  const draftKey = projectId && date ? `wh-stocktake:${projectId}:${date}` : null
  const [counts, setCounts] = useState(() => readDraft(draftKey))
  const [countsKey, setCountsKey] = useState(draftKey)
  if (countsKey !== draftKey) {
    setCountsKey(draftKey)
    setCounts(readDraft(draftKey))
  }
  useEffect(() => writeDraft(draftKey, counts), [draftKey, counts])

  const book = useAsync(() => (projectId && date ? reportStockNxt(date, date, projectId) : null), [projectId, date])
  const history = useAsync(() => (projectId ? fetchStocktakeHistory(projectId) : null), [projectId])

  const lines = useMemo(
    () =>
      (book.data || []).map((r) => {
        const stock = lookups.stockByPm.get(r.project_material_id)
        const raw = counts[r.project_material_id] ?? ''
        const actual = raw === '' ? null : num(raw)
        const bookQty = num(r.closing_qty)
        const diff = actual === null ? null : round3(actual - bookQty)
        const price = avgPrice(stock)
        return {
          pmId: r.project_material_id,
          name: r.material_name,
          unit: r.unit,
          normCode: stock?.norm_code,
          bookQty,
          raw,
          actual,
          diff,
          price,
          diffValue: diff === null ? 0 : diff * price,
        }
      }),
    [book.data, counts, lookups.stockByPm],
  )

  const visible = lines.filter((l) => matches(`${l.name} ${l.normCode || ''}`, search)).filter((l) => !onlyDiff || (l.diff !== null && l.diff !== 0))
  const counted = lines.filter((l) => l.actual !== null)
  const surplus = counted.filter((l) => l.diff > 0)
  const shortage = counted.filter((l) => l.diff < 0)
  const invalid = counted.filter((l) => l.actual < 0)
  const adjustments = [...surplus, ...shortage]
  const shortageValue = shortage.reduce((s, l) => s + l.diffValue, 0)

  const stats = [
    { label: 'Đã đếm', value: `${counted.length}/${lines.length}`, note: 'Vật tư đã nhập số thực tế', progress: lines.length ? Math.round((counted.length / lines.length) * 100) : 0 },
    { label: 'Khớp sổ sách', value: String(counted.length - adjustments.length), note: 'Thực tế bằng tồn sổ sách' },
    { label: 'Thừa', value: String(surplus.length), note: 'Ghi phiếu nhập, đơn giá 0 (không tính thêm chi phí)' },
    { label: 'Thiếu', value: String(shortage.length), note: `Giá trị hao hụt ≈ ${fmtMoney(Math.abs(shortageValue))} đ` },
  ]

  const project = lookups.projectById.get(projectId)
  const canPost = perm.can('insert')

  function setCount(pmId, value) {
    setCounts((c) => {
      const next = { ...c }
      if (value === '') delete next[pmId]
      else next[pmId] = value
      return next
    })
  }

  function fillWithBook() {
    setCounts((c) => {
      const next = { ...c }
      for (const l of lines) if (next[l.pmId] === undefined) next[l.pmId] = String(l.bookQty)
      return next
    })
  }

  async function post() {
    const result = await postStocktake({
      projectId,
      date,
      handlerEmployeeId: handlerId,
      note: note.trim(),
      lines: counted.map((l) => ({ projectMaterialId: l.pmId, bookQty: l.bookQty, actualQty: l.actual })),
    })
    setCounts({})
    setConfirming(false)
    book.reload()
    history.reload()
    lookups.reloadStock()
    showToast(result.length ? `Đã ghi ${result.length} phiếu điều chỉnh kiểm kê.` : 'Số đếm khớp sổ sách, không cần điều chỉnh.')
  }

  async function confirmVoid(reason) {
    try {
      await voidMovement(voiding.id, reason)
      setVoiding(null)
      history.reload()
      book.reload()
      lookups.reloadStock()
      showToast('Đã huỷ phiếu điều chỉnh.')
      return null
    } catch (err) {
      return toMessage(err)
    }
  }

  function exportCsv() {
    downloadCsv(
      `kiem-ke_${project?.code || project?.name || ''}_${date}`,
      ['Vật tư', 'ĐVT', 'Tồn sổ sách', 'Thực tế', 'Chênh lệch', 'Đơn giá BQ', 'Giá trị chênh lệch'],
      lines.map((l) => [
        l.name,
        l.unit,
        csvNumber(l.bookQty),
        l.actual === null ? '' : csvNumber(l.actual),
        l.diff === null ? '' : csvNumber(l.diff),
        csvNumber(Math.round(l.price)),
        l.diff === null ? '' : csvNumber(Math.round(l.diffValue)),
      ]),
    )
  }

  const historyRows = (history.data || []).map((m) => {
    const stock = lookups.stockByPm.get(m.project_material_id)
    return { ...m, materialName: stock?.material_name || '—', unit: stock?.unit || '' }
  })

  return (
    <div className="dashboard ui-page">
      {toast}
      <div className="page-heading">
        <div>
          <p className="date-line">Kho · Kiểm kê</p>
          <h1>Kiểm kê kho</h1>
        </div>
        <div className="heading-actions">
          <button type="button" className="export-button" onClick={() => { book.reload(); history.reload(); lookups.reloadAll() }}>
            <RefreshCw size={15} /> Tải lại
          </button>
          <button type="button" className="export-button" onClick={() => window.print()} disabled={!lines.length}>
            <Printer size={15} /> In phiếu kiểm kê
          </button>
          {perm.can('export') && (
            <button type="button" className="export-button" onClick={exportCsv} disabled={!lines.length}>
              <Download size={15} /> CSV
            </button>
          )}
          {canPost && (
            <button
              type="button"
              className="ui-btn primary lg"
              disabled={!counted.length || invalid.length > 0 || book.loading}
              onClick={() => setConfirming(true)}
            >
              <ClipboardCheck size={16} /> Ghi sổ điều chỉnh
            </button>
          )}
        </div>
      </div>

      <ErrorBanner message={lookups.error} onRetry={lookups.reloadAll} />

      <section className="panel wh-stocktake-setup no-print">
        <div className="ui-form-grid four">
          <Field label="Công trình" required>
            <ProjectSelect projects={lookups.projects} value={projectId} onChange={setProjectId} />
          </Field>
          <Field label="Ngày kiểm kê" required hint="Tồn sổ sách tính đến hết ngày này">
            <input type="date" className="ui-input" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Người kiểm kê">
            <select className="ui-select" value={handlerId} onChange={(e) => setHandlerId(e.target.value)}>
              <option value="">— Không chọn —</option>
              {lookups.employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {employeeLabel(emp)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Ghi chú đợt kiểm kê">
            <input className="ui-input" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="VD: Kiểm kê cuối tháng" />
          </Field>
        </div>
      </section>

      {!projectId ? (
        <section className="panel">
          <div className="ui-empty">Chọn công trình để lập phiếu kiểm kê.</div>
        </section>
      ) : (
        <>
          <section className="stats-grid no-print">
            {stats.map((item) => <StatCard item={item} key={item.label} />)}
          </section>

          <section className="panel">
            <div className="ui-toolbar no-print">
              <label className="ui-search">
                <Search size={15} />
                <input type="search" placeholder="Tìm vật tư..." value={search} onChange={(e) => setSearch(e.target.value)} />
              </label>
              <label className="ui-check">
                <input type="checkbox" checked={onlyDiff} onChange={(e) => setOnlyDiff(e.target.checked)} />
                Chỉ dòng chênh lệch
              </label>
              <div className="ui-toolbar-right">
                <button type="button" className="ui-btn ghost" onClick={fillWithBook} disabled={!lines.length} title="Điền tồn sổ sách vào các ô chưa nhập">
                  <ListChecks size={15} /> Điền theo sổ sách
                </button>
                <button type="button" className="ui-btn ghost" onClick={() => setCounts({})} disabled={!counted.length}>
                  <Eraser size={15} /> Xoá số đã nhập
                </button>
              </div>
            </div>

            <div className="print-only wh-print-title">
              <h2>PHIẾU KIỂM KÊ VẬT TƯ</h2>
              <p>
                {projectLabel(project)} · Ngày {fmtDate(date)}
                {handlerId ? ` · Người kiểm kê: ${employeeLabel(lookups.employeeById.get(handlerId))}` : ''}
              </p>
            </div>

            <ErrorBanner message={book.error} onRetry={book.reload} />
            {invalid.length > 0 && <ErrorBanner message="Số thực tế không được âm." />}

            <div className="table-scroll">
              <table className="ui-table wh-count-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Vật tư</th>
                    <th>ĐVT</th>
                    <th className="num">Tồn sổ sách</th>
                    <th className="num">Thực tế</th>
                    <th className="num">Chênh lệch</th>
                    <th className="num">Đơn giá BQ</th>
                    <th className="num">Giá trị chênh lệch</th>
                  </tr>
                </thead>
                <tbody>
                  <TableState colSpan={8} loading={book.loading} empty={!book.loading && visible.length === 0}>
                    {lines.length ? 'Không có dòng phù hợp.' : 'Công trình chưa có vật tư.'}
                  </TableState>
                  {!book.loading &&
                    visible.map((l, i) => (
                      <tr key={l.pmId} className={l.diff > 0 ? 'row-surplus' : l.diff < 0 ? 'row-shortage' : ''}>
                        <td className="muted">{i + 1}</td>
                        <td>
                          <strong>{l.name}</strong>
                          {l.normCode && <span className="sub">{l.normCode}</span>}
                        </td>
                        <td>{l.unit}</td>
                        <td className="num strong">{fmtQty(l.bookQty)}</td>
                        <td className="num">
                          <input
                            type="number"
                            className="ui-input wh-count-input"
                            min="0"
                            step="any"
                            value={l.raw}
                            aria-label={`Số thực tế ${l.name}`}
                            onChange={(e) => setCount(l.pmId, e.target.value)}
                          />
                        </td>
                        <td className={`num strong ${l.diff > 0 ? 'text-green' : l.diff < 0 ? 'text-danger' : 'muted'}`}>
                          {l.diff === null ? '' : l.diff > 0 ? `+${fmtQty(l.diff)}` : l.diff < 0 ? `−${fmtQty(-l.diff)}` : '0'}
                        </td>
                        <td className="num muted">{fmtMoney(l.price)}</td>
                        <td className={`num ${l.diff < 0 ? 'text-danger' : ''}`}>{l.diff ? fmtMoney(l.diffValue) : ''}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>

            <div className="print-only wh-signatures">
              <div>
                <b>Người lập phiếu</b>
                <span>(Ký, ghi rõ họ tên)</span>
              </div>
              <div>
                <b>Thủ kho</b>
                <span>(Ký, ghi rõ họ tên)</span>
              </div>
              <div>
                <b>Chỉ huy trưởng</b>
                <span>(Ký, ghi rõ họ tên)</span>
              </div>
            </div>
            <p className="ui-footnote no-print">Số đếm được lưu nháp tự động trên máy này cho tới khi ghi sổ.</p>
          </section>

          <section className="panel no-print">
            <div className="panel-heading">
              <div>
                <h2>Lịch sử điều chỉnh kiểm kê</h2>
                <span className="count">{historyRows.length}</span>
              </div>
            </div>
            <ErrorBanner message={history.error} onRetry={history.reload} />
            <div className="table-scroll">
              <table className="ui-table">
                <thead>
                  <tr>
                    <th>Ngày</th>
                    <th>Số phiếu</th>
                    <th>Vật tư</th>
                    <th>Loại</th>
                    <th className="num">Số lượng</th>
                    <th>Ghi chú</th>
                    <th>Trạng thái</th>
                    <th aria-label="Thao tác" />
                  </tr>
                </thead>
                <tbody>
                  <TableState colSpan={8} loading={history.loading} empty={!history.loading && historyRows.length === 0}>
                    Công trình chưa có điều chỉnh kiểm kê.
                  </TableState>
                  {historyRows.map((m) => (
                    <tr key={m.id} className={m.status === 'void' ? 'is-void' : ''}>
                      <td className="nowrap">{fmtDate(m.movement_date)}</td>
                      <td className="nowrap strong">{m.doc_no}</td>
                      <td>{m.materialName}</td>
                      <td>{m.movement_type === 'receipt' ? <Badge tone="green">Thừa</Badge> : <Badge tone="red">Thiếu</Badge>}</td>
                      <td className="num nowrap">
                        {fmtQty(m.quantity)} <span className="muted">{m.unit}</span>
                      </td>
                      <td className="ui-cell-text" title={m.note || ''}>{m.note}</td>
                      <td>{m.status === 'void' ? <Badge tone="gray" title={m.void_reason || ''}>Đã huỷ</Badge> : <Badge tone="green">Đã ghi sổ</Badge>}</td>
                      <td className="ui-actions">
                        {m.status === 'posted' && perm.can('update') && perm.can('delete') && (
                          <button type="button" className="ui-icon-btn danger" title="Huỷ phiếu điều chỉnh" onClick={() => setVoiding(m)}>
                            <Ban size={15} />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {confirming && (
        <ConfirmStocktake
          project={project}
          date={date}
          adjustments={adjustments}
          matched={counted.length - adjustments.length}
          onConfirm={post}
          onClose={() => setConfirming(false)}
        />
      )}

      {voiding && (
        <ReasonDialog
          title={`Huỷ phiếu điều chỉnh ${voiding.doc_no}`}
          description={`${voiding.materialName}: ${voiding.movement_type === 'receipt' ? 'thừa' : 'thiếu'} ${fmtQty(voiding.quantity)} ${voiding.unit}. Tồn kho sẽ trở lại như trước khi điều chỉnh.`}
          onConfirm={confirmVoid}
          onClose={() => setVoiding(null)}
        />
      )}
    </div>
  )
}

function ConfirmStocktake({ project, date, adjustments, matched, onConfirm, onClose }) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function submit() {
    setSaving(true)
    setError('')
    try {
      await onConfirm()
    } catch (err) {
      setError(toMessage(err))
      setSaving(false)
    }
  }

  return (
    <Modal
      title="Ghi sổ điều chỉnh kiểm kê"
      subtitle={`${projectLabel(project)} · Ngày ${fmtDate(date)}`}
      onClose={onClose}
      wide
      footer={
        <>
          <button type="button" className="ui-btn ghost" onClick={onClose} disabled={saving}>
            Đóng
          </button>
          <button type="button" className="ui-btn primary" onClick={submit} disabled={saving}>
            {saving ? 'Đang ghi sổ...' : adjustments.length ? `Ghi ${adjustments.length} phiếu điều chỉnh` : 'Xác nhận'}
          </button>
        </>
      }
    >
      <div className="ui-note">
        {adjustments.length === 0
          ? `Tất cả ${matched} vật tư đã đếm đều khớp sổ sách. Không có phiếu nào cần ghi.`
          : `Sẽ ghi ${adjustments.length} phiếu (thừa → phiếu nhập đơn giá 0, thiếu → phiếu xuất). ${matched} vật tư khớp sổ sách không cần ghi. Tất cả được ghi trong một lần: lỗi một dòng thì không dòng nào được ghi.`}
      </div>
      {adjustments.length > 0 && (
        <div className="table-scroll ui-confirm-list">
          <table className="ui-table">
            <thead>
              <tr>
                <th>Vật tư</th>
                <th className="num">Sổ sách</th>
                <th className="num">Thực tế</th>
                <th className="num">Điều chỉnh</th>
                <th>Phiếu</th>
              </tr>
            </thead>
            <tbody>
              {adjustments.map((l) => (
                <tr key={l.pmId}>
                  <td className="strong">{l.name}</td>
                  <td className="num">{fmtQty(l.bookQty)}</td>
                  <td className="num">{fmtQty(l.actual)}</td>
                  <td className={`num strong ${l.diff > 0 ? 'text-green' : 'text-danger'}`}>
                    {l.diff > 0 ? '+' : '−'}
                    {fmtQty(Math.abs(l.diff))} {l.unit}
                  </td>
                  <td>{l.diff > 0 ? <Badge tone="green">Nhập (thừa)</Badge> : <Badge tone="red">Xuất (thiếu)</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ErrorBanner message={error} />
    </Modal>
  )
}
