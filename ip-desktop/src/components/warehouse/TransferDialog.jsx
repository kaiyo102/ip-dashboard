// Hộp thoại chuyển vật tư giữa 2 công trình (RPC transfer_material).
// Một chứng từ sinh phiếu xuất ở công trình đi + phiếu nhập ở công trình đến,
// đơn giá chuyển = bình quân gia quyền các phiếu nhập của công trình đi (CSDL tự tính).
import { useMemo, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { createProjectMaterial, transferMaterial } from '../../services/warehouse'
import { toMessage } from '../../hooks/errors'
import { avgPrice } from '../../hooks/warehouse'
import { projectLabel } from '../../utils/labels'
import { fmtMoney, fmtQty, num, todayISO } from '../../utils/format'
import { ErrorBanner, Field, Modal, ProjectSelect } from '../ui'

export default function TransferDialog({ lookups, initial, onSaved, onClose }) {
  const [form, setForm] = useState(() => ({
    fromProjectId: initial?.fromProjectId || '',
    fromPmId: initial?.fromPmId || '',
    toProjectId: initial?.toProjectId || '',
    quantity: initial?.quantity ? String(initial.quantity) : '',
    date: todayISO(),
    note: '',
  }))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  // Vật tư đã tự tạo ở công trình nhận (giữ lại để lần thử lại không tạo trùng)
  const [createdTargets, setCreatedTargets] = useState({})
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))

  // Vật tư còn tồn ở công trình đi
  const sourceItems = useMemo(
    () => lookups.stock.filter((s) => s.project_id === form.fromProjectId && num(s.stock_qty) > 0),
    [lookups.stock, form.fromProjectId],
  )
  const source = lookups.stockByPm.get(form.fromPmId)
  // Cùng vật tư (cùng danh mục) ở công trình đến, nếu đã có
  const target = source
    ? lookups.stock.find((s) => s.project_id === form.toProjectId && s.material_id === source.material_id)
    : null

  const qty = num(form.quantity)
  const price = avgPrice(source)

  function validate() {
    if (!form.fromProjectId || !form.fromPmId) return 'Chọn công trình đi và vật tư cần chuyển.'
    if (!form.toProjectId) return 'Chọn công trình nhận.'
    if (form.toProjectId === form.fromProjectId) return 'Công trình nhận phải khác công trình đi.'
    if (!(qty > 0)) return 'Số lượng chuyển phải lớn hơn 0.'
    if (qty > num(source.stock_qty)) return `Công trình đi chỉ còn ${fmtQty(source.stock_qty)} ${source.unit}.`
    if (!form.date) return 'Chọn ngày chuyển.'
    return null
  }

  async function submit(e) {
    e.preventDefault()
    const invalid = validate()
    if (invalid) return setError(invalid)
    setSaving(true)
    setError('')
    try {
      // Công trình đến chưa có vật tư này -> thêm vào danh sách vật tư của công trình đến
      const targetKey = `${form.toProjectId}:${source.material_id}`
      let toPmId = target?.project_material_id || createdTargets[targetKey]
      if (!toPmId) {
        const created = await createProjectMaterial({
          project_id: form.toProjectId,
          material_id: source.material_id,
          estimate_unit_price: num(source.estimate_unit_price),
          note: `Tạo tự động khi nhận chuyển kho từ ${projectLabel(lookups.projectById.get(form.fromProjectId))}`,
        })
        toPmId = created.id
        setCreatedTargets((m) => ({ ...m, [targetKey]: created.id }))
      }
      await transferMaterial({
        fromProjectMaterialId: form.fromPmId,
        toProjectMaterialId: toPmId,
        quantity: qty,
        date: form.date,
        note: form.note.trim(),
      })
      onSaved()
    } catch (err) {
      setError(toMessage(err))
      setSaving(false)
    }
  }

  return (
    <Modal
      title="Chuyển vật tư giữa công trình"
      subtitle="Ghi đồng thời phiếu xuất ở công trình đi và phiếu nhập ở công trình nhận."
      onClose={onClose}
      wide
      footer={
        <>
          <button type="button" className="ui-btn ghost" onClick={onClose} disabled={saving}>
            Đóng
          </button>
          <button type="submit" form="transfer-form" className="ui-btn primary" disabled={saving}>
            {saving ? 'Đang chuyển...' : 'Ghi chứng từ chuyển kho'}
          </button>
        </>
      }
    >
      <form id="transfer-form" className="ui-form-grid" onSubmit={submit}>
        <Field label="Công trình đi" required>
          <ProjectSelect
            projects={lookups.projects}
            value={form.fromProjectId}
            onChange={(v) => setForm((f) => ({ ...f, fromProjectId: v || '', fromPmId: '' }))}
          />
        </Field>
        <Field label="Công trình nhận" required>
          <ProjectSelect
            projects={lookups.projects}
            value={form.toProjectId}
            exclude={form.fromProjectId}
            onChange={(v) => setForm((f) => ({ ...f, toProjectId: v || '' }))}
          />
        </Field>

        <Field
          label="Vật tư"
          required
          full
          hint={form.fromProjectId && sourceItems.length === 0 ? 'Công trình đi không còn vật tư tồn kho.' : null}
        >
          <select className="ui-select" value={form.fromPmId} onChange={set('fromPmId')} disabled={!form.fromProjectId}>
            <option value="">— Chọn vật tư còn tồn —</option>
            {sourceItems.map((s) => (
              <option key={s.project_material_id} value={s.project_material_id}>
                {s.material_name} ({s.unit}) — tồn {fmtQty(s.stock_qty)}
              </option>
            ))}
          </select>
        </Field>

        <Field label={`Số lượng chuyển${source ? ` (${source.unit})` : ''}`} required>
          <input type="number" className="ui-input" min="0" step="any" value={form.quantity} onChange={set('quantity')} />
        </Field>
        <Field label="Ngày chuyển" required>
          <input type="date" className="ui-input" value={form.date} onChange={set('date')} />
        </Field>
        <Field label="Ghi chú" full>
          <input className="ui-input" value={form.note} maxLength={1000} onChange={set('note')} />
        </Field>

        {source && form.toProjectId && (
          <div className="full wh-transfer-preview">
            <div>
              <small>Công trình đi</small>
              <strong>{lookups.projectById.get(form.fromProjectId)?.name}</strong>
              <span>
                Tồn {fmtQty(source.stock_qty)} → {fmtQty(num(source.stock_qty) - qty)} {source.unit}
              </span>
            </div>
            <ArrowRight size={20} />
            <div>
              <small>Công trình nhận</small>
              <strong>{lookups.projectById.get(form.toProjectId)?.name}</strong>
              <span>
                {target
                  ? `Tồn ${fmtQty(target.stock_qty)} → ${fmtQty(num(target.stock_qty) + qty)} ${source.unit}`
                  : 'Chưa có vật tư này: sẽ tự thêm vào công trình nhận'}
              </span>
            </div>
            <div className="wh-transfer-value">
              <small>Giá trị chuyển (ước tính)</small>
              <strong>{fmtMoney(qty * price)} đ</strong>
              <span>Đơn giá bình quân ≈ {fmtMoney(price)} đ</span>
            </div>
          </div>
        )}

        <div className="full">
          <ErrorBanner message={error} />
        </div>
      </form>
    </Modal>
  )
}
