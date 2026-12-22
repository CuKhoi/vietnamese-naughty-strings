# Góp một mẫu trong 5 phút

Cần Python 3.11 trở lên và Node 20 trở lên, không phải cài thêm gói nào. Không muốn viết code? [Mở issue "Góp một mẫu mới"](../../issues/new?template=new-case.yml) là đủ. English contributions are welcome too.

1. Mở tệp đúng nhóm trong `data/`, ví dụ `data/name.toml`.
2. Thêm vào cuối tệp, dùng số tiếp theo làm `id`:

   ```toml
   [[case]]
   id = "name-032"
   input = "Ksor Nam"
   why = "Vì sao dễ lỗi, kèm đoạn code hoặc cách làm hay gặp."
   why_en = "The same in English."
   level = "fact"
   check = { op = "valid_name", expected = true }
   sources = ["civil-code-26"]
   ```

3. Nguồn mới thì khai báo trong `data/sources.toml`.
4. Chạy `npm run build`, rồi `npm test`.
5. Gửi pull request, gồm cả tệp trong `dist/`. Số mẫu trong README do `npm run build` tự cập nhật.

## fact hay choice?

- **fact**: có luật, chuẩn hoặc tài liệu xác nhận. Phải có `check` và ít nhất một nguồn.
- **choice**: tùy từng sản phẩm. Thay `check` bằng `options` và `options_en`, mỗi bên ít nhất hai cách xử lý hợp lý. Không nói cách nào là đúng.

Không tìm được nguồn thì dùng `choice`.

## Các phép kiểm tra

| op | Kết quả mong đợi |
|---|---|
| `same_text` (`other`) | hai chuỗi có tương đương theo Unicode không |
| `nfc`, `nfd`, `upper`, `lower`, `strip_marks` | chuỗi sau khi chuyển |
| `length` | số chữ, số mã, UTF-16, byte UTF-8 |
| `truncate` (`max`) | `max` chữ đầu |
| `sort` (`others`) | danh sách đã sắp theo tiếng Việt |
| `valid_name` | tên có được chấp nhận không |
| `round_trip` | chuỗi giữ nguyên sau khi lưu và đọc |
| `parse_money` | số đồng, kiểu số nguyên |
| `parse_date`, `to_utc` | ngày ISO, giờ UTC |
| `phone_e164`, `parse_citizen_id`, `parse_plate`, `split_address` (`levels`) | các phần đã tách |

Chuỗi phải bị từ chối thì viết `reject = true` thay cho `expected`. Trong JSON nó thành `"expected": null`.

Cần phép kiểm tra mới thì viết cho cả `tests/check.mjs` và `tests/check.py`, viết riêng từng bên, rồi thêm vào `schema/cases.schema.json`. Hai bên ra kết quả khác nhau thì tìm nguyên nhân, đừng sửa đáp án cho khớp.

## Quy tắc

- Dấu rời và ký tự vô hình phải viết dạng `\uXXXX`. Gõ thẳng thì `npm run build` báo lỗi, vì trình soạn thảo có thể tự đổi chúng.
- `id` đã phát hành thì không đổi và không dùng lại.
- Không dùng thông tin của người thật. Số căn cước phải là số giả. Mẫu có số điện thoại phải nhắc không gọi, không nhắn tin.
- Không nêu tên công ty bị lỗi.
- Tôn trọng mọi cái tên: lỗi nằm ở phần mềm, không nằm ở cái tên.
