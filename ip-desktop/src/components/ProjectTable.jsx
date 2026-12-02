import { ChevronRight, LoaderCircle } from 'lucide-react'
import ProgressBar from './ProgressBar'

// Bảng công trình trên trang Tổng quan.
// rows: [{ id, name, codeLine, detail, progress, target, variance, type, cost, deadline, remaining, overdue, statusLabel, statusTone }]
export default function ProjectTable({ rows, loading, showCost, onOpen, onViewAll }) {
  return (
    <section className="panel project-panel">
      <div className="panel-heading">
        <div>
          <h2>Công trình đang theo dõi</h2>
          <span className="count">{rows.length}</span>
        </div>
        <a
          href="#"
          onClick={(e) => {
            e.preventDefault()
            onViewAll?.()
          }}
        >
          Tất cả công trình <ChevronRight size={15} />
        </a>
      </div>
      <div className="table-scroll">
        <table className="project-table">
          <thead>
            <tr>
              <th>CÔNG TRÌNH</th>
              <th>TIẾN ĐỘ</th>
              <th title="Chi phí thực tế / dự toán chi phí">CP/DT</th>
              <th>HẠN</th>
              <th>TRẠNG THÁI</th>
            </tr>
          </thead>
          <tbody>
            {loading && rows.length === 0 && (
              <tr>
                <td colSpan={5} className="ui-table-state">
                  <span className="ui-loading">
                    <LoaderCircle size={16} className="ui-spin" /> Đang tải dữ liệu...
                  </span>
                </td>
              </tr>
            )}
            {!loading && rows.length === 0 && (
              <tr>
                <td colSpan={5} className="ui-table-state">
                  Không có công trình nào phù hợp.
                </td>
              </tr>
            )}
            {rows.map((project) => (
              <tr key={project.id} className="clickable" onClick={() => onOpen?.(project)}>
                <td className="project-name">
                  <strong>{project.name}</strong>
                  <span>{project.codeLine}</span>
                  <small>{project.detail}</small>
                </td>
                <td>
                  <ProgressBar {...project} />
                </td>
                <td className={`cost-value ${project.cost >= 90 ? 'text-danger' : ''}`}>
                  {showCost && project.cost !== null ? `${project.cost}%` : '—'}
                </td>
                <td className="deadline">
                  <span>{project.deadline}</span>
                  <small className={project.overdue ? 'text-danger' : ''}>{project.remaining}</small>
                </td>
                <td>
                  <span className={`ui-badge ${project.statusTone}`}>{project.statusLabel}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
