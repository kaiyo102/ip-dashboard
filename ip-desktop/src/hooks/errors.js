// src/hooks/errors.js
// Chuyển lỗi của Supabase (Auth + Database) thành thông báo tiếng Việt.

const SESSION_EXPIRED = 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
const NETWORK_ERROR = 'Không kết nối được máy chủ. Vui lòng kiểm tra mạng.'

// Mã lỗi của Supabase -> thông báo tiếng Việt
const ERROR_MESSAGES = {
  // Đăng nhập
  invalid_credentials: 'Email hoặc mật khẩu không đúng.',
  email_not_confirmed: 'Email chưa được xác nhận. Vui lòng kiểm tra hộp thư.',
  user_banned: 'Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.',
  user_not_found: SESSION_EXPIRED,

  // Session và Token
  session_expired: SESSION_EXPIRED,
  session_not_found: SESSION_EXPIRED,
  refresh_token_not_found: SESSION_EXPIRED,
  refresh_token_already_used: SESSION_EXPIRED,
  invalid_refresh_token: SESSION_EXPIRED,
  bad_jwt: SESSION_EXPIRED,
  jwt_expired: SESSION_EXPIRED,

  // Giới hạn yêu cầu
  over_request_rate_limit: 'Thao tác quá nhiều lần. Vui lòng thử lại sau ít phút.',
  over_email_send_rate_limit: 'Bạn đã gửi quá nhiều email. Vui lòng thử lại sau.',

  // Lỗi khi đọc bảng (Database / PostgREST)
  PGRST301: SESSION_EXPIRED, // JWT hết hạn hoặc không hợp lệ
  42501: 'Bạn không có quyền thực hiện thao tác này.', // bị chặn bởi quyền / RLS

  // Lỗi ràng buộc dữ liệu (Postgres)
  23505: 'Dữ liệu bị trùng với bản ghi đã có.', // unique
  23503: 'Không thực hiện được vì dữ liệu đang được dùng ở nơi khác.', // khoá ngoại
  23514: 'Dữ liệu không hợp lệ.', // check constraint
  23502: 'Còn thiếu thông tin bắt buộc.', // not null
}

// Trigger / RPC trong CSDL báo lỗi nghiệp vụ bằng tiếng Việt (VD: "Tồn kho không đủ: ...")
// -> hiển thị nguyên văn cho người dùng thay vì thông báo chung chung.
const VIETNAMESE = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i

export function toMessage(error) {
  if (!error) return null
  console.error('[supabase]', error) // lỗi gốc, xem trong DevTools (Ctrl+Shift+I)
  if (error.userMessage) return error.userMessage // thông báo riêng do tầng services đặt
  if (VIETNAMESE.test(error.message || '')) return error.message
  if (ERROR_MESSAGES[error.code]) return ERROR_MESSAGES[error.code]

  const msg = String(error.message || '').toLowerCase()

  if (msg.includes('invalid login credentials')) return ERROR_MESSAGES.invalid_credentials
  if (msg.includes('email not confirmed')) return ERROR_MESSAGES.email_not_confirmed

  if (
    error.name === 'AuthRetryableFetchError' ||
    error.status === 0 ||
    msg.includes('failed to fetch') ||
    msg.includes('network')
  ) {
    return NETWORK_ERROR
  }

  return 'Đã xảy ra lỗi. Vui lòng thử lại.'
}
