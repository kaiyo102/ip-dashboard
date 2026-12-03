// Hộp thoại phương án thiết kế mẫu (design_options).
// params (jsonb, ≤ 256 KB) nhập dạng bảng "thông số – giá trị", hoặc sửa thẳng JSON ở chế độ nâng cao.
import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { createDesignOption, updateDesignOption } from '../../services/site'
import { toMessage } from '../../hooks/errors'
import { projectLabel } from '../../utils/labels'
import { todayISO } from '../../utils/format'
import { ErrorBanner, Field, Modal } from '../ui'

const MAX_PARAMS_BYTES = 256 * 1024

// Giá trị JSON -> chữ trong ô nhập
export function paramText(value) {
  if (value === null || value === undefined) return ''
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

// Chữ trong ô nhập -> giá trị JSON: số, true/false, {...}/[...] hợp lệ, còn lại là chuỗi
function parseValue(text) {
  const t = text.trim()
  if (t === '') return ''
  if (/^-?\d+([.,]\d+)?$/.test(t)) return Number(t.replace(',', '.'))
  if (t === 'true' || t === 'false') return t === 'true'
  if ((t.startsWith('{') && t.endsWith('}')) || (t.startsWith('[') && t.endsWith(']'))) {
    try {
      return JSON.parse(t)
    } catch {
      return t
    }
  }
  return t
}

const toRows = (params) => Object.entries(params || {}).map(([key, value], i) => ({ id: i, key, value: paramText(value) }))

function rowsToParams(rows) {
  const out = {}
  for (const r of rows) {
    const key = r.key.trim()
    if (!key) continue
    if (key in out) throw new Error(`Thông số "${key}" bị trùng.`)
    out[key] = parseValue(r.value)
  }
  return out
}

export default function DesignOptionDialog({ option, copyFrom, project, onSaved, onClose }) {
  const isEdit = Boolean(option)
  const source = option || copyFrom
  const [form, setForm] = useState({
    name: option?.name || (copyFrom ? `${copyFrom.name} (bản sao)` : ''),
    date: option?.option_date || todayISO(),
    note: source?.note || '',
  })
  const [mode, setMode] = useState('table')
  const [rows, setRows] = useState(() => {
    const list = toRows(source?.params)
    return list.length ? list : [{ id: 0, key: '', value: '' }]
  })
  const [json, setJson] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))
  const updateRow = (id, patch) => setRows((list) => list.map((r) => (r.id === id ? { ...r, ...patch } : r)))

  function switchMode(next) {
    if (next === mode) return
    setError('')
    if (next === 'json') {
      try {
        setJson(JSON.stringify(rowsToParams(rows), null, 2))
        setMode('json')
      } catch (err) {
        setError(err.message)
      }
      return
    }
    const parsed = parseJson()
    if (parsed) {
      const list = toRows(parsed)
      setRows(list.length ? list : [{ id: 0, key: '', value: '' }])
      setMode('table')
    }
  }

  function parseJson() {
    try {
      const value = json.trim() ? JSON.parse(json) : {}
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        setError('JSON thông số phải là một đối tượng { ... }.')
        return null
      }
      return value
    } catch (err) {
      setError(`JSON không hợp lệ: ${err.message}`)
      return null
    }
  }

  async function submit(e) {
    e.preventDefault()
    if (form.name.trim().length < 2) return setError('Tên phương án tối thiểu 2 ký tự.')
    if (!form.date) return setError('Vui lòng chọn ngày lập.')
    let params
    if (mode === 'json') {
      params = parseJson()
      if (!params) return
    } else {
      try {
        params = rowsToParams(rows)
      } catch (err) {
        return setError(err.message)
      }
    }
    if (new Blob([JSON.stringify(params)]).size > MAX_PARAMS_BYTES) return setError('Thông số quá lớn (tối đa 256 KB).')

    setSaving(true)
    setError('')
    const row = { name: form.name.trim(), option_date: form.date, params, note: form.note.trim() || null }
    try {
      const saved = isEdit ? await updateDesignOption(option.id, row) : await createDesignOption({ ...row, project_id: project.id })
      onSaved(saved)
    } catch (err) {
      setError(toMessage(err))
      setSaving(false)
    }
  }

  return (
    <Modal
      title={isEdit ? 'Sửa phương án' : copyFrom ? 'Nhân bản phương án' : 'Thêm phương án thiết kế'}
      subtitle={projectLabel(project)}
      onClose={onClose}
      wide
      footer={
        <>
          <button type="button" className="ui-btn ghost" onClick={onClose} disabled={saving}>
            Đóng
          </button>
          <button type="submit" form="design-form" className="ui-btn primary" disabled={saving}>
            {saving ? 'Đang lưu...' : isEdit ? 'Lưu thay đổi' : 'Thêm phương án'}
          </button>
        </>
      }
    >
      <form id="design-form" className="ui-form-grid" onSubmit={submit}>
        <Field label="Tên phương án" required>
          <input className="ui-input" value={form.name} maxLength={250} onChange={set('name')} autoFocus placeholder="VD: PA1 – Hiện đại, mái bằng" />
        </Field>
        <Field label="Ngày lập" required>
          <input type="date" className="ui-input" value={form.date} onChange={set('date')} />
        </Field>

        <Field
          label="Thông số thiết kế"
          full
          hint={
            mode === 'table'
              ? 'VD: so_tang = 3, dien_tich_san = 120, phong_cach = Hiện đại. Số và true/false được lưu đúng kiểu.'
              : 'Sửa trực tiếp JSON (đối tượng { ... }), dùng cho thông số lồng nhau.'
          }
        >
          <div className="ui-segment" style={{ marginBottom: 8 }}>
            <button type="button" className={mode === 'table' ? 'active' : ''} onClick={() => switchMode('table')}>
              Bảng thông số
            </button>
            <button type="button" className={mode === 'json' ? 'active' : ''} onClick={() => switchMode('json')}>
              JSON nâng cao
            </button>
          </div>
          {mode === 'table' ? (
            <table className="site-params">
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td style={{ width: '38%' }}>
                      <input className="ui-input" value={r.key} placeholder="Thông số" onChange={(e) => updateRow(r.id, { key: e.target.value })} />
                    </td>
                    <td>
                      <input className="ui-input" value={r.value} placeholder="Giá trị" onChange={(e) => updateRow(r.id, { value: e.target.value })} />
                    </td>
                    <td>
                      <button
                        type="button"
                        className="ui-icon-btn danger"
                        title="Bỏ dòng"
                        onClick={() => setRows((list) => (list.length > 1 ? list.filter((x) => x.id !== r.id) : [{ id: r.id + 1, key: '', value: '' }]))}
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <textarea className="ui-input site-json" rows={12} value={json} onChange={(e) => setJson(e.target.value)} spellCheck={false} />
          )}
          {mode === 'table' && (
            <button
              type="button"
              className="ui-btn ghost sm"
              style={{ marginTop: 6 }}
              onClick={() => setRows((list) => [...list, { id: Math.max(-1, ...list.map((x) => x.id)) + 1, key: '', value: '' }])}
            >
              <Plus size={14} /> Thêm thông số
            </button>
          )}
        </Field>

        <Field label="Ghi chú" full>
          <textarea className="ui-input" rows={2} value={form.note} onChange={set('note')} />
        </Field>
        <div className="full">
          <ErrorBanner message={error} />
        </div>
      </form>
    </Modal>
  )
}
