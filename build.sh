#!/bin/sh
# backend/*.gs fayllarini bitta dist/Code.gs fayliga yig'adi (Apps Script'ga nusxa ko'chirish uchun)
cd "$(dirname "$0")"
{ echo "// AVTOMATIK YIG'ILGAN FAYL — o'zgartirishni backend/ papkasida qiling va ./build.sh ni ishga tushiring"
  for f in Config I18n Dates Sheets Monthly Users Report Api Bot Reminders Setup; do echo; echo "// ===== $f.gs ====="; cat backend/$f.gs; done
} > dist/Code.gs
