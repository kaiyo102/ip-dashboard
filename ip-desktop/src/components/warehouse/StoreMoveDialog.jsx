// Hộp thoại lấy vật tư từ kho chung về công trình (công trình thiếu) hoặc trả vật tư dư
// của công trình về kho chung (RPC move_material_store).
// Vật tư không cố định: bên nhận chưa có vật tư này thì CSDL tự thêm (định mức 0).
import { useMemo, useState } from 'react'
import { moveMaterialStore } from '../../services/warehouse'
import { toMessage } from '../../hooks/errors'
import { projectLabel } from '../../utils/labels'
import { fmtQty, num, todayISO } from '../../utils/format'
import { ErrorBanner, Field, Modal } from '../ui'

const TEXT = {
  from_store: {
    title: 'Lấy vật tư từ kho chung',
    subtitle: 'Công trình thiếu vật tư: chuyển từ kho chung về công trình.',
    source: 'Kho chung',
    button: 'Lấy về công trình',
  },
  to_store: {
    title: 'Trả vật tư dư về kho chung',
    subtitle: 'Công trình dư vật tư: chuyển phần dư về kho chung để công trình khác dùng.',
    source: 'Công trình',
    button: 'Trả về kho chung',
  },
}

export default function StoreMoveDialog({ direction, project, store, stock, catalog, defaultMaterialId, onSaved, onClose }) {
  const text = TEXT[direction]
  const fromStore = direction === 'from_store'

  // Tồn theo vật tư (material_id) ở kho chung và ở công trình
  const { storeQty, siteQty, storeVisible } = useMemo(() => {
    const storeMap = new Map()
    const siteMap = new Map()
    for (const s of stock) {
      if (s.project_id === store.project_id) storeMap.set(s.material_id, s)
      else if (s.project_id === project.id) siteMap.set(s.material_id, s)
    }
    return { storeQty: storeMap, siteQty: siteMap, storeVisible: storeMap.size > 0 }
  }, [stock, store.project_id, project.id])

  const sourceMap = fromStore ? storeQty : siteQty
  // Danh sách chọn: vật tư còn tồn ở bên chuyển đi. Không xem được tồn kho chung
  // (chưa được phân công vào kho chung) -> cho chọn cả danh mục, CSDL kiểm tra tồn khi ghi.
  const options = useMemo(() => {
    const withStock = [...sourceMap.values()]
      .filter((s) => num(s.stock_qty) > 0)
      .map((s) => ({ id: s.material_id, name: s.material_name, unit: s.unit, qty: num(s.stock_qty) }))
    if (withStock.length || !fromStore || storeVisible) return withStock.sort((a, b) => a.name.localeCompare(b.name, 'vi'))
    return (catalog || []).filter((c) => c.is_active).map((c) => ({ id: c.id, name: c.name, unit: c.unit, qty: null }))
  }, [sourceMap, fromStore, storeVisible, catalog])

  const [form, setForm] = useState({
    materialId: options.some((o) => o.id === defaultMaterialId) ? defaultMaterialId : '',
    quantity: '',
    date: todayISO(),
    note: '',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))

  const chosen = options.find((o) => o.id === form.materialId)
  const storeRow = storeQty.get(form.materialId)
  const siteRow = siteQty.get(form.materialId)
  const qty = num(form.quantity)
  // Gợi ý số lượng: lấy về = phần còn thiếu so với tồn tối thiểu; trả về = toàn bộ tồn
  const suggestion = fromStore
    ? siteRow && num(siteRow.min_stock) > num(siteRow.stock_qty)
      ? Math.min(num(siteRow.min_stock) - num(siteRow.stock_qty), chosen?.qty ?? Infinity)
      : null
    : chosen?.qty ?? null

  async function submit(e) {
    e.preventDefault()
    if (!chosen) return setError('Vui lòng chọn vật tư.')
    if (!(qty > 0)) return setError('Số lượng phải lớn hơn 0.')
    if (chosen.qty !== null && qty > chosen.qty)
      return setError(`${text.source} chỉ còn ${fmtQty(chosen.qty)} ${chosen.unit}.`)
    if (!form.date) return setError('Vui lòng chọn ngày chuyển.')
    setSaving(true)
    setError('')
    try {
      await moveMaterialStore({
        projectId: project.id,
        materialId: chosen.id,
        direction,
        quantity: qty,
        date: form.date,
        note: form.note.trim(),
      })
      onSaved({ name: chosen.name, unit: chosen.unit, qty })
    } catch (err) {
      setError(toMessage(err))
      setSaving(false)
    }
  }

  return (
    <Modal
      title={text.title}
      subtitle={`${projectLabel(project)} ${fromStore ? '←' : '→'} ${store.name}. ${text.subtitle}`}
      onClose={onClose}
      wide
      footer={
        <>
          <button type="button" className="ui-btn ghost" onClick={onClose} disabled={saving}>
            Đóng
          </button>
          <button type="submit" form="store-move-form" className="ui-btn primary" disabled={saving}>
            {saving ? 'Đang ghi...' : text.button}
          </button>
        </>
      }
    >
      <form id="store-move-form" className="ui-form-grid" onSubmit={submit}>
        <Field
          label="Vật tư"
          required
          full
          hint={
            options.length === 0
              ? fromStore
                ? 'Kho chung không còn vật tư nào.'
                : 'Công trình không còn vật tư tồn để trả.'
              : chosen?.qty === null
                ? 'Bạn chưa xem được tồn kho chung (chưa được phân công vào kho chung); CSDL sẽ kiểm tra tồn khi ghi.'
                : null
          }
        >
          <select className="ui-select" value={form.materialId} onChange={set('materialId')} autoFocus>
            <option value="">— Chọn vật tư —</option>
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name} ({o.unit}){o.qty !== null ? ` — ${text.source.toLowerCase()} còn ${fmtQty(o.qty)}` : ''}
              </option>
            ))}
          </select>
        </Field>

        {chosen && (
          <div className="full ui-metrics">
            <div className="ui-metric">
              <small>Tồn kho chung</small>
              <strong>{storeRow ? `${fmtQty(storeRow.stock_qty)} ${chosen.unit}` : storeVisible ? `0 ${chosen.unit}` : '—'}</strong>
            </div>
            <div className="ui-metric">
              <small>Tồn công trình</small>
              <strong>{siteRow ? `${fmtQty(siteRow.stock_qty)} ${chosen.unit}` : 'Chưa có (sẽ tự thêm)'}</strong>
            </div>
            {siteRow && num(siteRow.min_stock) > 0 && (
              <div className="ui-metric">
                <small>Tối thiểu ở công trình</small>
                <strong>
                  {fmtQty(siteRow.min_stock)} {chosen.unit}
                </strong>
              </div>
            )}
          </div>
        )}

        <Field
          label={`Số lượng${chosen ? ` (${chosen.unit})` : ''}`}
          required
          hint={
            suggestion > 0 ? (
              <button type="button" className="ui-link" onClick={() => setForm((f) => ({ ...f, quantity: String(suggestion) }))}>
                {fromStore ? `Lấy đủ tồn tối thiểu: ${fmtQty(suggestion)}` : `Trả hết: ${fmtQty(suggestion)}`}
              </button>
            ) : null
          }
        >
          <input type="number" className="ui-input" min="0" step="0.001" value={form.quantity} onChange={set('quantity')} />
        </Field>
        <Field label="Ngày chuyển" required>
          <input type="date" className="ui-input" value={form.date} onChange={set('date')} max="2100-12-31" />
        </Field>
        <Field label="Ghi chú" full>
          <input
            className="ui-input"
            value={form.note}
            onChange={set('note')}
            placeholder={fromStore ? 'Lấy từ kho chung' : 'Trả về kho chung'}
          />
        </Field>
        <div className="full ui-note">
          Ghi thành chứng từ chuyển kho (phiếu xuất ở bên chuyển đi + phiếu nhập ở bên nhận), tính theo đơn giá bình quân của bên chuyển đi.
          Huỷ được ở Kho › Kho vật tư › Chuyển kho.
        </div>
        <div className="full">
          <ErrorBanner message={error} />
        </div>
      </form>
    </Modal>
  )
}
