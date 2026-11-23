const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const server=http.createServer((req,res)=>{res.setHeader('Content-Type','text/html; charset=utf-8');if(req.url==='/'){res.end(html);}else{res.statusCode=404;res.end();}});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({headless:true,channel:process.env.TEST_BROWSER_CHANNEL||'chrome'});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:'+server.address().port);
  assert.deepEqual(await page.evaluate(()=>[weekStartDate(5),weekEndDate(5),weekStartDate(6),weekEndDate(6),weekStartDate(7),weekEndDate(7)]),['2026-11-16','2026-11-22','2026-11-23','2026-12-02','2026-12-03','2026-12-12']);
  assert(await page.evaluate(()=>{const data=structuredClone(state);data.customPlan=structuredClone(defaultPlan);data.customPlan[5].weekStart='2026-11-24';data.customPlan[5].weekEnd='2026-12-03';validatePlan(data.customPlan[5]);return weekStartDate(6,data)==='2026-11-24'&&weekEndDate(6,data)==='2026-12-03';}));
  await page.evaluate(()=>{
   const p=structuredClone(getWeekPlan(6));p.days=trainingDays(p);p.days.d4=[{id:'back',name:'Тяга блока',prescription:'3×12',unit:'reps',setCount:3}];p.d4_all='Спина и плечи';
   state.customPlan=structuredClone(defaultPlan);state.customPlan[5]=p;selectDiaryWeek(6);
  });
  assert.deepEqual(await page.locator('#diaryDays button').evaluateAll(nodes=>nodes.map(n=>n.id)),['diaryDay1','diaryDay2','diaryDay4','diaryDay3']);
  assert.match(await page.locator('#diaryWeekRange').textContent(),/23 нояб.*2 дек/);
  assert(await page.evaluate(()=>{const start=weekStartDate(6);return epoch(trainingDate(6,3))-epoch(trainingDate(6,1))===5*DAY&&epoch(weekStartDate(7))-epoch(start)===10*DAY&&weeklyPayload().weekEnd===addDays(start,9);}));
  await page.locator('#diaryDay2').click();await page.locator('#diaryDay2').press('ArrowRight');assert.equal(await page.locator('#diaryDay4').getAttribute('aria-selected'),'true');
  await page.locator('.exercise-toggle').first().click();await page.locator('.set-row input').first().fill('42');
  const saved=await page.evaluate(()=>weeklyPayload());assert.equal(saved.fact.workouts.d4.exercises[0].sets[0].weight,42);
  await page.reload();await page.locator('#diaryDay4').click();assert.equal(await page.locator('.set-row input').first().inputValue(),'42');
  assert(await page.evaluate(()=>{const date=state.weeks[6].workouts.d4.date;state.cycleStart=addDays(state.cycleStart,3);return trainingDate(6,4)===date;}));
  assert(await page.evaluate(()=>{const text=reportText();return text.indexOf('День 4 · план')<text.indexOf('День 3 · план');}));
  assert(await page.evaluate(()=>pctForDate('2026-11-15').week===2));
  assert.deepEqual(errors,[]);
  console.log('PASS: d1/d2/d4/d3 order, 10-day ranges, 5-day bench interval, Saturday storage, historical dates, report order, unchanged PCT');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
