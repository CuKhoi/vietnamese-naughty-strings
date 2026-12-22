# Phần mềm của bạn có chấp nhận tên H'Hen Niê không?

[English](README.en.md)

![Cùng một form đăng ký: bản có lỗi từ chối tên H'Hen Niê, đúng 30 trên 94 mẫu; bản đã sửa đúng 94 trên 94 mẫu](demo/screenshot.png)

`vietnamese-naughty-strings` là 157 mẫu tiếng Việt hay làm phần mềm bị lỗi: tên người, dấu, địa chỉ, số điện thoại, căn cước, biển số, tiền, ngày giờ. Mỗi mẫu nói rõ **vì sao dễ lỗi**. 106 mẫu có **kết quả đúng** kèm nguồn; 51 mẫu tùy từng sản phẩm thì nêu các cách xử lý hợp lý.

Ảnh trên là kết quả chạy thật: 94 mẫu có ô tương ứng trên form được gõ vào cả hai bản qua trình duyệt. 63 mẫu còn lại không tính, vì form không có chỗ thử hoặc vì mẫu không có một đáp án duy nhất.

## Dùng trong 2 phút

Cần Node 20 trở lên. Không phải cài gói nào.

```sh
git clone https://github.com/CuKhoi/vietnamese-naughty-strings.git
cd vietnamese-naughty-strings
node examples/node.mjs
```

Bạn sẽ thấy những cái tên mà một biểu thức kiểm tra quen thuộc từ chối nhầm hoặc cho qua nhầm, kèm lý do. Mở `examples/node.mjs`, thay hàm `acceptsName` bằng hàm của bạn rồi chạy lại.

| Muốn thử | Xem |
|---|---|
| Hàm JavaScript | [`examples/node.mjs`](examples/node.mjs) |
| Hàm Python | [`examples/python_example.py`](examples/python_example.py), chạy bằng `python3 examples/python_example.py` |
| Trang web qua trình duyệt | [`examples/signup.spec.mjs`](examples/signup.spec.mjs), dùng Playwright |
| Chỉ cần dữ liệu | [`dist/vietnamese-naughty-strings.json`](dist/vietnamese-naughty-strings.json) hoặc [`.txt`](dist/vietnamese-naughty-strings.txt), mỗi dòng một chuỗi |

Ví dụ Playwright cần cài thêm: `npm install`, `npx playwright install chromium`, rồi `npx playwright test`.

## Để Claude Code kiểm tra dự án của bạn

Trong Claude Code:

```
/plugin marketplace add CuKhoi/vietnamese-naughty-strings
/plugin install vietnamese-naughty-strings@vietnamese-naughty-strings
```

Mở dự án của bạn và gõ: `kiểm tra dự án này với dữ liệu tiếng Việt`.

Skill tìm chỗ xử lý tên, địa chỉ, tiền và ngày, chạy thử trên máy bạn, rồi báo tệp, dòng, mẫu gây lỗi và cách sửa. Lỗi đã chạy ra và lỗi mới nghi ngờ được ghi riêng. Skill không gửi dữ liệu lên web thật.

## Vài lỗi có trong bộ này

| Chuỗi | Đoạn code quen thuộc | Kết quả sai |
|---|---|---|
| `H'Hen Niê` | `/^[a-zA-ZÀ-ỹ\s]+$/.test(s)` | bị từ chối |
| `Hòa` (NFC) và `Hòa` (NFD) | `a === b` | `false` |
| `Đặng Đình Đức` | `s.normalize("NFD")` rồi xóa U+0300 đến U+036F | `Đang Đinh Đuc` |
| `Đạt, Dũng, Em, An, Ánh` | `.sort()` | `Ánh` đứng sau `Em` |
| `1.500.000` | `parseFloat(s)` | `1.5` |

NFC và NFD là hai cách lưu chữ có dấu trong Unicode. NFC lưu `ò` thành một mã, NFD lưu thành `o` cộng một dấu huyền rời. Nhìn giống hệt nhau, nhưng máy coi là hai chuỗi khác nhau.

## Một mẫu trông thế nào

```json
{
  "id": "unicode-002",
  "category": "unicode",
  "input": "Đặng Đình Đức",
  "escaped": "\\u0110\\u1EB7ng \\u0110\\u00ECnh \\u0110\\u1EE9c",
  "why": "Cách bỏ dấu quen thuộc là chuyển sang NFD rồi xóa dấu, nhưng Đ/đ không tách được thành D cộng dấu. Kết quả còn sót chữ Đ.",
  "why_en": "The usual trick is NFD followed by deleting combining marks, but Đ/đ has no decomposition, so the Đ stays behind.",
  "level": "fact",
  "check": { "op": "strip_marks", "expected": "Dang Dinh Duc" },
  "sources": [{ "title": "Unicode Character Database: UnicodeData.txt", "url": "https://www.unicode.org/Public/UCD/latest/ucd/UnicodeData.txt" }]
}
```

- `level: "fact"`: có luật, chuẩn hoặc tài liệu xác nhận. Có `check` với kết quả đúng. `expected: null` nghĩa là phải từ chối.
- `level: "choice"`: tùy từng sản phẩm. Không có đáp án, chỉ có `options` là các cách xử lý hợp lý. Đừng tính là lỗi.

| Nhóm | Số mẫu | Nội dung |
|---|---|---|
| `name` | 31 | tên người dân tộc thiểu số, dấu nháy ' và ’, tên rất ngắn, rất dài |
| `unicode` | 40 | NFC/NFD, Đ/đ, hoà/hòa, viết hoa, sắp xếp, bỏ dấu, độ dài, cắt chuỗi |
| `address` | 21 | địa chỉ hai cấp từ 1/7/2025, địa chỉ ba cấp cũ, số nhà có dấu / |
| `identity` | 21 | số điện thoại, căn cước, biển số xe |
| `money` | 24 | 1.500.000, 1,5 triệu, 1tr5, ₫/đ/VND |
| `datetime` | 20 | dd/mm/yyyy, 03/04 dễ nhầm, múi giờ +7 |

Ý nghĩa từng `op` có trong [CONTRIBUTING.md](CONTRIBUTING.md#các-phép-kiểm-tra). Cấu trúc đầy đủ có trong [JSON Schema](schema/cases.schema.json).

## Dùng cho an toàn

- **Không gọi hoặc nhắn tin tới số điện thoại nào trong bộ này.** Chúng tôi không tìm thấy dải số Việt Nam nào dành riêng cho thử nghiệm, nên các số này có thể có người dùng thật. Tắt gửi SMS trước khi thử.
- Số căn cước là số giả. Biển số có thể trùng xe thật.
- Tên người dân tộc thiểu số được ghép từ họ và từ chỉ giới tính có trong nguồn với tên gọi thường gặp, không nhằm chỉ ai. H'Hen Niê chỉ được dùng làm ví dụ về dấu nháy, không kèm thông tin cá nhân nào.
- Chỉ thử trên máy của bạn hoặc môi trường staging.
- Địa giới và quy định có thay đổi. Dữ liệu được tra vào tháng 12/2026; mẫu có nguồn đều kèm link để bạn kiểm tra lại.

## Kiểm tra và đóng góp

`npm test` kiểm tra schema, `id`, mã escape, rồi tính lại mọi kết quả đúng bằng hai bản code viết riêng, một bằng Node và một bằng Python (cần Python 3.11 trở lên). `npm run demo` chạy lại demo và chụp lại ảnh, cần cài Playwright như trên.

Thêm một mẫu mất khoảng 5 phút: xem [CONTRIBUTING.md](CONTRIBUTING.md), hoặc mở issue "Góp một mẫu mới".

## Ghi công

Lấy cảm hứng từ [Big List of Naughty Strings](https://github.com/minimaxir/big-list-of-naughty-strings) của Max Woolf. Dữ liệu ở đây được viết riêng, không chép từ dự án đó.

Giấy phép [MIT](LICENSE).
