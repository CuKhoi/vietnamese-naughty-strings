# Phần mềm của bạn có chấp nhận tên H'Hen Niê không?

![Ảnh bìa: cùng nhập tên H'Hen Niê, bản có lỗi báo "Họ tên không hợp lệ" và đúng 30 trên 97 mẫu; bản đã sửa lưu được và đúng 97 trên 97 mẫu](demo/images/bia.png)

[![Kiểm tra](https://github.com/CuKhoi/vietnamese-naughty-strings/actions/workflows/check.yml/badge.svg)](https://github.com/CuKhoi/vietnamese-naughty-strings/actions/workflows/check.yml)
[![Giấy phép MIT](https://img.shields.io/badge/gi%E1%BA%A5y%20ph%C3%A9p-MIT-35267f)](LICENSE)

**170 mẫu tiếng Việt hay làm phần mềm chạy sai**, dành cho lập trình viên và người kiểm thử. Mỗi mẫu nói rõ vì sao dễ lỗi. Mẫu nào có đáp án thì kèm kết quả đúng và nguồn để bạn tự tra lại.

[Dùng trong 2 phút](#dùng-trong-2-phút) | [Lỗi thường gặp](#năm-lỗi-thường-gặp) | [Có những mẫu gì](#có-những-mẫu-gì) | [Dùng với Claude Code](#để-claude-code-kiểm-tra-giúp) | [Lưu ý an toàn](#lưu-ý-an-toàn) | [English](README.en.md)

## Dùng trong 2 phút

Cần Node 20 trở lên, không phải cài thêm gói nào.

```sh
git clone https://github.com/CuKhoi/vietnamese-naughty-strings.git
cd vietnamese-naughty-strings
node examples/node.mjs
```

Kết quả là những cái tên mà một đoạn kiểm tra quen thuộc xử lý sai, kèm lý do:

```
name-001  H'Hen Niê
    Dấu nháy là một phần của tên người Ê Đê. Biểu thức /^[a-zA-ZÀ-ỹ\s]+$/ không cho phép dấu nháy nên từ chối tên này.
```

Giờ mở `examples/node.mjs`, thay hàm `acceptsName` bằng hàm của bạn rồi chạy lại. Không in ra gì nghĩa là hàm của bạn xử lý đúng mọi mẫu kiểm tra tên trong bộ này.

| Bạn muốn thử | Bắt đầu từ |
|---|---|
| Hàm JavaScript | [`examples/node.mjs`](examples/node.mjs) |
| Hàm Python | [`examples/python_example.py`](examples/python_example.py), chạy bằng `python3 examples/python_example.py` |
| Trang web, qua trình duyệt | [`examples/signup.spec.mjs`](examples/signup.spec.mjs), dùng Playwright |
| Ngôn ngữ khác | [Tệp JSON](dist/vietnamese-naughty-strings.json) có đủ thông tin từng mẫu |
| Dán tay vào ô nhập | [Tệp TXT](dist/vietnamese-naughty-strings.txt), mỗi dòng một chuỗi |

<details>
<summary>Cài thêm gì để chạy ví dụ Playwright?</summary>

```sh
npm install
npx playwright install chromium
npx playwright test
```

</details>

## Năm lỗi thường gặp

![Bảng năm đoạn code hay gặp: biểu thức chính quy từ chối H'Hen Niê, hai chữ Hòa nhìn giống nhau nhưng so sánh ra khác, bỏ dấu còn sót chữ Đ, sort xếp Ánh sau Em, parseFloat đọc 1.500.000 thành 1,5](demo/images/loi-thuong-gap.png)

**Vì sao hai chữ "Hòa" lại khác nhau?** Unicode có hai cách lưu chữ có dấu. Dạng NFC lưu `ò` thành một mã. Dạng NFD lưu chữ `o` rồi thêm một dấu huyền rời. Mắt nhìn không phân biệt được, nhưng máy coi là hai chuỗi khác nhau, nên tìm kiếm và kiểm tra trùng đều có thể sai.

## Thử trên một form thật

Repo có sẵn hai bản của cùng một form đăng ký. Toàn bộ dữ liệu được gõ tự động vào cả hai qua trình duyệt.

![Hai form đăng ký đặt cạnh nhau, cùng dữ liệu. Bản có lỗi chặn họ tên, giờ hẹn và địa chỉ. Bản đã sửa lưu được và tách đúng từng phần](demo/images/so-sanh.png)

| Nhóm | Bản có lỗi | Bản đã sửa |
|---|---:|---:|
| Tên người | 11/19 | 19/19 |
| Dấu tiếng Việt | 10/28 | 28/28 |
| Địa chỉ | 2/11 | 11/11 |
| Điện thoại, căn cước | 4/11 | 11/11 |
| Tiền | 0/14 | 14/14 |
| Ngày giờ | 3/14 | 14/14 |
| **Tổng** | **30/97** | **97/97** |

73 mẫu còn lại không tính điểm, vì form không có chỗ để thử hoặc vì mẫu không có một đáp án chung. Bản đã sửa được viết để minh họa, nên 97/97 không có nghĩa là nó đúng với mọi dữ liệu ngoài đời.

Muốn tự xem thì mở [`demo/before.html`](demo/before.html) và [`demo/after.html`](demo/after.html) trên máy. Lệnh `npm run demo` chấm điểm lại và chụp lại các ảnh trên; lệnh này cần Playwright như ở phần trước.

## Có những mẫu gì

| Nhóm | Số mẫu | Ví dụ |
|---|---:|---|
| Tên người (`name`) | 32 | tên người dân tộc thiểu số, hai loại dấu nháy ' và ’, tên rất ngắn, rất dài, tên trống |
| Dấu tiếng Việt (`unicode`) | 44 | NFC và NFD, Đ/đ, hoà và hòa, viết hoa, sắp xếp, bỏ dấu, đếm chữ, cắt chuỗi, tên tệp từ máy Mac, bảng mã cũ TCVN3 và VNI |
| Địa chỉ (`address`) | 25 | địa chỉ hai cấp từ 1/7/2025, địa chỉ ba cấp cũ, số nhà có dấu /, viết tắt Q1 và TP.HCM |
| Giấy tờ (`identity`) | 22 | số điện thoại, căn cước, biển số xe |
| Tiền (`money`) | 25 | 1.500.000, 1,5 triệu, 1tr5, ₫, đ và VND, số tiền bằng chữ |
| Ngày giờ (`datetime`) | 22 | ngày/tháng/năm, 03/04 dễ nhầm, múi giờ +7, ngày âm lịch |

Mỗi mẫu thuộc một trong hai mức, đừng tính chung:

- **`fact`, 111 mẫu: có đáp án.** Có luật, chuẩn hoặc tài liệu xác nhận. Làm khác là lỗi.
- **`choice`, 59 mẫu: tùy sản phẩm.** Chẳng hạn ô nhập có nên hiểu `1tr5` không. Mẫu chỉ liệt kê các cách xử lý hợp lý để bạn chọn.

<details>
<summary>Xem một mẫu đầy đủ trong tệp JSON</summary>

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

- `escaped`: chuỗi viết bằng mã Unicode, để thấy dấu rời và ký tự vô hình.
- `check.op`: việc cần thử. Xem [danh sách các phép kiểm tra](CONTRIBUTING.md#các-phép-kiểm-tra).
- `check.expected`: kết quả đúng. `null` nghĩa là phải từ chối.
- Mẫu `choice` không có `check`, thay bằng `options`.

Cấu trúc đầy đủ nằm trong [JSON Schema](schema/cases.schema.json).

</details>

## Để Claude Code kiểm tra giúp

Cài một lần trong Claude Code:

```
/plugin marketplace add CuKhoi/vietnamese-naughty-strings
/plugin install vietnamese-naughty-strings@vietnamese-naughty-strings
```

Sau đó mở dự án của bạn và gõ:

```
kiểm tra dự án này với dữ liệu tiếng Việt
```

![Trích báo cáo: mỗi dòng có tệp và số dòng, mẫu gây lỗi, kết quả nhận được, kết quả đúng và cách sửa](demo/images/bao-cao.png)

Ảnh trên là trích đoạn, đã rút gọn, từ một lần chạy thật trên bản form có lỗi.

Claude tìm chỗ xử lý tên, địa chỉ, tiền và ngày, chạy thử trên máy bạn, rồi báo tệp, dòng, mẫu gây lỗi và cách sửa. Lỗi đã chạy ra được ghi riêng với chỗ mới nghi ngờ. Skill được dặn chỉ thử trên máy hoặc staging của bạn, không gửi dữ liệu lên web thật.

## Lưu ý an toàn

> [!WARNING]
> **Không gọi và không nhắn tin tới bất kỳ số điện thoại nào trong bộ này.** Chúng tôi không tìm thấy dải số Việt Nam nào dành riêng cho thử nghiệm, nên các số này có thể đang có người dùng. Hãy tắt gửi SMS trước khi thử.

- Chỉ thử trên máy của bạn hoặc môi trường staging.
- Số căn cước là số giả. Biển số có thể trùng với xe thật.
- Tên người dân tộc thiểu số được ghép từ họ và từ chỉ giới tính có trong nguồn với tên gọi thường gặp, không nhằm chỉ ai. H'Hen Niê chỉ là ví dụ về dấu nháy, không kèm thông tin cá nhân nào.
- Cách đọc giới tính và năm sinh từ số căn cước dựa trên Nghị định 137/2015. Chúng tôi chưa tìm được văn bản mới hơn công bố lại bảng mã này.
- Địa giới và quy định có thể thay đổi. Dữ liệu được tra vào tháng 12/2026.

## Góp thêm mẫu

Bạn từng gặp một chuỗi tiếng Việt làm hỏng phần mềm? [Mở issue "Góp một mẫu mới"](https://github.com/CuKhoi/vietnamese-naughty-strings/issues/new?template=new-case.yml), không cần viết code. Muốn tự thêm thì xem [hướng dẫn 5 phút](CONTRIBUTING.md).

Thấy một cái tên viết sai, một đáp án chưa đúng hay một nguồn đã cũ, bạn cũng cứ mở issue. Lỗi nằm ở phần mềm, không nằm ở cái tên.

Trước khi gửi thay đổi, chạy `npm test` (cần Python 3.11 trở lên). Lệnh này kiểm tra cấu trúc rồi tính lại từng đáp án bằng hai bản code viết riêng, một bằng Node và một bằng Python.

## Ghi công

Lấy cảm hứng từ [Big List of Naughty Strings](https://github.com/minimaxir/big-list-of-naughty-strings) của Max Woolf. Dữ liệu ở đây được viết riêng, không chép từ dự án đó.

Phát hành theo giấy phép [MIT](LICENSE). Phông chữ trong `demo/fonts` là [Be Vietnam Pro](https://github.com/bettergui/BeVietnamPro), theo giấy phép [SIL OFL 1.1](demo/fonts/OFL.txt).
