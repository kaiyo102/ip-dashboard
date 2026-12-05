# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.

Khởi tạo dự án
node -v
npm -v

npm create vite@latest sunnyag-desktop -- --template react

cd ip-dashboard

npm install

npm run dev

http://localhost:5173

npm install -D electron

npm install -D concurrently wait-on

npm.cmd install -D vite

npm.cmd install -D electron-builder

npm.cmd install -D vite @vitejs/plugin-react

npx.cmd vite --version

npm.cmd install react react-dom
npm.cmd list react react-dom vite
npm.cmd install lucide-react

npm.cmd list concurrently wait-on electron

npm.cmd install -D concurrently@latest wait-on@latest electron@latest electron-builder@latest

npm.cmd list --depth=0

ip-desktop@1.0.0 E:\ip-dashboard\ip-desktop
├── @vitejs/plugin-react@6.3.0
├── concurrently@10.0.7
├── electron-builder@26.18.0
├── electron@45.5.0
├── react-dom@19.3.1
├── react@19.3.1
├── vite@8.4.0
└── wait-on@9.5.1

viết vite.config.js
tạo folder electron E:\ip-dashboard\ip-desktop\electron
tạo file main.cjs

thiết lập App.jsx
viết App.css

sửa main.jsx

npm.cmd run dev
npm.cmd run build
npm.cmd run dist

## Cập nhật qua GitHub Releases

Ứng dụng kiểm tra bản phát hành khi mở và hiện hộp thoại để người dùng tải/cài đặt hoặc bỏ qua phiên bản đó. Bỏ qua chỉ áp dụng cho đúng phiên bản đã chọn; bản phát hành mới hơn vẫn được thông báo. Tính năng này dùng bộ cài Windows NSIS, không áp dụng cho bản portable.

Kho phát hành được cấu hình là `kaiyo102/ip-dashboard`. Để phát hành:

1. Tăng `version` trong `package.json`.
2. Tạo GitHub token có quyền ghi nội dung kho. Không lưu token trong mã nguồn hoặc commit token.
3. Trong PowerShell, từ thư mục `ip-desktop`, đặt token tạm thời rồi chạy:

   ```powershell
   $env:GH_TOKEN = "github_pat_..."
   npm run release
   ```

Lệnh này build ứng dụng và tải bộ cài cùng các tệp metadata cập nhật lên GitHub Release. Giữ nguyên các tệp `.exe`, `.blockmap` và `latest.yml` do Electron Builder tạo ra. Máy người dùng cần truy cập được GitHub Release để tải bản cập nhật.

Bản `1.0.1` là bản đầu tiên có updater. Người dùng đang cài `1.0.0` cần cài `1.0.1` thủ công một lần; những bản sau sẽ được thông báo cập nhật trong ứng dụng. Nếu kho GitHub là private, không nhúng token phát hành vào ứng dụng; cần dùng kho phát hành công khai hoặc một dịch vụ cập nhật có xác thực an toàn.

