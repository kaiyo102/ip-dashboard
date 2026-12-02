// Màn hình "Hiện trường › Giám sát": biên bản kiểm tra / nghiệm thu của công trình
// và theo dõi khắc phục tồn tại (bảng inspections).
import { useMemo, useState } from 'react'
import { CircleCheck, Download, Pencil, Plus, Printer, RefreshCw, RotateCcw, Search, Trash2 } from 'lucide-react'
import StatCard from '../../components/StatCard'
import SiteProjectBar, { NoProject } from '../../components/site/SiteProjectBar'
import InspectionDialog from '../../components/site/InspectionDialog'
import { Badge, ConfirmDialog, ErrorBanner, TableState, useToast } from '../../components/ui'
import { useAsync } from '../../hooks/useAsync'
import { toMessage } from '../../hooks/errors'
import { useSiteLookups, useSiteModule, useSiteProject } from '../../hooks/site'
import { deleteInspection, fetchInspections, updateInspection } from '../../services/site'
import { employeeLabel, projectLabel } from '../../utils/labels'
import { FIX_STATUS, FIX_STATUS_TONE, INSPECTION_KIND, INSPECTION_RESULT, INSPECTION_RESULT_TONE } from '../../utils/siteLabels'
import { downloadCsv, fmtDate, matches, todayISO } from '../../utils/format'
import '../../assets/css/site.css'

export default function SiteInspections({ params }) {
  const lookups = useSiteLookups()
  const { projectId, project, projects, selectProject } = useSiteProject(params, lookups)
  const perm = useSiteModule('Giám sát', ['inspections', 'supervision', 'inspection', 'quality'], /inspect|supervis|giam_sat/)
  const [toast, showToast] = useToast()

  const list = useAsync(() => (projectId ? fetchInspections(projectId) : null), [projectId])
  const [filters, setFilters] = useState({ search: '', kind: 'all', result: 'all', fix: params?.onlyOpen ? 'open' : 'all' })
  const setFilter = (key) => (e) => setFilters((f) => ({ ...f, [key]: e.target.value }))
  const [dialog, setDialog] = useState(null) // { kind: 'new' | 'edit' | 'fix' | 'reopen' | 'delete', row }
  const today = todayISO()

  const rows = useMemo(
    () =>
      (list.data || []).map((r) => ({
        ...r,
        overdue: r.fix_status === 'open' && r.fix_due_on && r.fix_due_on < today,
        author: employeeLabel(lookups.employeeById.get(r.created_by)),
        fixer: employeeLabel(lookups.employeeById.get(r.fixed_by)),
      })),
    [list.data, lookups.employeeById, today],
  )
  const visible = rows
    .filter((r) => filters.kind === 'all' || r.kind === filters.kind)
    .filter((r) => filters.result === 'all' || r.result === filters.result)
    .filter((r) => filters.fix === 'all' || (filters.fix === 'overdue' ? r.overdue : r.fix_status === filters.fix))
    .filter((r) => matches(`${r.doc_no || ''} ${r.item} ${r.issue_text || ''}`, filters.search))

  const open = rows.filter((r) => r.fix_status === 'open')
  const stats = [
    { label: 'Biên bản', value: String(rows.length), note: `${rows.filter((r) => r.kind !== 'site_check').length} nghiệm thu · ${rows.filter((r) => r.kind === 'site_check').length} kiểm tra hiện trường` },
    {
      label: 'Tỷ lệ đạt',
      value: rows.length ? `${Math.round((rows.filter((r) => r.result === 'pass').length / rows.length) * 100)}%` : '—',
      note: `${rows.filter((r) => r.result === 'conditional').length} đạt có điều kiện · ${rows.filter((r) => r.result === 'fail').length} không đạt`,
      progress: rows.length ? Math.round((rows.filter((r) => r.result === 'pass').length / rows.length) * 100) : undefined,
    },
    { label: 'Tồn tại chưa khắc phục', value: String(open.length), note: `${rows.filter((r) => r.fix_status === 'fixed').length} đã khắc phục` },
    { label: 'Quá hạn khắc phục', value: String(rows.filter((r) => r.overdue).length), note: 'Chưa khắc phục và đã quá hạn' },
  ]

  function done(message) {
    setDialog(null)
    list.reload()
    showToast(message)
  }

  async function confirmFix(row, reopen) {
    try {
      await updateInspection(
        row.id,
        reopen
          ? { fix_status: 'open', fixed_on: null, fixed_by: null }
          : { fix_status: 'fixed', fixed_on: today, fixed_by: lookups.myEmployeeId },
      )
      done(reopen ? 'Đã mở lại tồn tại.' : 'Đã xác nhận khắc phục.')
      return null
    } catch (err) {
      return toMessage(err)
    }
  }

  function exportCsv() {
    downloadCsv(
      `giam-sat_${project?.code || project?.name || ''}_${today}`,
      ['Ngày', 'Số biên bản', 'Loại', 'Hạng mục / vị trí', 'Kết quả', 'Tồn tại', 'Hạn khắc phục', 'Tình trạng khắc phục', 'Ngày khắc phục', 'Người lập'],
      visible.map((r) => [
        fmtDate(r.inspection_date),
        r.doc_no || '',
        INSPECTION_KIND[r.kind],
        r.item,
        INSPECTION_RESULT[r.result],
        r.issue_text || '',
        fmtDate(r.fix_due_on),
        FIX_STATUS[r.fix_status],
        fmtDate(r.fixed_on),
        r.author,
      ]),
    )
  }

  const noAccess = !perm.loading && !perm.unknown && !perm.can('select')

  return (
    <div className="dashboard ui-page">
      {toast}
      <div className="page-heading">
        <div>
          <p className="date-line">Hiện trường · Giám sát</p>
          <h1>Giám sát &amp; nghiệm thu</h1>
        </div>
        <div className="heading-actions">
          <button type="button" className="export-button" onClick={() => { lookups.reload(); list.reload() }}>
            <RefreshCw size={15} /> Tải lại
          </button>
          <button type="button" className="export-button" onClick={() => window.print()} disabled={!visible.length}>
            <Printer size={15} /> In danh sách
          </button>
          {perm.can('export') && (
            <button type="button" className="export-button" onClick={exportCsv} disabled={!visible.length}>
              <Download size={15} /> CSV
            </button>
          )}
          {perm.can('insert') && (
            <button type="button" className="ui-btn primary lg" disabled={!projectId} onClick={() => setDialog({ kind: 'new' })}>
              <Plus size={16} /> Lập biên bản
            </button>
          )}
        </div>
      </div>

      {noAccess && <ErrorBanner message="Tài khoản chưa được cấp quyền xem module Giám sát. Liên hệ quản trị viên." />}
      <ErrorBanner message={lookups.error} onRetry={lookups.reload} />

      <div className="no-print">
        <SiteProjectBar projects={projects} projectId={projectId} project={project} onChange={selectProject} />
      </div>

      {!projectId ? (
        <NoProject loading={lookups.loading} />
      ) : (
        <>
          <section className="stats-grid no-print">
            {stats.map((item) => (
              <StatCard item={item} key={item.label} />
            ))}
          </section>

          <section className="panel">
            <div className="ui-toolbar no-print">
              <label className="ui-search">
                <Search size={15} />
                <input type="search" placeholder="Số biên bản, hạng mục, tồn tại..." value={filters.search} onChange={setFilter('search')} />
              </label>
              <select className="ui-select" value={filters.kind} onChange={setFilter('kind')} aria-label="Loại biên bản">
                <option value="all">Mọi loại biên bản</option>
                {Object.entries(INSPECTION_KIND).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
              <select className="ui-select" value={filters.result} onChange={setFilter('result')} aria-label="Kết quả">
                <option value="all">Mọi kết quả</option>
                {Object.entries(INSPECTION_RESULT).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
              <select className="ui-select" value={filters.fix} onChange={setFilter('fix')} aria-label="Khắc phục">
                <option value="all">Mọi tình trạng khắc phục</option>
                <option value="open">Chưa khắc phục</option>
                <option value="overdue">Quá hạn khắc phục</option>
                <option value="fixed">Đã khắc phục</option>
                <option value="na">Không cần khắc phục</option>
              </select>
            </div>

            <div className="print-only site-print-title">
              <h2>DANH SÁCH BIÊN BẢN GIÁM SÁT – NGHIỆM THU</h2>
              <p>
                {projectLabel(project)} · In ngày {fmtDate(today)}
              </p>
            </div>

            <ErrorBanner message={list.error} onRetry={list.reload} />
            <div className="table-scroll">
              <table className="ui-table">
                <thead>
                  <tr>
                    <th>Ngày</th>
                    <th>Số BB</th>
                    <th>Loại</th>
                    <th>Hạng mục / vị trí</th>
                    <th>Kết quả</th>
                    <th>Tồn tại</th>
                    <th>Khắc phục</th>
                    <th className="no-print" aria-label="Thao tác" />
                  </tr>
                </thead>
                <tbody>
                  <TableState colSpan={8} loading={list.loading && !list.data} empty={!list.loading && visible.length === 0}>
                    {rows.length ? 'Không có biên bản phù hợp.' : 'Công trình chưa có biên bản nào.'}
                  </TableState>
                  {visible.map((r) => (
                    <tr key={r.id}>
                      <td className="nowrap">{fmtDate(r.inspection_date)}</td>
                      <td className="nowrap strong">{r.doc_no || '—'}</td>
                      <td>{INSPECTION_KIND[r.kind]}</td>
                      <td>
                        <strong>{r.item}</strong>
                        {r.author && <span className="sub">Lập: {r.author}</span>}
                      </td>
                      <td>
                        <Badge tone={INSPECTION_RESULT_TONE[r.result]}>{INSPECTION_RESULT[r.result]}</Badge>
                      </td>
                      <td className="ui-cell-text" title={r.issue_text || ''}>
                        {r.issue_text || <span className="muted">—</span>}
                      </td>
                      <td className="nowrap">
                        <Badge tone={r.overdue ? 'red' : FIX_STATUS_TONE[r.fix_status]}>{r.overdue ? 'Quá hạn' : FIX_STATUS[r.fix_status]}</Badge>
                        {r.fix_status === 'open' && r.fix_due_on && <span className="sub">Hạn {fmtDate(r.fix_due_on)}</span>}
                        {r.fix_status === 'fixed' && (
                          <span className="sub">
                            {fmtDate(r.fixed_on)}
                            {r.fixer ? ` · ${r.fixer}` : ''}
                          </span>
                        )}
                      </td>
                      <td className="ui-actions no-print">
                        {perm.can('update') && r.fix_status === 'open' && (
                          <button type="button" className="ui-icon-btn" title="Xác nhận đã khắc phục" onClick={() => setDialog({ kind: 'fix', row: r })}>
                            <CircleCheck size={15} />
                          </button>
                        )}
                        {perm.can('update') && r.fix_status === 'fixed' && (
                          <button type="button" className="ui-icon-btn" title="Mở lại tồn tại" onClick={() => setDialog({ kind: 'reopen', row: r })}>
                            <RotateCcw size={15} />
                          </button>
                        )}
                        {perm.can('update') && (
                          <button type="button" className="ui-icon-btn" title="Sửa" onClick={() => setDialog({ kind: 'edit', row: r })}>
                            <Pencil size={15} />
                          </button>
                        )}
                        {perm.can('delete') && (
                          <button type="button" className="ui-icon-btn danger" title="Xoá biên bản" onClick={() => setDialog({ kind: 'delete', row: r })}>
                            <Trash2 size={15} />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="ui-footnote no-print">
              {visible.length} / {rows.length} biên bản.
            </p>
          </section>
        </>
      )}

      {(dialog?.kind === 'new' || dialog?.kind === 'edit') && (
        <InspectionDialog
          inspection={dialog.kind === 'edit' ? dialog.row : null}
          project={project}
          onClose={() => setDialog(null)}
          onSaved={() => done(dialog.kind === 'new' ? 'Đã lưu biên bản.' : 'Đã lưu thay đổi.')}
        />
      )}
      {(dialog?.kind === 'fix' || dialog?.kind === 'reopen') && (
        <ConfirmDialog
          title={dialog.kind === 'fix' ? 'Xác nhận đã khắc phục' : 'Mở lại tồn tại'}
          message={
            dialog.kind === 'fix'
              ? `Xác nhận tồn tại của biên bản ${dialog.row.doc_no || ''} (${dialog.row.item}) đã được khắc phục hôm nay ${fmtDate(today)}? Bạn sẽ được ghi là người xác nhận.`
              : `Mở lại tồn tại của biên bản ${dialog.row.doc_no || ''} (${dialog.row.item})? Ngày và người xác nhận khắc phục sẽ bị xoá.`
          }
          confirmLabel={dialog.kind === 'fix' ? 'Đã khắc phục' : 'Mở lại'}
          onClose={() => setDialog(null)}
          onConfirm={() => confirmFix(dialog.row, dialog.kind === 'reopen')}
        />
      )}
      {dialog?.kind === 'delete' && (
        <ConfirmDialog
          title="Xoá biên bản"
          message={`Xoá hẳn biên bản ${dialog.row.doc_no || ''} ngày ${fmtDate(dialog.row.inspection_date)} (${dialog.row.item})? Không khôi phục được.`}
          confirmLabel="Xoá"
          danger
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            try {
              await deleteInspection(dialog.row.id)
              done('Đã xoá biên bản.')
              return null
            } catch (err) {
              return toMessage(err)
            }
          }}
        />
      )}
    </div>
  )
}
