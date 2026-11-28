export const navigation = [
  {
    title: 'ĐIỀU HÀNH',
    items: [
      { label: 'Tổng quan', icon: 'layout-dashboard', active: true },
      { label: 'Công trình', icon: 'building-2' },
      { label: 'Công việc', icon: 'list-checks' },
      { label: 'Tiến độ', icon: 'calendar-days' },
      { label: 'Nhật ký', icon: 'notebook-pen' },
    ],
  },
  {
    title: 'HIỆN TRƯỜNG',
    items: [
      { label: 'Vật tư', icon: 'boxes' },
      { label: 'CCDC & máy', icon: 'wrench' },
      { label: 'Giám sát', icon: 'clipboard-check' },
      { label: 'Khảo sát cải tạo', icon: 'ruler' },
      { label: 'Thiết kế mẫu', icon: 'drafting-compass' },
    ],
  },
    {
    title: 'Kho',
    items: [
      { label: 'Tổng kho', icon: 'container' },
      { label: 'Kho vật tư', icon: 'brush-cleaning' },
      { label: 'Nhập kho', icon: 'square-arrow-down' },
      { label: 'Xuất kho', icon: 'square-arrow-up' },
      { label: 'Kiểm kê', icon: 'receipt-text' },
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
    title: 'HỆ THỐNG',
    items: [
      { label: 'Quản trị', icon: 'shield-check' },
      { label: 'Dữ liệu', icon: 'database' },
    ],
  },
]

export const stats = [
  { label: 'Công trình đang triển khai', value: '4', note: '1 tạm dừng · 5 đang theo dõi' },
  { label: 'Giá trị hợp đồng', value: '18,5 tỷ', note: '1 công trình đang làm trước khi ký' },
  { label: 'Doanh thu ghi nhận', value: '8,92 tỷ', note: '48% giá trị hợp đồng', progress: 48 },
  { label: 'Lợi nhuận dự báo', value: '2,31 tỷ', note: 'Biên 12,5% · đã chi 7,64 tỷ', positive: true },
]

export const projects = [
  { name: 'Nhà phố 4 tầng Lê Văn Sỹ', code: 'CT-2026-014 · 0.3, TP.HCM', detail: 'Thi công · 3,85 tỷ', progress: 55, cost: 58, deadline: '28/02/2027', remaining: 'Còn 92 ngày', status: 'Đang triển khai', variance: 'chậm 7%', type: 'danger', target: 62 },
  { name: 'Nhà xưởng KCN Tân Uyên - giai đoạn 2', code: 'CT-2026-011 · Tân Uyên, Bình Dương', detail: 'Thi công · 12,4 tỷ', progress: 51, cost: 47, deadline: '15/05/2027', remaining: 'Còn 168 ngày', status: 'Đang triển khai', variance: 'vượt 3%', type: 'normal', target: 48 },
  { name: 'Biệt thự vườn Thảo Điền', code: 'TK-2026-022 · TP. Thủ Đức', detail: 'Tư vấn thiết kế · 420 tr · Chưa ký HĐ', progress: 64, cost: 72, deadline: '20/12/2026', remaining: 'Còn 22 ngày', status: 'Đang triển khai', variance: 'chậm 6%', type: 'danger', target: 70 },
  { name: 'Trường tiểu học Phú Mỹ', code: 'GS-2026-007 · 0.7, TP.HCM', detail: 'Giám sát · 680 tr', progress: 35, cost: 30, deadline: '30/08/2027', remaining: 'Còn 275 ngày', status: 'Đang triển khai', variance: 'đúng KH', type: 'normal', target: 35 },
  { name: 'Cải tạo văn phòng Nguyễn Huệ', code: 'CT-2026-009 · 0.1, TP.HCM', detail: 'Thi công · 1,15 tỷ', progress: 76, cost: 94, deadline: '05/12/2026', remaining: 'Còn 7 ngày', status: 'Tạm dừng', variance: 'chậm 14%', type: 'danger', target: 90 },
]

export const alerts = [
  { title: 'Chi phí sắp vượt dự toán', description: 'Đã dùng 94% dự toán, khối lượng mới đạt 76%.', project: 'Cải tạo văn phòng Nguyễn Huệ', level: 'red' },
  { title: 'Hạng mục chậm tiến độ', description: 'Đổ bê tông sàn tầng 3 trễ 6 ngày so với kế hoạch.', project: 'Nhà phố 4 tầng Lê Văn Sỹ', level: 'red' },
  { title: 'Làm trước khi ký hợp đồng', description: 'Hạn ký 30/11/2026, còn 6 ngày. Thiếu 2/7 hồ sơ làm trước.', project: 'Biệt thự vườn Thảo Điền', level: 'orange' },
  { title: 'Vật tư dưới mức tồn tối thiểu', description: 'Thép D16 còn 0,8 tấn, cần thêm 3,2 tấn cho tuần tới.', project: 'Nhà xưởng KCN Tân Uyên - giai đoạn 2', level: 'orange' },
  { title: 'Máy sắp hết hạn kiểm định', description: 'Cẩu tháp QTZ63 hết hạn kiểm định ngày 08/12/2026.', project: 'Nhà xưởng KCN Tân Uyên - giai đoạn 2', level: 'blue' },
]