export default function ProgressBar({ progress, target, variance, type }) {
  return (
    <div className="progress-cell">
      <div className="progress-meta">
        <strong>{progress}%</strong>
        <span className={type === 'danger' ? 'text-danger' : 'text-muted'}>{variance}</span>
      </div>
      <div className="progress-track">
        <span className={`progress-fill ${type}`} style={{ width: `${progress}%` }} />
        <i className="progress-target" style={{ left: `${target}%` }} />
      </div>
    </div>
  )
}