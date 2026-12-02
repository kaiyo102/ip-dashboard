// src/hooks/auth.js
// Hook xác thực người dùng bằng Supabase Auth (email + mật khẩu).
//
// Cách dùng: gọi MỘT lần ở App.jsx rồi truyền hàm/dữ liệu xuống các component con.
//   const { user, isAuthenticated, loading, signIn, signOut } = useAuth()
//
//   signIn(email, password) -> Promise<{ user, error }>
//   signOut()               -> Promise<{ error }>
//   error là chuỗi thông báo tiếng Việt (hoặc null nếu thành công).

import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../services/supabase.js'
import { toMessage } from './errors.js'

export function useAuth() {
  const [session, setSession] = useState(null)
  // true trong lúc kiểm tra phiên cũ khi mở app (tránh nháy màn hình Login)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true

    // 1. Khôi phục phiên đã lưu (nếu có) khi mở app
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (active) setSession(data?.session ?? null)
      })
      .catch(() => {
        // Không đọc được phiên -> coi như chưa đăng nhập
        if (active) setSession(null)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    // 2. Lắng nghe mọi thay đổi: đăng nhập, đăng xuất, làm mới token, phiên hết hạn...
    // Lưu ý: không gọi hàm async của supabase bên trong callback này (có thể gây treo).
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      if (!active) return
      setSession(newSession ?? null)
      setLoading(false)
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  const signIn = useCallback(async (email, password) => {
    const cleanEmail = String(email || '').trim().toLowerCase()

    if (!cleanEmail || !password) {
      return { user: null, error: 'Vui lòng nhập đầy đủ email và mật khẩu.' }
    }

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      })

      if (error) return { user: null, error: toMessage(error) }

      setSession(data.session)
      return { user: data.user, error: null }
    } catch (err) {
      return { user: null, error: toMessage(err) }
    }
  }, [])

  const signOut = useCallback(async () => {
    try {
      // scope 'local': chỉ đăng xuất trên máy này, không ảnh hưởng thiết bị khác
      const { error } = await supabase.auth.signOut({ scope: 'local' })

      if (error) return { error: toMessage(error) }

      setSession(null)
      return { error: null }
    } catch (err) {
      return { error: toMessage(err) }
    }
  }, [])

  return {
    session,
    user: session?.user ?? null,
    isAuthenticated: Boolean(session),
    loading,
    signIn,
    signOut,
  }
}

export default useAuth
