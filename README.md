# My Study – ứng dụng lịch học Android

Ứng dụng Android tiếng Việt, giao diện hiện đại, có lịch ngày/tuần/tháng/năm, thêm/sửa/xóa công việc, đánh dấu hoàn thành, lưu dữ liệu trên máy, in lịch và trợ lý AI tích hợp.

## Mới ở v3: Tin tức giáo dục
Tab **📰 Tin tức giáo dục** gom tin từ VnExpress, Tuổi Trẻ, Thanh Niên, Dân Trí (mục Giáo dục, Thời sự). Bộ lọc **Bộ GD&ĐT** lấy các tin nhắc tới Bộ. Tin tự làm mới mỗi 5 phút và khi mở lại app; mất mạng vẫn xem được tin đã tải gần nhất. Bấm vào tin để mở bài gốc trên trình duyệt.
- Backend: `GET /api/news?cat=education|moet|news|all`. Một nguồn lỗi không ảnh hưởng nguồn khác.
- Có RSS chính thức của Bộ GD&ĐT thì đặt biến `MOET_RSS_URL`.
- Chạy test: `cd ai-backend && npm test`.
- Triển khai nhanh: dùng `render.yaml` (Render → New → Blueprint). Tin tức không cần API key.

## Cấu trúc
- `app/`: dự án Android Studio.
- `app/src/main/assets/index.html`: giao diện và logic lịch học.
- `ai-backend/`: máy chủ trung gian mẫu để gọi OpenAI an toàn.
- `.github/workflows/android.yml`: tự tạo APK bằng GitHub Actions.

## Tạo APK
Đưa toàn bộ nội dung thư mục này lên repository GitHub. Mở tab **Actions** → workflow **Build My Study APK** → **Run workflow**. Khi chạy xong, tải artifact `MyStudy-APK`; bên trong có `app-debug.apk`.

## Kết nối trợ lý AI
Ứng dụng không nhúng API key vào APK. Đây là cách an toàn hơn:
1. Triển khai thư mục `ai-backend` lên một máy chủ HTTPS do bạn/ gia đình quản lý.
2. Đặt biến môi trường `OPENAI_API_KEY` trên máy chủ (không gửi key cho người khác, không đưa key vào mã Android).
3. Đặt `OPENAI_MODEL` nếu cần; mặc định `gpt-4o-mini`.
4. Trong ứng dụng → Cài đặt → Địa chỉ máy chủ AI, nhập URL HTTPS của máy chủ, ví dụ `https://ten-may-chu-cua-ban.example`.
5. Mở Trợ lý AI và nhập yêu cầu. AI sẽ đề xuất lịch; bạn xem trước và bấm **Thêm lịch vào ứng dụng** để lưu.

Lưu ý: OpenAI API có thể tính phí riêng, không nằm trong gói ChatGPT. Hãy hỏi phụ huynh/người giám hộ trước khi đăng ký hoặc thêm phương thức thanh toán. Không chia sẻ API key trong chat hay ảnh chụp màn hình.

## Dữ liệu & quyền riêng tư
Lịch học lưu cục bộ trong trình duyệt WebView trên điện thoại. Nội dung bạn gửi trong khung AI sẽ được chuyển tới máy chủ AI đã cấu hình để xử lý. Chỉ cấu hình máy chủ mà bạn tin cậy.
