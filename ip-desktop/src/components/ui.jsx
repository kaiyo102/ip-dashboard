// Thành phần giao diện dùng chung (Kho, Công trình...): hộp thoại, ô nhập, tabs, nhãn, thông báo, chọn công trình.
import { useEffect, useState } from 'react'
import { CircleAlert, LoaderCircle, RefreshCw, X } from 'lucide-react'
import { PROJECT_STATUS, projectLabel } from '../utils/labels'
import { fmtQty } from '../utils/format'
import '../assets/css/ui.css'

// ---------- Hộp thoại ----------
export function Modal({ title, subtitle, onClose, children, footer, wide = false }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose?.()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="ui-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={`ui-modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <header className="ui-modal-header">
          <div>
            <h3>{title}</h3>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button type="button" className="ui-icon-btn" onClick={onClose} aria-label="Đóng">
            <X size={18} />
          </button>
        </header>
        <div className="ui-modal-body">{children}</div>
        {footer && <footer className="ui-modal-footer">{footer}</footer>}
      </div>
    </div>
  )
}

// ---------- Ô nhập liệu có nhãn ----------
export function Field({ label, required, hint, error, full, children }) {
  return (
    <label className={`ui-field ${full ? 'full' : ''}`}>
      <span className="ui-field-label">
        {label}
        {required && <b> *</b>}
      </span>
      {children}
      {error ? <small className="ui-field-error">{error}</small> : hint ? <small>{hint}</small> : null}
    </label>
  )
}

// ---------- Tabs ----------
export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="ui-tabs" role="tablist">
      {tabs.map((t) => (
        <button
          key={t.value}
          type="button"
          role="tab"
          aria-selected={value === t.value}
          className={`ui-tab ${value === t.value ? 'active' : ''}`}
          onClick={() => onChange(t.value)}
        >
          {t.icon && <t.icon size={15} />}
          {t.label}
          {t.count !== undefined && <span className="ui-tab-count">{t.count}</span>}
        </button>
      ))}
    </div>
  )
}

// ---------- Nhãn trạng thái ----------
export function Badge({ tone = 'gray', children, title }) {
  return (
    <span className={`ui-badge ${tone}`} title={title}>
      {children}
    </span>
  )
}

// ---------- Thông báo lỗi / trống / đang tải ----------
export function ErrorBanner({ message, onRetry }) {
  if (!message) return null
  return (
    <div className="ui-error" role="alert">
      <CircleAlert size={16} />
      <span>{message}</span>
      {onRetry && (
        <button type="button" className="ui-btn ghost sm" onClick={onRetry}>
          <RefreshCw size={14} /> Thử lại
        </button>
      )}
    </div>
  )
}

export function TableState({ colSpan, loading, empty, children = 'Không có dữ liệu.' }) {
  if (!loading && !empty) return null
  return (
    <tr>
      <td colSpan={colSpan} className="ui-table-state">
        {loading ? (
          <span className="ui-loading">
            <LoaderCircle size={16} className="ui-spin" /> Đang tải dữ liệu...
          </span>
        ) : (
          children
        )}
      </td>
    </tr>
  )
}

// ---------- Thông báo nhanh (toast) ----------
export function useToast() {
  const [toast, setToast] = useState(null)

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 3500)
    return () => clearTimeout(timer)
  }, [toast])

  const node = toast ? (
    <div className={`ui-toast ${toast.type}`} role="status">
      {toast.text}
    </div>
  ) : null

  const show = (text, type = 'success') => setToast({ text, type, at: Date.now() })
  return [node, show]
}

// ---------- Chọn công trình ----------
export function ProjectSelect({ projects, value, onChange, allLabel, exclude, disabled, className = 'ui-select' }) {
  return (
    <select
      className={className}
      value={value || ''}
      onChange={(e) => onChange(e.target.value || null)}
      disabled={disabled}
      aria-label="Chọn công trình"
    >
      {allLabel ? <option value="">{allLabel}</option> : <option value="">— Chọn công trình —</option>}
      {projects
        .filter((p) => p.id !== exclude)
        .map((p) => (
          <option key={p.id} value={p.id}>
            {projectLabel(p)}
            {p.status !== 'in_progress' ? ` (${PROJECT_STATUS[p.status] || p.status})` : ''}
          </option>
        ))}
    </select>
  )
}

// ---------- Hộp thoại nhập lý do (huỷ phiếu...) ----------
export function ReasonDialog({ title, description, confirmLabel = 'Xác nhận huỷ', onConfirm, onClose }) {
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function submit(e) {
    e.preventDefault()
    if (!reason.trim()) {
      setError('Vui lòng nhập lý do.')
      return
    }
    setSaving(true)
    setError('')
    const message = await onConfirm(reason.trim())
    if (message) {
      setError(message)
      setSaving(false)
    }
  }

  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="ui-btn ghost" onClick={onClose} disabled={saving}>
            Đóng
          </button>
          <button type="submit" form="reason-form" className="ui-btn danger" disabled={saving}>
            {saving ? 'Đang xử lý...' : confirmLabel}
          </button>
        </>
      }
    >
      <form id="reason-form" onSubmit={submit} className="ui-form">
        {description && <div className="ui-note">{description}</div>}
        <Field label="Lý do" required full>
          <textarea
            className="ui-input"
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={500}
            autoFocus
          />
        </Field>
        <ErrorBanner message={error} />
      </form>
    </Modal>
  )
}

// ---------- Thanh tỷ lệ dùng định mức ----------
export function UsageBar({ pct }) {
  const value = Math.max(0, Number(pct) || 0)
  const tone = value > 100 ? 'danger' : value >= 90 ? 'warn' : ''
  return (
    <div className="ui-usage" title={`Đã dùng ${fmtQty(value)}% định mức`}>
      <span className={tone}>{fmtQty(value)}%</span>
      <div className="ui-usage-track">
        <i className={tone} style={{ width: `${Math.min(value, 100)}%` }} />
      </div>
    </div>
  )
}

// ---------- Ngăn kéo bên phải (xem chi tiết) ----------
export function Drawer({ title, subtitle, badges, actions, onClose, children }) {
  useEffect(() => {
    // Hộp thoại (Modal) đang mở bên trên thì Esc để Modal xử lý
    const onKey = (e) => e.key === 'Escape' && !document.querySelector('.ui-overlay') && onClose?.()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="ui-drawer-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <aside className="ui-drawer" role="dialog" aria-modal="true" aria-label={title}>
        <header className="ui-drawer-header">
          <div className="ui-drawer-title">
            <div>
              <h3>{title}</h3>
              {subtitle && <p>{subtitle}</p>}
              {badges && <div className="ui-drawer-badges">{badges}</div>}
            </div>
            <button type="button" className="ui-icon-btn" onClick={onClose} aria-label="Đóng">
              <X size={18} />
            </button>
          </div>
          {actions && <div className="ui-drawer-actions">{actions}</div>}
        </header>
        <div className="ui-drawer-body">{children}</div>
      </aside>
    </div>
  )
}

// ---------- Danh sách nhãn : giá trị ----------
// items: [{ label, value, full? }]
export function InfoList({ items }) {
  return (
    <dl className="ui-dl">
      {items.map((item) => (
        <div key={item.label} className={item.full ? 'full' : ''}>
          <dt>{item.label}</dt>
          <dd>{item.value === null || item.value === undefined || item.value === '' ? <span className="muted">—</span> : item.value}</dd>
        </div>
      ))}
    </dl>
  )
}

// ---------- Hộp thoại xác nhận ----------
// onConfirm() trả về null nếu xong (bên gọi tự đóng), hoặc chuỗi lỗi để hiện trong hộp thoại
export function ConfirmDialog({ title, message, confirmLabel = 'Xác nhận', danger = false, onConfirm, onClose }) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function confirm() {
    setSaving(true)
    setError('')
    const result = await onConfirm()
    if (result) {
      setError(result)
      setSaving(false)
    }
  }

  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="ui-btn ghost" onClick={onClose} disabled={saving}>
            Đóng
          </button>
          <button type="button" className={`ui-btn ${danger ? 'danger' : 'primary'}`} onClick={confirm} disabled={saving}>
            {saving ? 'Đang xử lý...' : confirmLabel}
          </button>
        </>
      }
    >
      <div className="ui-note">{message}</div>
      <ErrorBanner message={error} />
    </Modal>
  )
}
