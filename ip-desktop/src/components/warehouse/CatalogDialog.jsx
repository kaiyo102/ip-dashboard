// Hộp thoại thêm / sửa vật tư trong danh mục dùng chung (material_catalog).
import { useState } from 'react'
import { createCatalogItem, updateCatalogItem } from '../../services/warehouse'
import { toMessage } from '../../hooks/errors'
import { ErrorBanner, Field, Modal } from '../ui'

export default function CatalogDialog({ item, onSaved, onClose }) {
  const isEdit = Boolean(item)
  const [form, setForm] = useState({
    code: item?.code || '',
    name: item?.name || '',
    unit: item?.unit || '',
    spec: item?.spec || '',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))

  async function submit(e) {
    e.preventDefault()
    if (form.name.trim().length < 2) return setError('Tên vật tư tối thiểu 2 ký tự.')
    if (!form.unit.trim()) return setError('Vui lòng nhập đơn vị tính.')
    setSaving(true)
    setError('')
    try {
      const data = { code: form.code.trim() || null, name: form.name.trim(), unit: form.unit.trim(), spec: form.spec.trim() || null }
      if (isEdit) await updateCatalogItem(item.id, data)
      else await createCatalogItem(data)
      onSaved()
    } catch (err) {
      setError(toMessage(err))
      setSaving(false)
    }
  }

  return (
    <Modal
      title={isEdit ? 'Sửa vật tư trong danh mục' : 'Thêm vật tư vào danh mục'}
      subtitle="Danh mục dùng chung cho mọi công trình. Tên + đơn vị tính không được trùng (không phân biệt dấu)."
      onClose={onClose}
      footer={
        <>
          <button type="button" className="ui-btn ghost" onClick={onClose} disabled={saving}>
            Đóng
          </button>
          <button type="submit" form="catalog-form" className="ui-btn primary" disabled={saving}>
            {saving ? 'Đang lưu...' : 'Lưu'}
          </button>
        </>
      }
    >
      <form id="catalog-form" className="ui-form-grid" onSubmit={submit}>
        <Field label="Tên vật tư" required full>
          <input className="ui-input" value={form.name} maxLength={250} onChange={set('name')} autoFocus />
        </Field>
        <Field label="Đơn vị tính" required hint={isEdit ? 'Đổi đơn vị sẽ áp dụng cho mọi công trình đang dùng vật tư này.' : null}>
          <input className="ui-input" value={form.unit} maxLength={30} onChange={set('unit')} />
        </Field>
        <Field label="Mã vật tư chuẩn">
          <input className="ui-input" value={form.code} maxLength={40} onChange={set('code')} />
        </Field>
        <Field label="Quy cách" full>
          <input className="ui-input" value={form.spec} onChange={set('spec')} />
        </Field>
        <div className="full">
          <ErrorBanner message={error} />
        </div>
      </form>
    </Modal>
  )
}
