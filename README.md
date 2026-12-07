# JIS zavuch vazifalari — Telegram Mini App

Zavuchlar (Lola Kadirova, Guli Xasanova) kunlik vazifalarini telefondan belgilaydi va izoh yozadi,
rahbarlar Hisobotni kuzatadi. **Yagona ma'lumot manbai — Google Sheets jadvali**: ilovada qo'yilgan
har bir belgi darhol jadvaldagi tegishli katakka yoziladi, formulalar va Hisobot o'z holicha ishlaydi.

```
Telegram (bot + Mini App)  ──►  Google Apps Script (backend, /exec)  ──►  Google Sheets
         ▲                                │
         └──── eslatmalar, juma hisoboti ◄┘ (har 5 daqiqada ishlaydigan trigger)
```

| Papka | Nima bor |
|---|---|
| `backend/` | Apps Script kodi (bir nechta `.gs` fayl) va `appsscript.json` |
| `dist/Code.gs` | Backend'ning **bitta faylga** yig'ilgan nusxasi — Apps Script'ga nusxa ko'chirish uchun qulay |
| `frontend/` | Mini App (HTML/CSS/JS). GitHub Pages'da turadi |
| `TEST_REJASI.md` | Sinov rejasi |

> ⚠️ **Bot token'ini hech qachon kodga, README'ga yoki GitHub'ga yozmang.** U faqat Apps Script'ning
> *Script Properties* bo'limida `BOT_TOKEN` nomi bilan saqlanadi.

---

## 1. Bot (BotFather)

Bot allaqachon yaratilgan. Yangi bot kerak bo'lsa: Telegram'da **@BotFather** → `/newbot` → nom va
username bering → u bergan token'ni saqlab qo'ying (keyingi bosqichda kerak bo'ladi).

## 2. Apps Script'ni joylashtirish (backend)

1. Brauzerda `ermatovinomjon7@gmail.com` akkaunti bilan **https://script.google.com** ni oching →
   **New project** (Yangi loyiha). Nomini `JIS zavuch bot` qiling.
2. Chap tomondagi `Code.gs` faylini oching, ichidagini o'chirib, shu repodagi **`dist/Code.gs`**
   faylining hammasini nusxa ko'chirib qo'ying. 💾 Saqlang.
3. ⚙️ **Project Settings** (Loyiha sozlamalari):
   - **Show "appsscript.json" manifest file** belgisini yoqing, keyin `appsscript.json` faylini
     oching va ichini shu repodagi `backend/appsscript.json` bilan almashtiring (vaqt mintaqasi
     `Asia/Tashkent` bo'lishi muhim).
   - Pastda **Script Properties** → **Add script property** orqali qo'shing:

     | Property | Qiymat |
     |---|---|
     | `BOT_TOKEN` | BotFather bergan token |
     | `SPREADSHEET_ID` | Avval **TEST nusxa** ID: `1Suws5tW_u3KWTqQSxP67-QD0QR5fO3gLKukKBb7JaXc` |
     | `WEBAPP_URL` | 4-bosqichdagi GitHub Pages manzili |
     | `API_URL` | 3-bosqichdagi `/exec` manzili |

4. **Deploy → New deployment** → turi: **Web app**.
   - *Execute as*: **Me (ermatovinomjon7@gmail.com)**
   - *Who has access*: **Anyone**
   - **Deploy** → Google ruxsat so'raydi → **Authorize access** → akkauntni tanlang →
     "Google hasn't verified this app" chiqsa **Advanced → Go to JIS zavuch bot (unsafe)** → **Allow**.
     (Bu sizning shaxsiy skriptingiz, xavfsiz.)
   - Chiqqan **Web app URL**ni (oxiri `/exec`) nusxa oling → `API_URL` property'ga qo'ying.

> Kodni keyinchalik o'zgartirsangiz: **Deploy → Manage deployments → ✏️ → Version: New version → Deploy**.
> Shunda `/exec` manzili o'zgarmaydi.

## 3. Frontend'ni hostingga qo'yish (GitHub Pages)

1. `frontend/config.js` faylida `API_URL` ga 2-bosqichdagi `/exec` manzilini yozing.
2. GitHub'da repo → **Settings → Pages** → *Source*: **GitHub Actions**. Repodagi
   `.github/workflows/pages.yml` `frontend/` papkasini avtomatik joylaydi.
3. Manzil `https://<github-login>.github.io/<repo-nomi>/` ko'rinishida bo'ladi — uni `WEBAPP_URL`
   property'ga yozing.

## 4. Sozlashni ishga tushirish

Apps Script muharririda yuqoridagi ro'yxatdan **`setup`** funksiyasini tanlab ▶ **Run** bosing.
U quyidagilarni qiladi:
- jadvalda `Foydalanuvchilar` va `Jurnal` varaqlarini yaratadi (boshqa varaqlarga tegmaydi);
- bot webhook'ini, **menyu tugmasi**ni («Vazifalar») va buyruqlarni sozlaydi;
- eslatmalar uchun har 5 daqiqada ishlaydigan trigger o'rnatadi.

**Execution log**da `ADMIN havolasi` chiqadi — uni **faqat o'zingiz** Telegram'da oching. Siz admin
bo'lasiz va bu havola o'chadi.

## 5. Foydalanuvchilarni qo'shish

**A) Taklif havolalari (tavsiya).** Botga `/havola` yozing — Lola, Guli va Kuzatuvchi uchun havolalar
keladi. Har birini tegishli odamga yuboring. Lola/Guli havolalari bir martalik, kuzatuvchi havolasi 3
marta va 14 kun amal qiladi. «Yangilash» eskisini bekor qilib yangisini beradi.

**B) Admin tasdiqlashi.** Havolasiz `/start` bosgan odam haqida sizga xabar keladi:
`Lola` / `Guli` / `Kuzatuvchi` / `Rad etish` tugmalaridan birini bosasiz.

**C) Qo'lda.** `Foydalanuvchilar` varag'iga qator qo'shing:
`telegram_id | ism | username | rol | xodim | faol | qo'shilgan sana`
- `rol`: `zavuch`, `viewer` (kuzatuvchi) yoki `admin`
- `xodim`: zavuch uchun `Lola` yoki `Guli`, boshqalar uchun `—`
- `faol`: `ha`

**Telegram ID'ni qanday bilish mumkin?** Botga `/id` yozing — bot ID'ni yuboradi. Yoki ilova
"ruxsat berilmagan" ekranida ID ko'rsatiladi.

Rolni o'zgartirish yoki o'chirish: ilovadagi **Admin** bo'limi yoki to'g'ridan-to'g'ri varaqda.

## 6. TEST nusxadan haqiqiy jadvalga o'tish

TEST nusxada hammasi to'g'ri ishlasa: Script Properties'da `SPREADSHEET_ID` ni haqiqiy jadval ID'siga
(`1nAGFgHOaZIiSH0HCMWwZv_E-H8Qicx_i3XzhGzgcZPQ`) almashtiring va `setup`ni yana bir marta ishga
tushiring (u faqat yetishmayotgan `Foydalanuvchilar`/`Jurnal` varaqlarini yaratadi).
TEST nusxadagi `Foydalanuvchilar` qatorlarini haqiqiy jadvalga ko'chirib qo'ying.

## 7. Eslatmalar va hisobot vaqtlari

Standart (Toshkent vaqti, faqat dars kunlari):
- Zavuchlarga: **07:30** (tong), **12:00** (belgilanmaganlar bo'lsa), **16:00** (kun yakuni, to'liq bo'lmasa)
- Kuzatuvchilarga: **juma 10:00** haftalik hisobot

O'zgartirish uchun Script Properties: `REMIND_TIMES` = `07:30,12:00,16:00`, `REPORT_TIME` = `10:00`,
`REPORT_WEEKDAY` = `5` (1=Du … 5=Ju). Hisobotni hozir o'zingizga sinab ko'rish: `testWeeklyReportToAdmins` ni Run qiling.

## 7a. Til (o'zbekcha / русский)
- Ilova va bot ikki tilda ishlaydi. Har bir foydalanuvchi o'z tilini tanlaydi:
  ilovada yuqori o'ng burchakdagi **RU / UZ** tugmasi yoki botda **/til** buyrug'i.
- Tanlangan til saqlanadi (Script Properties → `LANGS`) va eslatmalar, juma hisoboti ham shu tilda keladi.
- Til tanlanmagan bo'lsa — Telegram tili (rus tili bo'lsa русский), aks holda o'zbekcha.
- Jadvaldagi ma'lumotlar (vazifa nomlari, ismlar, izohlar) tarjima qilinmaydi — Google Sheets'dagidek ko'rinadi.
- Ikki tilli versiyaga yangilangach Apps Script'da bir marta `updateLanguages()` ni ishga tushiring.

## 8. Qoidalar (kodda va serverda tekshiriladi)

- Ilova faqat belgi (D/F/H/J/L) va izoh (E/G/I/K/M) kataklariga, faqat vazifa qatorlariga yozadi.
  N–R ustunlari va «Kunlik bajarilish» qatoriga hech qachon yozmaydi.
- Katak manzili har safar jadvaldan topiladi (hafta sarlavhasi → vazifa № → kun ustuni), qator
  raqamlari kodda yozilmagan.
- Qaysi varaqqa yozish chorak **sanalari** bo'yicha tanlanadi (29–31.03 → 3-chorak, 01–02.04 → 4-chorak).
- Zavuch faqat o'zining joriy haftasidagi bugungacha bo'lgan kunlarini o'zgartiradi; o'tgan haftalar
  faqat admin uchun; kelajakdagi va kulrang (chorakdan tashqari) kunlarni hech kim belgilay olmaydi.
- «Vazifa yo'q»: belgi katagi bo'sh qoladi, izohga `Vazifa yo'q: …` yoziladi — foizga ta'sir qilmaydi.
- Har bir o'zgarish `Jurnal` varag'iga yoziladi. Bir vaqtdagi yozuvlar `LockService` bilan navbatga qo'yiladi.
- Har bir so'rovda Telegram `initData` imzosi bot token bilan tekshiriladi; rolni faqat server aniqlaydi.

### Kelajak uchun: Direktorga birgalikdagi vazifalarni belgilash huquqi
Script Properties'da `DIRECTOR_JOINT_EDIT` = `1` qo'ying, `Foydalanuvchilar` varag'ida Direktorning
`rol` = `zavuch`, `xodim` = `Direktor` qiling — u ikkala zavuchning birgalikdagi vazifalarini belgilay oladi.

## 9. Muammolar

| Belgi | Yechim |
|---|---|
| Ilova "Telegram orqali oching" deydi | Ilovani bot menyusidagi «Vazifalar» tugmasidan oching |
| "Sessiya eskirgan" | Ilovani yopib qayta oching |
| Bot javob bermayapti | Apps Script'da `status` ni Run qiling → Webhook xatosini ko'ring; `setup` ni qayta ishga tushiring |
| Kodni o'zgartirdim, ishlamayapti | Deploy → Manage deployments → New version |
