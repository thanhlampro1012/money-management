# Firebase: đồng bộ Money Management giữa điện thoại và máy tính

Money Management mở trên GitHub Pages. Người dùng chọn tài khoản Google ở cửa sổ của Google. Firebase Authentication xác định chủ sổ theo UID. Quyền quản trị dự án được quản lý trong **Firebase → Project settings → Users and permissions**. Web app không cấp quyền quản trị dựa trên email.

Bản GitHub Pages dùng dự án `money-management-9dd1f`, cơ sở dữ liệu `(default)` ở Singapore và phương thức đăng nhập Google. Bạn có thể bắt đầu ở mục 2.

## 1. Dùng một dự án Firebase riêng

1. Truy cập [Firebase Console](https://console.firebase.google.com/), tạo dự án mới (gói Spark có giới hạn tài nguyên miễn phí; xem giá hiện hành trước khi dùng thực tế).
2. Thêm ứng dụng **Web** trong Project settings → Your apps. Sao chép đối tượng JavaScript `firebaseConfig` (gồm `apiKey`, `authDomain`, `projectId`, `appId`; có thể thêm `storageBucket`, `messagingSenderId`). Đây là **cấu hình công khai**, không phải admin key. **Không bao giờ nhập service-account JSON, private key, mật khẩu hoặc token quản trị vào website/repo.**
3. Trong **Authentication → Sign-in method**, bật **Google** và chọn địa chỉ email hỗ trợ. Chỉ bật thêm **Email/Password** nếu dự án đã dùng cách đăng nhập này.
4. Vào **Firestore Database**, tạo database ở **Production mode** và chọn region thích hợp. Sau đó vào tab **Rules**, chép nội dung file [`firestore.rules`](../firestore.rules), nhấn **Publish**. Bản rules hạn chế đường dẫn `users/{uid}/private/ledger` cho chủ UID, kiểm tra kích thước, định dạng và revision tăng đúng một đơn vị. Không dùng `allow read, write: if true`.
5. Thêm `thanhlampro1012.github.io` vào **Authentication → Settings → Authorized domains**. Để mọi thiết bị dùng chung dự án, đặt cấu hình Web App công khai vào `siteFirebaseConfig` trong `dist/firebase-sync.js` trước khi phát hành. Máy đã chọn dự án Firebase riêng sẽ tiếp tục dùng dự án đó.
6. Bật App Check hoặc hạn chế API key khi cần để giảm lạm dụng; API key của ứng dụng Web không thay thế Firestore Security Rules. Không đặt quy tắc cho phép mọi tài khoản đọc sổ của người khác.

## 2. Dùng trên điện thoại và máy tính

1. Mở **Cài đặt & dữ liệu → Đăng nhập bằng Google** trên thiết bị đang giữ sổ.
2. Thêm hoặc sửa dữ liệu như thường lệ. Chờ **Đã đồng bộ** trước khi chuyển sang máy khác.
3. Trên thiết bị tiếp theo, mở cùng địa chỉ GitHub Pages và chọn đúng tài khoản. Sổ sẽ tự mở. Khi máy có sẵn một sổ khác, ứng dụng yêu cầu chọn bản cần giữ.

Ứng dụng lưu thay đổi vào thiết bị trước. Khi có mạng trở lại, mở ứng dụng để gửi thay đổi còn chờ. Nếu hai máy cùng sửa từ một phiên bản khi mất mạng, cả hai bản được giữ cho đến khi bạn chọn cách giải quyết trong Cài đặt.

## 3. Sổ cũ và quyền riêng tư

- Sổ đã được bảo vệ bằng mật khẩu riêng tiếp tục đồng bộ theo thiết lập cũ. Trên thiết bị đã mở khóa, chọn **Chuyển sang tự lưu bằng tài khoản Google** để các thiết bị sau chỉ cần đăng nhập. Nếu máy mới chưa từng mở sổ, cần mật khẩu cũ một lần để giải mã.
- Ở chế độ tài khoản, quyền đọc và ghi phía ứng dụng được kiểm tra bằng Firebase UID. Quản trị viên có quyền truy cập dữ liệu của dự án có thể đọc sổ trong Firestore. Khóa sổ trên thiết bị là tùy chọn độc lập.
- Cơ sở dữ liệu giữ phiên bản mới nhất của sổ. Lịch sử phục hồi được giữ tại từng thiết bị. Tải JSON hoặc Excel là tùy chọn.
