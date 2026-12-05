import { useEffect, useState } from 'react'
import { Download, RefreshCw } from 'lucide-react'
import { Modal } from './ui'
import '../assets/css/update.css'

const SKIPPED_VERSION_KEY = 'app:skipped-update-version'

export default function UpdatePrompt() {
  const [status, setStatus] = useState(null)
  const [version, setVersion] = useState(null)
  const [dismissedKey, setDismissedKey] = useState(null)
  const [actionError, setActionError] = useState('')

  useEffect(() => {
    const api = window.desktopAPI
    if (!api) return undefined

    let active = true
    const unsubscribe = api.onUpdateStatus((nextStatus) => {
      if (!active) return
      if (nextStatus.state === 'downloaded') setDismissedKey(null)
      setStatus(nextStatus)
    })

    api.getAppInfo()
      .then((info) => {
        if (active) setVersion(info.version)
      })
      .catch((error) => {
        if (active) {
          setStatus({ state: 'error', message: `Không đọc được thông tin phiên bản: ${error.message}` })
        }
      })

    api.checkForUpdates().catch((error) => {
      if (active) setStatus({ state: 'error', message: error.message })
    })

    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  const skippedVersion = (() => {
    try {
      return localStorage.getItem(SKIPPED_VERSION_KEY)
    } catch {
      return null
    }
  })()
  const promptKey = status?.version || status?.state
  const supportedStates = ['available', 'downloading', 'downloaded', 'error']
  const shouldShow =
    supportedStates.includes(status?.state) &&
    dismissedKey !== promptKey &&
    !(status.state === 'available' && skippedVersion === status.version)

  if (!shouldShow) return null

  async function runAction(action) {
    setActionError('')
    try {
      await action()
    } catch (error) {
      setActionError(error.message || 'Đã xảy ra lỗi khi cập nhật.')
    }
  }

  function skipVersion() {
    try {
      localStorage.setItem(SKIPPED_VERSION_KEY, status.version)
      setDismissedKey(promptKey)
    } catch (error) {
      setActionError(`Không lưu được lựa chọn bỏ qua: ${error.message}`)
    }
  }

  const progress = Math.min(100, Math.max(0, status.percent || 0))
  const footer = (
    <>
      {status.state === 'available' && (
        <>
          <button type="button" className="ui-btn ghost" onClick={skipVersion}>
            Bỏ qua phiên bản
          </button>
          <button
            type="button"
            className="ui-btn primary"
            onClick={() => runAction(() => window.desktopAPI.downloadUpdate())}
          >
            <Download size={15} /> Tải bản cập nhật
          </button>
        </>
      )}

      {status.state === 'downloading' && (
        <button type="button" className="ui-btn ghost" onClick={() => setDismissedKey(promptKey)}>
          Ẩn cửa sổ
        </button>
      )}

      {status.state === 'downloaded' && (
        <>
          <button type="button" className="ui-btn ghost" onClick={() => setDismissedKey(promptKey)}>
            Để sau
          </button>
          <button
            type="button"
            className="ui-btn primary"
            onClick={() => runAction(() => window.desktopAPI.installUpdate())}
          >
            Khởi động lại và cài đặt
          </button>
        </>
      )}

      {status.state === 'error' && (
        <>
          <button type="button" className="ui-btn ghost" onClick={() => setDismissedKey(promptKey)}>
            Đóng
          </button>
          <button
            type="button"
            className="ui-btn primary"
            onClick={() => runAction(() => window.desktopAPI.checkForUpdates())}
          >
            <RefreshCw size={15} /> Thử lại
          </button>
        </>
      )}
    </>
  )

  return (
    <Modal
      title={status.state === 'error' ? 'Không thể cập nhật' : 'Có phiên bản mới'}
      subtitle={
        status.state === 'error'
          ? 'Ứng dụng gặp sự cố khi kiểm tra hoặc tải bản cập nhật.'
          : `Phiên bản ${status.version}${version ? ` · Đang dùng ${version}` : ''}`
      }
      onClose={() => setDismissedKey(promptKey)}
      footer={footer}
    >
      <div className="update-prompt">
        {status.state === 'available' && (
          <p>Đã có bản cập nhật mới. Bạn có thể tải và cài đặt ngay hoặc bỏ qua phiên bản này.</p>
        )}

        {status.state === 'downloading' && (
          <>
            <p>Đang tải bản cập nhật. Vui lòng giữ ứng dụng mở.</p>
            <progress className="update-progress" max="100" value={progress} />
            <span className="update-progress-label">{progress}%</span>
          </>
        )}

        {status.state === 'downloaded' && (
          <p>Bản cập nhật đã tải xong. Khởi động lại ứng dụng để hoàn tất cài đặt.</p>
        )}

        {status.state === 'error' && (
          <p className="update-error" role="alert">
            {actionError || status.message || 'Vui lòng kiểm tra kết nối mạng rồi thử lại.'}
          </p>
        )}

        {actionError && status.state !== 'error' && (
          <p className="update-error" role="alert">{actionError}</p>
        )}
      </div>
    </Modal>
  )
}
