# Cây QR

Nhập một liên kết, một cái cây 3D sẽ mọc lên trên nền gạch. Chạm vào cây để camera xoay xuống nhìn từ trên: tán lá chính là mã QR, quét bằng điện thoại được ngay.

Lấy cảm hứng từ [ICQR Magic Tree](https://tree.icqr.com/).

## Chạy thử

```bash
npm install
npm run dev
```

Build bản production vào `dist/`:

```bash
npm run build
```

## Tính năng

- Cây 3D tự mọc theo nội dung nhập vào (cùng nội dung luôn ra cùng một cái cây)
- Chạm vào cây để chuyển giữa góc nhìn nghiêng và mã QR nhìn từ trên; kéo ngang để xoay cây
- 4 mùa:
  - **Xuân:** 5 màu hoa (đào, mai, bằng lăng, phượng, tú cầu), cánh hoa rơi và bướm
  - **Hạ:** lá xanh, bướm, tiếng ve
  - **Thu:** lá vàng cam rơi, mưa
  - **Đông:** cây thông phủ tuyết, tuyết rơi, cỏ khô, giao diện tông lạnh
- Âm thanh nền tự tổng hợp bằng Web Audio (gió, chim, ve, mưa), không cần file âm thanh
- Nút chia sẻ: sao chép liên kết giữ nguyên nội dung, mùa và màu hoa (`?u=…&s=…&c=…`)
- Nút tải xuống: lưu ảnh PNG của góc nhìn hiện tại (ở chế độ QR là ảnh mã QR để in)
- Hỗ trợ tiếng Việt có dấu và emoji (mã hoá UTF-8)

## Cách hoạt động

Mỗi ô (module) của mã QR là một viên gạch trên nền:

- Ô **tối** nằm dưới tán có cột lá phía trên. Ô tối ở dải mép nền và ở 3 ô định vị thì có cỏ dày (ô định vị thành những vòng cỏ).
- Ô **sáng** luôn để trống tới tận trời, nên nhìn từ trên xuống thấy viên gạch sáng màu.

Tán cây là một hình nón bo tròn, rộng ở dưới và thu nhọn lên đỉnh, viền hơi lượn sóng, nên cây và nền nhìn như một hình tam giác cân đối. Thân chạy lên giữa tán, 7 cành chính toả đều quanh thân theo hình xoắn ốc. Cành nhỏ đi theo đường ngắn nhất từ thân ra từng ô tối (Dijkstra trên lưới, ưu tiên đi qua ô tối).

Gió: cả cây uốn từ gốc (ngọn lắc mạnh nhất), từng chiếc lá phất phơ, cỏ ngả theo những làn sóng. Tất cả theo cùng một nhịp gió mạnh lên rồi yếu đi.

Khi camera xoay xuống chế độ QR (`uQr` đi từ 0 tới 1), shader:

- ép mỗi chiếc lá/ngọn cỏ gọn trong đúng ô của nó (`snap`),
- thu nhỏ cành cây tới mức biến mất (`thin`),
- làm ánh sáng trên lá đều hơn để các ô tối bớt lốm đốm (`even`),
- làm tối lá, cỏ và gạch của ô tối (`shade`), nên vườn nhìn nghiêng thì sáng, nhạt mà mã QR vẫn đủ tương phản,
- làm tan tuyết đọng mùa Đông (`melt`), vì tuyết trắng nằm trên ô tối sẽ biến nó thành ô sáng.

## Cấu trúc

| File | Vai trò |
| --- | --- |
| `src/main.js` | Khởi tạo Three.js, camera, tương tác, giao diện |
| `src/tree.js` | Dựng nền gạch, thân, cành, lá, cỏ từ ma trận QR |
| `src/materials.js` | Vá shader: gió, hiệu ứng mọc, các biến đổi cho chế độ QR |
| `src/seasons.js` | Bảng màu và hành vi từng mùa |
| `src/effects.js` | Mưa, lá/cánh hoa rơi, bướm |
| `src/sound.js` | Âm thanh nền bằng Web Audio |
| `src/textures.js` | Vẽ texture lá, hoa, cánh bướm bằng canvas |
| `src/qr.js` | Tạo ma trận QR (thư viện `qrcode-generator`) |
