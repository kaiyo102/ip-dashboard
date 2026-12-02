// Trang "Tổng quan": số liệu thật từ CSDL.
//   projects            danh sách công trình (RLS lọc theo quyền)
//   project_progress()  % hoàn thành / % kế hoạch
//   project_metrics()   giá trị HĐ, doanh thu, chi phí, lợi nhuận (chỉ người có quyền "Lợi nhuận")
//   get_alerts()        cảnh báo (chỉ của dữ liệu người dùng được xem)
import { useMemo, useState } from 'react'
import { Download, RefreshCw } from 'lucide-react'
import StatCard from '../components/StatCard'
import ProjectTable from '../components/ProjectTable'
import AlertPanel from '../components/AlertPanel'
import { ErrorBanner } from '../components/ui'
import { useAsync } from '../hooks/useAsync'
import { useModulePermissions } from '../hooks/permissions'
import { fetchAlerts, fetchProjectList, fetchProjectMetrics, fetchProjectProgress } from '../services/projects'
import { ACTIVE_STATUSES, PROJECT_STATUS, PROJECT_STATUS_TONE, PROJECT_TYPE } from '../utils/labels'
import { fmtMoneyShort, fmtQty, num, todayISO } from '../utils/format'
import { BEHIND_LIMIT, deadlineInfo, progressInfo } from '../utils/progress'

const FILTERS = [
  { value: 'active', label: 'Công trình đang theo dõi' },
  { value: 'in_progress', label: 'Đang thi công' },
  { value: 'paused', label: 'Tạm dừng' },
  { value: 'preparing', label: 'Chuẩn bị' },
  { value: 'completed', label: 'Hoàn thành' },
  { value: 'all', label: 'Tất cả công trình' },
]

// Module của cảnh báo -> trang mở khi bấm vào
const ALERT_PAGE = { materials: 'wh-materials', projects: 'projects', profit: 'projects' }

function greeting(date = new Date()) {
  const h = date.getHours()
  if (h < 11) return 'Chào buổi sáng'
  if (h < 14) return 'Chào buổi trưa'
  if (h < 18) return 'Chào buổi chiều'
  return 'Chào buổi tối'
}

// Tên gọi: chữ cuối của họ tên ("Nguyễn Văn Viên" -> "Viên"). Cùng nguồn với tên trên thanh đầu trang (AccountMenu).
function firstName(user, profile) {
  const full = user?.user_metadata?.full_name || user?.user_metadata?.name || profile?.display_name || user?.email?.split('@')[0] || ''
  return full.trim().split(/\s+/).pop() || ''
}

export default function Dashboard({ user, profile, onNavigate }) {
  const [filter, setFilter] = useState('active')
  const profitPerm = useModulePermissions('profit')

  const projects = useAsync(() => fetchProjectList(), [])
  const progress = useAsync(fetchProjectProgress, [])
  const metrics = useAsync(fetchProjectMetrics, [])
  const alerts = useAsync(() => fetchAlerts(), [])

  const reloadAll = () => {
    projects.reload()
    progress.reload()
    metrics.reload()
    alerts.reload()
  }

  const today = todayISO()
  const hasMoney = profitPerm.can('select') && (metrics.data || []).length > 0

  const data = useMemo(() => {
    const list = projects.data || []
    const progressById = new Map((progress.data || []).map((r) => [r.project_id, r]))
    const metricsById = new Map((metrics.data || []).map((r) => [r.project_id, r]))
    const projectById = new Map(list.map((p) => [p.id, p]))

    // ---------- Từng công trình ----------
    const rows = list.map((p) => {
      const m = metricsById.get(p.id)
      return {
        ...p,
        ...progressInfo(p, progressById.get(p.id)),
        ...deadlineInfo(p, today),
        codeLine: [p.code, p.address].filter(Boolean).join(' · ') || '—',
        detail: [
          PROJECT_TYPE[p.project_type],
          m ? fmtMoneyShort(m.contract_value) : null,
          p.contract_status === 'unsigned_working' ? 'Chưa ký HĐ' : null,
        ]
          .filter(Boolean)
          .join(' · '),
        cost: m && num(m.budget_cost) > 0 ? Math.round((num(m.total_cost) / num(m.budget_cost)) * 100) : null,
        statusLabel: PROJECT_STATUS[p.status],
        statusTone: PROJECT_STATUS_TONE[p.status],
        metrics: m,
      }
    })

    // ---------- Chỉ số tổng ----------
    const active = rows.filter((r) => ACTIVE_STATUSES.includes(r.status))
    const running = rows.filter((r) => r.status === 'in_progress')
    const paused = rows.filter((r) => r.status === 'paused').length
    const unsigned = active.filter((r) => r.contract_status === 'unsigned_working').length

    const activeMetrics = active.map((r) => r.metrics).filter(Boolean)
    const sum = (key) => activeMetrics.reduce((s, m) => s + num(m[key]), 0)
    const contract = sum('contract_value')
    const revenue = sum('revenue')
    const totalCost = sum('total_cost')
    const forecast = sum('forecast_profit')
    const revenuePct = contract > 0 ? Math.round((revenue / contract) * 100) : 0
    const marginPct = contract > 0 ? (forecast / contract) * 100 : 0

    const avgProgress = running.length ? Math.round(running.reduce((s, r) => s + r.actual, 0) / running.length) : 0
    const alertList = alerts.data || []
    const bad = alertList.filter((a) => a.severity === 'bad').length

    const stats = [
      { label: 'Công trình đang triển khai', value: String(running.length), note: `${paused} tạm dừng · ${active.length} đang theo dõi` },
      ...(hasMoney
        ? [
            { label: 'Giá trị hợp đồng', value: fmtMoneyShort(contract), note: unsigned ? `${unsigned} công trình đang làm trước khi ký` : 'Các công trình đều đã ký HĐ' },
            { label: 'Doanh thu ghi nhận', value: fmtMoneyShort(revenue), note: `${revenuePct}% giá trị hợp đồng`, progress: Math.min(revenuePct, 100) },
            {
              label: 'Lợi nhuận dự báo',
              value: fmtMoneyShort(forecast),
              note: `Biên ${fmtQty(Math.round(marginPct * 10) / 10)}% · đã chi ${fmtMoneyShort(totalCost)}`,
              positive: forecast > 0,
            },
          ]
        : [
            { label: 'Tiến độ bình quân', value: `${avgProgress}%`, note: 'Các công trình đang thi công', progress: avgProgress },
            { label: 'Chậm tiến độ', value: String(active.filter((r) => r.behind).length), note: `Chậm từ ${BEHIND_LIMIT}% so với kế hoạch` },
            { label: 'Cảnh báo nghiêm trọng', value: String(bad), note: `${alertList.length - bad} cảnh báo khác` },
          ]),
    ]

    // ---------- Cảnh báo ----------
    const alertItems = alertList.map((a, i) => {
      const page = ALERT_PAGE[a.module_code]
      const project = projectById.get(a.project_id)
      return {
        key: `${i}-${a.kind}-${a.project_id}`,
        level: a.severity === 'bad' ? 'red' : a.project_id ? 'orange' : 'blue',
        title: a.kind,
        description: a.message,
        project: project?.name || (a.module_code === 'tools' ? 'CCDC & máy' : ''),
        onClick: page && a.project_id ? () => onNavigate?.(page, { projectId: a.project_id }) : undefined,
      }
    })

    return { rows, stats, alertItems }
  }, [projects.data, progress.data, metrics.data, alerts.data, hasMoney, today, onNavigate])

  // Lọc + sắp xếp: đang thi công trước, rồi theo hạn gần nhất
  const order = { in_progress: 0, paused: 1, preparing: 2, completed: 3, cancelled: 4 }
  const visibleRows = data.rows
    .filter((r) => filter === 'all' || (filter === 'active' ? ACTIVE_STATUSES.includes(r.status) : r.status === filter))
    .sort((a, b) => order[a.status] - order[b.status] || (a.end_date || '9999').localeCompare(b.end_date || '9999'))

  const error = projects.error || progress.error || metrics.error || alerts.error
  const name = firstName(user, profile)
  const dateLine = new Intl.DateTimeFormat('vi-VN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())

  return (
    <div className="dashboard">
      <div className="page-heading">
        <div>
          <p className="date-line">{dateLine.charAt(0).toUpperCase() + dateLine.slice(1)}</p>
          <h1>
            {greeting()}
            {name ? `, ${name}` : ''}
          </h1>
        </div>
        <div className="heading-actions">
          <select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Lọc công trình">
            {FILTERS.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>
          <button className="export-button" onClick={reloadAll}>
            <RefreshCw size={16} /> Tải lại
          </button>
          <button className="export-button" onClick={() => window.print()}>
            <Download size={16} /> Xuất báo cáo
          </button>
        </div>
      </div>

      {error && (
        <div className="dashboard-error">
          <ErrorBanner message={error} onRetry={reloadAll} />
        </div>
      )}

      <section className="stats-grid">
        {data.stats.map((item) => (
          <StatCard item={item} key={item.label} />
        ))}
      </section>

      <div className="content-grid">
        <ProjectTable
          rows={visibleRows}
          loading={projects.loading || progress.loading}
          showCost={hasMoney}
          onOpen={(p) => onNavigate?.('projects', { projectId: p.id })}
          onViewAll={() => onNavigate?.('projects')}
        />
        <AlertPanel alerts={data.alertItems} loading={alerts.loading} />
      </div>
    </div>
  )
}
