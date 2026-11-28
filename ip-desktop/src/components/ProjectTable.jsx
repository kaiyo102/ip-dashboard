import { ChevronRight } from 'lucide-react'
import ProgressBar from './ProgressBar'

export default function ProjectTable({ projects }) {
  return (
    <section className="panel project-panel">
      <div className="panel-heading">
        <div><h2>Công trình đang theo dõi</h2><span className="count">5</span></div>
        <a href="#">Tất cả công trình <ChevronRight size={15} /></a>
      </div>
      <div className="table-scroll">
        <table className="project-table">
          <thead><tr><th>CÔNG TRÌNH</th><th>TIẾN ĐỘ</th><th>CP/DT</th><th>HẠN</th><th>TRẠNG THÁI</th></tr></thead>
          <tbody>
            {projects.map((project) => (
              <tr key={project.code}>
                <td className="project-name">
                  <strong>{project.name}</strong>
                  <span>{project.code}</span>
                  <small>{project.detail}</small>
                </td>
                <td><ProgressBar {...project} /></td>
                <td className={`cost-value ${project.cost >= 90 ? 'text-danger' : ''}`}>{project.cost}%</td>
                <td className="deadline"><span>{project.deadline}</span><small>{project.remaining}</small></td>
                <td><span className={`status ${project.status === 'Tạm dừng' ? 'paused' : ''}`}>{project.status}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}