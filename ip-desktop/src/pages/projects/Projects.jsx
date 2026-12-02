// Trang "Công trình": danh sách công trình + thêm / sửa / lưu trữ, xem chi tiết
// (nhân sự phân công, hồ sơ làm trước, tài chính, lịch sử trạng thái).
import { useMemo, useState } from 'react'
import { Download, Plus, RefreshCw, Search } from 'lucide-react'
import StatCard from '../../components/StatCard'
import ProgressBar from '../../components/ProgressBar'
import ProjectDialog from '../../components/projects/ProjectDialog'
import ProjectDetail from '../../components/projects/ProjectDetail'
import { Badge, ErrorBanner, TableState, useToast } from '../../components/ui'
import { useAsync } from '../../hooks/useAsync'
import { useModulePermissions } from '../../hooks/permissions'
import { useProjectLookups } from '../../hooks/projects'
import { fetchActiveManagers, fetchFinancials, fetchProjectList, fetchProjectProgress } from '../../services/projects'
import { ACTIVE_STATUSES, CONTRACT_STATUS, PROJECT_STATUS, PROJECT_STATUS_TONE, PROJECT_TYPE, employeeLabel } from '../../utils/labels'
import { csvNumber, downloadCsv, fmtDate, fmtMoney, fmtMoneyShort, matches, num, todayISO } from '../../utils/format'
import { deadlineInfo, progressInfo } from '../../utils/progress'

export default function Projects({ params, onNavigate }) {
  const perm = useModulePermissions('projects')
  const profitPerm = useModulePermissions('profit')
  const lookups = useProjectLookups()
  const [toast, showToast] = useToast()

  const [archived, setArchived] = useState(false)
  const [filters, setFilters] = useState({ search: '', status: 'active', type: 'all', contract: 'all' })
  const setFilter = (key) => (e) => setFilters((f) => ({ ...f, [key]: e.target.value }))
  const [selectedId, setSelectedId] = useState(params?.projectId || null)
  const [editing, setEditing] = useState(null) // null | 'new' | project

  const list = useAsync(() => fetchProjectList({ archived }), [archived])
  const progress = useAsync(fetchProjectProgress, [])
  const financials = useAsync(fetchFinancials, []) // rỗng nếu không có quyền "Lợi nhuận"
  const managers = useAsync(fetchActiveManagers, [])

  const reloadAll = () => {
    list.reload()
    progress.reload()
    financials.reload()
    managers.reload()
    lookups.reload()
  }

  const today = todayISO()
  const hasMoney = (financials.data || []).length > 0

  // Gắn tiến độ, hạn, giá trị HĐ, chỉ huy trưởng, tên CĐT / phòng vào từng công trình
  const rows = useMemo(() => {
    const progressById = new Map((progress.data || []).map((r) => [r.project_id, r]))
    const moneyById = new Map((financials.data || []).map((r) => [r.project_id, r]))
    const managerById = new Map()
    for (const m of managers.data || []) {
      if (!managerById.has(m.project_id) || m.is_primary) managerById.set(m.project_id, m.employee_id)
    }
    return (list.data || []).map((p) => ({
      ...p,
      progressRow: progressInfo(p, progressById.get(p.id)),
      due: deadlineInfo(p, today),
      money: moneyById.get(p.id),
      client: lookups.partnerById.get(p.client_id)?.name || '',
      department: lookups.departmentById.get(p.department_id)?.name || '',
      manager: employeeLabel(lookups.employeeById.get(managerById.get(p.id))),
    }))
  }, [list.data, progress.data, financials.data, managers.data, lookups.partnerById, lookups.departmentById, lookups.employeeById, today])

  const visible = rows.filter((r) => {
    if (filters.status === 'active' && !ACTIVE_STATUSES.includes(r.status)) return false
    if (!['active', 'all'].includes(filters.status) && r.status !== filters.status) return false
    if (filters.type !== 'all' && r.project_type !== filters.type) return false
    if (filters.contract !== 'all' && r.contract_status !== filters.contract) return false
    return matches(`${r.code || ''} ${r.name} ${r.address || ''} ${r.client} ${r.manager}`, filters.search)
  })

  const active = rows.filter((r) => ACTIVE_STATUSES.includes(r.status))
  const unsigned = active.filter((r) => r.contract_status === 'unsigned_working')
  const signOverdue = unsigned.filter((r) => r.sign_due_on && r.sign_due_on < today).length
  const stats = archived
    ? [{ label: 'Công trình đã lưu trữ', value: String(rows.length), note: 'Khôi phục trong phần chi tiết công trình' }]
    : [
        { label: 'Đang theo dõi', value: String(active.length), note: `${rows.length} công trình trong hệ thống` },
        { label: 'Đang thi công', value: String(rows.filter((r) => r.status === 'in_progress').length), note: `${rows.filter((r) => r.status === 'preparing').length} đang chuẩn bị` },
        { label: 'Tạm dừng / chậm tiến độ', value: `${rows.filter((r) => r.status === 'paused').length} / ${active.filter((r) => r.progressRow.behind).length}`, note: 'Chậm từ 5% so với kế hoạch' },
        hasMoney
          ? { label: 'Giá trị HĐ đang theo dõi', value: fmtMoneyShort(active.reduce((s, r) => s + num(r.money?.contract_value), 0)), note: `${unsigned.length} chưa ký HĐ${signOverdue ? ` · ${signOverdue} quá hạn ký` : ''}` }
          : { label: 'Chưa ký hợp đồng', value: String(unsigned.length), note: signOverdue ? `${signOverdue} công trình quá hạn ký` : 'Đang làm trước khi ký HĐ' },
      ]

  const selected = rows.find((r) => r.id === selectedId)

  function exportCsv() {
    const headers = ['Mã', 'Tên công trình', 'Mảng', 'Chủ đầu tư', 'Địa điểm', 'Phòng phụ trách', 'Chỉ huy trưởng', 'Trạng thái', 'Hợp đồng', 'Ngày ký / hạn ký', 'Khởi công', 'Hoàn thành dự kiến', '% hoàn thành', '% kế hoạch']
    if (hasMoney) headers.push('Giá trị HĐ', 'Dự toán chi phí')
    downloadCsv(
      `cong-trinh_${today}`,
      headers,
      visible.map((r) => {
        const row = [
          r.code || '', r.name, PROJECT_TYPE[r.project_type], r.client, r.address || '', r.department, r.manager,
          PROJECT_STATUS[r.status], CONTRACT_STATUS[r.contract_status],
          fmtDate(r.contract_status === 'signed' ? r.signed_on : r.sign_due_on),
          fmtDate(r.start_date), fmtDate(r.end_date), csvNumber(r.progressRow.progress), csvNumber(r.progressRow.target),
        ]
        if (hasMoney) row.push(csvNumber(r.money?.contract_value), csvNumber(r.money?.budget_cost))
        return row
      }),
    )
  }

  function afterChange(message, { close = false } = {}) {
    if (close) setSelectedId(null)
    reloadAll()
    showToast(message)
  }

  const noAccess = !perm.loading && !perm.error && !perm.can('select')
  const colCount = hasMoney ? 8 : 7

  return (
    <div className="dashboard ui-page">
      {toast}
      <div className="page-heading">
        <div>
          <p className="date-line">Điều hành · Công trình</p>
          <h1>Công trình</h1>
        </div>
        <div className="heading-actions">
          <button type="button" className="export-button" onClick={reloadAll}>
            <RefreshCw size={15} /> Tải lại
          </button>
          {perm.can('export') && (
            <button type="button" className="export-button" onClick={exportCsv} disabled={!visible.length}>
              <Download size={15} /> Xuất Excel (CSV)
            </button>
          )}
          {perm.can('insert') && (
            <button type="button" className="ui-btn primary lg" onClick={() => setEditing('new')}>
              <Plus size={16} /> Thêm công trình
            </button>
          )}
        </div>
      </div>

      {noAccess && <ErrorBanner message="Tài khoản chưa được cấp quyền xem module Công trình. Liên hệ quản trị viên." />}
      <ErrorBanner message={lookups.error} onRetry={lookups.reload} />

      <section className={`stats-grid ${archived ? 'single' : ''}`}>
        {stats.map((item) => (
          <StatCard item={item} key={item.label} />
        ))}
      </section>

      <section className="panel">
        <div className="ui-toolbar">
          <label className="ui-search">
            <Search size={15} />
            <input type="search" placeholder="Tên, mã, địa điểm, chủ đầu tư, chỉ huy trưởng..." value={filters.search} onChange={setFilter('search')} />
          </label>
          <select className="ui-select" value={filters.status} onChange={setFilter('status')} aria-label="Trạng thái" disabled={archived}>
            <option value="active">Đang theo dõi</option>
            {Object.entries(PROJECT_STATUS).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
            <option value="all">Tất cả trạng thái</option>
          </select>
          <select className="ui-select" value={filters.type} onChange={setFilter('type')} aria-label="Mảng">
            <option value="all">Tất cả mảng</option>
            {Object.entries(PROJECT_TYPE).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
          <select className="ui-select" value={filters.contract} onChange={setFilter('contract')} aria-label="Hợp đồng">
            <option value="all">Mọi tình trạng HĐ</option>
            {Object.entries(CONTRACT_STATUS).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
          <label className="ui-check">
            <input
              type="checkbox"
              checked={archived}
              onChange={(e) => {
                setArchived(e.target.checked)
                setFilters((f) => ({ ...f, status: e.target.checked ? 'all' : 'active' }))
              }}
            />
            Công trình đã lưu trữ
          </label>
        </div>

        <ErrorBanner message={list.error} onRetry={list.reload} />

        <div className="table-scroll">
          <table className="ui-table">
            <thead>
              <tr>
                <th>Công trình</th>
                <th>Chủ đầu tư / chỉ huy</th>
                <th>Thời gian</th>
                <th>Tiến độ</th>
                {hasMoney && <th className="num">Giá trị HĐ</th>}
                <th>Hợp đồng</th>
                <th>Trạng thái</th>
                <th aria-label="Thao tác" />
              </tr>
            </thead>
            <tbody>
              <TableState colSpan={colCount} loading={list.loading && !list.data} empty={!list.loading && visible.length === 0}>
                {archived ? 'Không có công trình đã lưu trữ.' : 'Không có công trình phù hợp.'}
              </TableState>
              {visible.map((r) => (
                <tr key={r.id} className="clickable" onClick={() => setSelectedId(r.id)}>
                  <td className="ui-cell-main">
                    <strong>{r.name}</strong>
                    <span className="sub">{[r.code, PROJECT_TYPE[r.project_type], r.address].filter(Boolean).join(' · ')}</span>
                  </td>
                  <td className="ui-cell-text">
                    {r.client || <span className="muted">Chưa có CĐT</span>}
                    <span className="sub">{r.manager ? `CHT: ${r.manager}` : r.department}</span>
                  </td>
                  <td className="nowrap">
                    {r.start_date ? fmtDate(r.start_date) : '—'} → {r.due.deadline}
                    <span className={`sub ${r.due.overdue ? 'text-danger' : ''}`}>{r.due.remaining}</span>
                  </td>
                  <td>
                    <ProgressBar {...r.progressRow} />
                  </td>
                  {hasMoney && <td className="num strong">{r.money ? fmtMoney(r.money.contract_value) : '—'}</td>}
                  <td>
                    {r.contract_status === 'signed' ? (
                      <Badge tone="green">Đã ký{r.signed_on ? ` ${fmtDate(r.signed_on)}` : ''}</Badge>
                    ) : (
                      <Badge tone={r.sign_due_on && r.sign_due_on < today ? 'red' : 'amber'} title={r.work_basis || ''}>
                        Chưa ký{r.sign_due_on ? ` · hạn ${fmtDate(r.sign_due_on)}` : ''}
                      </Badge>
                    )}
                  </td>
                  <td>
                    <Badge tone={PROJECT_STATUS_TONE[r.status]}>{PROJECT_STATUS[r.status]}</Badge>
                  </td>
                  <td className="ui-actions muted">›</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="ui-footnote">
          {visible.length} / {rows.length} công trình. Bấm vào một dòng để xem nhân sự, hồ sơ, tài chính và lịch sử.
        </p>
      </section>

      {selected && (
        <ProjectDetail
          key={selected.id}
          project={selected}
          progress={selected.progressRow}
          lookups={lookups}
          perm={perm}
          profitPerm={profitPerm}
          initialTab={params?.tab}
          onEdit={(p) => setEditing(p)}
          onChanged={afterChange}
          onNavigate={onNavigate}
          onClose={() => setSelectedId(null)}
          showToast={showToast}
        />
      )}

      {editing && (
        <ProjectDialog
          project={editing === 'new' ? null : editing}
          lookups={lookups}
          canChangeDepartment={perm.canAll('update')}
          canEditMoney={profitPerm.can('update')}
          onClose={() => setEditing(null)}
          onSaved={(saved, warning) => {
            setEditing(null)
            if (editing === 'new') setSelectedId(saved.id)
            reloadAll()
            showToast(warning || (editing === 'new' ? 'Đã thêm công trình.' : 'Đã lưu thay đổi.'), warning ? 'error' : 'success')
          }}
        />
      )}
    </div>
  )
}
