// Hộp thoại tạo / sửa phiếu nhập kho hoặc xuất kho (bảng stock_movements).
// Phiếu nhập mới: vật tư không cố định theo công trình – chọn được mọi vật tư trong danh mục chung;
// công trình chưa có vật tư đó thì tự thêm vào danh sách vật tư công trình (định mức 0) khi ghi phiếu.
import { useEffect, useMemo, useRef, useState } from 'react'
import { createMovement, createProjectMaterial, fetchCatalog, suggestDocNo, updateMovement } from '../../services/warehouse'
import { toMessage } from '../../hooks/errors'
import { useAsync } from '../../hooks/useAsync'
import { employeeLabel } from '../../utils/labels'
import { fmtMoney, fmtQty, num, todayISO } from '../../utils/format'
import { ErrorBanner, Field, Modal, ProjectSelect } from '../ui'

const TEXT = {
  receipt: { create: 'Tạo phiếu nhập kho', edit: 'Sửa phiếu nhập kho', handler: 'Người nhận hàng (nội bộ)', external: 'Người giao (NCC, tài xế...)' },
  issue: { create: 'Tạo phiếu xuất kho', edit: 'Sửa phiếu xuất kho', handler: 'Người nhận vật tư', external: 'Người nhận bên ngoài (tổ đội...)' },
}

export default function MovementDialog({ type, movement, lookups, defaultProjectId, defaultProjectMaterialId, onSaved, onClose }) {
  const isEdit = Boolean(movement)
  const isReceipt = type === 'receipt'
  const text = TEXT[type]

  const [form, setForm] = useState(() => ({
    projectId: movement?.project_id || defaultProjectId || '',
    projectMaterialId: movement?.project_material_id || defaultProjectMaterialId || '',
    date: movement?.movement_date || todayISO(),
    docNo: movement?.doc_no || '',
    quantity: movement ? String(movement.quantity) : '',
    unitPrice: movement?.unit_price ?? '',
    supplierId: movement?.supplier_id || '',
    handlerEmployeeId: movement?.handler_employee_id || '',
    handlerName: movement?.handler_name || '',
    note: movement?.note || '',
  }))
  const [docTouched, setDocTouched] = useState(isEdit)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))

  // Vật tư của công trình đang chọn (kèm tồn hiện tại)
  const materials = useMemo(
    () => lookups.stock.filter((s) => s.project_id === form.projectId),
    [lookups.stock, form.projectId],
  )
  const material = lookups.stockByPm.get(form.projectMaterialId)

  // Vật tư trong danh mục chung mà công trình chưa có (chỉ khi tạo phiếu nhập)
  const allowCatalog = isReceipt && !isEdit
  const catalog = useAsync(() => (allowCatalog ? fetchCatalog() : null), [allowCatalog])
  const otherMaterials = useMemo(() => {
    if (!catalog.data || !form.projectId) return []
    const have = new Set(materials.map((m) => m.material_id))
    return catalog.data.filter((c) => c.is_active && !have.has(c.id))
  }, [catalog.data, materials, form.projectId])
  const newMaterial = form.projectMaterialId.startsWith('cat:')
    ? otherMaterials.find((c) => `cat:${c.id}` === form.projectMaterialId)
    : null
  const unit = material?.unit || newMaterial?.unit || ''
  // Dòng vật tư công trình đã tự thêm ở lần lưu trước (lưu phiếu lỗi rồi bấm lưu lại)
  const createdPm = useRef(new Map())

  // Gợi ý số phiếu kế tiếp khi đổi công trình (nếu người dùng chưa tự gõ)
  useEffect(() => {
    if (docTouched || !form.projectId) return
    let active = true
    suggestDocNo(form.projectId, type)
      .then((docNo) => active && setForm((f) => ({ ...f, docNo })))
      .catch(() => {}) // không gợi ý được thì để trống
    return () => {
      active = false
    }
  }, [form.projectId, type, docTouched])

  // Tồn có thể xuất: tồn hiện tại + số lượng của chính phiếu đang sửa (nếu cùng vật tư)
  const available = material
    ? num(material.stock_qty) +
      (isEdit && movement.status === 'posted' && movement.project_material_id === form.projectMaterialId && !isReceipt
        ? num(movement.quantity)
        : 0)
    : 0

  const qty = num(form.quantity)
  const price = form.unitPrice === '' ? num(material?.estimate_unit_price) : num(form.unitPrice)

  function changeProject(projectId) {
    setForm((f) => ({ ...f, projectId: projectId || '', projectMaterialId: '' }))
  }

  function validate() {
    if (!form.projectId) return 'Vui lòng chọn công trình.'
    if (!form.projectMaterialId || (form.projectMaterialId.startsWith('cat:') && !newMaterial)) return 'Vui lòng chọn vật tư.'
    if (!form.date) return 'Vui lòng chọn ngày phiếu.'
    if (!(qty > 0)) return 'Số lượng phải lớn hơn 0.'
    if (!isReceipt && qty > available)
      return `Tồn kho không đủ: chỉ còn ${fmtQty(available)} ${material?.unit || ''}.`
    if (isReceipt && form.unitPrice !== '' && num(form.unitPrice) < 0) return 'Đơn giá không được âm.'
    return null
  }

  async function submit(e) {
    e.preventDefault()
    const invalid = validate()
    if (invalid) {
      setError(invalid)
      return
    }

    const row = {
      project_id: form.projectId,
      project_material_id: form.projectMaterialId,
      movement_date: form.date,
      doc_no: form.docNo.trim() || null,
      quantity: qty,
      unit_price: isReceipt && form.unitPrice !== '' ? num(form.unitPrice) : null,
      supplier_id: isReceipt ? form.supplierId || null : null,
      handler_employee_id: form.handlerEmployeeId || null,
      handler_name: form.handlerName.trim() || null,
      note: form.note.trim() || null,
    }

    setSaving(true)
    setError('')
    try {
      // Vật tư chưa có ở công trình -> thêm vào danh sách vật tư công trình trước
      if (newMaterial) {
        const key = `${form.projectId}:${newMaterial.id}`
        if (!createdPm.current.has(key)) {
          const pm = await createProjectMaterial({ project_id: form.projectId, material_id: newMaterial.id })
          createdPm.current.set(key, pm.id)
        }
        row.project_material_id = createdPm.current.get(key)
      }
      const saved = isEdit
        ? await updateMovement(movement.id, row)
        : await createMovement({ ...row, movement_type: type })
      onSaved(saved)
    } catch (err) {
      setError(toMessage(err))
      setSaving(false)
    }
  }

  return (
    <Modal
      title={isEdit ? text.edit : text.create}
      subtitle={isEdit ? `Số phiếu ${movement.doc_no || '(chưa có)'}` : 'Phiếu được ghi sổ ngay khi lưu; muốn bỏ thì dùng "Huỷ phiếu".'}
      onClose={onClose}
      wide
      footer={
        <>
          <button type="button" className="ui-btn ghost" onClick={onClose} disabled={saving}>
            Đóng
          </button>
          <button type="submit" form="movement-form" className="ui-btn primary" disabled={saving}>
            {saving ? 'Đang lưu...' : isEdit ? 'Lưu thay đổi' : 'Ghi phiếu'}
          </button>
        </>
      }
    >
      <form id="movement-form" className="ui-form-grid" onSubmit={submit}>
        <Field label="Công trình" required full>
          <ProjectSelect projects={lookups.projects} value={form.projectId} onChange={changeProject} />
        </Field>

        <Field
          label="Vật tư"
          required
          full
          hint={
            newMaterial
              ? 'Công trình chưa có vật tư này: sẽ tự thêm vào danh sách vật tư công trình (định mức 0) khi ghi phiếu.'
              : form.projectId && materials.length === 0 && !allowCatalog
              ? 'Công trình chưa có vật tư nào. Thêm vật tư ở màn hình "Kho vật tư" trước.'
              : material
                ? `Tồn hiện tại: ${fmtQty(material.stock_qty)} ${material.unit} · Định mức ${fmtQty(material.plan_qty)} · Đã nhập ${fmtQty(material.receipt_qty)}`
                : null
          }
        >
          <select className="ui-select" value={form.projectMaterialId} onChange={set('projectMaterialId')} disabled={!form.projectId}>
            <option value="">— Chọn vật tư —</option>
            {allowCatalog && otherMaterials.length > 0 ? (
              <>
                <optgroup label="Vật tư của công trình">
                  {materials.map((m) => (
                    <option key={m.project_material_id} value={m.project_material_id}>
                      {m.material_name} ({m.unit}) — tồn {fmtQty(m.stock_qty)}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Vật tư khác trong danh mục (tự thêm vào công trình)">
                  {otherMaterials.map((c) => (
                    <option key={c.id} value={`cat:${c.id}`}>
                      {c.name} ({c.unit})
                    </option>
                  ))}
                </optgroup>
              </>
            ) : (
              materials.map((m) => (
                <option key={m.project_material_id} value={m.project_material_id}>
                  {m.material_name} ({m.unit}) — tồn {fmtQty(m.stock_qty)}
                </option>
              ))
            )}
          </select>
        </Field>

        <Field label="Ngày phiếu" required>
          <input type="date" className="ui-input" value={form.date} onChange={set('date')} max="2100-12-31" />
        </Field>

        <Field label="Số phiếu" hint="Tự gợi ý số kế tiếp, có thể sửa.">
          <input
            className="ui-input"
            value={form.docNo}
            maxLength={50}
            onChange={(e) => {
              setDocTouched(true)
              set('docNo')(e)
            }}
          />
        </Field>

        <Field
          label={`Số lượng${unit ? ` (${unit})` : ''}`}
          required
          error={!isReceipt && qty > available && material ? `Vượt tồn kho (${fmtQty(available)})` : null}
        >
          <input type="number" className="ui-input" min="0" step="any" value={form.quantity} onChange={set('quantity')} />
        </Field>

        {isReceipt ? (
          <Field
            label="Đơn giá nhập (đ)"
            hint={material ? `Để trống = đơn giá dự toán ${fmtMoney(material.estimate_unit_price)} đ` : null}
          >
            <input
              type="number"
              className="ui-input"
              min="0"
              step="any"
              value={form.unitPrice}
              placeholder={material ? String(material.estimate_unit_price) : ''}
              onChange={set('unitPrice')}
            />
          </Field>
        ) : (
          <Field label="Tồn sau khi xuất">
            <input className="ui-input" readOnly value={material ? `${fmtQty(available - qty)} ${material.unit}` : ''} />
          </Field>
        )}

        {isReceipt && (
          <>
            <Field label="Nhà cung cấp">
              <select className="ui-select" value={form.supplierId} onChange={set('supplierId')}>
                <option value="">— Không chọn —</option>
                {lookups.suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Thành tiền">
              <input className="ui-input" readOnly value={qty > 0 ? `${fmtMoney(qty * price)} đ` : ''} />
            </Field>
          </>
        )}

        <Field label={text.handler}>
          <select className="ui-select" value={form.handlerEmployeeId} onChange={set('handlerEmployeeId')}>
            <option value="">— Không chọn —</option>
            {lookups.employees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {employeeLabel(emp)}
                {emp.position ? ` · ${emp.position}` : ''}
              </option>
            ))}
          </select>
        </Field>

        <Field label={text.external}>
          <input className="ui-input" value={form.handlerName} maxLength={120} onChange={set('handlerName')} />
        </Field>

        <Field label={isReceipt ? 'Ghi chú' : 'Hạng mục sử dụng / ghi chú'} full>
          <textarea className="ui-input" rows={2} value={form.note} maxLength={1000} onChange={set('note')} />
        </Field>

        <div className="full">
          <ErrorBanner message={error} />
        </div>
      </form>
    </Modal>
  )
}
