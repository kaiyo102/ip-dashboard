
import { useState, useRef, useEffect } from 'react'
import {
  UserRound,
  LogOut,
  ChevronDown
} from 'lucide-react'

export default function AccountMenu({ onLogout }) {
  const [isOpen, setIsOpen] = useState(false)
  const [showProfile, setShowProfile] = useState(false)
  const menuRef = useRef(null)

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

  return (
    <div className="account-menu" ref={menuRef}>

      {/* Nút tài khoản */}
      <button
        className="account-trigger"
        onClick={() => setIsOpen(!isOpen)}
      >
        <div className="account-avatar">
          A
        </div>

        <div className="account-info">
          <strong>Admin</strong>
          <span>Quản trị viên</span>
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
            onClick={onLogout}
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

            <div className="profile-avatar">A</div>

            <p><strong>Admin</strong></p>
            <p>admin@ip-tech.com.vn</p>
            <p>Quản trị viên</p>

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
