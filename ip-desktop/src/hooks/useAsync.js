// src/hooks/useAsync.js
// Chạy một hàm async (thường là hàm trong services/) và theo dõi trạng thái tải.
//
//   const { data, loading, error, reload } = useAsync(() => fetchStock(projectId), [projectId])
//
//   - Gọi lại mỗi khi deps thay đổi hoặc khi gọi reload().
//   - Bỏ kết quả cũ nếu deps đã đổi trước khi lần gọi trước trả về.
//   - error là chuỗi tiếng Việt (toMessage) hoặc null.
//   - fn trả về undefined (VD: chưa chọn công trình) -> data = null, không báo lỗi.
//   - setData(updater): sửa dữ liệu tại chỗ sau khi ghi thành công, khỏi phải tải lại.

import { useCallback, useEffect, useState } from 'react'
import { toMessage } from './errors.js'

export function useAsync(fn, deps = []) {
  const [state, setState] = useState({ data: null, loading: true, error: null })
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let active = true
    setState((s) => ({ ...s, loading: true, error: null }))

    Promise.resolve()
      .then(fn)
      .then((data) => {
        if (active) setState({ data: data ?? null, loading: false, error: null })
      })
      .catch((err) => {
        if (active) setState((s) => ({ ...s, loading: false, error: toMessage(err) }))
      })

    return () => {
      active = false
    }
    // fn thường là arrow function tạo mới mỗi lần render -> chỉ theo dõi deps
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, reloadKey])

  const reload = useCallback(() => setReloadKey((k) => k + 1), [])
  const setData = useCallback(
    (updater) => setState((s) => ({ ...s, data: typeof updater === 'function' ? updater(s.data) : updater })),
    [],
  )

  return { ...state, reload, setData }
}

export default useAsync
