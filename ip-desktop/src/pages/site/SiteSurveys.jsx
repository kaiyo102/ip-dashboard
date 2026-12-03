// Màn hình "Hiện trường › Khảo sát cải tạo": danh sách đợt khảo sát của công trình,
// mở một đợt để dựng mặt bằng, ghi cửa / tường / ảnh và lập hạng mục cải tạo.
import { useState } from 'react'
import { ChevronRight, Plus, RefreshCw, Search } from 'lucide-react'
import SiteProjectBar, { NoProject } from '../../components/site/SiteProjectBar'
import SurveyDetail from '../../components/site/SurveyDetail'
import { SurveyDialog } from '../../components/site/SurveyDialogs'
import { ConfirmDialog, ErrorBanner, TableState, useToast } from '../../components/ui'
import { useAsync } from '../../hooks/useAsync'
import { toMessage } from '../../hooks/errors'
import { useSiteLookups, useSiteModule, useSiteProject } from '../../hooks/site'
import { deleteSurvey, fetchSurveyCategories, fetchSurveys } from '../../services/site'
import { employeeLabel } from '../../utils/labels'
import { fmtDate, matches } from '../../utils/format'
import '../../assets/css/site.css'

export default function SiteSurveys({ params }) {
  const lookups = useSiteLookups()
  const { projectId, project, projects, selectProject } = useSiteProject(params, lookups)
  const perm = useSiteModule('Khảo sát cải tạo', ['surveys', 'survey', 'renovation_survey', 'site_survey', 'renovation'], /survey|khao_sat/)
  const [toast, showToast] = useToast()
  const [search, setSearch] = useState('')
  const [openId, setOpenId] = useState(params?.surveyId || null)
  const [dialog, setDialog] = useState(null) // { kind: 'new' | 'edit' | 'delete', row }

  const list = useAsync(() => (projectId ? fetchSurveys(projectId) : null), [projectId])
  const categories = useAsync(fetchSurveyCategories, [])
  const surveys = list.data || []
  const open = surveys.find((s) => s.id === openId)
  const visible = surveys.filter((s) => matches(`${s.name} ${s.note || ''}`, search))

  function changeProject(id) {
    setOpenId(null)
    selectProject(id)
  }

  function done(message, nextOpenId) {
    setDialog(null)
    list.reload()
    if (nextOpenId !== undefined) setOpenId(nextOpenId)
    showToast(message)
  }

  const noAccess = !perm.loading && !perm.unknown && !perm.can('select')

  return (
    <div className="dashboard ui-page">
      {toast}
      <div className="page-heading">
        <div>
          <p className="date-line">Hiện trường · Khảo sát cải tạo</p>
          <h1>Khảo sát cải tạo</h1>
        </div>
        <div className="heading-actions">
          <button type="button" className="export-button" onClick={() => { lookups.reload(); list.reload(); categories.reload() }}>
            <RefreshCw size={15} /> Tải lại
          </button>
          {perm.can('insert') && !open && (
            <button type="button" className="ui-btn primary lg" disabled={!projectId} onClick={() => setDialog({ kind: 'new' })}>
              <Plus size={16} /> Đợt khảo sát mới
            </button>
          )}
        </div>
      </div>

      {noAccess && <ErrorBanner message="Tài khoản chưa được cấp quyền xem module Khảo sát cải tạo. Liên hệ quản trị viên." />}
      <ErrorBanner message={lookups.error} onRetry={lookups.reload} />

      <SiteProjectBar projects={projects} projectId={projectId} project={project} onChange={changeProject} />

      {!projectId ? (
        <NoProject loading={lookups.loading} />
      ) : open ? (
        <SurveyDetail
          key={open.id}
          survey={open}
          project={project}
          lookups={lookups}
          perm={perm}
          categories={categories}
          showToast={showToast}
          onBack={() => setOpenId(null)}
          onEdit={() => setDialog({ kind: 'edit', row: open })}
          onDelete={() => setDialog({ kind: 'delete', row: open })}
        />
      ) : (
        <section className="panel">
          <div className="ui-toolbar">
            <label className="ui-search">
              <Search size={15} />
              <input type="search" placeholder="Tên đợt, yêu cầu của khách..." value={search} onChange={(e) => setSearch(e.target.value)} />
            </label>
          </div>
          <ErrorBanner message={list.error} onRetry={list.reload} />
          <div className="table-scroll">
            <table className="ui-table">
              <thead>
                <tr>
                  <th>Ngày</th>
                  <th>Đợt khảo sát</th>
                  <th className="num">Số tầng</th>
                  <th>Người khảo sát</th>
                  <th>Yêu cầu / ghi chú</th>
                  <th aria-label="Mở" />
                </tr>
              </thead>
              <tbody>
                <TableState colSpan={6} loading={list.loading && !list.data} empty={!list.loading && visible.length === 0}>
                  {surveys.length ? 'Không có đợt khảo sát phù hợp.' : 'Công trình chưa có đợt khảo sát nào.'}
                </TableState>
                {visible.map((s) => (
                  <tr key={s.id} className="clickable" onClick={() => setOpenId(s.id)}>
                    <td className="nowrap">{fmtDate(s.survey_date)}</td>
                    <td className="strong">{s.name}</td>
                    <td className="num">{s.floor_count}</td>
                    <td>{employeeLabel(lookups.employeeById.get(s.surveyor_employee_id)) || <span className="muted">—</span>}</td>
                    <td className="ui-cell-text" title={s.note || ''}>
                      {s.note || ''}
                    </td>
                    <td className="ui-actions">
                      <ChevronRight size={16} color="#84909d" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="ui-footnote">Bấm vào một đợt để mở mặt bằng, cửa, tường, hạng mục và ảnh hiện trạng.</p>
        </section>
      )}

      {(dialog?.kind === 'new' || dialog?.kind === 'edit') && (
        <SurveyDialog
          survey={dialog.kind === 'edit' ? dialog.row : null}
          project={project}
          employees={lookups.employees}
          employeeById={lookups.employeeById}
          myEmployeeId={lookups.myEmployeeId}
          onClose={() => setDialog(null)}
          onSaved={(row) => (dialog.kind === 'new' ? done('Đã tạo đợt khảo sát.', row?.id || null) : done('Đã lưu đợt khảo sát.'))}
        />
      )}
      {dialog?.kind === 'delete' && (
        <ConfirmDialog
          title="Xoá đợt khảo sát"
          message={`Xoá đợt "${dialog.row.name}" ngày ${fmtDate(dialog.row.survey_date)}? Toàn bộ phòng, cửa, tường, hạng mục và ảnh của đợt cũng bị xoá. Không khôi phục được.`}
          confirmLabel="Xoá đợt"
          danger
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            try {
              await deleteSurvey(dialog.row.id)
              done('Đã xoá đợt khảo sát.', null)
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
