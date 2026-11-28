import Sidebar from '../components/Sidebar'
import Header from '../components/Header'
import AccountMenu from '../components/AccountMenu'
import '../assets/css/account-menu.css'
export default function DashboardLayout({ children, onLogout }) {
  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-shell">
        <Header onLogout={onLogout} />
        <main className="main-content">{children}</main>
      </div>
    </div>
  )
}