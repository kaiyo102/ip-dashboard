
import { useState, useRef, useEffect } from 'react'
import {
  UserRound,
  LogOut,
  ChevronDown
} from 'lucide-react'

// Mã quyền (app_metadata.role) -> tên hiển thị
const ROLE_LABELS = {
  admin: 'Quản trị viên',
}

// Lấy thông tin hiển thị từ user của Supabase
function getUserInfo(user) {
  const email = user?.email || ''
  const meta = user?.user_metadata || {}
  const role = user?.app_metadata?.role

  const name = meta.full_name || meta.name || email.split('@')[0] || 'Người dùng'
  const roleLabel = ROLE_LABELS[role] || role || 'Người dùng'

  // Chữ cái đầu của tên (từ cuối, VD: "Nguyễn Văn An" -> "A")
  const initial = (name.trim().split(/\s+/).pop()?.[0] || '?').toUpperCase()

  return { name, email, roleLabel, initial }
}

export default function AccountMenu({ user, onLogout }) {
  const [isOpen, setIsOpen] = useState(false)
  const [showProfile, setShowProfile] = useState(false)
  const menuRef = useRef(null)

  const { name, email, roleLabel, initial } = getUserInfo(user)

  // Đóng menu khi click bên ngoài
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(event.target)
      ) {
        setIsOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)

    return () => {
      document.removeEventListener(
        'mousedown',
        handleClickOutside
      )
    }
  }, [])

  const handleLogout = async () => {
    setIsOpen(false)
    const result = await onLogout?.()
    if (result?.error) alert(result.error)
  }

  return (
    <div className="account-menu" ref={menuRef}>

      {/* Nút tài khoản */}
      <button
        className="account-trigger"
        onClick={() => setIsOpen(!isOpen)}
      >
        <div className="account-avatar">
          {initial}
        </div>

        <div className="account-info">
          <strong>{name}</strong>
          <span>{roleLabel}</span>
        </div>

        <ChevronDown size={16} />
      </button>

      {/* Dropdown */}
      {isOpen && (
        <div className="account-dropdown">

          <button
            onClick={() => {
              setShowProfile(true)
              setIsOpen(false)
            }}
          >
            <UserRound size={18} />
            <span>Profile</span>
          </button>

          <div className="dropdown-divider" />

          <button
            className="logout-item"
            onClick={handleLogout}
          >
            <LogOut size={18} />
            <span>Logout</span>
          </button>

        </div>
      )}

      {/* Profile dialog */}
      {showProfile && (
        <div
          className="profile-overlay"
          onClick={() => setShowProfile(false)}
        >
          <div
            className="profile-dialog"
            onClick={(e) => e.stopPropagation()}
          >
            <h3>Thông tin tài khoản</h3>

            <div className="profile-avatar">{initial}</div>

            <p><strong>{name}</strong></p>
            <p>{email}</p>
            <p>{roleLabel}</p>

            <button
              onClick={() => setShowProfile(false)}
            >
              Đóng
            </button>
          </div>
        </div>
      )}

    </div>
  )
}
