# Quyen bao cao HPTN - EquipCare AI

Bo cong cu sinh `Bao-cao-HPTN-EquipCare-AI.docx` theo dung mau
`HuongDanTB_HPTN_(26-2-2020).docx` cua Truong Dai hoc Thuy loi.

## Ket qua

| File | Mo ta |
|---|---|
| `out/Bao-cao-HPTN-EquipCare-AI.docx` | File Word hoan chinh, 70 trang |
| `out/Bao-cao-HPTN-EquipCare-AI.pdf` | Ban PDF xuat tu Word |

## Cach dung

```bash
# Buoc 1: render lai do thi (chi can khi doi HTML trong figures/src)
node report/tools/figures.js

# Buoc 2: sinh file .docx tu file mau + noi dung markdown
node report/tools/build.js

# Buoc 3: mo Word de cap nhat muc luc / danh muc hinh bang, xuat PDF
powershell -ExecutionPolicy Bypass -File report/tools/update-fields.ps1 `
  -Docx report/out/Bao-cao-HPTN-EquipCare-AI.docx `
  -Pdf  report/out/Bao-cao-HPTN-EquipCare-AI.pdf
```

Hoac chay tat ca:

```bash
cd report && node ../report/tools/figures.js && node tools/build.js
```

## Cau truc

```
report/
├── content/          ← Noi dung bao cao (Markdown) - sua o day
│   ├── ch01.md       ← Chuong 1: Mo dau
│   ├── ch02.md       ← Chuong 2: Phan tich nghiep vu va yeu cau
│   ├── ch03.md       ← Chuong 3: Thiet ke du lieu va he thong
│   ├── ch04.md       ← Chuong 4: Lap trinh va kiem thu
│   ├── ch05.md       ← Chuong 5: Trien khai, danh gia, huong phat trien
│   ├── references.md ← Tai lieu tham khao (IEEE)
│   └── appendix.md   ← Phu luc A - G
├── figures/
│   ├── src/*.html    ← Nguon do thi (HTML/CSS)
│   └── *.png         ← Do thi da render (sinh tu src)
├── tools/
│   ├── build.js      ← Script chinh: ghep document.xml
│   ├── ooxml.js      ← Lop xay dung OOXML (paragraph, bang, hinh, field)
│   ├── md2ooxml.js   ← Chuyen Markdown -> OOXML
│   ├── front.js      ← Bia, cam doan, cam on
│   ├── imgcollect.js ← Gom anh vao media + quan he rId
│   ├── pkg.js        ← Giai nen / dong goi file .docx
│   ├── pack.ps1      ← Dong goi zip chuan cho Word
│   ├── figures.js    ← Render tat ca do thi
│   ├── shot.js       ← Chup HTML thanh PNG bang Chrome headless
│   ├── pdfpreview.js ← Render trang PDF thanh PNG (pdf.js)
│   └── update-fields.ps1 ← Cap nhat muc luc + xuat PDF bang Word COM
└── out/              ← Ket qua
```

## Quy tac viet noi dung

### Tieu muc

```markdown
# Chuong 1 - Mo dau          -> Heading1, tu dong danh so "CHUƠNG 1"
## 1.1. Muc tieu            -> Heading2, tu dong danh so "1.1"
### 1.1.1. Chi tiet          -> Heading3, tu dong danh so "1.1.1"
#### 1.1.1.1. Sau           -> Heading4
```

### Doan van

```markdown
Text thuong duoc style "Content" (Times New Roman 13, giua le, gian dong 1.5).
```

### Bullet

```markdown
- Muc 1
- Muc 2
```

### Bang

```markdown
| Cot 1 | Cot 2 |
|---|---|
| Du lieu 1 | Du lieu 2 |
```

Chu thich bang duoc sinh tu dong: `Bang <chuong>.<so>`. Can them "Bang" o tren bang.

### Hinh

```markdown
![Mo ta hinh](figures/ten-file.png)
```

Chu thich hinh duoc sinh tu dong: `Hinh <chuong>.<so> - Mo ta`.

Anh phai nam trong `report/figures/` va co duoi `.png`.

## Luu y quan trong

1. **Khong xoa rel trong `document.xml.rels`.** Word tu danh lai so `rId` khi mo file, lam
   `footerReference` tro sai. Script `build.js` doc rId cua 3 footer tu file rels nen khong bi anh huong.

2. **Thu tu phan tu trong `w:pPr` va `w:sectPr` phai dung schema OOXML.** Sai thu tu se bao
   "The file appears to be corrupted" khi mo bang Word.

3. **Khong dung `tar -a` de dong goi zip.** Word khong doc duoc. Dung `pack.ps1`
   (`ZipFile::CreateFromDirectory`).

4. **Muc luc va danh muc hinh/bang** la Word field (`TOC`). Can mo bang Word va `Ctrl+A` roi
   `F9` de cap nhat, hoac chay `update-fields.ps1` (tu dong cap nhat 3 lan).

5. **Bien mat truong `TEMPLATE_DOCX`** tro duong dan file mau mac dinh:

```bash
TEMPLATE_DOCX="D:\path\to\HuongDanTB_HPTN_(26-2-2020).docx" node report/tools/build.js
```
