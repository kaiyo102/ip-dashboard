// Menu bên trái. Mục có "page" mới mở được trang (mã trang khai báo trong App.jsx).
export const navigation = [
  {
    title: 'ĐIỀU HÀNH',
    items: [
      { label: 'Tổng quan', icon: 'layout-dashboard', page: 'dashboard' },
      { label: 'Công trình', icon: 'building-2', page: 'projects' },
      { label: 'Công việc', icon: 'list-checks' },
      { label: 'Tiến độ', icon: 'calendar-days' },
      { label: 'Nhật ký', icon: 'notebook-pen' },
    ],
  },
  {
    title: 'HIỆN TRƯỜNG',
    items: [
      { label: 'Vật tư', icon: 'boxes', page: 'site-materials' },
      { label: 'CCDC & máy', icon: 'wrench', page: 'site-tools' },
      { label: 'Giám sát', icon: 'clipboard-check', page: 'site-inspections' },
      { label: 'Khảo sát cải tạo', icon: 'ruler', page: 'site-surveys' },
      { label: 'Thiết kế mẫu', icon: 'drafting-compass', page: 'site-designs' },
    ],
  },
    {
    title: 'Kho',
    items: [
      { label: 'Tổng kho', icon: 'container', page: 'wh-overview' },
      { label: 'Kho vật tư', icon: 'brush-cleaning', page: 'wh-materials' },
      { label: 'Nhập kho', icon: 'square-arrow-down', page: 'wh-receipts' },
      { label: 'Xuất kho', icon: 'square-arrow-up', page: 'wh-issues' },
      { label: 'Kiểm kê', icon: 'receipt-text', page: 'wh-stocktake' },
    ],
  },
  {
    title: 'TÀI CHÍNH',
    items: [
      { label: 'Thu chi', icon: 'wallet' },
      { label: 'Lợi nhuận', icon: 'trending-up' },
      { label: 'Dự toán trúng thầu', icon: 'calculator' },
      { label: 'Giờ công', icon: 'clock-3' },
      { label: 'Xuất báo cáo', icon: 'file-down' },
    ],
  },
  {
    title: 'QUẢN TRỊ',
    items: [
      { label: 'Phân quyền', icon: 'shield-check', page: 'admin' },
      { label: 'Dữ liệu', icon: 'database', page: 'data' },
    ],
  },
]
