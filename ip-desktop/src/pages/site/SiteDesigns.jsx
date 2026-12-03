// Màn hình "Hiện trường › Thiết kế mẫu": các phương án thiết kế của dự án tư vấn thiết kế
// (design_options), so sánh thông số và đánh dấu phương án khách chọn.
// Chưa có trình xem khối 3D: params chỉ hiển thị / so sánh dạng bảng.
import { useMemo, useState } from 'react'
import { CheckCircle2, Columns3, Copy, Download, List, Pencil, Plus, RefreshCw, Trash2, XCircle } from 'lucide-react'
import StatCard from '../../components/StatCard'
import SiteProjectBar, { NoProject } from '../../components/site/SiteProjectBar'
import DesignOptionDialog, { paramText } from '../../components/site/DesignOptionDialog'
import { Badge, ConfirmDialog, ErrorBanner, TableState, Tabs, useToast } from '../../components/ui'
import { useAsync } from '../../hooks/useAsync'
import { toMessage } from '../../hooks/errors'
import { useSiteLookups, useSiteModule, useSiteProject } from '../../hooks/site'
import { chooseDesignOption, deleteDesignOption, fetchDesignOptions, updateDesignOption } from '../../services/site'
import { csvNumber, downloadCsv, fmtDate, todayISO } from '../../utils/format'
import '../../assets/css/site.css'

// Chỉ dự án tư vấn thiết kế (hàm cố định để useSiteProject không tính lại)
const isDesignProject = (p) => p.project_type === 'design_consulting'

export default function SiteDesigns({ params }) {
  const lookups = useSiteLookups()
  const { projectId, project, projects, selectProject } = useSiteProject(params, lookups, isDesignProject)
  const perm = useSiteModule('Thiết kế mẫu', ['design_options', 'design', 'design_samples', 'sample_design'], /design|thiet_ke/)
  const [toast, showToast] = useToast()
  const [tab, setTab] = useState('list')
  const [dialog, setDialog] = useState(null) // { kind: 'new' | 'edit' | 'copy' | 'choose' | 'unchoose' | 'delete', row }

  const list = useAsync(() => (projectId ? fetchDesignOptions(projectId) : null), [projectId])
  const options = useMemo(() => list.data || [], [list.data])
  const chosen = options.find((o) => o.is_chosen)

  // Tất cả thông số (khoá cấp 1) xuất hiện trong các phương án, theo thứ tự gặp
  const paramKeys = useMemo(() => {
    const keys = []
    for (const o of options) for (const k of Object.keys(o.params || {})) if (!keys.includes(k)) keys.push(k)
    return keys
  }, [options])

  const stats = [
    { label: 'Phương án', value: String(options.length), note: options.length ? `Mới nhất ${fmtDate(options[0].option_date)}` : 'Chưa có phương án' },
    { label: 'Khách đã chọn', value: chosen ? chosen.name : '—', note: chosen ? `Ngày chọn ${fmtDate(chosen.chosen_on)}` : 'Chưa chọn phương án nào' },
    { label: 'Thông số so sánh', value: String(paramKeys.length), note: 'Số thông số khác nhau giữa các phương án' },
  ]

  function done(message) {
    setDialog(null)
    list.reload()
    showToast(message)
  }

  async function run(action, message) {
    try {
      await action()
      done(message)
      return null
    } catch (err) {
      return toMessage(err)
    }
  }

  function exportCsv() {
    downloadCsv(
      `thiet-ke-mau_${project?.code || ''}_${todayISO()}`,
      ['Thông số', ...options.map((o) => `${o.name}${o.is_chosen ? ' (khách chọn)' : ''}`)],
      [
        ['Ngày lập', ...options.map((o) => fmtDate(o.option_date))],
        ...paramKeys.map((k) => [
          k,
          ...options.map((o) => {
            const v = o.params?.[k]
            return typeof v === 'number' ? csvNumber(v) : paramText(v)
          }),
        ]),
        ['Ghi chú', ...options.map((o) => o.note || '')],
      ],
    )
  }

  const noAccess = !perm.loading && !perm.unknown && !perm.can('select')

  return (
    <div className="dashboard ui-page">
      {toast}
      <div className="page-heading">
        <div>
          <p className="date-line">Hiện trường · Thiết kế mẫu</p>
          <h1>Thiết kế mẫu</h1>
        </div>
        <div className="heading-actions">
          <button type="button" className="export-button" onClick={() => { lookups.reload(); list.reload() }}>
            <RefreshCw size={15} /> Tải lại
          </button>
          {perm.can('export') && (
            <button type="button" className="export-button" onClick={exportCsv} disabled={!options.length}>
              <Download size={15} /> CSV so sánh
            </button>
          )}
          {perm.can('insert') && (
            <button type="button" className="ui-btn primary lg" disabled={!projectId} onClick={() => setDialog({ kind: 'new' })}>
              <Plus size={16} /> Thêm phương án
            </button>
          )}
        </div>
      </div>

      {noAccess && <ErrorBanner message="Tài khoản chưa được cấp quyền xem module Thiết kế mẫu. Liên hệ quản trị viên." />}
      <ErrorBanner message={lookups.error} onRetry={lookups.reload} />

      <SiteProjectBar projects={projects} projectId={projectId} project={project} onChange={selectProject} />

      {!projectId ? (
        <NoProject loading={lookups.loading} message="Chưa có dự án tư vấn thiết kế nào bạn được xem. Thiết kế mẫu chỉ dùng cho dự án loại Tư vấn thiết kế." />
      ) : (
        <>
          <section className="stats-grid">
            {stats.map((item) => (
              <StatCard item={item} key={item.label} />
            ))}
          </section>

          <ErrorBanner message={list.error} onRetry={list.reload} />

          <Tabs
            value={tab}
            onChange={setTab}
            tabs={[
              { value: 'list', label: 'Danh sách phương án', icon: List, count: options.length },
              { value: 'compare', label: 'So sánh thông số', icon: Columns3 },
            ]}
          />

          {tab === 'list' ? (
            <section className="panel">
              <div className="table-scroll">
                <table className="ui-table">
                  <thead>
                    <tr>
                      <th>Ngày lập</th>
                      <th>Phương án</th>
                      <th>Thông số</th>
                      <th>Khách chọn</th>
                      <th aria-label="Thao tác" />
                    </tr>
                  </thead>
                  <tbody>
                    <TableState colSpan={5} loading={list.loading && !list.data} empty={!list.loading && options.length === 0}>
                      Dự án chưa có phương án thiết kế nào.
                    </TableState>
                    {options.map((o) => {
                      const entries = Object.entries(o.params || {})
                      return (
                        <tr key={o.id}>
                          <td className="nowrap">{fmtDate(o.option_date)}</td>
                          <td>
                            <strong>{o.name}</strong>
                            {o.note && <span className="sub">{o.note}</span>}
                          </td>
                          <td>
                            {entries.length ? (
                              <div className="site-param-chips">
                                {entries.slice(0, 6).map(([k, v]) => (
                                  <span key={k}>
                                    {k}: {paramText(v).slice(0, 40)}
                                  </span>
                                ))}
                                {entries.length > 6 && <span>+{entries.length - 6}</span>}
                              </div>
                            ) : (
                              <span className="muted">—</span>
                            )}
                          </td>
                          <td className="nowrap">
                            {o.is_chosen ? (
                              <>
                                <Badge tone="green">Đã chọn</Badge>
                                <span className="sub">{fmtDate(o.chosen_on)}</span>
                              </>
                            ) : (
                              <span className="muted">—</span>
                            )}
                          </td>
                          <td className="ui-actions">
                            {perm.can('update') &&
                              (o.is_chosen ? (
                                <button type="button" className="ui-icon-btn" title="Bỏ chọn" onClick={() => setDialog({ kind: 'unchoose', row: o })}>
                                  <XCircle size={15} />
                                </button>
                              ) : (
                                <button type="button" className="ui-icon-btn" title="Khách chọn phương án này" onClick={() => setDialog({ kind: 'choose', row: o })}>
                                  <CheckCircle2 size={15} />
                                </button>
                              ))}
                            {perm.can('insert') && (
                              <button type="button" className="ui-icon-btn" title="Nhân bản" onClick={() => setDialog({ kind: 'copy', row: o })}>
                                <Copy size={15} />
                              </button>
                            )}
                            {perm.can('update') && (
                              <button type="button" className="ui-icon-btn" title="Sửa" onClick={() => setDialog({ kind: 'edit', row: o })}>
                                <Pencil size={15} />
                              </button>
                            )}
                            {perm.can('delete') && (
                              <button type="button" className="ui-icon-btn danger" title="Xoá" onClick={() => setDialog({ kind: 'delete', row: o })}>
                                <Trash2 size={15} />
                              </button>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <p className="ui-footnote">Mỗi dự án chỉ có một phương án được khách chọn. Chưa có trình xem khối 3D; thông số được lưu để dựng khối sau.</p>
            </section>
          ) : (
            <section className="panel">
              {options.length === 0 ? (
                <div className="ui-empty">Chưa có phương án để so sánh.</div>
              ) : (
                <div className="table-scroll">
                  <table className="ui-table site-compare">
                    <thead>
                      <tr>
                        <th>Thông số</th>
                        {options.map((o) => (
                          <th key={o.id} className={o.is_chosen ? 'chosen' : ''}>
                            {o.name}
                            {o.is_chosen && <span className="sub">Khách chọn</span>}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="strong">Ngày lập</td>
                        {options.map((o) => (
                          <td key={o.id} className={o.is_chosen ? 'chosen' : ''}>
                            {fmtDate(o.option_date)}
                          </td>
                        ))}
                      </tr>
                      {paramKeys.map((k) => {
                        const values = options.map((o) => paramText(o.params?.[k]))
                        const differs = new Set(values).size > 1
                        return (
                          <tr key={k}>
                            <td className="strong">
                              {k}
                              {differs && <span className="sub">Khác nhau</span>}
                            </td>
                            {options.map((o, i) => (
                              <td key={o.id} className={`ui-cell-text ${o.is_chosen ? 'chosen' : ''}`} title={values[i]}>
                                {values[i] || <span className="muted">—</span>}
                              </td>
                            ))}
                          </tr>
                        )
                      })}
                      <tr>
                        <td className="strong">Ghi chú</td>
                        {options.map((o) => (
                          <td key={o.id} className={`ui-cell-text ${o.is_chosen ? 'chosen' : ''}`} title={o.note || ''}>
                            {o.note || <span className="muted">—</span>}
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </>
      )}

      {(dialog?.kind === 'new' || dialog?.kind === 'edit' || dialog?.kind === 'copy') && (
        <DesignOptionDialog
          option={dialog.kind === 'edit' ? dialog.row : null}
          copyFrom={dialog.kind === 'copy' ? dialog.row : null}
          project={project}
          onClose={() => setDialog(null)}
          onSaved={() => done(dialog.kind === 'edit' ? 'Đã lưu phương án.' : 'Đã thêm phương án.')}
        />
      )}
      {dialog?.kind === 'choose' && (
        <ConfirmDialog
          title="Khách chọn phương án"
          message={`Đánh dấu "${dialog.row.name}" là phương án khách chọn (ngày ${fmtDate(todayISO())})?${chosen ? ` Phương án đang chọn "${chosen.name}" sẽ được bỏ chọn.` : ''}`}
          confirmLabel="Chọn phương án"
          onClose={() => setDialog(null)}
          onConfirm={() => run(() => chooseDesignOption(projectId, dialog.row.id, todayISO()), 'Đã đánh dấu phương án khách chọn.')}
        />
      )}
      {dialog?.kind === 'unchoose' && (
        <ConfirmDialog
          title="Bỏ chọn phương án"
          message={`Bỏ đánh dấu khách chọn của "${dialog.row.name}"?`}
          confirmLabel="Bỏ chọn"
          onClose={() => setDialog(null)}
          onConfirm={() => run(() => updateDesignOption(dialog.row.id, { is_chosen: false, chosen_on: null }), 'Đã bỏ chọn phương án.')}
        />
      )}
      {dialog?.kind === 'delete' && (
        <ConfirmDialog
          title="Xoá phương án"
          message={`Xoá hẳn phương án "${dialog.row.name}"? Không khôi phục được.`}
          confirmLabel="Xoá"
          danger
          onClose={() => setDialog(null)}
          onConfirm={() => run(() => deleteDesignOption(dialog.row.id), 'Đã xoá phương án.')}
        />
      )}
    </div>
  )
}
