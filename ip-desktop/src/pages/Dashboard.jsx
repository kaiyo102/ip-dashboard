import { Download } from 'lucide-react'
import { useState } from 'react'
import StatCard from '../components/StatCard'
import ProjectTable from '../components/ProjectTable'
import AlertPanel from '../components/AlertPanel'
import { stats, projects, alerts } from '../data/dashboardData'

export default function Dashboard() {
  const [filter, setFilter] = useState('all')
  const visibleProjects = filter === 'all' ? projects : projects.filter((p) => p.status === filter)

  return (
    <div className="dashboard">
      <div className="page-heading">
        <div>
          <p className="date-line">Thứ Bảy, 28 tháng 11, 2026</p>
          <h1>Chào buổi sáng, Viên</h1>
        </div>
        <div className="heading-actions">
          <span className="demo-badge">Dữ liệu minh họa</span>
          <select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Lọc công trình">
            <option value="all">Tất cả công trình</option>
            <option value="Đang triển khai">Đang triển khai</option>
            <option value="Tạm dừng">Tạm dừng</option>
          </select>
          <button className="export-button" onClick={() => window.print()}><Download size={16} /> Xuất báo cáo</button>
        </div>
      </div>

      <section className="stats-grid">
        {stats.map((item) => <StatCard item={item} key={item.label} />)}
      </section>

      <div className="content-grid">
        <ProjectTable projects={visibleProjects} />
        <AlertPanel alerts={alerts} />
      </div>
    </div>
  )
}