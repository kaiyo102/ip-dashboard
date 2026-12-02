// src/utils/format.js
// Định dạng số, tiền, ngày theo kiểu Việt Nam + xuất file CSV.

const qtyFormat = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 3 })
const moneyFormat = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 })
const shortFormat = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 })

export const num = (v) => (v === null || v === undefined || v === '' ? 0 : Number(v))

// 1234.5 -> "1.234,5"
export function fmtQty(v) {
  return qtyFormat.format(num(v))
}

// 1250000 -> "1.250.000"
export function fmtMoney(v) {
  return moneyFormat.format(Math.round(num(v)))
}

// 1250000000 -> "1,25 tỷ"; 850000000 -> "850 tr"
export function fmtMoneyShort(v) {
  const n = num(v)
  const abs = Math.abs(n)
  if (abs >= 1e9) return `${shortFormat.format(n / 1e9)} tỷ`
  if (abs >= 1e6) return `${shortFormat.format(n / 1e6)} tr`
  return `${moneyFormat.format(n)} đ`
}

// "2026-07-15" -> "15/07/2026"
export function fmtDate(iso) {
  if (!iso) return ''
  const [y, m, d] = String(iso).slice(0, 10).split('-')
  return `${d}/${m}/${y}`
}

// Ngày hôm nay dạng "YYYY-MM-DD" theo giờ máy (không dùng toISOString vì lệch múi giờ)
export function todayISO(date = new Date()) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function startOfMonthISO(date = new Date()) {
  return todayISO(new Date(date.getFullYear(), date.getMonth(), 1))
}

export function startOfYearISO(date = new Date()) {
  return todayISO(new Date(date.getFullYear(), 0, 1))
}

// Bỏ dấu + chữ thường để tìm kiếm không phân biệt dấu ("Thép" khớp "thep")
export function normalize(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim()
}

export function matches(haystack, query) {
  const q = normalize(query)
  if (!q) return true
  return normalize(haystack).includes(q)
}

// Xuất CSV (UTF-8 có BOM để Excel đọc đúng tiếng Việt, phân cách ";" theo cấu hình Excel tiếng Việt)
export function downloadCsv(filename, headers, rows) {
  const escape = (value) => {
    if (value === null || value === undefined) return ''
    const text = String(value)
    return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
  }
  const lines = [headers, ...rows].map((row) => row.map(escape).join(';'))
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// Số trong CSV: dùng dấu phẩy thập phân để Excel tiếng Việt hiểu là số
export function csvNumber(v) {
  return String(num(v)).replace('.', ',')
}
