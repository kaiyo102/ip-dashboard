// src/services/db.js
// Hàm hỗ trợ dùng chung cho tầng services khi gọi Supabase.

export const PAGE_SIZE = 1000 // Supabase trả tối đa 1000 dòng mỗi lần

// Lấy data hoặc ném lỗi. messages: { mã lỗi: thông báo riêng cho tình huống này }
// (lỗi giữ nguyên để hooks/errors.js -> toMessage() đổi sang tiếng Việt)
export function unwrap({ data, error }, messages = {}) {
  if (error) {
    if (messages[error.code]) error.userMessage = messages[error.code]
    throw error
  }
  return data
}

// Đọc hết các trang (mỗi trang 1000 dòng). build(from, to) phải trả về query đã .range(from, to)
export async function selectAll(build, maxRows = 20000) {
  const rows = []
  for (let from = 0; from < maxRows; from += PAGE_SIZE) {
    const page = unwrap(await build(from, from + PAGE_SIZE - 1))
    rows.push(...page)
    if (page.length < PAGE_SIZE) break
  }
  return rows
}
