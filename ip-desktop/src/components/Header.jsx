
import { Search, Bell } from 'lucide-react'
import AccountMenu from './AccountMenu'

export default function Header({ onLogout }) {
  return (
    <header className="topbar">
      <label className="search-box">
        <Search size={17} />
        <input
          type="search"
          placeholder="Tìm công trình, vật tư, chứng từ..."
        />
      </label>

      <div className="topbar-actions">
        <button
          className="icon-button notification"
          aria-label="Thông báo"
        >
          <Bell size={19} />
          <i />
        </button>

        <AccountMenu onLogout={onLogout} />
      </div>
    </header>
  )
}
