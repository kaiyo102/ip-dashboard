// Hộp thoại thêm / sửa vật tư của công trình (project_materials).
// Khi thêm: chọn vật tư có sẵn trong danh mục hoặc tạo mới vào danh mục (material_catalog).
import { useMemo, useState } from 'react'
import { createCatalogItem, createProjectMaterial, updateProjectMaterial } from '../../services/warehouse'
import { toMessage } from '../../hooks/errors'
import { matches, num } from '../../utils/format'
import { ErrorBanner, Field, Modal } from '../ui'

export default function ProjectMaterialDialog({ projectId, projectName, editing, catalog, usedMaterialIds, suppliers, canCreateCatalog, onSaved, onClose }) {
  const isEdit = Boolean(editing)
  const [mode, setMode] = useState('catalog') // 'catalog' | 'new'
  const [search, setSearch] = useState('')
  const [form, setForm] = useState(() => ({
    materialId: editing?.material_id || '',
    name: '',
    unit: '',
    code: '',
    spec: '',
    planQty: editing ? String(editing.plan_qty) : '',
    estimatePrice: editing ? String(editing.estimate_unit_price) : '',
    minStock: editing ? String(editing.min_stock) : '',
    normCode: editing?.norm_code || '',
    supplierId: editing?.supplier_id || '',
    note: editing?.note || '',
  }))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))

  // Vật tư còn dùng, chưa có trong công trình, khớp ô tìm kiếm
  const options = useMemo(
    () =>
      catalog
        .filter((c) => c.is_active && !usedMaterialIds.has(c.id))
        .filter((c) => matches(`${c.code || ''} ${c.name} ${c.spec || ''}`, search))
        .slice(0, 300),
    [catalog, usedMaterialIds, search],
  )

  function validate() {
    if (!isEdit && mode === 'catalog' && !form.materialId) return 'Vui lòng chọn vật tư trong danh mục.'
    if (!isEdit && mode === 'new') {
      if (form.name.trim().length < 2) return 'Tên vật tư tối thiểu 2 ký tự.'
      if (!form.unit.trim()) return 'Vui lòng nhập đơn vị tính.'
    }
    for (const [key, label] of [['planQty', 'Định mức'], ['estimatePrice', 'Đơn giá dự toán'], ['minStock', 'Tồn tối thiểu']]) {
      if (form[key] !== '' && num(form[key]) < 0) return `${label} không được âm.`
    }
    return null
  }

  async function submit(e) {
    e.preventDefault()
    const invalid = validate()
    if (invalid) {
      setError(invalid)
      return
    }
    setSaving(true)
    setError('')
    try {
      const fields = {
        plan_qty: num(form.planQty),
        estimate_unit_price: num(form.estimatePrice),
        min_stock: num(form.minStock),
        norm_code: form.normCode.trim() || null,
        supplier_id: form.supplierId || null,
        note: form.note.trim() || null,
      }
      if (isEdit) {
        await updateProjectMaterial(editing.id, fields)
      } else {
        let materialId = form.materialId
        if (mode === 'new') {
          const item = await createCatalogItem({ name: form.name, unit: form.unit, code: form.code.trim(), spec: form.spec.trim() })
          materialId = item.id
        }
        await createProjectMaterial({ project_id: projectId, material_id: materialId, ...fields })
      }
      onSaved()
    } catch (err) {
      setError(toMessage(err))
      setSaving(false)
    }
  }

  return (
    <Modal
      title={isEdit ? `Sửa vật tư: ${editing.material_name}` : 'Thêm vật tư vào công trình'}
      subtitle={projectName}
      onClose={onClose}
      wide
      footer={
        <>
          <button type="button" className="ui-btn ghost" onClick={onClose} disabled={saving}>
            Đóng
          </button>
          <button type="submit" form="pm-form" className="ui-btn primary" disabled={saving}>
            {saving ? 'Đang lưu...' : isEdit ? 'Lưu thay đổi' : 'Thêm vật tư'}
          </button>
        </>
      }
    >
      <form id="pm-form" className="ui-form-grid" onSubmit={submit}>
        {!isEdit && (
          <div className="full ui-segment">
            <button type="button" className={mode === 'catalog' ? 'active' : ''} onClick={() => setMode('catalog')}>
              Chọn từ danh mục
            </button>
            {canCreateCatalog && (
              <button type="button" className={mode === 'new' ? 'active' : ''} onClick={() => setMode('new')}>
                Tạo vật tư mới
              </button>
            )}
          </div>
        )}

        {!isEdit && mode === 'catalog' && (
          <>
            <Field label="Tìm vật tư" full>
              <input
                className="ui-input"
                type="search"
                placeholder="Gõ tên, mã hoặc quy cách (không cần dấu)"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                autoFocus
              />
            </Field>
            <Field label="Vật tư" required full hint={`${options.length} vật tư phù hợp (đã ẩn vật tư công trình đã có)`}>
              <select className="ui-select" size={6} value={form.materialId} onChange={set('materialId')}>
                <option value="">— Chọn vật tư —</option>
                {options.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.unit}){c.code ? ` · ${c.code}` : ''}{c.spec ? ` · ${c.spec}` : ''}
                  </option>
                ))}
              </select>
            </Field>
          </>
        )}

        {!isEdit && mode === 'new' && (
          <>
            <Field label="Tên vật tư" required>
              <input className="ui-input" value={form.name} maxLength={250} onChange={set('name')} autoFocus />
            </Field>
            <Field label="Đơn vị tính" required>
              <input className="ui-input" value={form.unit} maxLength={30} onChange={set('unit')} placeholder="kg, m³, bao, viên..." />
            </Field>
            <Field label="Mã vật tư chuẩn">
              <input className="ui-input" value={form.code} maxLength={40} onChange={set('code')} />
            </Field>
            <Field label="Quy cách">
              <input className="ui-input" value={form.spec} onChange={set('spec')} />
            </Field>
          </>
        )}

        <Field label="Định mức / khối lượng dự toán">
          <input type="number" className="ui-input" min="0" step="any" value={form.planQty} onChange={set('planQty')} />
        </Field>
        <Field label="Đơn giá dự toán (đ)">
          <input type="number" className="ui-input" min="0" step="any" value={form.estimatePrice} onChange={set('estimatePrice')} />
        </Field>
        <Field label="Tồn kho tối thiểu" hint="Tồn dưới mức này sẽ cảnh báo. 0 = không cảnh báo.">
          <input type="number" className="ui-input" min="0" step="any" value={form.minStock} onChange={set('minStock')} />
        </Field>
        <Field label="Mã vật tư theo dự toán">
          <input className="ui-input" value={form.normCode} maxLength={40} onChange={set('normCode')} />
        </Field>
        <Field label="Nhà cung cấp chính" full>
          <select className="ui-select" value={form.supplierId} onChange={set('supplierId')}>
            <option value="">— Không chọn —</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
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
