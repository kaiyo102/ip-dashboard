import {
  LayoutDashboard,
  Building2,
  ListChecks,
  CalendarDays,
  NotebookPen,
  Boxes,
  Wrench,
  ClipboardCheck,
  Ruler,
  DraftingCompass,
  Container,
  BrushCleaning,
  SquareArrowDown,
  SquareArrowUp,
  ReceiptText,
  Wallet,
  TrendingUp,
  Calculator,
  Clock3,
  FileDown,
  ShieldCheck,
  Database,
} from 'lucide-react'

import { navigation } from '../data/dashboardData'
import logo from '../assets/images/logo.png'

const icons = {
  'layout-dashboard': LayoutDashboard,
  'building-2': Building2,
  'list-checks': ListChecks,
  'calendar-days': CalendarDays,
  'notebook-pen': NotebookPen,

  boxes: Boxes,
  wrench: Wrench,
  'clipboard-check': ClipboardCheck,
  ruler: Ruler,
  'drafting-compass': DraftingCompass,

  container: Container,
  'brush-cleaning': BrushCleaning,
  'square-arrow-down': SquareArrowDown,
  'square-arrow-up': SquareArrowUp,
  'receipt-text': ReceiptText,

  wallet: Wallet,
  'trending-up': TrendingUp,
  calculator: Calculator,
  'clock-3': Clock3,
  'file-down': FileDown,

  'shield-check': ShieldCheck,
  database: Database,
}

export default function Sidebar() {
  return (
    <aside className="sidebar">
      <div className="brand">
        <img src={logo} alt="DVCN-I.P" />
        <div><strong>DVCN-I.P</strong><span>Quản lý công trình</span></div>
      </div>
      <nav className="side-nav">
        {navigation.map((group) => (
          <section className="nav-group" key={group.title}>
            <h2>{group.title}</h2>
            {group.items.map((item) => {
              const Icon = icons[item.icon]
              return (
                <a className={`nav-item ${item.active ? 'active' : ''}`} href="#" key={item.label}>
                  <Icon size={17} strokeWidth={1.8} />
                  <span>{item.label}</span>
                </a>
              )
            })}
          </section>
        ))}
      </nav>
      <div className="sidebar-footer">© 2026 DVCN-I.P</div>
    </aside>
  )
}