// src/hooks/profiles.js
// Lấy thông tin người dùng đang đăng nhập từ 2 nguồn của Supabase:
//   - authUser: tài khoản trong auth.users (email, user_metadata, app_metadata...)
//   - profile : dòng tương ứng trong bảng public.profiles (profiles.id = auth.users.id)
//
// Cách dùng (trong App.jsx, sau useAuth):
//   const { user } = useAuth()
//   const { authUser, profile, loading, error, reload } = useProfile(user?.id)
//
//   profile là null nếu chưa có dòng trong bảng profiles (hoặc RLS không cho đọc).
//   error là chuỗi thông báo tiếng Việt (hoặc null nếu thành công).

import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../services/supabase.js'
import { toMessage } from './errors.js'

// Lấy auth user từ máy chủ (khác session.user: getUser() kiểm tra lại token
// và trả về dữ liệu mới nhất, VD: sau khi admin đổi app_metadata.role).
export async function fetchAuthUser() {
  const { data, error } = await supabase.auth.getUser()
  if (error) throw error
  return data.user
}

// Lấy profile theo id của auth user.
export async function fetchProfile(userId) {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle() // trả về null thay vì báo lỗi khi không có dòng nào

  if (error) throw error
  return data
}

export function useProfile(userId) {
  const [authUser, setAuthUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(Boolean(userId))
  const [error, setError] = useState(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    // Chưa đăng nhập / đã đăng xuất -> xoá dữ liệu cũ
    if (!userId) {
      setAuthUser(null)
      setProfile(null)
      setError(null)
      setLoading(false)
      return
    }

    // active = false khi userId đổi hoặc component bị huỷ,
    // để kết quả của lần gọi cũ không ghi đè dữ liệu mới.
    let active = true
    setLoading(true)
    setError(null)

    Promise.all([fetchAuthUser(), fetchProfile(userId)])
      .then(([nextAuthUser, nextProfile]) => {
        if (!active) return
        setAuthUser(nextAuthUser)
        setProfile(nextProfile)
      })
      .catch((err) => {
        if (active) setError(toMessage(err))
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [userId, reloadKey])

  // Gọi lại khi cần tải mới (VD: sau khi cập nhật profile)
  const reload = useCallback(() => setReloadKey((k) => k + 1), [])

  return { authUser, profile, loading, error, reload }
}

export default useProfile
