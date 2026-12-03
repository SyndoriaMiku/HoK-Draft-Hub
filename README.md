# HoK Draft Hub — v0.2.0-alpha

Phần mềm hỗ trợ ban/pick cho giải đấu **Honor of Kings**. Chạy trên Windows,
không cần cài đặt, không cần mạng.

Phần mềm mở ra **3 cửa sổ**:

| Cửa sổ | Dùng để làm gì |
| --- | --- |
| **Control Hub** | Bảng điều khiển của bạn — nhập tên đội, chọn tướng, tính điểm |
| **Draft Overlay** | Thanh hiển thị lên sóng: tên đội, tỷ số, tướng pick/ban, mũi tên lượt |
| **Series Ban** | Danh sách tướng bị khoá qua các game (chế độ GLOBAL / FEARLESS) |

---

## 1. Tải và chạy

1. Vào mục **Releases** của trang GitHub này.
2. Tải file `HoK-Draft-Hub-v0.2.0-alpha-portable.zip`.
3. Giải nén ra một thư mục bất kỳ (ví dụ `D:\HoK-Draft-Hub`).
4. Chạy file **`HoK Draft Hub.exe`**.

Trong thư mục sau khi giải nén sẽ có:

```
HoK Draft Hub.exe     phần mềm
heroes\               thư viện ảnh tướng (112 tướng có sẵn)
README.txt            hướng dẫn ngắn
```

> **Lưu ý:** đừng tách file `.exe` ra khỏi thư mục. Nó cần thư mục `heroes\`
> nằm ngay bên cạnh để hiển thị tướng.

**Yêu cầu:** Windows 10 hoặc 11. Không cần cài thêm gì.

---

## 2. Chuẩn bị trước trận (tab Setup)

Mở **Control Hub**, chuyển sang tab **Setup** và làm theo thứ tự:

### Chọn chế độ series

| Chế độ | Ý nghĩa |
| --- | --- |
| **FREE** | Không khoá gì. Mỗi game chọn lại từ đầu. |
| **GLOBAL** | Một đội không được chọn lại tướng **mà chính đội đó** đã chọn ở game trước. |
| **FEARLESS** | Không đội nào được chọn lại **bất kỳ tướng nào** đã xuất hiện ở game trước. |

> Chế độ sẽ **bị khoá lại** ngay khi bạn nhập tướng đầu tiên. Muốn đổi thì phải
> bấm `Reset toàn bộ series` — thao tác này xoá sạch dữ liệu đang có.

### Chọn số lượt ban

Chọn **4 ban/bên** hoặc **5 ban/bên**. Ô xem trước bên dưới cho bạn thấy thứ tự
các lượt sẽ diễn ra.

### Nhập tên đội và logo

- Gõ tên đội vào ô tên.
- Logo: bấm `Chọn ảnh`, ảnh sẽ tự thu nhỏ vừa ô 64×64. Không bắt buộc.

### Nhãn game

Mặc định là `GAME 1`, tự tăng sau mỗi game. Bạn vẫn sửa tay được nếu muốn ghi
kiểu `CHUNG KẾT`, `GAME 3 - BO5`...

---

## 3. Trong trận (tab Draft)

Đây là tab bạn dùng gần như toàn bộ thời gian.

### Nhập tướng

1. Bấm vào ô trống cần điền (ô Ban hoặc ô Pick của đội tương ứng).
2. Gõ vài chữ để tìm tướng, rồi bấm chọn.

Tướng đã dùng sẽ **bị mờ và không bấm được**, nên bạn khó chọn trùng.

### Mũi tên lượt

Trên Draft Overlay có mũi tên chỉ đội đang tới lượt. Nó tự chuyển khi bạn nhập
tướng cho đúng đội đó. Nếu nhập nhầm đội, mũi tên không nhảy — cứ sửa lại bình
thường.

Cần nhảy tay thì dùng `← Prev` / `Next →`.

### Nhập tên tuyển thủ

Gõ vào các ô **Players**. Tên tiếng Việt có dấu hiển thị đầy đủ.

### Kết thúc game

Khi game xong, bấm:

- `Blue thắng game` hoặc `Red thắng game`

Phần mềm sẽ: cộng 1 điểm cho đội thắng → lưu bàn đấu vào lịch sử series → xoá
bàn → tăng nhãn game lên `GAME 2`.

Bấm nhầm thì dùng `Undo game` để hoàn tác: trả lại bàn đấu cũ và trừ điểm.

### Các nút khác

| Nút | Tác dụng |
| --- | --- |
| `Xoá bàn đấu` | Xoá hết tướng trên bàn, giữ nguyên điểm và lịch sử |
| `Đổi bên` | Hoán đổi toàn bộ hai đội (tên, điểm, tướng, tuyển thủ) |

---

## 4. Điều chỉnh hiển thị (tab Overlay)

- **Zoom** — phóng to/thu nhỏ cả hai cửa sổ overlay từ 50% đến 150%. Dùng khi
  phát trên màn hình 2K/4K hoặc khi cần vừa khung phát sóng.
- **Nền trong suốt** — mặc định bật. Nếu phần mềm phát sóng (OBS) của bạn không
  nhận nền trong suốt, hãy **bỏ tick** để chuyển sang nền xanh `#00ff62` và
  dùng chroma key.
- **Ẩn/Hiện cửa sổ** — tắt nhanh overlay khi cần dọn màn hình. Cửa sổ chỉ bị ẩn,
  bấm `Hiện` là quay lại.

> Hai cửa sổ overlay có **kích thước cố định**. Bạn kéo đi được nhưng không
> thay đổi kích thước được — vì hình nền được thiết kế theo đúng tỷ lệ đó.

---

## 5. Thêm tướng mới

Có **2 cách**, đều không cần biết code.

### Cách 1 — Bỏ ảnh vào thư mục (khuyến khích)

1. Mở thư mục `heroes\` nằm cạnh file `.exe`.
2. Bỏ ảnh tướng vào, đặt tên theo quy tắc:

```
Arthur_icon.png     ảnh vuông (icon)
Arthur_pick.png     ảnh dọc (thẻ pick)
```

Hoặc nếu chỉ có một ảnh dùng cho cả hai:

```
TenTuong.png
```

3. Vào **Control Hub → tab Heroes → bấm `Quét lại thư mục`**.

Tên file sẽ thành tên tướng: `Bai_Qi_icon.png` → hiện là **Bai Qi**.

> Cần **đủ cả icon và pick** thì tướng mới xuất hiện. Dấu gạch dưới `_` sẽ được
> đổi thành dấu cách.

### Cách 2 — Nhập trực tiếp trong phần mềm

Vào tab **Heroes**, điền:

1. **Tên tướng**
2. **Hình đại diện** — bấm ô hoặc kéo ảnh vào
3. **Hình pick** — tương tự

Bấm `Lưu tướng`. Tướng xuất hiện ngay trong danh sách chọn, không cần khởi động
lại.

Nếu nhập **trùng tên** với tướng đã có, phần mềm sẽ **ghi đè** — dùng cách này để
thay ảnh cho tướng cũ cũng được.

---

## 6. Thay ảnh giao diện (tab Assets)

Tab **Assets** cho phép thay ảnh nền thanh draft, khối giữa, khung ban, khung
pick, bảng tên đội và nền điểm.

Bấm `Thay ảnh` ở dòng tương ứng, chọn ảnh mới. Ảnh được lưu lại và dùng cho các
lần mở sau. Muốn quay về ảnh gốc thì bấm `Mặc định`.

---

## 7. Dữ liệu được lưu thế nào

Phần mềm lưu hai file trong `%APPDATA%\com.hokdrafter.hub\HoK Draft Hub\`:

| File | Nội dung |
| --- | --- |
| `session.json` | Trận đang đấu: tên đội, tướng, điểm, lịch sử series |
| `config.json` | Tướng bạn tự thêm và ảnh giao diện bạn đã thay |

### Quy tắc quan trọng

- **Thoát bình thường** → lần mở sau bắt đầu với **bàn trắng**. Đây là chủ ý,
  để tránh quên xoá dữ liệu trận cũ.
- **Bị tắt đột ngột** (mất điện, treo máy, kill) → lần mở sau **tự khôi phục**
  đúng trận đang đấu. Không mất dữ liệu giữa buổi phát sóng.
- **Tướng tự thêm và ảnh đã thay luôn được giữ**, dù bạn thoát kiểu gì.

Khi đóng Control Hub, phần mềm sẽ hỏi xác nhận trước khi thoát.

---

## 8. Câu hỏi thường gặp

**Không thấy tướng nào trong danh sách?**
Kiểm tra thư mục `heroes\` có nằm cạnh file `.exe` không, rồi bấm
`Quét lại thư mục` trong tab Heroes.

**Tướng mới bỏ vào nhưng không hiện?**
Mỗi tướng cần đủ **cả** `_icon` và `_pick`. Nếu chỉ có một ảnh, đặt tên không
có hậu tố (`Ten.png`) để dùng chung.

**Overlay hiện nền xanh, không trong suốt?**
Bỏ tick `Nền trong suốt` trong tab Overlay nếu phần mềm phát sóng của bạn dùng
chroma key. Ngược lại, tick lại nếu muốn nền trong suốt thật.

**Không kéo giãn được cửa sổ overlay?**
Đúng như thiết kế. Hình nền có tỷ lệ cố định nên cửa sổ cũng cố định. Dùng ô
Zoom trong tab Overlay để phóng to/thu nhỏ.

**Muốn xoá sạch để làm lại từ đầu?**
Bấm `Reset toàn bộ series` trong tab Series. Tướng tự thêm và ảnh đã thay vẫn
được giữ.

**Tên tuyển thủ tiếng Việt bị lỗi font?**
Không xảy ra — font hỗ trợ tiếng Việt được đóng gói sẵn trong phần mềm.

---

## 9. Giới hạn hiện tại

Đây là bản **alpha**, còn những phần chưa làm:

- **Chưa có đồng hồ đếm giờ ban/pick.** Overlay chỉ hiện mũi tên lượt.
- **Chưa có lưu/đọc file trận đấu riêng.** Chỉ có tự khôi phục sau sự cố.
- Chỉ chạy trên **Windows**.

---

## Giấy phép

Xem file [LICENSE](LICENSE) trong kho mã nguồn.

Nếu bạn muốn tự build hoặc đóng góp code, xem
[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).
