// Hộp thoại lập / sửa biên bản giám sát – nghiệm thu (bảng inspections).
import { useEffect, useState } from 'react'
import { createInspection, suggestInspectionNo, updateInspection } from '../../services/site'
import { toMessage } from '../../hooks/errors'
import { projectLabel } from '../../utils/labels'
import { FIX_STATUS, INSPECTION_KIND, INSPECTION_RESULT } from '../../utils/siteLabels'
import { todayISO } from '../../utils/format'
import { ErrorBanner, Field, Modal } from '../ui'

export default function InspectionDialog({ inspection, project, onSaved, onClose }) {
  const isEdit = Boolean(inspection)
  const [form, setForm] = useState({
    date: inspection?.inspection_date || todayISO(),
    docNo: inspection?.doc_no || '',
    kind: inspection?.kind || 'work_acceptance',
    result: inspection?.result || 'pass',
    item: inspection?.item || '',
    issueText: inspection?.issue_text || '',
    fixDueOn: inspection?.fix_due_on || '',
    fixStatus: inspection?.fix_status || 'na',
  })
  // Người dùng đã tự chọn tình trạng khắc phục -> không tự đổi theo kết quả nữa
  const [fixTouched, setFixTouched] = useState(isEdit)
  const [docTouched, setDocTouched] = useState(isEdit)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))

  // Gợi ý số biên bản kế tiếp (BB-001...)
  useEffect(() => {
    if (docTouched) return
    let active = true
    suggestInspectionNo(project.id)
      .then((docNo) => active && setForm((f) => ({ ...f, docNo })))
      .catch(() => {})
    return () => {
      active = false
    }
  }, [project.id, docTouched])

  // Có tồn tại hoặc không đạt -> mặc định "Chưa khắc phục"
  function changeResult(result) {
    setForm((f) => ({
      ...f,
      result,
      fixStatus: fixTouched ? f.fixStatus : result === 'pass' && !f.issueText.trim() ? 'na' : 'open',
    }))
  }
  function changeIssue(issueText) {
    setForm((f) => ({
      ...f,
      issueText,
      fixStatus: fixTouched ? f.fixStatus : f.result === 'pass' && !issueText.trim() ? 'na' : 'open',
    }))
  }

  function validate() {
    if (!form.date) return 'Vui lòng chọn ngày kiểm tra.'
    if (form.item.trim().length < 2) return 'Vui lòng nhập hạng mục / vị trí (tối thiểu 2 ký tự).'
    if (form.fixStatus === 'open' && !form.issueText.trim()) return 'Có tồn tại cần khắc phục thì phải ghi nội dung tồn tại.'
    if (form.fixDueOn && form.fixDueOn < form.date) return 'Hạn khắc phục phải sau ngày kiểm tra.'
    return null
  }

  async function submit(e) {
    e.preventDefault()
    const invalid = validate()
    if (invalid) return setError(invalid)
    setSaving(true)
    setError('')
    const row = {
      inspection_date: form.date,
      doc_no: form.docNo.trim() || null,
      kind: form.kind,
      result: form.result,
      item: form.item.trim(),
      issue_text: form.issueText.trim() || null,
      fix_due_on: form.fixStatus === 'na' ? null : form.fixDueOn || null,
      fix_status: form.fixStatus,
    }
    // Mở lại tồn tại đã khắc phục -> xoá thông tin xác nhận cũ
    if (isEdit && form.fixStatus !== 'fixed' && inspection.fix_status === 'fixed') {
      row.fixed_on = null
      row.fixed_by = null
    }
    try {
      if (isEdit) await updateInspection(inspection.id, row)
      else await createInspection({ ...row, project_id: project.id })
      onSaved()
    } catch (err) {
      setError(toMessage(err))
      setSaving(false)
    }
  }

  return (
    <Modal
      title={isEdit ? 'Sửa biên bản' : 'Lập biên bản giám sát / nghiệm thu'}
      subtitle={projectLabel(project)}
      onClose={onClose}
      wide
      footer={
        <>
          <button type="button" className="ui-btn ghost" onClick={onClose} disabled={saving}>
            Đóng
          </button>
          <button type="submit" form="inspection-form" className="ui-btn primary" disabled={saving}>
            {saving ? 'Đang lưu...' : isEdit ? 'Lưu thay đổi' : 'Lưu biên bản'}
          </button>
        </>
      }
    >
      <form id="inspection-form" className="ui-form-grid" onSubmit={submit}>
        <Field label="Loại biên bản" required>
          <select className="ui-select" value={form.kind} onChange={set('kind')} autoFocus>
            {Object.entries(INSPECTION_KIND).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Ngày kiểm tra" required>
          <input type="date" className="ui-input" value={form.date} onChange={set('date')} />
        </Field>
        <Field label="Số biên bản" hint="Tự gợi ý số kế tiếp, có thể sửa.">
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
        <Field label="Kết quả" required>
          <div className="ui-segment">
            {Object.entries(INSPECTION_RESULT).map(([v, l]) => (
              <button key={v} type="button" className={form.result === v ? 'active' : ''} onClick={() => changeResult(v)}>
                {l}
              </button>
            ))}
          </div>
        </Field>
        <Field label="Hạng mục / vị trí" required full>
          <input className="ui-input" value={form.item} onChange={set('item')} placeholder="VD: Cốt thép dầm sàn tầng 2, trục A–C" />
        </Field>
        <Field label="Tồn tại, yêu cầu khắc phục" full>
          <textarea className="ui-input" rows={3} value={form.issueText} onChange={(e) => changeIssue(e.target.value)} />
        </Field>
        <Field label="Tình trạng khắc phục" required>
          <select
            className="ui-select"
            value={form.fixStatus}
            onChange={(e) => {
              setFixTouched(true)
              set('fixStatus')(e)
            }}
          >
            {Object.entries(FIX_STATUS).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Hạn khắc phục" hint={form.fixStatus === 'na' ? 'Không cần khắc phục.' : 'Quá hạn chưa khắc phục sẽ được tô đỏ.'}>
          <input
            type="date"
            className="ui-input"
            value={form.fixDueOn}
            min={form.date || undefined}
            disabled={form.fixStatus === 'na'}
            onChange={set('fixDueOn')}
          />
        </Field>
        <div className="full">
          <ErrorBanner message={error} />
        </div>
      </form>
    </Modal>
  )
}
