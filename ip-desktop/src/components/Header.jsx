import { Search, Bell, ChevronDown } from 'lucide-react'

export default function Header() {
  return (
    <header className="topbar">
      <label className="search-box">
        <Search size={17} />
        <input type="search" placeholder="Tìm công trình, vật tư, chứng từ..." />
      </label>
      <div className="topbar-actions">
        <button className="icon-button notification" aria-label="Thông báo"><Bell size={19} /><i /></button>
        <div className="user-profile">
          <div className="avatar">TV</div>
          <div className="user-info"><strong>Quản trị viên</strong><span>Ban giám đốc</span></div>
          <ChevronDown size={15} />
        </div>
      </div>
    </header>
  )
}