// src/utils/progress.js
// Diễn giải tiến độ một công trình từ dòng project_progress() (dùng chung Tổng quan + Công trình).
import { fmtDate, fmtQty, num } from './format.js'

export const BEHIND_LIMIT = 5 // chậm từ 5% so với kế hoạch thì coi là chậm (tô đỏ)

// project: dòng projects; row: { progress_pct, plan_pct, phase_count } hoặc undefined
// -> { progress, target, variance, type, behind, actual, noSchedule } – khớp props của components/ProgressBar
export function progressInfo(project, row) {
  const actual = num(row?.progress_pct)
  const plan = num(row?.plan_pct)
  const diff = actual - plan
  // Giám sát tính theo thời gian nên không cần hạng mục; mảng khác chưa có hạng mục = chưa lập tiến độ
  const noSchedule = !row || (num(row.phase_count) === 0 && project.project_type !== 'supervision')
  const behind = !noSchedule && diff <= -BEHIND_LIMIT

  let variance
  if (noSchedule) variance = 'chưa lập tiến độ'
  else if (Math.abs(diff) < 0.5) variance = 'đúng KH'
  else if (diff < 0) variance = `chậm ${fmtQty(Math.round(-diff))}%`
  else variance = `vượt ${fmtQty(Math.round(diff))}%`

  return {
    actual,
    progress: Math.round(actual),
    target: Math.min(Math.round(plan), 100),
    variance,
    type: behind ? 'danger' : 'normal',
    behind,
    noSchedule,
  }
}

// Hạn hoàn thành: { deadline, remaining, overdue }
export function deadlineInfo(project, todayISO) {
  if (project.status === 'completed') {
    return { deadline: project.end_date ? fmtDate(project.end_date) : '—', remaining: project.completed_on ? `Xong ${fmtDate(project.completed_on)}` : 'Đã hoàn thành', overdue: false }
  }
  if (!project.end_date) return { deadline: 'Chưa đặt hạn', remaining: '', overdue: false }
  const days = Math.round((new Date(project.end_date) - new Date(todayISO)) / 86400000)
  return {
    deadline: fmtDate(project.end_date),
    remaining: days > 0 ? `Còn ${days} ngày` : days === 0 ? 'Hạn hôm nay' : `Quá hạn ${-days} ngày`,
    overdue: days < 0,
  }
}
