'use strict';
const VIDEO_BASE = 'https://github.com/terhaga94/manasat-cs/releases/download/videos-v1/';
const GRADES = [
 {name:'الصف الأول الثانوي', sub:'تكنولوجيا المعلومات والاتصالات', units:[
  ['الوحدة الأولى: المبادئ الرقمية للحاسوب','summaries/grade1/unit1.pdf','unit1',null,[['فيديو الوحدة الأولى','grade1-unit1-mabadi-raqamiya.mp4']]],
  ['الوحدة الثانية: معمارية الحواسيب','summaries/grade1/unit2.pdf','unit2',null,[['فيديو الوحدة الثانية','grade1-unit2-maamariya.mp4']]],
  ['الوحدة الثالثة: مفاهيم نظم التشغيل','summaries/grade1/unit3.pdf','unit3',null,[['فيديو الوحدة الثالثة','grade1-unit3-nuzum-tashghil.mp4']]],
  ['الوحدة الرابعة: الخوارزميات والمخططات الانسيابية','summaries/grade1/unit4.pdf','unit4',null,[['فيديو الوحدة الرابعة','grade1-unit4-khwarizmiyat.mp4']]],
  ['الوحدة الخامسة: البرمجة بلغة C++','summaries/grade1/unit5.pdf','unit5',null,[['فيديو الوحدة الخامسة','grade1-unit5-cpp.mp4']]]]},
 {name:'الصف الثاني الثانوي', sub:'تكنولوجيا المعلومات والاتصالات', units:[
  ['الوحدة الأولى: تكنولوجيا شبكات الحاسوب','summaries/grade2/unit1.pdf','unit1',null,[['فيديو الشبكات الكامل','grade2-unit1-shabakat.mp4'],['فيديو نموذج OSI','grade2-unit1-osi.mp4']]],
  ['الوحدة الثانية: تكنولوجيا الويب وتطبيقاتها','summaries/grade2/unit2.pdf','unit2',null,[['فيديو الويب الكامل','grade2-unit2-web.mp4'],['فيديو HTML التعليمي','grade2-unit2-html.mp4']]],
  ['الوحدة الثالثة: أساسيات نظم المعلومات','summaries/grade2/unit3.pdf','unit3',null,[['فيديو الوحدة الثالثة','grade2-unit3-nuzum-maalumat.mp4']]],
  ['الوحدة الرابعة: تحليل وتصميم النظم الآلية للمعلومات','summaries/grade2/unit4.pdf','unit4',null,[['فيديو الوحدة الرابعة','grade2-unit4-tahlil-tasmim.mp4']]],
  ['الوحدة الخامسة: البرمجة بلغة فيجوال بيسك','summaries/grade2/unit5.pdf','unit5',null,[['فيديو الوحدة الخامسة','grade2-unit5-visualbasic.mp4']]]]},
 {name:'الصف الثالث الثانوي', sub:'علوم الحاسوب', units:[
  ['الباب الأول: الدوائر المنطقية والعدد الثنائي','summaries/grade3/ch1.pdf','ch1','certificate/grade3/ch1.pdf',[['فيديو الباب الأول','grade3-ch1-dawaer.mp4']]],
  ['الباب الثاني: بنائيات البيانات','summaries/grade3/ch2.pdf','ch2','certificate/grade3/ch2.pdf',[['فيديو الباب الثاني','grade3-ch2-banaaiyat.mp4']]],
  ['الباب الثالث: خوارزميات البيانات','summaries/grade3/ch3.pdf','ch3','certificate/grade3/ch3.pdf',[['فيديو الباب الثالث','grade3-ch3-khwarizmiyat.mp4']]],
  ['الباب الرابع: نظم التشغيل','summaries/grade3/ch4.pdf','ch4','certificate/grade3/ch4.pdf',[['فيديو الباب الرابع','grade3-ch4-nuzum-tashghil.mp4']]],
  ['الباب الخامس: تحليل وتصميم النظم الآلية للمعلومات','summaries/grade3/ch5.pdf','ch5','certificate/grade3/ch5.pdf',[['فيديو الباب الخامس','grade3-ch5-tahlil-tasmim.mp4']]]]}
];
const app = document.getElementById('app');
const backBtn = document.getElementById('backBtn');
const topTitle = document.getElementById('topTitle');
let stack = [];
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const shuffle = a => { a = a.slice(); for (let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];} return a; };
let quizzes=null, games=null, assistantIndex=null;
async function loadJson(path){ const r = await fetch(path); if(!r.ok) throw new Error(path); return r.json(); }

function show(title, html, push=true){
  if (push && stack.length && stack[stack.length-1].title !== title) {}
  topTitle.textContent = title;
  app.innerHTML = html;
  window.scrollTo(0,0);
  backBtn.hidden = stack.length === 0;
}
function nav(title, render){
  stack.push({title, render});
  render();
  backBtn.hidden = false;
}
backBtn.onclick = () => { stack.pop(); const top = stack[stack.length-1]; if (top) top.render(); else home(); backBtn.hidden = stack.length===0; };

function home(){
  stack = [];
  show('منصة علوم الحاسوب', `
   <div class="hero"><img src="icons/icon-192.png" alt=""><h1>منصة علوم الحاسوب</h1><p>اختر صفّك وابدأ</p></div>
   ${GRADES.map((g,i)=>`<button class="grade-card" data-grade="${i}"><b>${g.name}</b><span>${g.sub}</span></button>`).join('')}
   <button class="card" id="assistantBtn"><b>🤖 مساعد المقرر</b><span>ابحث في الملخصات عن أي درس أو تعريف</span></button>
   <p class="hint center">لإضافة المنصة لشاشتك الرئيسية: اضغط زر المشاركة في Safari ثم «إضافة إلى الشاشة الرئيسية».</p>
   <div class="credit">Designed by Mohamed Zayed</div>`);
  app.querySelectorAll('[data-grade]').forEach(b => b.onclick = () => nav(GRADES[+b.dataset.grade].name, () => gradePage(+b.dataset.grade)));
  document.getElementById('assistantBtn').onclick = () => nav('مساعد المقرر', assistantPage);
}

function gradePage(gi){
  const g = GRADES[gi];
  const editors = gi===0 ? [['💻 محرر C++','cpp']] : gi===1 ? [['🌐 محرر HTML','html'],['🪟 محرر Visual Basic','vb']] : [['⌨️ محرر Pascal','pascal']];
  show(g.name, `
   <div class="section">الوحدات والأبواب</div>
   ${g.units.map((u,i)=>`<button class="card" data-unit="${i}"><b>${esc(u[0])}</b><span>ملخص • فيديو • تدريب${u[3]?' • أسئلة شهادة محلولة':''}</span></button>`).join('')}
   <div class="section">الألعاب التعليمية</div>
   <button class="card" id="gamesBtn"><b>🎮 الألعاب</b><span>تحدي سريع • صح وخطأ • توصيل • مكدس وصف • ثنائي • بوابات</span></button>
   <div class="section">المحررات</div>
   ${editors.map(e=>`<button class="card" data-editor="${e[1]}"><b>${e[0]}</b><span>اكتب الكود وشغّله هنا</span></button>`).join('')}
   <button class="card" id="assistantBtn2"><b>🤖 مساعد المقرر</b><span>بحث في ملخصات ${g.name}</span></button>`);
  app.querySelectorAll('[data-unit]').forEach(b => b.onclick = () => nav(g.units[+b.dataset.unit][0], () => unitPage(gi, +b.dataset.unit)));
  document.getElementById('gamesBtn').onclick = () => nav('الألعاب التعليمية', () => gamesPage(gi));
  app.querySelectorAll('[data-editor]').forEach(b => b.onclick = () => nav(b.textContent.trim(), () => editorPage(b.dataset.editor)));
  document.getElementById('assistantBtn2').onclick = () => nav('مساعد المقرر', () => assistantPage(gi));
}

function unitPage(gi, ui){
  const u = GRADES[gi].units[ui];
  show(u[0], `
   <a class="card" href="${u[1]}" target="_blank" rel="noopener" style="text-decoration:none"><b>📄 ملخص ${gi===2?'الباب':'الوحدة'}</b><span>يفتح ملف PDF — كبّر بإصبعيك للقراءة</span></a>
   ${u[3] ? `<a class="card" href="${u[3]}" target="_blank" rel="noopener" style="text-decoration:none"><b>🏆 أسئلة الشهادة المحلولة</b><span>أسئلة الباب في امتحانات الشهادة السودانية مع الحل</span></a>` : ''}
   <div class="section">الفيديوهات</div>
   ${u[4].map((v,i)=>`<button class="card" data-video="${i}"><b>▶️ ${esc(v[0])}</b><span>يُبث من الإنترنت</span></button>`).join('')}
   <div class="section">التدريب</div>
   <button class="card" id="quizBtn"><b>📝 تدريب ${gi===2?'الباب':'الوحدة'} — 25 سؤالًا</b><span>تصحيح فوري مع الشرح، ونتيجتك تبقى في تلفونك</span></button>`);
  app.querySelectorAll('[data-video]').forEach(b => b.onclick = () => { const v=u[4][+b.dataset.video]; nav(v[0], () => show(v[0], `<video controls playsinline preload="metadata" src="${VIDEO_BASE}${v[1]}"></video><p class="hint">إذا لم يبدأ الفيديو، تأكد من اتصالك بالإنترنت ثم حدّث الصفحة.</p>`)); });
  document.getElementById('quizBtn').onclick = () => nav('التدريب', () => quizPage(gi, u[2], u[0]));
}

async function quizPage(gi, key, title){
  show('التدريب', '<p class="center">جارٍ التحميل…</p>');
  quizzes = quizzes || await loadJson('data/quizzes.json');
  const qs = quizzes['grade'+(gi+1)][key];
  let idx=0, score=0, answered=false;
  function render(){
    if (idx >= qs.length){
      show('النتيجة', `<div class="big">${score} / ${qs.length}</div><p class="center">${score>=20?'ممتاز! 🎉':score>=13?'جيد، واصل التدريب 💪':'راجع الملخص ثم حاول مرة أخرى 📚'}</p><p class="center"><button class="btn" id="again">إعادة التدريب</button></p>`);
      document.getElementById('again').onclick = () => { idx=0; score=0; render(); };
      return;
    }
    const q = qs[idx]; answered=false;
    show('التدريب', `<div class="qmeta">${esc(title)} — السؤال ${idx+1} من ${qs.length}</div>
     <div class="progress"><i style="width:${idx/qs.length*100}%"></i></div>
     <div class="qtext">${esc(q.q)}</div>
     ${q.options.map((o,i)=>`<button class="opt" data-i="${i}">${esc(o)}</button>`).join('')}
     <div id="fb"></div>`);
    app.querySelectorAll('.opt').forEach(b => b.onclick = () => {
      if (answered) return; answered=true;
      const i=+b.dataset.i, ok=i===q.answer;
      if (ok) score++;
      app.querySelectorAll('.opt').forEach((x,j)=>{ if(j===q.answer)x.classList.add('correct'); else if(j===i)x.classList.add('wrong'); });
      document.getElementById('fb').innerHTML = `<div class="explain">${ok?'✅ إجابة صحيحة':'❌ إجابة خاطئة'}<br>${esc(q.explain||'')}</div><button class="btn orange" id="next">${idx+1<qs.length?'السؤال التالي':'النتيجة'}</button>`;
      document.getElementById('next').onclick = () => { idx++; render(); };
    });
  }
  render();
}

/* ---------- الألعاب ---------- */
function gamesPage(gi){
  show('الألعاب التعليمية', `
   <button class="card" data-g="timed"><b>⏱️ التحدي السريع</b><span>10 أسئلة، 20 ثانية لكل سؤال</span></button>
   <button class="card" data-g="tf"><b>✔️ صح أم خطأ</b><span>عبارات من مقرر صفّك</span></button>
   <button class="card" data-g="match"><b>🔗 وصّل المصطلح بتعريفه</b><span>لعبة توصيل</span></button>
   <button class="card" data-g="stack"><b>📚 المكدس والصف</b><span>جرّب Push وPop وEnqueue وDequeue</span></button>
   <button class="card" data-g="binary"><b>🔢 التحويل الثنائي</b><span>حوّل بين العشري والثنائي</span></button>
   <button class="card" data-g="gates"><b>🚪 البوابات المنطقية</b><span>توقّع خرج البوابة</span></button>`);
  const go = {timed:()=>timedGame(gi), tf:()=>tfGame(gi), match:()=>matchGame(gi), stack:stackGame, binary:binaryGame, gates:gatesGame};
  app.querySelectorAll('[data-g]').forEach(b => b.onclick = () => nav(b.querySelector('b').textContent, go[b.dataset.g]));
}

async function timedGame(gi){
  show('التحدي السريع','<p class="center">جارٍ التحميل…</p>');
  quizzes = quizzes || await loadJson('data/quizzes.json');
  const all = Object.values(quizzes['grade'+(gi+1)]).flat();
  const qs = shuffle(all).slice(0,10);
  let idx=0, score=0, timer=null;
  function render(){
    clearInterval(timer);
    if (idx>=qs.length){ show('النتيجة',`<div class="big">${score} / 10</div><p class="center"><button class="btn" id="again">العب مرة أخرى</button></p>`); document.getElementById('again').onclick=()=>timedGame(gi); return; }
    const q=qs[idx]; let left=20, done=false;
    show('التحدي السريع',`<div class="timer" id="t">20</div><div class="qmeta">السؤال ${idx+1} من 10 — النقاط ${score}</div><div class="qtext">${esc(q.q)}</div>${q.options.map((o,i)=>`<button class="opt" data-i="${i}">${esc(o)}</button>`).join('')}<div id="fb"></div>`);
    timer=setInterval(()=>{ left--; const t=document.getElementById('t'); if(t)t.textContent=left; if(left<=0){clearInterval(timer); if(!done)finish(-1);} },1000);
    function finish(i){
      done=true; clearInterval(timer);
      const ok=i===q.answer; if(ok)score++;
      app.querySelectorAll('.opt').forEach((x,j)=>{ if(j===q.answer)x.classList.add('correct'); else if(j===i)x.classList.add('wrong'); });
      document.getElementById('fb').innerHTML=`<div class="explain">${i<0?'⏰ انتهى الوقت':ok?'✅ صحيحة':'❌ خاطئة'}<br>${esc(q.explain||'')}</div><button class="btn orange" id="next">التالي</button>`;
      document.getElementById('next').onclick=()=>{idx++;render();};
    }
    app.querySelectorAll('.opt').forEach(b=>b.onclick=()=>{ if(!done)finish(+b.dataset.i); });
  }
  render();
}

async function tfGame(gi){
  show('صح أم خطأ','<p class="center">جارٍ التحميل…</p>');
  games = games || await loadJson('data/games.json');
  const items = shuffle(games.trueFalse[gi]);
  let idx=0, score=0;
  function render(){
    if(idx>=items.length){ show('النتيجة',`<div class="big">${score} / ${items.length}</div><p class="center"><button class="btn" id="again">العب مرة أخرى</button></p>`); document.getElementById('again').onclick=()=>tfGame(gi); return; }
    const [stmt,ans,why]=items[idx];
    show('صح أم خطأ',`<div class="qmeta">العبارة ${idx+1} من ${items.length} — النقاط ${score}</div><div class="qtext">${esc(stmt)}</div>
     <button class="opt" data-v="1">✔️ صح</button><button class="opt" data-v="0">✖️ خطأ</button><div id="fb"></div>`);
    app.querySelectorAll('.opt').forEach(b=>b.onclick=()=>{
      const ok=b.dataset.v===ans; if(ok)score++;
      app.querySelectorAll('.opt').forEach(x=>{ if(x.dataset.v===ans)x.classList.add('correct'); else if(x===b)x.classList.add('wrong'); x.disabled=true; });
      document.getElementById('fb').innerHTML=`<div class="explain">${ok?'✅ أحسنت':'❌ ليست كذلك'}<br>${esc(why)}</div><button class="btn orange" id="next">التالي</button>`;
      document.getElementById('next').onclick=()=>{idx++;render();};
    });
  }
  render();
}

async function matchGame(gi){
  show('وصّل المصطلح','<p class="center">جارٍ التحميل…</p>');
  games = games || await loadJson('data/games.json');
  const pairs = shuffle(games.match[gi]).slice(0,6);
  const defs = shuffle(pairs.map(p=>p[1]));
  let sel=null, matched=0, mistakes=0;
  show('وصّل المصطلح بتعريفه',`<p class="hint">اضغط المصطلح ثم اضغط تعريفه الصحيح.</p>
   <div class="section">المصطلحات</div><div id="terms">${pairs.map((p,i)=>`<button class="opt" data-t="${i}">${esc(p[0])}</button>`).join('')}</div>
   <div class="section">التعريفات</div><div id="defs">${defs.map(d=>`<button class="opt" data-d="${esc(d)}">${esc(d)}</button>`).join('')}</div><div id="fb"></div>`);
  app.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>{ if(b.disabled)return; sel=+b.dataset.t; app.querySelectorAll('[data-t]').forEach(x=>x.style.outline=''); b.style.outline='3px solid var(--orange)'; });
  app.querySelectorAll('[data-d]').forEach(b=>b.onclick=()=>{
    if(b.disabled||sel===null)return;
    if(pairs[sel][1]===b.dataset.d){ matched++; b.classList.add('correct'); b.disabled=true; const t=app.querySelector(`[data-t="${sel}"]`); t.classList.add('correct'); t.disabled=true; t.style.outline=''; sel=null;
      if(matched===pairs.length) document.getElementById('fb').innerHTML=`<div class="explain">🎉 أكملت التوصيل كله! الأخطاء: ${mistakes}</div><button class="btn" id="again">العب مرة أخرى</button>`, document.getElementById('again').onclick=()=>matchGame(gi);
    } else { mistakes++; b.classList.add('wrong'); setTimeout(()=>b.classList.remove('wrong'),700); }
  });
}

function stackGame(){
  let mode='stack', items=[];
  function render(msg=''){
    show('المكدس والصف',`
     <p class="center"><button class="btn ${mode==='stack'?'orange':'ghost'}" id="mStack">المكدس Stack</button><button class="btn ${mode==='queue'?'orange':'ghost'}" id="mQueue">الصف Queue</button></p>
     <p class="hint center">${mode==='stack'?'المكدس: آخر ما يدخل أول ما يخرج (LIFO) — الإضافة والحذف من القمة.':'الصف: أول ما يدخل أول ما يخرج (FIFO) — الإضافة من الخلف والحذف من الأمام.'}</p>
     <div class="cells">${items.length?items.map((v,i)=>`<div class="cell ${mode==='stack'&&i===items.length-1||mode==='queue'&&i===0?'top':''}">${v}</div>`).join(''):'<span class="hint">فارغ</span>'}</div>
     <p class="center"><button class="btn" id="add">${mode==='stack'?'Push إضافة':'Enqueue إضافة'}</button><button class="btn orange" id="del">${mode==='stack'?'Pop حذف':'Dequeue حذف'}</button></p>
     <div id="fb">${msg?`<div class="explain">${msg}</div>`:''}</div>`);
    document.getElementById('mStack').onclick=()=>{mode='stack';items=[];render();};
    document.getElementById('mQueue').onclick=()=>{mode='queue';items=[];render();};
    document.getElementById('add').onclick=()=>{ if(items.length>=10)return render('امتلأ! احذف عنصرًا أولًا.'); const v=Math.floor(Math.random()*90)+10; items.push(v); render(`أُضيف العنصر <b>${v}</b>.`); };
    document.getElementById('del').onclick=()=>{ if(!items.length)return render('فارغ! لا يوجد عنصر لحذفه.'); const v=mode==='stack'?items.pop():items.shift(); render(`حُذف العنصر <b>${v}</b> — ${mode==='stack'?'كان في القمة لأنه آخر من دخل.':'كان في الأمام لأنه أول من دخل.'}`); };
  }
  render();
}

function binaryGame(){
  let score=0, round=0, answer=0, toBinary=true;
  function render(){
    round++; toBinary=Math.random()<0.5;
    const n=Math.floor(Math.random()*63)+2;
    answer = toBinary ? n.toString(2) : String(n);
    const shown = toBinary ? String(n) : n.toString(2);
    show('التحويل الثنائي',`<div class="qmeta">الجولة ${round} — النقاط ${score}</div>
     <p class="center">${toBinary?'حوّل العدد العشري إلى ثنائي:':'حوّل العدد الثنائي إلى عشري:'}</p>
     <div class="big">${shown}${toBinary?'':'<sub>2</sub>'}</div>
     <input type="text" id="ans" inputmode="numeric" dir="ltr" style="text-align:center;font-size:20px" placeholder="اكتب إجابتك">
     <p class="center"><button class="btn" id="check">تحقق</button></p><div id="fb"></div>`);
    document.getElementById('check').onclick=()=>{
      const v=document.getElementById('ans').value.trim().replace(/^0+(?=\d)/,'');
      const ok=v===answer; if(ok)score++;
      document.getElementById('fb').innerHTML=`<div class="explain">${ok?'✅ إجابة صحيحة!':'❌ الإجابة الصحيحة: <b dir="ltr">'+answer+'</b>'}</div><button class="btn orange" id="next">التالي</button>`;
      document.getElementById('next').onclick=render;
    };
  }
  render();
}

function gatesGame(){
  const G=[['AND',(a,b)=>a&b],['OR',(a,b)=>a|b],['XOR',(a,b)=>a^b],['NAND',(a,b)=>1-(a&b)],['NOR',(a,b)=>1-(a|b)]];
  let score=0, round=0;
  function render(){
    round++;
    const [name,fn]=G[Math.floor(Math.random()*G.length)];
    const a=Math.round(Math.random()), b=Math.round(Math.random()), ans=fn(a,b);
    show('البوابات المنطقية',`<div class="qmeta">الجولة ${round} — النقاط ${score}</div>
     <p class="center">ما خرج بوابة <b dir="ltr">${name}</b> إذا كان المدخلان:</p>
     <div class="big">A = ${a} &nbsp; B = ${b}</div>
     <p class="center"><button class="btn" data-v="0" style="font-size:22px;padding:14px 34px">0</button><button class="btn orange" data-v="1" style="font-size:22px;padding:14px 34px">1</button></p><div id="fb"></div>`);
    app.querySelectorAll('[data-v]').forEach(btn=>btn.onclick=()=>{
      const ok=+btn.dataset.v===ans; if(ok)score++;
      document.getElementById('fb').innerHTML=`<div class="explain">${ok?'✅ أحسنت!':'❌ الخرج الصحيح '+ans}</div><button class="btn orange" id="next">التالي</button>`;
      document.getElementById('next').onclick=render;
    });
  }
  render();
}

/* ---------- مساعد المقرر ---------- */
const norm = s => s.toLowerCase().replace(/[ً-ٰٟ]/g,'').replace(/[إأآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/ؤ/g,'و').replace(/ئ/g,'ي');
async function assistantPage(gi){
  show('مساعد المقرر',`<p class="hint">ابحث بكلمة أو عبارة في ملخصات ${gi!==undefined?GRADES[gi].name:'الصفوف الثلاثة'}، وستظهر لك الفقرات كما هي في الملخص.</p>
   <input type="text" id="q" placeholder="مثال: تعريف المكدس">
   <button class="btn" id="search">بحث</button><div id="results"></div>`);
  assistantIndex = assistantIndex || await loadJson('data/assistant-index.json');
  const doSearch=()=>{
    const q=document.getElementById('q').value.trim(); if(!q)return;
    const words=norm(q).split(/\s+/).filter(w=>w.length>1);
    const scored=assistantIndex.filter(s=>gi===undefined||s.grade===gi+1).map(s=>{
      const t=norm(s.title+' '+s.text); let sc=0;
      words.forEach(w=>{ if(norm(s.title).includes(w))sc+=3; sc+=(t.split(w).length-1); });
      return {s,sc};
    }).filter(x=>x.sc>0).sort((a,b)=>b.sc-a.sc).slice(0,12);
    document.getElementById('results').innerHTML = scored.length ? scored.map(({s})=>{
      let text=esc(s.text);
      words.forEach(w=>{ try{ text=text.replace(new RegExp('('+w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+')','gi'),'<mark>$1</mark>'); }catch(e){} });
      return `<div class="result"><b>${esc(s.unit)}</b> — ${esc(s.title)}<br>${text}</div>`;
    }).join('') : '<div class="explain">لم أجد نتائج. جرّب كلمات أبسط أو كلمة واحدة.</div>';
  };
  document.getElementById('search').onclick=doSearch;
  document.getElementById('q').addEventListener('keydown',e=>{if(e.key==='Enter')doSearch();});
}

/* ---------- المحررات ---------- */
function insertAtCursor(ta, text){
  const s=ta.selectionStart, e=ta.selectionEnd;
  const bar=text.indexOf('|');
  const clean=bar>=0 ? text.slice(0,bar)+text.slice(bar+1) : text;
  ta.value = ta.value.slice(0,s)+clean+ta.value.slice(e);
  ta.focus(); ta.selectionStart=ta.selectionEnd=s+(bar>=0?bar:clean.length);
}
const cmdLabel = c => typeof c==='string' ? c : c.label;
const cmdText = c => typeof c==='string' ? c : c.snippet;
function codeEditorPage(kind){
  const conf = kind==='cpp'
    ? {title:'محرر C++', interp:window.CppInterp, examples:window.CppExamples||[], commands:window.CppCommands||[], store:'manasat-cpp'}
    : {title:'محرر Pascal', interp:window.PascalInterp, examples:window.PascalExamples||[], commands:window.PascalCommands||[], store:'manasat-pascal'};
  show(conf.title,`
   ${conf.examples.length?`<select id="ex"><option value="">— اختر مثالًا من الكتاب —</option>${conf.examples.map((e,i)=>`<option value="${i}">${esc(e.title)}</option>`).join('')}</select>`:''}
   <textarea class="code" id="code" spellcheck="false"></textarea>
   <div class="cmdbar">${conf.commands.map((c,i)=>`<button data-cmd="${i}">${esc(cmdLabel(c))}</button>`).join('')}</div>
   <input type="text" id="stdin" dir="ltr" placeholder="المدخلات (إن طلب البرنامج إدخالًا) — افصل بينها بمسافة">
   <button class="btn orange" id="run">▶️ تشغيل</button><button class="btn ghost" id="clear">مسح</button>
   <div class="section">المخرجات</div><div class="output" id="out"></div>`);
  const ta=document.getElementById('code');
  ta.value = localStorage.getItem(conf.store) || (conf.examples[0]?conf.examples[0].code:'');
  ta.addEventListener('input',()=>localStorage.setItem(conf.store,ta.value));
  const ex=document.getElementById('ex');
  if(ex) ex.onchange=()=>{ if(ex.value!==''){ ta.value=conf.examples[+ex.value].code; localStorage.setItem(conf.store,ta.value);} };
  app.querySelectorAll('[data-cmd]').forEach(b=>b.onclick=()=>{ insertAtCursor(ta,cmdText(conf.commands[+b.dataset.cmd])); localStorage.setItem(conf.store,ta.value); });
  document.getElementById('clear').onclick=()=>{ ta.value=''; localStorage.setItem(conf.store,''); ta.focus(); };
  document.getElementById('run').onclick=()=>{
    const out=document.getElementById('out');
    if(!conf.interp){ out.className='output err'; out.textContent='المفسّر غير متاح حاليًا.'; return; }
    try{
      const r=conf.interp.run(ta.value, document.getElementById('stdin').value);
      out.className='output'+(r.error?' err':'');
      out.textContent=(r.output||'')+(r.error?((r.output?'\n':'')+r.error):'')||'(لا مخرجات)';
    }catch(e){ out.className='output err'; out.textContent=String(e&&e.message||e); }
  };
}

const HTML_COMMANDS=['<h1> </h1>','<h2> </h2>','<h3> </h3>','<p> </p>','<br>','<hr>','<b> </b>','<i> </i>','<u> </u>','<sub> </sub>','<sup> </sup>','<del> </del>','<img src="" alt="">','<a href=""> </a>','<ul> </ul>','<ol> </ol>','<li> </li>','<table border="1"> </table>','<tr> </tr>','<th> </th>','<td> </td>','align="center"','align="right"','align="left"','dir="rtl"','dir="ltr"','width=""','height=""'];
const HTML_EXAMPLES=[
 {title:'صفحة مدرستي', code:'<!DOCTYPE html>\n<html dir="rtl">\n<head><title>مدرستي</title></head>\n<body>\n<h1 align="center"><u>مدرستي</u></h1>\n<hr>\n<p align="right">أحب <b>مدرستي</b> لأنها <i>بيتي الثاني</i>.</p>\n</body>\n</html>'},
 {title:'قائمة وجدول', code:'<!DOCTYPE html>\n<html dir="rtl">\n<head><title>أنشطة</title></head>\n<body>\n<h2>أنشطة المدرسة</h2>\n<ul>\n<li>كرة القدم</li>\n<li>المسرح</li>\n</ul>\n<table border="1">\n<tr><th>اليوم</th><th>النشاط</th></tr>\n<tr><td>الأحد</td><td>رياضة</td></tr>\n</table>\n</body>\n</html>'}];
function htmlEditorPage(){
  show('محرر HTML',`
   <select id="ex"><option value="">— اختر مثالًا —</option>${HTML_EXAMPLES.map((e,i)=>`<option value="${i}">${esc(e.title)}</option>`).join('')}</select>
   <textarea class="code" id="code" spellcheck="false"></textarea>
   <div class="cmdbar">${HTML_COMMANDS.map(c=>`<button data-cmd="${esc(c)}">${esc(c)}</button>`).join('')}</div>
   <button class="btn orange" id="run">▶️ عرض النتيجة</button><button class="btn ghost" id="clear">مسح</button>
   <div class="section">المخرج في المتصفح</div><iframe class="preview" id="prev" sandbox=""></iframe>`);
  const ta=document.getElementById('code');
  ta.value=localStorage.getItem('manasat-html')||HTML_EXAMPLES[0].code;
  const run=()=>{ document.getElementById('prev').srcdoc=ta.value; };
  ta.addEventListener('input',()=>localStorage.setItem('manasat-html',ta.value));
  document.getElementById('ex').onchange=e=>{ if(e.target.value!==''){ta.value=HTML_EXAMPLES[+e.target.value].code;localStorage.setItem('manasat-html',ta.value);run();} };
  app.querySelectorAll('[data-cmd]').forEach(b=>b.onclick=()=>{ insertAtCursor(ta,b.dataset.cmd); localStorage.setItem('manasat-html',ta.value); });
  document.getElementById('clear').onclick=()=>{ta.value='';localStorage.setItem('manasat-html','');run();};
  document.getElementById('run').onclick=run;
  run();
}

function editorPage(kind){
  if(kind==='html') return htmlEditorPage();
  if(kind==='vb'){ show('محرر Visual Basic','<div id="vbRoot"></div>'); if(window.VbApp) window.VbApp.mount(document.getElementById('vbRoot')); else document.getElementById('vbRoot').innerHTML='<div class="explain">المحرر غير متاح حاليًا.</div>'; return; }
  codeEditorPage(kind);
}

home();
setTimeout(()=>{ const s=document.getElementById('splash'); s.style.opacity='0'; setTimeout(()=>s.remove(),550); },1900);
document.getElementById('splash').addEventListener('click',function(){ this.remove(); });
if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(()=>{});
