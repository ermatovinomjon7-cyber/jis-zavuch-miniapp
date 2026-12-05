# Test rejasi

Hammasi avval **TEST nusxada** (`SPREADSHEET_ID` = `1Suws5tW_u3KWTqQSxP67-QD0QR5fO3gLKukKBb7JaXc`) bajariladi.
Kerak bo'ladi: admin (Inomjon), "Lola" sinov akkaunti, "Guli" sinov akkaunti, kuzatuvchi akkaunti.
Sinovdan keyin sinov belgilarini jadvaldan tozalang.

## A. Avtomatik (bajarildi, 05.12.2026)

`node test.js` (Apps Script xizmatlari soxta nusxada) — 26/26 o'tdi:
chorak chegarasi (31.03 → 3-chorak, 01.04 → 4-chorak, hafta ikki varaqqa bo'linadi), kulrang/dam olish/ta'til
kunlari, faqat D–M ustunlariga yozish, «Vazifa yo'q» saqlash usuli, huquqlar (zavuch/viewer/admin, ertangi kun,
o'tgan hafta, boshqa zavuch), initData imzosi (to'g'ri / o'zgartirilgan), bir martalik va 3 martalik havolalar.

Jadval formulalari TEST nusxada qo'lda tekshirildi:
- Lola 4-hafta №1: Du ✓, Se ◯, Ch «Vazifa yo'q: …» → N=1, O=1, P=0, Q=75% (Vazifa yo'q foizga ta'sir qilmadi) ✅
- Kamera: Lola Du ✓ Se ✓, Guli Du ✓ Se ✗ → «Hamkor bilan farq» = 1, Hisobot «Farq (kun)» = 1 ✅
  (R formulasidagi bir qator xatosi tuzatilgandan keyin)

## B. Qo'lda (Telegram orqali)

| # | Qadam | Kutilgan natija | ✓ |
|---|---|---|---|
| 1 | Lola ilovada bugungi №1 ga ✓ bosadi | Jadvalda `Lola N-chorak` varag'ida bugungi kun ustunida №1 qatorida ✓; karta sariq («izoh kerak») | |
| 2 | Lola izoh yozadi | 1.5 s dan keyin «Saqlandi», izoh E/G/I/K/M ustunida; karta yashil | |
| 3 | Hisobot varag'i | Joriy hafta shaxsiy % o'zgardi | |
| 4 | Lola Guli katagiga yozishga urinadi (API'ga `employee: 'Guli'` bilan so'rov) | Server Lolaning o'zinikiga yozadi yoki rad etadi; Guli varag'i o'zgarmaydi | |
| 5 | Kuzatuvchi «Kunlik» bo'limida kartani bosadi | Tugmalar yo'q, faqat o'qish; API `mark` → «Ruxsat yo'q» | |
| 6 | Ro'yxatda yo'q odam ilovani ochadi | «Sizga hali ruxsat berilmagan» | |
| 7 | 29.03.2027 haftasida (sinov uchun admin) Ch va Pa kunlariga belgi | Ch → `3-chorak` varag'i, Pa → `4-chorak` varag'i | |
| 8 | Kulrang kun (masalan 10.11.2026) | «Chorakdan tashqari kun», tugmalar yo'q | |
| 9 | Zavuch ertangi kunni / o'tgan haftani ochadi | 🔒 «Kelajakdagi kunni belgilab bo'lmaydi» / «O'tgan hafta — faqat admin» | |
| 10 | Admin o'tgan haftadagi katakni o'zgartiradi | Yoziladi, `Jurnal`da admin nomi bilan qator | |
| 11 | Lola havolasini ikkinchi odam ochadi | «Havola yaroqsiz…», so'rov adminga boradi | |
| 12 | Havolasiz `/start` | Adminga tugmali xabar; «Guli» bosilsa foydalanuvchiga tasdiq xabari | |
| 13 | `REMIND_TIMES` ni 2 daqiqa keyinga qo'yib, dam olish kunida kutish | Xabar kelmaydi | |
| 14 | Dars kunida xuddi shunday | Faqat to'liq bo'lmaganlar bo'lsa xabar keladi | |
| 15 | `testWeeklyReportToAdmins` | Xabardagi % lar `Hisobot` → «Haftalar bo'yicha» bilan bir xil | |
| 16 | Jadvalda qo'lda belgi qo'yish | ~30 s ichida ilovada ko'rinadi | |
| 17 | Ikki zavuch bir vaqtda belgilaydi | Ikkala yozuv ham saqlanadi (`Jurnal`da ikkala qator) | |
