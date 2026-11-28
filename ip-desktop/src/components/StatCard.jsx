export default function StatCard({ item }) {
  return (
    <article className="stat-card">
      <div className="stat-label">{item.label}</div>
      <div className={`stat-value ${item.positive ? 'positive' : ''}`}>{item.value}</div>
      {item.progress !== undefined && (
        <div className="stat-progress"><span style={{ width: `${item.progress}%` }} /></div>
      )}
      <div className="stat-note">{item.note}</div>
    </article>
  )
}