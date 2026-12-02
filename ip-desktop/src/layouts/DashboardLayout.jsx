import Sidebar from '../components/Sidebar'
import Header from '../components/Header'
import AccountMenu from '../components/AccountMenu'
import '../assets/css/account-menu.css' 


export default function DashboardLayout({ children, user, onLogout, activePage, onNavigate }) {
  return (
    <div className="app-shell">
      <Sidebar activePage={activePage} onNavigate={onNavigate} />
      <div className="main-shell">
        <Header user={user} onLogout={onLogout} />
        <main className="main-content">{children}</main>
      </div>
    </div>
  )
}