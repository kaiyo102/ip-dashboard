// Trang "Quản trị": tài khoản người dùng và vai trò / phân quyền.
// Xem cần quyền module "Phân quyền" (access_control) Xem phạm vi toàn công ty;
// thay đổi cần quyền Sửa phạm vi toàn công ty. CSDL kiểm tra lại ở mọi RPC.
import { useState } from 'react'
import { RefreshCw, ShieldCheck, Users } from 'lucide-react'
import { ErrorBanner, Tabs, useToast } from '../../components/ui'
import { useModulePermissions } from '../../hooks/permissions'
import { useAdminData } from '../../hooks/admin'
import AccountsTab from './AccountsTab'
import RolesTab from './RolesTab'
import '../../assets/css/admin.css'

export default function AdminPage({ params }) {
  const perm = useModulePermissions('access_control')
  const personnel = useModulePermissions('personnel')
  const admin = useAdminData()
  const [toast, showToast] = useToast()
  const [tab, setTab] = useState(params?.tab || 'accounts')

  const canView = perm.canAll('select')
  const canManage = perm.canAll('update')
  const pending = admin.accounts.filter((a) => a.account_status === 'pending').length

  return (
    <div className="dashboard ui-page">
      {toast}
      <div className="page-heading">
        <div>
          <p className="date-line">Hệ thống · Quản trị</p>
          <h1>Quản trị hệ thống</h1>
        </div>
        <div className="heading-actions">
          {admin.isSuperAdmin ? (
            <span className="demo-badge" title="Toàn quyền, quản lý được cả quản trị hệ thống">Bạn: Quản trị tối cao</span>
          ) : (
            admin.isSystemAdmin && (
              <span className="demo-badge" title="Không quản lý được tài khoản quản trị hệ thống / tối cao">Bạn: Quản trị hệ thống</span>
            )
          )}
          {!canManage && canView && <span className="demo-badge">Chỉ xem</span>}
          <button type="button" className="export-button" onClick={admin.reloadAll}>
            <RefreshCw size={15} /> Tải lại
          </button>
        </div>
      </div>

      {!perm.loading && !canView ? (
        <ErrorBanner message="Tài khoản chưa được cấp quyền xem module Phân quyền (phạm vi toàn công ty). Liên hệ quản trị hệ thống." />
      ) : (
        <>
          <ErrorBanner message={admin.error || perm.error} onRetry={admin.reloadAll} />
          <Tabs
            value={tab}
            onChange={setTab}
            tabs={[
              { value: 'accounts', label: pending ? `Tài khoản · ${pending} chờ duyệt` : 'Tài khoản', icon: Users, count: admin.accounts.length },
              { value: 'roles', label: 'Vai trò & phân quyền', icon: ShieldCheck, count: admin.roles.length },
            ]}
          />
          {tab === 'accounts' && (
            <AccountsTab admin={admin} canManage={canManage} canCreateEmployee={personnel.canAll('insert')} showToast={showToast} />
          )}
          {tab === 'roles' && <RolesTab admin={admin} canManage={canManage} showToast={showToast} />}
        </>
      )}
    </div>
  )
}
