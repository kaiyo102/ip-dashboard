import { useState } from 'react'
import { ChevronRight, LoaderCircle } from 'lucide-react'

const PREVIEW = 6 // số cảnh báo hiện sẵn, bấm "Xem hết" để mở toàn bộ

// Khối cảnh báo trên trang Tổng quan.
// alerts: [{ key, level: 'red'|'orange'|'blue', title, description, project, onClick? }]
export default function AlertPanel({ alerts, loading }) {
  const [expanded, setExpanded] = useState(false)
  const severe = alerts.filter((a) => a.level === 'red').length
  const visible = expanded ? alerts : alerts.slice(0, PREVIEW)

  return (
    <section className="panel alert-panel">
      <div className="panel-heading">
        <div>
          <h2>Cảnh báo</h2>
          <span className="alert-count">
            {severe > 0 ? `${severe} nghiêm trọng` : alerts.length > 0 ? `${alerts.length} cảnh báo` : ''}
          </span>
        </div>
        {alerts.length > PREVIEW && (
          <a
            href="#"
            onClick={(e) => {
              e.preventDefault()
              setExpanded((v) => !v)
            }}
          >
            {expanded ? 'Thu gọn' : `Xem hết (${alerts.length})`} <ChevronRight size={15} />
          </a>
        )}
      </div>
      <div className="alert-list">
        {loading && alerts.length === 0 && (
          <div className="ui-empty">
            <span className="ui-loading">
              <LoaderCircle size={16} className="ui-spin" /> Đang tải cảnh báo...
            </span>
          </div>
        )}
        {!loading && alerts.length === 0 && <div className="ui-empty">Không có cảnh báo nào.</div>}
        {visible.map((alert) => (
          <article
            className={`alert-item ${alert.level} ${alert.onClick ? 'clickable' : ''}`}
            key={alert.key}
            onClick={alert.onClick}
          >
            <strong>{alert.title}</strong>
            <p>{alert.description}</p>
            <span>{alert.project}</span>
          </article>
        ))}
      </div>
    </section>
  )
}
