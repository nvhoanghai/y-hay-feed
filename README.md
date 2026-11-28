# Ý Hay – nguồn nội dung

App Ý Hay tải `index.json`, rồi chỉ tải những file tháng có thay đổi (so `sha`).

- `ideas/YYYY-MM.json`: các ý được thêm trong tháng đó (theo trường `added`).
- `index.json`: danh sách file tháng kèm số ý và mã băm. **Không sửa tay**, chạy `node build-index.js`.
- `ideas.json`: bản cũ cho app 1.0, đã đóng băng, không cập nhật nữa.

Thêm ý mới: sửa file tháng hiện tại → `node build-index.js` → `node check.js` → commit & push.

Mỗi ý được viết lại bằng tiếng Việt từ sách, bài viết, nghiên cứu có thật, kèm nguồn.
