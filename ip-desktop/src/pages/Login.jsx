
import { useState } from 'react'
import { LockKeyhole, Mail, Eye, EyeOff } from 'lucide-react'
import '../assets/css/login.css'

export default function Login({ onLogin }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)

  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (submitting) return

    setError('')
    setSubmitting(true)
    try {
      const { error } = await onLogin(email, password)
      if (error) setError(error)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-logo">
          <img src="./src/assets/images/logo.png" alt="IP-TECH" />
        </div>

        <h1>Đăng nhập</h1>
        <p>Đăng nhập vào hệ thống quản lý công trình</p>

        <form onSubmit={handleSubmit}>
          <label>Email</label>
          <div className="login-input">
            <Mail size={18} />
            <input
              type="email"
              placeholder="Nhập email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <label>Mật khẩu</label>
          <div className="login-input">
            <LockKeyhole size={18} />
            <input
              type={showPassword ? 'text' : 'password'}
              placeholder="Nhập mật khẩu"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />

            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
            >
              {showPassword
                ? <EyeOff size={18} />
                : <Eye size={18} />
              }
            </button>
          </div>

          {error && (
            <div className="login-error" role="alert">
              {error}
            </div>
          )}

          <button
            type="submit"
            className="login-button"
            disabled={submitting}
          >
            {submitting ? 'Đang đăng nhập...' : 'Đăng nhập'}
          </button>
        </form>

        <div className="login-footer">
          IP-TECH · Hệ thống quản lý
        </div>
      </div>
    </div>
  )
}
