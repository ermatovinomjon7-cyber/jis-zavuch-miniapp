const fs=require('fs'), crypto=require('crypto'), vm=require('vm');
const dir=require('path').join(__dirname,'../backend/');
const code=['Config','I18n','Dates','Sheets','Monthly','Users','Report','Api','Bot','Reminders','Setup'].map(f=>fs.readFileSync(dir+f+'.gs','utf8')).join('\n');
const TOKEN='123:TESTTOKEN';
const props={BOT_TOKEN:TOKEN,SPREADSHEET_ID:'x'};
function fmt(d,tz,p){ // minimal formatter in tz
  const o=new Intl.DateTimeFormat('en-GB',{timeZone:tz==='UTC'?'UTC':'Asia/Tashkent',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).formatToParts(d);
  const g=t=>o.find(x=>x.type===t).value;
  return p.replace('yyyy',g('year')).replace('MM',g('month')).replace('dd',g('day')).replace('HH',g('hour')).replace('mm',g('minute')).replace('ss',g('second'));
}
// synthetic sheets
function buildSheet(nPersonal,nJoint,weeks,firstMonday){
  const rows=[[],[],['Chorak boshlanishi:','',''],['Chorak tugashi:','',''],[]];
  for(let w=1;w<=weeks;w++){
    const mon=new Date(Date.parse(firstMonday)+7*864e5*(w-1));
    const d=i=>{const x=new Date(mon.getTime()+i*864e5);return x.toISOString().slice(0,10).split('-').reverse().join('.');};
    rows.push([String(w),w+'-hafta: '+d(0)+' – '+d(4)]);
    rows.push(['','','','Dushanba, '+d(0),'','Seshanba, '+d(1),'','Chorshanba, '+d(2),'','Payshanba, '+d(3),'','Juma, '+d(4),'']);
    rows.push(['Hafta','№','Vazifa','✓/◯/✗','Izoh']);
    for(let i=1;i<=nPersonal;i++)rows.push([String(w),String(i),'T'+i,'','','','','','','','','','']);
    rows.push(['','','Birgalikdagi vazifalar']);
    for(let i=nPersonal+1;i<=nPersonal+nJoint;i++)rows.push([String(w),String(i),'J'+i,'','','','','','','','','','']);
    rows.push(['','','Kunlik bajarilish','','0 / 0']);rows.push([]);
  }
  return rows.map(r=>{const a=r.slice();while(a.length<18)a.push('');return a;});
}
const sheets={
 'Sozlamalar':[['Sozlamalar'],[],[],[],['Chorak','Boshlanish','Tugash','Haftalar soni'],['2-chorak','12.11.2026','25.12.2026','7'],['3-chorak','11.01.2027','31.03.2027','12'],['4-chorak','01.04.2027','23.06.2027','13'],[],['Xodim','Lola Kadirova','Shaxsiy vazifalar:','2'],['Yo'],['№','Vazifa','Turi','Hamkor'],['1','A','Shaxsiy'],['2','B','Shaxsiy','','Oylik'],['3','Kam','Birgalikda','Direktor, Guli Xasanova'],[],['Xodim','Guli Xasanova','Shaxsiy vazifalar:','1'],['Yo'],['№','Vazifa','Turi','Hamkor'],['1','C','Shaxsiy'],['2','Kam','Birgalikda','Direktor, Lola Kadirova']].map(r=>{while(r.length<5)r.push('');return r;}),
 'Jurnal':[['vaqt']], 'Lola 2-chorak':buildSheet(2,1,7,'2026-11-09'),'Lola 3-chorak':buildSheet(2,1,12,'2027-01-11'),'Lola 4-chorak':buildSheet(2,1,13,'2027-03-29'),
 'Guli 2-chorak':buildSheet(1,1,7,'2026-11-09'),'Guli 3-chorak':buildSheet(1,1,12,'2027-01-11'),'Guli 4-chorak':buildSheet(1,1,13,'2027-03-29'),
};
const writes=[];
function mkRange(name,r,c,nr,nc){return{
  getDisplayValues:()=>{const s=sheets[name];const out=[];for(let i=0;i<nr;i++){const row=[];for(let j=0;j<nc;j++)row.push(((s[r-1+i]||[])[c-1+j])??'');out.push(row);}return out;},
  getValues(){return this.getDisplayValues();}, getDisplayValue(){return this.getDisplayValues()[0][0];},
  getFormulas:()=>[Array(nc).fill('')],
  setValue:v=>{v=String(v).replace(/^'/,'');sheets[name][r-1][c-1]=v;writes.push([name,r,c,v]);},
  setValues(){return this;}, setFontWeight(){return this;}, setNumberFormat(){return this;},
}}
const ctx={console,JSON,Math,Date,Object,String,Number,parseInt,isNaN,Error,decodeURIComponent,Intl,
 PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]??null,setProperty:(k,v)=>props[k]=v,deleteProperty:k=>delete props[k],getProperties:()=>props})},
 CacheService:{getScriptCache:()=>({get:()=>null,put:()=>{},removeAll:()=>{}})},
 LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},
 SpreadsheetApp:{openById:()=>({getSheetByName:n=>sheets[n]?{getLastRow:()=>sheets[n].length,getRange:(r,c,nr,nc)=>mkRange(n,r,c,nr||1,nc||1),getRangeList:a=>({setValue:v=>a.forEach(x=>{const m=x.match(/^([A-Z]+)(\d+)$/);const col=m[1].charCodeAt(0)-64;sheets[n][+m[2]-1][col-1]=v;writes.push([n,+m[2],col,v]);})}),appendRow:()=>{}}:null,getNumSheets:()=>8,insertSheet:()=>({getRange:()=>mkRange('x',1,1,1,1),setFrozenRows(){}})}),flush(){}},
 Utilities:{formatDate:(d,tz,p)=>fmt(d,tz,p),getUuid:()=>crypto.randomUUID(),newBlob:s=>({getBytes:()=>Array.from(Buffer.from(s))}),
   computeHmacSha256Signature:(v,k)=>Array.from(crypto.createHmac('sha256',Buffer.from(k)).update(Buffer.from(v)).digest()).map(b=>b>127?b-256:b)},
};
vm.createContext(ctx); vm.runInContext(code,ctx);
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m); if(!c) process.exitCode=1;};
const R=s=>vm.runInContext(s,ctx);
// Dates/quarters
ok(R("dayInfo_('2027-03-31').quarter")==='3-chorak','31.03 -> 3-chorak');
ok(R("dayInfo_('2027-04-01').quarter")==='4-chorak','01.04 -> 4-chorak');
ok(R("dayInfo_('2026-11-10').school")===false,'10.11 gray (outside quarter)');
ok(R("dayInfo_('2026-12-05').school")===false,'Saturday not school');
ok(R("dayInfo_('2027-01-04').school")===false,'holiday not school');
// map & locate
let loc=R("locateCell_('Lola','2027-04-01',3)"); ok(loc.sheetName==='Lola 4-chorak'&&loc.markCol===10,'boundary week Thu -> Lola 4-chorak col J row '+loc.row);
loc=R("locateCell_('Lola','2027-03-29',1)"); ok(loc.sheetName==='Lola 3-chorak'&&loc.markCol===4,'boundary Mon -> 3-chorak');
// week read boundary
const wk=R("readWeek_('Guli','2027-03-31')"); ok(wk.days.map(d=>d.quarter).join()==='3-chorak,3-chorak,3-chorak,4-chorak,4-chorak','week split across sheets');
// writes
const user={id:'1',name:'T',role:'zavuch',employee:'Lola'};ctx.__u=user;
let st=R("writeCell_(__u,'Lola','2026-11-12',1,{type:'mark',value:'✓'})"); ok(st.state==='incomplete','mark without note -> incomplete');
st=R("writeCell_(__u,'Lola','2026-11-12',1,{type:'note',text:'ok'})"); ok(st.state==='done','note -> done');
st=R("writeCell_(__u,'Lola','2026-11-12',1,{type:'mark',value:'none'})"); ok(st.noTask&&st.mark===''&&st.note==="Vazifa yo'q: ok",'none -> empty mark + prefix note');
st=R("writeCell_(__u,'Lola','2026-11-12',1,{type:'note',text:'bayram'})"); ok(st.note==="Vazifa yo'q: bayram"&&st.state==='done','note keeps prefix');
st=R("writeCell_(__u,'Lola','2026-11-12',1,{type:'mark',value:'✗'})"); ok(st.mark==='✗'&&st.note==='bayram','switch from none strips prefix');
ok(writes.every(w=>[4,5,6,7,8,9,10,11,12,13].includes(w[2])),'only D..M columns written');
// permissions (today fixed)
ctx.todayKey_=()=> '2026-12-03'; vm.runInContext("todayKey_=function(){return '2026-12-03'}",ctx);
const ce=(u,e,d)=>{ctx.__x=u;return R(`canEdit_(__x,'${e}','${d}',{joint:false}).ok`)};
ok(ce(user,'Lola','2026-12-02')===true,'zavuch edits this week past day');
ok(ce(user,'Lola','2026-12-04')===false,'zavuch cannot edit future');
ok(ce(user,'Lola','2026-11-27')===false,'zavuch cannot edit last week');
ok(ce(user,'Guli','2026-12-02')===false,'Lola cannot edit Guli');
ok(ce({role:'viewer'},'Lola','2026-12-02')===false,'viewer cannot edit');
ok(ce({role:'admin'},'Lola','2026-11-27')===true,'admin edits last week');
ok(ce({role:'admin'},'Lola','2026-11-10')===false,'gray day not editable even for admin');
// ---------------- oylik vazifalar ----------------
ok(R("getEmployee_('Lola').tasks[1].monthly")===true && R("getEmployee_('Lola').tasks[0].monthly")===false,'monthly flag from Sozlamalar E');
const wN=writes.length; const filled=R("fillMonthlyNoTask_('2026-12-01',null)");
ok(filled>0 && writes.slice(wN).every(w=>w[3]==="Vazifa yo'q:" && [5,7,9,11,13].includes(w[2])),'fill writes only note cols with prefix ('+filled+')');
const cellAt=(d,n)=>R(`(function(){var l=locateCell_('Lola','${d}',${n});var v=l.sheet.getRange(l.row,l.markCol,1,2).getDisplayValues()[0];return cellState_(v[0],v[1]);})()`);
ok(cellAt('2026-12-02',2).noTask===true,'Wed 02.12 task2 is Vazifa yo\'q');
ok(R("fillMonthlyNoTask_('2026-12-01',null)")===0,'fill idempotent');
let mm=R("readMonthly_('Lola','2026-12-03')"); ok(mm.length===1&&mm[0].no===2&&mm[0].date===null,'monthly unmarked');
st=R("writeMonthly_(__u,'Lola','2026-12-02',2,{type:'mark',value:'✓'})"); ok(st.date==='2026-12-02'&&st.mark==='✓','monthly marked on selected day');
st=R("writeMonthly_(__u,'Lola','2026-12-03',2,{type:'note',text:'trening'})"); ok(st.date==='2026-12-02'&&st.text==='trening','note goes to marked day');
st=R("writeMonthly_(__u,'Lola','2026-12-03',2,{type:'mark',value:'✗'})"); ok(st.date==='2026-12-02'&&st.mark==='✗'&&st.text==='trening','change edits same day');
ok(cellAt('2026-12-03',2).mark===''&&cellAt('2026-12-03',2).noTask,'other day untouched');
let thr=''; try{R("writeMonthly_(__u,'Lola','2026-12-03',1,{type:'mark',value:'✓'})")}catch(e){thr=e.message}; ok(/oylik vazifa emas/.test(thr),'non-monthly rejected');
thr=''; try{R("writeMonthly_(__u,'Lola','2026-12-03',2,{type:'mark',value:'◯'})")}catch(e){thr=e.message}; ok(/belgi/.test(thr),'◯ rejected for monthly');
ctx.__x={role:'zavuch',employee:'Lola'}; ok(R("canEditMonthly_(__x,'Lola','2026-12-01',{})").ok===true,'zavuch edits monthly earlier this month (prev week ok)');
ok(R("canEditMonthly_(__x,'Lola','2026-11-27',{})").ok===false,'zavuch cannot edit last month');
ok(R("dayStatus_('Lola','2026-12-03').total")===2,'dayStatus excludes monthly');
st=R("writeMonthly_(__u,'Lola','2026-12-03',2,{type:'mark',value:''})"); ok(st.date===null,'clear -> unmarked');
ok(cellAt('2026-12-02',2).note==="Vazifa yo'q: trening",'cleared cell back to Vazifa yo\'q');
ok(R("schoolDaysLeftInMonth_('2026-12-23')")===3 && R("schoolDaysLeftInMonth_('2026-12-22')")===4,'school days left (quarter ends 25.12)');
ok(/oylik/.test(R("monthlyReminder_('Lola','2026-12-23','uz')")) && R("monthlyReminder_('Lola','2026-12-22','uz')")==='','monthly reminder only last 3 school days');
// initData
const user_={id:42,first_name:'Ali'}; const params={auth_date:String(Math.floor(Date.now()/1000)),query_id:'q',user:JSON.stringify(user_)};
const dcs=Object.keys(params).sort().map(k=>k+'='+params[k]).join('\n');
const secret=crypto.createHmac('sha256','WebAppData').update(TOKEN).digest();
const hash=crypto.createHmac('sha256',secret).update(dcs).digest('hex');
const init=Object.entries(params).map(([k,v])=>k+'='+encodeURIComponent(v)).join('&')+'&hash='+hash;
ctx.__i=init; ok(R("verifyInitData_(__i).id")==='42','valid initData accepted');
ctx.__i=init.replace('Ali','Bob'); let threw=false; try{R("verifyInitData_(__i)")}catch(e){threw=true}; ok(threw,'tampered initData rejected');
// invites one-time
props.INVITES='{}'; vm.runInContext("botUsername_=function(){return 'testbot'}",ctx);
const icode=R("createInvite_('Lola')"); ctx.__c=icode;
ok(!!R("consumeInvite_(__c)"),'invite first use ok'); ok(!R("consumeInvite_(__c)"),'one-time invite second use fails');
const vc=R("createInvite_('viewer')"); ctx.__c=vc; R("consumeInvite_(__c)");R("consumeInvite_(__c)");R("consumeInvite_(__c)"); ok(!R("consumeInvite_(__c)"),'viewer invite max 3 uses');
// ---------------- i18n (uz/ru) ----------------
const sentTg=[]; vm.runInContext("tg_=function(m,p){__sent.push([m,p]);return {ok:true,result:{}}}; activeUser_=function(){return null}; findUser_=function(){return null}; webAppUrl_=function(){return 'https://x/'}",Object.assign(ctx,{__sent:sentTg}));
ok(R("T_('ru','hello',{name:'A',role:'B'})")==='Здравствуйте, <b>A</b>!\nВаша роль: B','T_ ru substitution');
ok(R("T_('xx','menuBtn')")==='Vazifalar','T_ unknown lang -> uz');
const uzK=Object.keys(R("TXT_.uz")), ruK=Object.keys(R("TXT_.ru"));
ok(uzK.length===ruK.length && uzK.every(k=>ruK.includes(k)),'bot texts: uz/ru same keys');
delete props.LANGS;
ok(R("userLang_('77','ru-RU')")==='ru' && R("userLang_('77','en')")==='uz','userLang_ from Telegram language_code');
R("setUserLang_('77','ru')"); ok(JSON.parse(props.LANGS)['77']==='ru' && R("userLang_('77','uz')")==='ru','setUserLang_ stored, overrides tg lang');
ok(sentTg.some(x=>x[0]==='setChatMenuButton'&&x[1].chat_id===77&&x[1].menu_button.text==='Задачи'),'menu button localized per chat');
sentTg.length=0; R("handleUpdate_({update_id:1,message:{from:{id:77},chat:{type:'private'},text:'/id'}})");
ok(sentTg[0][1].text.indexOf('Ваш Telegram ID')===0,'/id answered in saved language (ru)');
sentTg.length=0; R("handleUpdate_({update_id:2,message:{from:{id:78,language_code:'uz'},chat:{type:'private'},text:'/til'}})");
ok(sentTg[0][1].reply_markup.inline_keyboard[0].length===2,'/til shows language buttons');
sentTg.length=0; R("handleUpdate_({update_id:3,callback_query:{id:'c',from:{id:78},data:'lang:ru',message:{chat:{id:78},message_id:5}}})");
ok(JSON.parse(props.LANGS)['78']==='ru' && sentTg.some(x=>x[0]==='editMessageText'&&/русский/.test(x[1].text)),'lang:ru callback switches language');
// frontend dictionary parity
const fctx={window:{},document:{documentElement:{}},localStorage:{getItem:()=>null,setItem:()=>{}}}; fctx.window.Telegram={WebApp:{initDataUnsafe:{user:{language_code:'ru'}}}};
vm.createContext(fctx); vm.runInContext("var window=this.window,document=this.document,localStorage=this.localStorage;"+fs.readFileSync(__dirname+'/../frontend/i18n.js','utf8'),fctx);
const I=fctx.window.I18N; ok(I.lang==='ru','frontend: Telegram ru -> ru');
ok(I.srv("Kelajakdagi kunni belgilab bo'lmaydi")==='Нельзя отмечать будущий день' && I.srv('Xodim topilmadi: X')==='Сотрудник не найден: X','frontend: server messages translated');
ok(I.label('2-chorak · 5-hafta')==='2-я четверть · 5-я неделя','frontend: quarter/week labels');
I.set('uz',false); ok(I.t('done')==='Bajarildi' && I.srv('Dam olish kuni')==='Dam olish kuni','frontend: uz passthrough');
const fu=Object.keys(I._dicts.uz),fr=Object.keys(I._dicts.ru); ok(fu.length>50 && fu.length===fr.length && fu.every(k=>fr.includes(k)),'frontend: uz/ru same keys ('+fu.length+')');
const used=[...fs.readFileSync(__dirname+'/../frontend/app.js','utf8').matchAll(/\btx\('(\w+)'\)/g)].map(x=>x[1]);
const missing=[...new Set(used)].filter(k=>!fu.includes(k)); ok(!missing.length,'frontend: all t() keys defined '+(missing.join(',')));
// bilingual task names
ok(R("locName_('Ochiq darslarni tashkil qilish (Организация открытых уроков)','ru')")==='Организация открытых уроков','task name ru part');
ok(R("locName_('Ochiq darslarni tashkil qilish (Организация открытых уроков)','uz')")==='Ochiq darslarni tashkil qilish','task name uz part');
ok(R("locName_('Turli tanlovlar tashkil qilish (ijodiy)','ru')")==='Turli tanlovlar tashkil qilish (ijodiy)','latin parentheses kept');
ok(R("locName_('Turli tanlovlar tashkil qilish (ijodiy) (Организация конкурсов (творческих))','ru')")==='Turli tanlovlar tashkil qilish (ijodiy) (Организация конкурсов (творческих))','nested parens: no crash, unchanged');
ok(R("locName_('Tanlovlar (ijodiy) (Творческие конкурсы)','uz')")==='Tanlovlar (ijodiy)','uz keeps latin parens, drops ru');
I.set('ru',false); ok(I.name('Durbin platformasi (Платформа Durbin)')==='Платформа Durbin','frontend name ru'); I.set('uz',false); ok(I.name('Durbin platformasi (Платформа Durbin)')==='Durbin platformasi','frontend name uz');
