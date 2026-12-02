// Thanh chọn công trình đầu các màn hình Hiện trường (+ nút phụ bên phải).
import { Badge, ProjectSelect } from '../ui'
import { PROJECT_STATUS, PROJECT_STATUS_TONE, PROJECT_TYPE } from '../../utils/labels'

export default function SiteProjectBar({ projects, projectId, project, onChange, children }) {
  return (
    <section className="panel">
      <div className="ui-toolbar">
        <ProjectSelect projects={projects} value={projectId} onChange={onChange} />
        {project && (
          <span className="ui-toolbar-hint muted site-project-meta">
            <Badge tone={PROJECT_STATUS_TONE[project.status]}>{PROJECT_STATUS[project.status]}</Badge>
            {[project.code, PROJECT_TYPE[project.project_type]].filter(Boolean).join(' · ')}
          </span>
        )}
        {children && <div className="ui-toolbar-right">{children}</div>}
      </div>
    </section>
  )
}

// Ô trống khi chưa có công trình để xem
export function NoProject({ loading, message = 'Chưa có công trình nào bạn được xem. Chọn công trình ở ô phía trên.' }) {
  return (
    <section className="panel">
      <div className="ui-empty">{loading ? 'Đang tải danh sách công trình...' : message}</div>
    </section>
  )
}
