// Hộp thoại "Đã ký hợp đồng" (RPC mark_contract_signed): chuyển công trình từ
// "chưa ký – làm trước" sang "đã ký", kèm giá trị HĐ chính thức nếu có quyền "Lợi nhuận".
import { useState } from 'react'
import { markContractSigned } from '../../services/projects'
import { toMessage } from '../../hooks/errors'
import { fmtMoney, num, todayISO } from '../../utils/format'
import { ErrorBanner, Field, Modal } from '../ui'

export default function SignContractDialog({ project, currentValue, canEditMoney, onSaved, onClose }) {
  const [signedOn, setSignedOn] = useState(todayISO())
  const [value, setValue] = useState(currentValue ? String(currentValue) : '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function submit(e) {
    e.preventDefault()
    if (!signedOn) return setError('Vui lòng chọn ngày ký.')
    if (value !== '' && num(value) < 0) return setError('Giá trị hợp đồng không được âm.')
    setSaving(true)
    setError('')
    try {
      await markContractSigned(project.id, signedOn, canEditMoney && value !== '' ? num(value) : null)
      onSaved()
    } catch (err) {
      setError(toMessage(err))
      setSaving(false)
    }
  }

  return (
    <Modal
      title="Xác nhận đã ký hợp đồng"
      subtitle={project.name}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="ui-btn ghost" onClick={onClose} disabled={saving}>
            Đóng
          </button>
          <button type="submit" form="sign-form" className="ui-btn primary" disabled={saving}>
            {saving ? 'Đang lưu...' : 'Xác nhận đã ký'}
          </button>
        </>
      }
    >
      <form id="sign-form" className="ui-form-grid" onSubmit={submit}>
        <div className="full ui-note">
          Công trình chuyển sang "Đã ký HĐ"; hạn ký và căn cứ làm trước sẽ được xoá, cảnh báo "chưa ký HĐ" không còn hiện.
        </div>
        <Field label="Ngày ký" required>
          <input type="date" className="ui-input" value={signedOn} max={todayISO()} onChange={(e) => setSignedOn(e.target.value)} autoFocus />
        </Field>
        {canEditMoney && (
          <Field label="Giá trị hợp đồng chính thức (đ)" hint={currentValue ? `Đang tạm tính: ${fmtMoney(currentValue)} đ. Để trống = giữ nguyên.` : 'Để trống = giữ nguyên.'}>
            <input type="number" className="ui-input" min="0" step="any" value={value} onChange={(e) => setValue(e.target.value)} />
          </Field>
        )}
        <div className="full">
          <ErrorBanner message={error} />
        </div>
      </form>
    </Modal>
  )
}
