
import { useCallback, useState } from 'react'

import DashboardLayout from './layouts/DashboardLayout'
import Dashboard from './pages/Dashboard'
import Login from './pages/Login'
import { useAuth } from './hooks/auth'
import DataAdmin from './pages/DataAdmin'
import { useProfile } from './hooks/profiles'
import WarehouseOverview from './pages/warehouse/WarehouseOverview'
import MaterialStock from './pages/warehouse/MaterialStock'
import StockMovementsPage from './pages/warehouse/StockMovementsPage'
import Stocktake from './pages/warehouse/Stocktake'
import Projects from './pages/projects/Projects'
import AdminPage from './pages/admin/AdminPage'
import SiteMaterials from './pages/site/SiteMaterials'
import SiteTools from './pages/site/SiteTools'
import SiteInspections from './pages/site/SiteInspections'
import SiteSurveys from './pages/site/SiteSurveys'
import SiteDesigns from './pages/site/SiteDesigns'
import UpdatePrompt from './components/UpdatePrompt'

// Mã trang (trường "page" trong data/dashboardData.js) -> component
const PAGES = {
  dashboard: Dashboard,
  projects: Projects,
  admin: AdminPage,
  data: DataAdmin,
  'site-materials': SiteMaterials,
  'site-tools': SiteTools,
  'site-inspections': SiteInspections,
  'site-surveys': SiteSurveys,
  'site-designs': SiteDesigns,
  'wh-overview': WarehouseOverview,
  'wh-materials': MaterialStock,
  'wh-receipts': (props) => <StockMovementsPage type="receipt" {...props} />,
  'wh-issues': (props) => <StockMovementsPage type="issue" {...props} />,
  'wh-stocktake': Stocktake,
}

export default function App() {
  const { user, isAuthenticated, loading, signIn, signOut } = useAuth()
  // params: dữ liệu kèm theo khi chuyển trang, VD { projectId } để mở sẵn một công trình.
  // seq tăng mỗi lần chuyển trang -> trang được tạo lại với params mới.
  const [route, setRoute] = useState({ page: 'dashboard', params: null, seq: 0 })
  const { authUser, profile, loading: profileLoading, error: profileError, reload } = useProfile(user?.id)

  const navigate = useCallback((page, params = null) => {
    setRoute((r) => ({ page, params, seq: r.seq + 1 }))
  }, [])

  const Page = PAGES[route.page] || Dashboard

  return (
    <>
      {loading ? null : !isAuthenticated ? (
        <Login onLogin={signIn} />
      ) : (
        <DashboardLayout user={user} onLogout={signOut} activePage={route.page} onNavigate={navigate}>
          <Page key={route.seq} params={route.params} onNavigate={navigate} user={user} profile={profile} />
        </DashboardLayout>
      )}
      <UpdatePrompt />
    </>
  )
}
