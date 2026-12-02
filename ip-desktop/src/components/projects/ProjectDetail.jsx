// Ngăn chi tiết một công trình: thông tin, nhân sự phân công, hồ sơ làm trước,
// tài chính (chỉ người có quyền "Lợi nhuận"), lịch sử trạng thái.
import { useMemo, useState } from 'react'
import { Archive, ArchiveRestore, Boxes, FileSignature, History, Info, Pencil, Plus, Star, Trash2, UserMinus, Users, Wallet, FolderCheck } from 'lucide-react'
import MemberDialog from './MemberDialog'
import SignContractDialog from './SignContractDialog'
import { Badge, ConfirmDialog, Drawer, ErrorBanner, Field, InfoList, TableState, Tabs } from '../ui'
import { useAsync } from '../../hooks/useAsync'
import { toMessage } from '../../hooks/errors'
import {
  addPrecontractDoc,
  deleteMember,
  fetchDocTypes,
  fetchMembers,
  fetchPrecontractDocs,
  fetchProjectFinancial,
  fetchProjectMetrics,
  fetchStatusHistory,
  removePrecontractDoc,
  setProjectArchived,
  updateFinancials,
  updateMember,
  updatePrecontractDocNote,
} from '../../services/projects'
import { CONTRACT_STATUS, MEMBER_ROLE, PROJECT_STATUS, PROJECT_STATUS_TONE, PROJECT_TYPE, employeeLabel } from '../../utils/labels'
import { fmtDate, fmtMoney, fmtQty, num, todayISO } from '../../utils/format'

const fmtDateTime = (iso) => (iso ? new Date(iso).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : '')

export default function ProjectDetail({ project, progress, lookups, perm, profitPerm, initialTab, onEdit, onChanged, onNavigate, onClose, showToast }) {
  const [tab, setTab] = useState(initialTab || 'info')
  const [dialog, setDialog] = useState(null) // 'sign' | 'archive'
  const archived = Boolean(project.deleted_at)
  const unsigned = project.contract_status === 'unsigned_working'
  const canUpdate = perm.can('update') && !archived
  const showFinance = profitPerm.can('select')

  const financial = useAsync(() => (showFinance ? fetchProjectFinancial(project.id) : null), [project.id, showFinance])

  const tabs = [
    { value: 'info', label: 'Thông tin', icon: Info },
    { value: 'members', label: 'Nhân sự', icon: Users },
    { value: 'docs', label: 'Hồ sơ làm trước', icon: FolderCheck },
    ...(showFinance ? [{ value: 'finance', label: 'Tài chính', icon: Wallet }] : []),
    { value: 'history', label: 'Lịch sử', icon: History },
  ]

  async function toggleArchive() {
    try {
      await setProjectArchived(project.id, !archived)
      onChanged(archived ? 'Đã khôi phục công trình.' : 'Đã lưu trữ công trình.', { close: true })
      return null
    } catch (err) {
      return toMessage(err)
    }
  }

  return (
    <Drawer
      title={project.name}
      subtitle={[project.code, PROJECT_TYPE[project.project_type], lookups.partnerById.get(project.client_id)?.name].filter(Boolean).join(' · ')}
      badges={
        <>
          <Badge tone={PROJECT_STATUS_TONE[project.status]}>{PROJECT_STATUS[project.status]}</Badge>
          <Badge tone={unsigned ? 'amber' : 'green'}>{CONTRACT_STATUS[project.contract_status]}</Badge>
          {archived && <Badge tone="gray">Đã lưu trữ {fmtDate(project.deleted_at)}</Badge>}
        </>
      }
      onClose={onClose}
      actions={
        <>
          <div className="ui-drawer-buttons">
            {canUpdate && (
              <button type="button" className="ui-btn ghost" onClick={() => onEdit(project)}>
                <Pencil size={15} /> Sửa
              </button>
            )}
            {canUpdate && unsigned && (
              <button type="button" className="ui-btn ghost" onClick={() => setDialog('sign')}>
                <FileSignature size={15} /> Đã ký hợp đồng
              </button>
            )}
            <button type="button" className="ui-btn ghost" onClick={() => onNavigate?.('wh-materials', { projectId: project.id })}>
              <Boxes size={15} /> Kho vật tư
            </button>
            {perm.can('delete') && (
              <button type="button" className="ui-btn ghost" onClick={() => setDialog('archive')}>
                {archived ? <ArchiveRestore size={15} /> : <Archive size={15} />} {archived ? 'Khôi phục' : 'Lưu trữ'}
              </button>
            )}
          </div>
          <Tabs tabs={tabs} value={tab} onChange={setTab} />
        </>
      }
    >
      {tab === 'info' && <InfoTab project={project} progress={progress} lookups={lookups} />}
      {tab === 'members' && <MembersTab project={project} lookups={lookups} canWrite={canUpdate} showToast={showToast} />}
      {tab === 'docs' && <DocsTab project={project} canWrite={canUpdate} showToast={showToast} />}
      {tab === 'finance' && showFinance && (
        <FinanceTab project={project} financial={financial} canEdit={profitPerm.can('update') && !archived} showToast={showToast} />
      )}
      {tab === 'history' && <HistoryTab project={project} lookups={lookups} />}

      {dialog === 'sign' && (
        <SignContractDialog
          project={project}
          currentValue={num(financial.data?.contract_value)}
          canEditMoney={profitPerm.can('update')}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null)
            financial.reload()
            onChanged('Đã chuyển công trình sang "Đã ký hợp đồng".')
          }}
        />
      )}
      {dialog === 'archive' && (
        <ConfirmDialog
          title={archived ? 'Khôi phục công trình' : 'Lưu trữ công trình'}
          message={
            archived
              ? `Đưa "${project.name}" trở lại danh sách công trình đang dùng?`
              : `Lưu trữ "${project.name}"? Công trình sẽ ẩn khỏi danh sách và các ô chọn công trình, dữ liệu vẫn được giữ nguyên và có thể khôi phục.`
          }
          confirmLabel={archived ? 'Khôi phục' : 'Lưu trữ'}
          danger={!archived}
          onConfirm={toggleArchive}
          onClose={() => setDialog(null)}
        />
      )}
    </Drawer>
  )
}

// ---------------------------------------------------------------------
// Thông tin chung
// ---------------------------------------------------------------------
function InfoTab({ project, progress, lookups }) {
  const unsigned = project.contract_status === 'unsigned_working'
  const items = [
    { label: 'Mã công trình', value: project.code },
    { label: 'Mảng', value: PROJECT_TYPE[project.project_type] },
    { label: 'Chủ đầu tư', value: lookups.partnerById.get(project.client_id)?.name },
    { label: 'Phòng phụ trách', value: lookups.departmentById.get(project.department_id)?.name || (project.department_id ? '' : 'Chưa phân phòng') },
    { label: 'Địa điểm', value: project.address, full: true },
    { label: 'Trạng thái', value: PROJECT_STATUS[project.status] },
    { label: 'Hợp đồng', value: CONTRACT_STATUS[project.contract_status] },
    unsigned
      ? { label: 'Hạn ký hợp đồng', value: project.sign_due_on ? fmtDate(project.sign_due_on) : 'Chưa đặt hạn' }
      : { label: 'Ngày ký hợp đồng', value: fmtDate(project.signed_on) },
    { label: 'Cách tính % hoàn thành', value: project.progress_mode === 'by_time' ? 'Theo thời gian' : 'Theo giá trị hạng mục' },
    ...(unsigned ? [{ label: 'Căn cứ làm trước', value: project.work_basis, full: true }] : []),
    { label: 'Ngày khởi công', value: fmtDate(project.start_date) },
    { label: 'Hoàn thành dự kiến', value: fmtDate(project.end_date) },
    ...(project.completed_on ? [{ label: 'Hoàn thành thực tế', value: fmtDate(project.completed_on) }] : []),
    {
      label: 'Tiến độ',
      value: progress.noSchedule
        ? 'Chưa lập tiến độ'
        : `Đạt ${fmtQty(Math.round(progress.actual * 10) / 10)}% · kế hoạch ${progress.target}% (${progress.variance})`,
    },
    { label: 'Ghi chú', value: project.note, full: true },
    { label: 'Tạo lúc', value: fmtDateTime(project.created_at) },
    { label: 'Cập nhật lần cuối', value: fmtDateTime(project.updated_at) },
  ]
  return (
    <section className="panel">
      <InfoList items={items} />
    </section>
  )
}

// ---------------------------------------------------------------------
// Nhân sự phân công (project_members)
// ---------------------------------------------------------------------
const ROLE_ORDER = Object.keys(MEMBER_ROLE)

function MembersTab({ project, lookups, canWrite, showToast }) {
  const members = useAsync(() => fetchMembers(project.id), [project.id])
  const [showEnded, setShowEnded] = useState(false)
  const [editing, setEditing] = useState(null) // null | 'new' | member
  const [removing, setRemoving] = useState(null)
  const today = todayISO()

  const isActive = (m) => m.assigned_from <= today && (!m.assigned_to || m.assigned_to >= today)
  const isFuture = (m) => m.assigned_from > today
  const all = members.data || []
  const rows = all
    .filter((m) => showEnded || isActive(m) || isFuture(m))
    .sort((a, b) => ROLE_ORDER.indexOf(a.member_role) - ROLE_ORDER.indexOf(b.member_role) || Number(b.is_primary) - Number(a.is_primary))
  const endedCount = all.filter((m) => !isActive(m) && !isFuture(m)).length

  async function endAssignment(m) {
    try {
      const saved = await updateMember(m.id, { assigned_to: m.assigned_from > today ? m.assigned_from : today })
      members.setData((rows) => rows.map((r) => (r.id === saved.id ? saved : r)))
      showToast(`Đã kết thúc phân công ${employeeLabel(lookups.employeeById.get(m.employee_id))}.`)
    } catch (err) {
      showToast(toMessage(err), 'error')
    }
  }

  return (
    <section className="panel">
      <div className="ui-toolbar">
        <span className="ui-toolbar-hint muted">Nhân sự được phân công sẽ thấy công trình theo quyền của vai trò mình.</span>
        <label className="ui-check">
          <input type="checkbox" checked={showEnded} onChange={(e) => setShowEnded(e.target.checked)} />
          Hiện cả phân công đã kết thúc ({endedCount})
        </label>
        <div className="ui-toolbar-right">
          {canWrite && (
            <button type="button" className="ui-btn primary" onClick={() => setEditing('new')}>
              <Plus size={15} /> Phân công
            </button>
          )}
        </div>
      </div>
      <ErrorBanner message={members.error} onRetry={members.reload} />
      <div className="table-scroll">
        <table className="ui-table">
          <thead>
            <tr>
              <th>Nhân sự</th>
              <th>Vai trò</th>
              <th>Thời gian</th>
              <th>Ghi chú</th>
              <th aria-label="Thao tác" />
            </tr>
          </thead>
          <tbody>
            <TableState colSpan={5} loading={members.loading && !members.data} empty={!members.loading && rows.length === 0}>
              Chưa phân công nhân sự nào.
            </TableState>
            {rows.map((m) => {
              const emp = lookups.employeeById.get(m.employee_id)
              const ended = !isActive(m) && !isFuture(m)
              return (
                <tr key={m.id} className={ended ? 'is-void' : ''}>
                  <td>
                    <strong>{employeeLabel(emp) || '(nhân sự không xem được)'}</strong>
                    <span className="sub">{emp?.position || ''}</span>
                  </td>
                  <td>
                    {MEMBER_ROLE[m.member_role]}
                    {m.is_primary && (
                      <Badge tone="amber" title="Phụ trách chính">
                        <Star size={10} /> Chính
                      </Badge>
                    )}
                  </td>
                  <td className="nowrap">
                    {fmtDate(m.assigned_from)} → {m.assigned_to ? fmtDate(m.assigned_to) : 'nay'}
                    {isFuture(m) && <span className="sub">Chưa bắt đầu</span>}
                  </td>
                  <td className="ui-cell-text" title={m.note || ''}>{m.note || ''}</td>
                  <td className="ui-actions">
                    {canWrite && (
                      <>
                        <button type="button" className="ui-icon-btn" title="Sửa" onClick={() => setEditing(m)}>
                          <Pencil size={15} />
                        </button>
                        {!m.assigned_to && (
                          <button type="button" className="ui-icon-btn" title="Kết thúc phân công (hôm nay)" onClick={() => endAssignment(m)}>
                            <UserMinus size={15} />
                          </button>
                        )}
                        <button type="button" className="ui-icon-btn danger" title="Xoá phân công (nhập nhầm)" onClick={() => setRemoving(m)}>
                          <Trash2 size={15} />
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {editing && (
        <MemberDialog
          projectId={project.id}
          member={editing === 'new' ? null : editing}
          employees={lookups.employees}
          employeeById={lookups.employeeById}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            members.reload()
            showToast('Đã lưu phân công.')
          }}
        />
      )}
      {removing && (
        <ConfirmDialog
          title="Xoá phân công"
          message={`Xoá hẳn phân công ${employeeLabel(lookups.employeeById.get(removing.employee_id))} (${MEMBER_ROLE[removing.member_role]})? Chỉ dùng khi nhập nhầm; nếu người này thôi phụ trách, hãy dùng "Kết thúc phân công" để giữ lịch sử.`}
          confirmLabel="Xoá"
          danger
          onClose={() => setRemoving(null)}
          onConfirm={async () => {
            try {
              await deleteMember(removing.id)
              setRemoving(null)
              members.reload()
              showToast('Đã xoá phân công.')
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

// ---------------------------------------------------------------------
// Hồ sơ làm trước khi ký HĐ (project_precontract_docs)
// ---------------------------------------------------------------------
function DocsTab({ project, canWrite, showToast }) {
  const types = useAsync(fetchDocTypes, [])
  const docs = useAsync(() => fetchPrecontractDocs(project.id), [project.id])
  const [notes, setNotes] = useState({})
  // Trạng thái tích tạm thời trong lúc chờ CSDL (tích là đổi ngay, lỗi thì trả lại)
  const [pending, setPending] = useState({})
  const unsigned = project.contract_status === 'unsigned_working'

  const docByCode = useMemo(() => new Map((docs.data || []).map((d) => [d.doc_type_code, d])), [docs.data])
  const list = (types.data || []).filter((t) => t.is_active || docByCode.has(t.code))

  const isChecked = (code) => pending[code] ?? docByCode.has(code)
  const have = list.filter((t) => isChecked(t.code)).length

  async function toggle(type) {
    const next = !isChecked(type.code)
    setPending((p) => ({ ...p, [type.code]: next }))
    try {
      if (next) {
        const created = await addPrecontractDoc(project.id, type.code, notes[type.code] ?? '')
        docs.setData((rows) => [...(rows || []), created])
      } else {
        await removePrecontractDoc(project.id, type.code)
        docs.setData((rows) => (rows || []).filter((d) => d.doc_type_code !== type.code))
      }
    } catch (err) {
      showToast(toMessage(err), 'error')
    }
    setPending((p) => {
      const rest = { ...p }
      delete rest[type.code]
      return rest
    })
  }

  async function saveNote(type) {
    const doc = docByCode.get(type.code)
    const value = notes[type.code]
    if (!doc || value === undefined || value === (doc.note || '')) return
    try {
      await updatePrecontractDocNote(project.id, type.code, value.trim())
      docs.setData((rows) => rows.map((d) => (d.doc_type_code === type.code ? { ...d, note: value.trim() } : d)))
      showToast('Đã lưu ghi chú hồ sơ.')
    } catch (err) {
      showToast(toMessage(err), 'error')
    }
  }

  return (
    <section className="panel">
      <div className="ui-summary">
        <span>
          Đã có <b>{have}/{list.length}</b> hồ sơ
        </span>
        {unsigned ? (
          <span>
            Hạn ký HĐ: <b>{project.sign_due_on ? fmtDate(project.sign_due_on) : 'chưa đặt'}</b>
          </span>
        ) : (
          <Badge tone="green">Đã ký hợp đồng – không còn bắt buộc hồ sơ làm trước</Badge>
        )}
      </div>
      {unsigned && project.work_basis && (
        <div className="ui-note ui-note-inset">
          <b>Căn cứ làm trước:</b> {project.work_basis}
        </div>
      )}
      <ErrorBanner message={types.error || docs.error} onRetry={() => { types.reload(); docs.reload() }} />
      <div className="table-scroll">
        <table className="ui-table">
          <thead>
            <tr>
              <th aria-label="Đã có" />
              <th>Loại hồ sơ</th>
              <th>Ghi chú (số văn bản, ngày...)</th>
              <th>Xác nhận</th>
            </tr>
          </thead>
          <tbody>
            <TableState colSpan={4} loading={(types.loading && !types.data) || (docs.loading && !docs.data)} empty={!types.loading && list.length === 0}>
              Chưa có danh mục loại hồ sơ (Dữ liệu › Danh mục).
            </TableState>
            {list.map((t) => {
              const doc = docByCode.get(t.code)
              return (
                <tr key={t.code}>
                  <td style={{ width: 36 }}>
                    <input
                      type="checkbox"
                      checked={isChecked(t.code)}
                      disabled={!canWrite || pending[t.code] !== undefined}
                      onChange={() => toggle(t)}
                      aria-label={t.name}
                    />
                  </td>
                  <td className={doc ? 'strong' : ''}>{t.name}</td>
                  <td>
                    <input
                      className="ui-input"
                      value={notes[t.code] ?? doc?.note ?? ''}
                      disabled={!canWrite}
                      placeholder={doc ? '' : 'Ghi chú (lưu khi tích)'}
                      onChange={(e) => setNotes((n) => ({ ...n, [t.code]: e.target.value }))}
                      onBlur={() => saveNote(t)}
                    />
                  </td>
                  <td className="nowrap muted">{doc ? fmtDateTime(doc.confirmed_at) : ''}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="ui-footnote">Tích khi đã có hồ sơ; người xác nhận và thời điểm được CSDL tự ghi. Thiếu hồ sơ sẽ có cảnh báo trên Tổng quan.</p>
    </section>
  )
}

// ---------------------------------------------------------------------
// Tài chính (project_financials + project_metrics) – chỉ người có quyền "Lợi nhuận"
// ---------------------------------------------------------------------
function FinanceTab({ project, financial, canEdit, showToast }) {
  const metrics = useAsync(fetchProjectMetrics, [])
  const m = (metrics.data || []).find((r) => r.project_id === project.id)
  const [form, setForm] = useState(null) // null = chưa sửa
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const current = financial.data
  const values = form || { contract: current ? String(current.contract_value) : '', budget: current ? String(current.budget_cost) : '' }

  async function save(e) {
    e.preventDefault()
    if (num(values.contract) < 0 || num(values.budget) < 0) return setError('Giá trị không được âm.')
    setSaving(true)
    setError('')
    try {
      const saved = await updateFinancials(project.id, { contractValue: num(values.contract), budgetCost: num(values.budget) })
      financial.setData((row) => ({ ...row, ...saved }))
      setForm(null)
      metrics.reload()
      showToast('Đã lưu giá trị hợp đồng và dự toán.')
    } catch (err) {
      setError(toMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const money = (v) => `${fmtMoney(v)} đ`
  const tone = (v) => (num(v) > 0 ? 'positive' : num(v) < 0 ? 'negative' : '')

  return (
    <>
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>Giá trị hợp đồng & dự toán</h2>
          </div>
        </div>
        <ErrorBanner message={financial.error} onRetry={financial.reload} />
        <form className="ui-form-grid ui-pad" onSubmit={save}>
          <Field
            label={project.contract_status === 'signed' ? 'Giá trị hợp đồng (đ)' : 'Giá trị tạm tính theo báo giá (đ)'}
            hint={values.contract !== '' ? `${fmtMoney(values.contract)} đ` : null}
          >
            <input
              type="number"
              className="ui-input"
              min="0"
              step="any"
              value={values.contract}
              disabled={!canEdit}
              onChange={(e) => setForm({ ...values, contract: e.target.value })}
            />
          </Field>
          <Field label="Dự toán chi phí (đ)" hint={values.budget !== '' ? `${fmtMoney(values.budget)} đ` : null}>
            <input
              type="number"
              className="ui-input"
              min="0"
              step="any"
              value={values.budget}
              disabled={!canEdit}
              onChange={(e) => setForm({ ...values, budget: e.target.value })}
            />
          </Field>
          {canEdit && form && (
            <div className="full ui-form-actions">
              <button type="button" className="ui-btn ghost" onClick={() => setForm(null)} disabled={saving}>
                Huỷ
              </button>
              <button type="submit" className="ui-btn primary" disabled={saving}>
                {saving ? 'Đang lưu...' : 'Lưu'}
              </button>
            </div>
          )}
          <div className="full">
            <ErrorBanner message={error} />
          </div>
        </form>
      </section>

      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>Hiệu quả công trình</h2>
          </div>
        </div>
        <ErrorBanner message={metrics.error} onRetry={metrics.reload} />
        {metrics.loading && !metrics.data ? (
          <div className="ui-empty">Đang tải số liệu...</div>
        ) : !m ? (
          <div className="ui-empty">Chưa có số liệu.</div>
        ) : (
          <div className="ui-metrics">
            <div className="ui-metric">
              <small>Tiến độ</small>
              <strong>{fmtQty(m.progress_pct)}%</strong>
              <span>Kế hoạch {fmtQty(m.plan_pct)}%</span>
            </div>
            <div className="ui-metric">
              <small>Doanh thu ghi nhận</small>
              <strong>{money(m.revenue)}</strong>
              <span>= giá trị HĐ × % hoàn thành</span>
            </div>
            <div className="ui-metric">
              <small>Chi phí thực tế</small>
              <strong>{money(m.total_cost)}</strong>
              <span>
                {num(m.budget_cost) > 0 ? `${Math.round((num(m.total_cost) / num(m.budget_cost)) * 100)}% dự toán` : 'Chưa có dự toán'}
              </span>
            </div>
            <div className="ui-metric">
              <small>Lợi nhuận tạm tính</small>
              <strong className={tone(m.profit)}>{money(m.profit)}</strong>
              <span>Biên {fmtQty(m.margin_pct)}%</span>
            </div>
            <div className="ui-metric">
              <small>Đã thu</small>
              <strong>{money(m.income)}</strong>
              <span>Còn phải thu {money(m.receivable)}</span>
            </div>
            <div className="ui-metric">
              <small>Lợi nhuận dự báo cuối kỳ</small>
              <strong className={tone(m.forecast_profit)}>{money(m.forecast_profit)}</strong>
              <span>Chi phí dự báo {money(m.est_final_cost)}</span>
            </div>
            {project.contract_status === 'unsigned_working' && (
              <div className="ui-metric">
                <small>Vốn chưa bảo đảm</small>
                <strong className={num(m.precontract_exposure) > 0 ? 'negative' : ''}>{money(m.precontract_exposure)}</strong>
                <span>Đã chi khi chưa có hợp đồng</span>
              </div>
            )}
          </div>
        )}
        <p className="ui-footnote">Chi phí = vật tư nhập kho (trừ phần chuyển đi) + giờ công + khoản chi đã duyệt.</p>
      </section>
    </>
  )
}

// ---------------------------------------------------------------------
// Lịch sử trạng thái (project_status_history – chỉ trigger ghi)
// ---------------------------------------------------------------------
function HistoryTab({ project, lookups }) {
  const history = useAsync(() => fetchStatusHistory(project.id), [project.id])
  const rows = history.data || []

  return (
    <section className="panel">
      <ErrorBanner message={history.error} onRetry={history.reload} />
      <div className="table-scroll">
        <table className="ui-table">
          <thead>
            <tr>
              <th>Thời điểm</th>
              <th>Trạng thái</th>
              <th>Hợp đồng</th>
              <th>Người thực hiện</th>
              <th>Lý do</th>
            </tr>
          </thead>
          <tbody>
            <TableState colSpan={5} loading={history.loading && !history.data} empty={!history.loading && rows.length === 0}>
              Chưa có lịch sử.
            </TableState>
            {rows.map((h) => (
              <tr key={h.id}>
                <td className="nowrap">{fmtDateTime(h.changed_at)}</td>
                <td>
                  {h.from_status && h.from_status !== h.to_status ? `${PROJECT_STATUS[h.from_status]} → ` : ''}
                  <strong className="inline">{PROJECT_STATUS[h.to_status]}</strong>
                  {!h.from_status && <span className="sub">Tạo công trình</span>}
                </td>
                <td>
                  {h.from_contract_status && h.from_contract_status !== h.to_contract_status
                    ? `${CONTRACT_STATUS[h.from_contract_status]} → ${CONTRACT_STATUS[h.to_contract_status]}`
                    : CONTRACT_STATUS[h.to_contract_status]}
                </td>
                <td>{employeeLabel(lookups.employeeById.get(h.changed_by)) || <span className="muted">—</span>}</td>
                <td className="ui-cell-text">{h.reason || ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
