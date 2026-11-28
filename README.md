# Ý Hay – nguồn nội dung

App Ý Hay tải `index.json`, rồi chỉ tải những file tháng có thay đổi (so `sha`).

- `ideas/YYYY-MM.json`: các ý được thêm trong tháng đó (theo trường `added`).
- `index.json`: danh sách file tháng kèm số ý và mã băm. **Không sửa tay**, chạy `node build-index.js`.
- `ideas.json`: bản cũ cho app 1.0, đã đóng băng, không cập nhật nữa.

Thêm ý mới: sửa file tháng hiện tại → `node build-index.js` → `node check.js` → commit & push.

Mỗi ý được viết lại bằng tiếng Việt từ sách, bài viết, nghiên cứu có thật, kèm nguồn.

## App web cho iPhone
Thư mục `app/` là bản web của Ý Hay, chạy tại https://nvhoanghai.github.io/y-hay-feed/app/
Mở bằng Safari trên iPhone → nút Chia sẻ → “Thêm vào MH chính”. Tác vụ nạp ý hằng tối không đụng tới thư mục này.
