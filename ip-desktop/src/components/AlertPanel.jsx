import { ChevronRight } from 'lucide-react'

export default function AlertPanel({ alerts }) {
  return (
    <section className="panel alert-panel">
      <div className="panel-heading">
        <div><h2>Cảnh báo</h2><span className="alert-count">2 nghiêm trọng</span></div>
        <a href="#">Xem hết <ChevronRight size={15} /></a>
      </div>
      <div className="alert-list">
        {alerts.map((alert) => (
          <article className={`alert-item ${alert.level}`} key={alert.title}>
            <strong>{alert.title}</strong>
            <p>{alert.description}</p>
            <span>{alert.project}</span>
          </article>
        ))}
      </div>
    </section>
  )
}