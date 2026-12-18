const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const file=req.url.startsWith('/cloud-sync.js')?'cloud-sync.js':'index.html';res.setHeader('content-type',file.endsWith('.js')?'application/javascript':'text/html; charset=utf-8');res.end(fs.readFileSync(path.join(root,file)));});
const schedule=[['d4','2026-12-19','Спина'],['d2','2026-12-20','Ноги'],['d1','2026-12-23','Жим: один повтор'],['d5','2026-12-24','Спина, облегчённая'],['d6','2026-12-25','Ноги, облегчённые'],['d3','2026-12-28','Жим: 100 кг на повторы']].map(([day,date,label])=>({day,date,label}));
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({channel:process.env.TEST_BROWSER_CHANNEL||'chrome',headless:true});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844}}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  const url='http://127.0.0.1:'+server.address().port;await page.goto(url);
  const patch=await page.evaluate(schedule=>{
    const p=clone(defaultPlan[8]);p.weekStart='2026-12-19';p.weekEnd='2026-12-28';p.schedule=schedule;p.days={};
    for(const item of schedule)p.days[item.day]=[{id:'shared-id',name:item.label,prescription:'2×10 (название 01.01 не задаёт дату)',setCount:2,unit:'reps'}];
    state.weeks[9]={weight:98,notes:'История',workouts:{d4:{date:'2026-12-18',exercises:[{...p.days.d4[0],name:'Старое название',sets:[{weight:40,reps:12,rir:2}],comment:'Сохранить'}]}}};saveToStorage();
    return {activeWeek:9,customPlan:[p]};
  },schedule);
  await page.evaluate(()=>openImportModal());await page.locator('#importJsonArea').fill(JSON.stringify(patch));await page.getByRole('button',{name:'Проверить патч',exact:true}).click();
  assert(await page.locator('#applyPatchButton').isEnabled(),await page.locator('#patchPreview').textContent());await page.locator('#applyPatchButton').click();
  assert.equal(await page.locator('#weekSelect').inputValue(),'9');assert.equal(await page.locator('#diaryDay4').getAttribute('aria-selected'),'true');
  assert.deepEqual(await page.locator('#diaryDays button').evaluateAll(nodes=>nodes.map(n=>n.id)),schedule.map(s=>'diaryDay'+s.day.slice(1)));
  assert.match(await page.locator('#diaryWeekRange').textContent(),/19 дек.*28 дек/);
  assert.match(await page.locator('#diaryDayDates').textContent(),/19.12.2026.*18.12.2026/);
  for(const [key,weight] of [['d5','25'],['d6','65']]){await page.locator('#diaryDay'+key.slice(1)).click();await page.locator('.exercise-toggle').first().click();await page.locator('.set-row input').first().fill(weight);}
  await page.reload();assert.equal(await page.locator('#diaryDay4').getAttribute('aria-selected'),'true');
  for(const [key,weight] of [['d5','25'],['d6','65']]){await page.locator('#diaryDay'+key.slice(1)).click();assert.equal(await page.locator('.set-row input').first().inputValue(),weight);}
  assert(await page.evaluate(()=>{const p=weeklyPayload();return p.fact.workouts.d4.date==='2026-12-18'&&p.fact.workouts.d4.exercises[0].comment==='Сохранить'&&p.plan.schedule.length===6&&p.weekEnd==='2026-12-28';}));
  const exported=await page.evaluate(()=>({...clone(state),schema:'metajhim.backup.v2'}));await page.evaluate(()=>openImportModal());await page.locator('#importJsonArea').fill(JSON.stringify(exported));page.once('dialog',d=>d.accept());await page.evaluate(()=>restoreBackup());
  assert.equal(await page.evaluate(()=>state.weeks[9].workouts.d6.exercises[0].sets[0].weight),65);
  await page.evaluate(()=>selectDiaryWeek(1));assert.equal(await page.locator('#diaryDays button').count(),3);
  assert(await page.evaluate(p=>{try{preparePatch({customPlan:[{...p.customPlan[0],schedule:[...p.customPlan[0].schedule,p.customPlan[0].schedule[0]]}]});return false;}catch{return true;}},patch));
  const cloudData=structuredClone(exported);delete cloudData.activeWeek;delete cloudData.schema;
  const second=await browser.newContext();
  await second.route('https://vybgmqjilhfsythiutnw.supabase.co/**',route=>route.fulfill({contentType:'application/json',body:JSON.stringify([{data:cloudData,revision:1}])}));
  await second.addInitScript(()=>localStorage.setItem('metajhim_cloud_session_v1',JSON.stringify({access_token:'test',refresh_token:'test',expires_at:4102444800,user:{id:'11111111-1111-4111-8111-111111111111'}})));
  const other=await second.newPage();await other.goto(url);await other.waitForFunction(()=>!document.getElementById('cloudConflict').hidden);await other.locator('#cloudOpenButton').click();await other.waitForFunction(()=>document.getElementById('cloudStatus').textContent.startsWith('Синхронизировано'));
  assert.equal(await other.locator('#diaryDay4').getAttribute('aria-selected'),'true');assert.equal(await other.locator('#diaryDays button').count(),6);
  assert.equal(await other.evaluate(()=>state.weeks[9].workouts.d6.exercises[0].sets[0].weight),65);
  await second.close();assert.deepEqual(errors,[]);await context.close();console.log('PASS: unchanged schedule JSON, six ordered tabs, exact dates, independent d5/d6, preserved fact dates/history, reload, archive restore, cloud download and legacy plans');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
