/* WaterLab: Supabase backend, login and file download (replaces the Claude runtime) */
(function(){
  const CFG=window.WATERLAB_CONFIG||{};
  const sb=window.supabase.createClient(CFG.url,CFG.anonKey,{auth:{persistSession:true,autoRefreshToken:true}});
  window.__sb=sb;
  let session=null, readyResolve; const ready=new Promise(r=>readyResolve=r);
  const store={}, subs={}, errs={}; let loaded=false, channel=null; const names={};

  /* ---------- login screen ---------- */
  const css=`.lg-wrap{position:fixed;inset:0;z-index:50;background:#f7f8fa;display:flex;align-items:center;justify-content:center;padding:20px}
  .lg{width:100%;max-width:340px;color:#232333;font-family:var(--f-body,Arial,sans-serif)}
  .lg .logo{height:46px;width:auto;color:#3d6fc9;margin-bottom:6px}.lg .logo .hole{fill:#f7f8fa}
  .lg h1{font-size:13px;font-weight:400;color:#a9bad8;margin:0 0 22px;letter-spacing:.02em;color:#565d68}
  .lg label{display:block;font-size:12px;color:#565d68;margin:10px 0 4px}
  .lg input{width:100%;padding:10px 12px;border-radius:6px;border:1px solid #d9dde3;background:#fff;color:#232333;font:inherit;font-size:16px}
  .lg input:focus{outline:2px solid #a9bfe6;outline-offset:1px}
  .lg button{width:100%;margin-top:16px;padding:11px;border:0;border-radius:10px;background:#3d6fc9;color:#fff;font:inherit;font-weight:600;letter-spacing:.01em;cursor:pointer}
  .lg button:disabled{opacity:.6}
  .lg .lnk{background:none;color:#565d68;text-transform:none;font-weight:400;margin-top:10px;padding:6px;letter-spacing:0;text-decoration:underline}
  .lg .msg{min-height:18px;margin-top:10px;font-size:13px;color:#c23a2b}.lg .msg.ok{color:#16804a}
  .lg.ch{max-width:380px;text-align:center}
  .lg.ch .logo{height:52px;margin:0 auto 26px;display:block}
  .lg.ch h1{font-size:14px;color:#565d68;margin:0 0 26px;letter-spacing:.04em}
  .bc{display:grid;grid-template-columns:repeat(2,auto);justify-content:center;gap:36px;margin-top:6px}
  .bc button{all:unset;box-sizing:border-box;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:14px;color:#232333;font-family:var(--f-body,Arial,sans-serif);font-size:15px;font-weight:600;letter-spacing:.02em;-webkit-tap-highlight-color:transparent}
  .bc .ic{width:112px;height:112px;border-radius:30px;display:flex;align-items:center;justify-content:center;border:0;box-shadow:0 10px 24px rgba(61,111,201,.22);transition:transform .18s,box-shadow .18s,border-color .18s}
  .bc .w .ic{background:linear-gradient(150deg,#5d88d6,#3d6fc9);color:#fff}
  .bc .f .ic{background:linear-gradient(150deg,#5d88d6,#3d6fc9);color:#fff}
  .bc .ic svg{width:66px;height:66px}
  .bc button:hover .ic,.bc button:focus-visible .ic{transform:translateY(-3px);box-shadow:0 14px 30px rgba(61,111,201,.3)}
  .bc button:active .ic{transform:scale(.96)}
  .lg.ch .lnk{margin-top:34px;color:#565d68;font-size:13px}.lg.ch .lnk.out{display:flex;width:40px!important;height:40px;min-width:0;padding:0;align-self:center;justify-content:center;align-items:center;margin:40px auto 0;border:1px solid #dde3ec;border-radius:50%;background:#fff;color:#6b7482;text-decoration:none;box-shadow:0 2px 8px rgba(30,45,70,.06);cursor:pointer;transition:background .15s,box-shadow .15s,color .15s}.lg.ch .lnk.out:hover{background:#f3f6fb;box-shadow:0 3px 10px rgba(30,45,70,.1)}.lg.ch .lnk.out:active{transform:scale(.97)}.lg.ch .lnk.out svg{width:17px;height:17px;margin-left:2px}.lg.ch .lnk.out:hover{color:#c23a2b}`;
  const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
  function logoSvg(){const l=document.querySelector('header .logo');return l?l.outerHTML:''}
  function show(mode){
    let w=document.getElementById('lgw'); if(!w){w=document.createElement('div');w.id='lgw';w.className='lg-wrap';document.body.appendChild(w)}
    const forms={
      login:`<form class="lg" id="lgf" novalidate>${logoSvg()}<h1>Лабораторія води · кабінет</h1>
        <label for="lg_e">Email</label><input id="lg_e" type="email" autocomplete="username" required>
        <label for="lg_p">Пароль</label><input id="lg_p" type="password" autocomplete="current-password" required>
        <button type="submit" id="lg_b">Увійти</button><button type="button" class="lnk" id="lg_f">Забули пароль?</button><div class="msg" id="lg_m"></div></form>`,
      reset:`<form class="lg" id="lgf" novalidate>${logoSvg()}<h1>Відновлення пароля</h1>
        <label for="lg_e">Email</label><input id="lg_e" type="email" autocomplete="username" required>
        <button type="submit" id="lg_b">Надіслати посилання</button><button type="button" class="lnk" id="lg_back">Назад до входу</button><div class="msg" id="lg_m"></div></form>`,
      newpass:`<form class="lg" id="lgf" novalidate>${logoSvg()}<h1>Новий пароль</h1>
        <label for="lg_p">Новий пароль (не менше 10 символів)</label><input id="lg_p" type="password" autocomplete="new-password" required>
        <label for="lg_p2">Повторіть пароль</label><input id="lg_p2" type="password" autocomplete="new-password" required>
        <button type="submit" id="lg_b">Зберегти</button>${started?'<button type="button" class="lnk" id="lg_x">Скасувати</button>':''}<div class="msg" id="lg_m"></div></form>`};
    w.innerHTML=forms[mode]; w.hidden=false;
    const f=document.getElementById('lgf'), m=document.getElementById('lg_m'), b=document.getElementById('lg_b');
    const msg=(t,ok)=>{m.textContent=t;m.className='msg'+(ok?' ok':'')};
    (document.getElementById('lg_e')||document.getElementById('lg_p')).focus();
    const fl=document.getElementById('lg_f'); if(fl) fl.onclick=()=>show('reset');
    const fx=document.getElementById('lg_x'); if(fx) fx.onclick=()=>{w.hidden=true};
    const bk=document.getElementById('lg_back'); if(bk) bk.onclick=()=>show('login');
    f.onsubmit=async e=>{e.preventDefault();b.disabled=true;msg('');
      try{
        if(mode==='login'){const {error}=await sb.auth.signInWithPassword({email:lg_e.value.trim(),password:lg_p.value});if(error)throw error}
        if(mode==='reset'){const {error}=await sb.auth.resetPasswordForEmail(lg_e.value.trim(),{redirectTo:location.origin+location.pathname});if(error)throw error;msg('Якщо такий email є, лист із посиланням уже надіслано.',true)}
        if(mode==='newpass'){if(lg_p.value.length<10)throw {message:'Пароль має бути не менше 10 символів.'};const p2=document.getElementById('lg_p2');if(p2&&p2.value!==lg_p.value)throw {message:'Паролі не збігаються.'};const {error}=await sb.auth.updateUser({password:lg_p.value});if(error)throw error;msg('Пароль змінено ✓',true);setTimeout(()=>{w.hidden=true},1200);start()}
      }catch(err){msg(/Invalid login/i.test(err.message||'')?'Невірний email або пароль.':(err.message||'Не вийшло, спробуйте ще раз.'))}
      b.disabled=false};
  }
  const ss={get(k){try{return sessionStorage.getItem(k)}catch(_){return null}},set(k,v){try{sessionStorage.setItem(k,v)}catch(_){}},del(k){try{sessionStorage.removeItem(k)}catch(_){}}};
  const IS_F=/filters\.html$/.test(location.pathname);
  function chooseBase(){return new Promise(res=>{
    let w=document.getElementById('lgw'); if(!w){w=document.createElement('div');w.id='lgw';w.className='lg-wrap';document.body.appendChild(w)}
    const drop='<svg viewBox="0 0 48 48"><defs><linearGradient id="wac" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4f9ff"/><stop offset="1" stop-color="#9cc9f4"/></linearGradient><linearGradient id="whc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#bcdcfa"/></linearGradient><linearGradient id="wdc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9ad8ff"/><stop offset="1" stop-color="#2f8fe8"/></linearGradient></defs><rect x="3" y="40.5" width="20" height="5.5" rx="1.8" fill="url(#wac)"/><path d="M13.5 41V21L29 11" fill="none" stroke="url(#wac)" stroke-width="6.4" stroke-linejoin="round"/><circle cx="13.5" cy="21" r="5" fill="url(#whc)"/><circle cx="13.5" cy="21" r="2.6" fill="#3d82d6"/><rect x="28" y="2.5" width="17" height="10.5" rx="3" fill="url(#whc)"/><rect x="33" y="13" width="7.5" height="4.2" rx="1.2" fill="#d5e9fc"/><path d="M36.75 20.5c-2.8 3.6-5.9 7.4-5.9 11a5.9 5.9 0 0 0 11.8 0c0-3.6-3.1-7.4-5.9-11z" fill="url(#wdc)"/><path d="M34.2 30.5c-.2 1.8.6 3.4 2 4.2" fill="none" stroke="#e6f6ff" stroke-width="1.3" stroke-linecap="round" opacity=".8"/></svg>';
    const filt='<svg viewBox="0 0 48 48"><defs><linearGradient id="fac" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#cfe3fb"/></linearGradient><linearGradient id="fbc" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e6f1fe"/><stop offset="1" stop-color="#9cc9f4"/></linearGradient><linearGradient id="fcc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9ad8ff"/><stop offset="1" stop-color="#2f8fe8"/></linearGradient></defs><rect x="6" y="8" width="36" height="9" rx="4.5" fill="url(#fac)"/><rect x="6" y="19.5" width="36" height="9" rx="4.5" fill="url(#fbc)"/><rect x="6" y="31" width="36" height="9" rx="4.5" fill="url(#fcc)"/><path d="M11 34.2h14" stroke="#e6f6ff" stroke-width="1.6" stroke-linecap="round" opacity=".8"/></svg>';
    w.innerHTML=`<div class="lg ch">${logoSvg()}<div class="bc">
      <button type="button" class="w" data-b="w"><span class="ic">${drop}</span>Вода</button>
      <button type="button" class="f" data-b="f"><span class="ic">${filt}</span>Фільтри</button></div>
      <button type="button" class="lnk out" id="lg_out" title="Вийти з облікового запису" aria-label="Вийти з облікового запису"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/></svg></button></div>`;
    w.hidden=false;
    w.querySelector('[data-b=w]').onclick=()=>{ss.set('wlBase','w');if(location.search)history.replaceState(null,'',location.pathname);showWait();res()};
    w.querySelector('[data-b=f]').onclick=()=>{ss.set('wlBase','f');location.href='filters.html'};
    document.getElementById('lg_out').onclick=async()=>{ss.del('wlBase');await sb.auth.signOut();location.href='./'};
  })}
  function hideLogin(){const w=document.getElementById('lgw');if(w)w.hidden=true}

  /* ---------- data ---------- */
  function emit(col){const docs=Object.entries(store[col]||{}).map(([id,d])=>({id,data:()=>d}));(subs[col]||[]).forEach(cb=>cb({docs,metadata:{fromCache:false,hasPendingWrites:false}}))}
  async function loadAll(){
    const page=1000;const ONLY=window.WL_ONLY;
    const get=(from,cnt)=>{let q=sb.from('docs').select('col,id,data',cnt?{count:'exact'}:undefined);if(ONLY)q=q.in('col',ONLY);return q.order('col').order('id').range(from,from+page-1)};
    const put=data=>{for(const r of data){(store[r.col]=store[r.col]||{})[r.id]=r.data}};
    /* перша сторінка + загальна кількість, решта сторінок — паралельно */
    const first=await get(0,true);if(first.error)throw first.error;put(first.data);
    const total=first.count??first.data.length;const rest=[];for(let f=page;f<total;f+=page)rest.push(get(f));
    for(const r of await Promise.all(rest)){if(r.error)throw r.error;put(r.data)}
    {let f=Math.max(page,Math.ceil(total/page)*page);for(;;){const r=await get(f);if(r.error)throw r.error;put(r.data);if(r.data.length<page)break;f+=page}}
    if(role==='accountant'){const {data:a,error:ae}=await sb.rpc('acct_data');if(ae)throw ae;for(const r of a||[]){(store[r.col]=store[r.col]||{})[r.id]=r.data}}
    if(role==='tech'&&!ONLY){const {data:a,error:ae}=await sb.rpc('tech_data');if(ae)throw ae;for(const r of a||[]){(store[r.col]=store[r.col]||{})[r.id]=r.data}}
    try{const {data:u}=await sb.from('allowed_users').select('email,name');(u||[]).forEach(x=>names[x.email.toLowerCase()]=x.name)}catch(_){}
    loaded=true;Object.keys(subs).forEach(emit);
    channel=sb.channel('docs-live').on('postgres_changes',{event:'*',schema:'public',table:'docs'},p=>{
      const r=p.new&&p.new.col?p.new:p.old; if(!r||!r.col)return; if(ONLY&&!ONLY.includes(r.col))return;
      if(p.eventType==='DELETE'){if(store[r.col])delete store[r.col][r.id]} else {(store[r.col]=store[r.col]||{})[r.id]=p.new.data}
      emit(r.col)}).subscribe();
  }
  function ref(col,id){
    return {id,path:col+'/'+id,
      async set(data){if(role==='tech'&&col!=='svc'&&col!=='mread'&&!col.startsWith('f_'))throw {code:'invalid_argument',message:'Немає прав'};
        if(role==='accountant'&&!ACCT_COLS.includes(col)){(store[col]=store[col]||{})[id]=data;emit(col);return}
        const {error}=await sb.from('docs').upsert({col,id,data});if(error)throw {code:error.code==='42501'?'invalid_argument':'unavailable',message:error.message};(store[col]=store[col]||{})[id]=data;emit(col)},
      async update(data){const cur=(store[col]||{})[id];if(!cur)throw {code:'invalid_argument',message:'not found'};return this.set({...cur,...data})},
      async delete(){if((role==='accountant'&&!ACCT_COLS.includes(col))||(role==='tech'&&col!=='svc'&&!col.startsWith('f_')))throw {code:'invalid_argument',message:'Немає прав'};
        const {error}=await sb.from('docs').delete().eq('col',col).eq('id',id);if(error)throw {code:'unavailable',message:error.message};if(store[col])delete store[col][id];emit(col)}};
  }
  const rid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
  const db={collection:col=>({path:col,doc:id=>ref(col,id||rid()),onSnapshot(cb,err){(subs[col]=subs[col]||[]).push(cb);(errs[col]=errs[col]||[]).push(err);if(loaded)setTimeout(()=>emit(col),0);return()=>{subs[col]=(subs[col]||[]).filter(x=>x!==cb)}}}),
    doc:path=>{const [c,i]=path.split('/');return ref(c,i)}};

  /* ---------- user ---------- */
  const user={can:async()=>true,id:async()=>session&&session.user.email,
    profiles:async ids=>Object.fromEntries(ids.map(i=>[i,{name:names[String(i||'').toLowerCase()]||String(i||'').split('@')[0]}]))};

  /* ---------- downloads ---------- */
  const downloads={save:async({filename,data})=>{const blob=data instanceof Blob?data:new Blob([data]);const u=URL.createObjectURL(blob);const a=document.createElement('a');a.href=u;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000);return {status:'saved'}}};

  /* ---------- фото лічильників (Storage, приватний бакет meters) ---------- */
  const urlCache={};
  window.wlStore={
    async up(path,blob){const {error}=await sb.storage.from('meters').upload(path,blob,{contentType:blob.type||'image/jpeg',upsert:false});if(error)throw error;return path},
    async del(paths){if(!paths.length)return;const {error}=await sb.storage.from('meters').remove(paths);if(error)throw error},
    async ocr(body){const {data,error}=await sb.functions.invoke('meter-ocr',{body});if(error)throw error;return data},
    async actOcr(body){const {data,error}=await sb.functions.invoke('act-ocr',{body});if(error)throw error;return data},
    async url(path){const c=urlCache[path];if(c&&c.t>Date.now())return c.u;const {data,error}=await sb.storage.from('meters').createSignedUrl(path,3600);if(error)throw error;urlCache[path]={u:data.signedUrl,t:Date.now()+3000e3};return data.signedUrl}};
  window.claude={use:async n=>{await ready;return n==='db'?db:n==='user'?user:n==='downloads'?downloads:null}};

  /* ---------- logout button ---------- */
  function addLogout(){if(document.getElementById('logoutBtn'))return;const row=document.querySelector('header .hrow');if(!row)return;
    const b=document.createElement('button');b.id='logoutBtn';b.type='button';b.className='btn sm';b.textContent='Вийти';b.title=session?session.user.email:'';
    b.onclick=async()=>{ss.del('wlBase');await sb.auth.signOut();location.href='./'};row.appendChild(b)}


  /* ---------- auto-update: GitHub Pages caches pages ~10 min ---------- */
  (function(){
    const meta=document.querySelector('meta[name=wl-build]'); if(!meta)return; const mine=meta.content; let shown=false;
    async function check(){ if(shown)return;
      try{const r=await fetch(location.pathname+'?_='+Date.now(),{cache:'reload'});const t=await r.text();
        const m=/name="wl-build" content="([^"]+)"/.exec(t);
        if(m&&m[1]!==mine){shown=true;
          const busy=document.querySelector('#modal .sheet');
          if(!busy){location.reload();return}
          const b=document.createElement('button');b.type='button';b.textContent='Є нова версія — оновити';
          b.style.cssText='position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:9998;background:#11233f;color:#fff;border:0;border-radius:20px;padding:10px 18px;font:inherit;box-shadow:0 4px 14px rgba(0,0,0,.25);cursor:pointer';
          b.onclick=()=>location.reload();document.body.appendChild(b)}}catch(_){}
    }
    setTimeout(check,3000); setInterval(check,120000);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)check()});
  })();
  let started=false, role='owner'; const ACCT_COLS=['points','util','pay','tariffs','radj','expreq','mread'];
  function denied(email){const d=document.createElement('div');
    d.style.cssText='position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;background:#f4f8fc;font-family:Arimo,Arial,sans-serif';
    d.innerHTML='<div style="max-width:380px;background:#fff;border-radius:12px;padding:24px;box-shadow:0 4px 20px rgba(17,35,63,.12);color:#11233f"><b style="font-size:18px">Немає доступу</b><p style="margin:12px 0 18px;line-height:1.45">Обліковий запис <b></b> ще не додано до списку доступу WaterLab. Попросіть Влада додати його й потім оновіть сторінку.</p><button type="button" style="background:#11233f;color:#fff;border:0;border-radius:8px;padding:10px 16px;font:inherit;cursor:pointer">Вийти</button></div>';
    d.querySelector('p b').textContent=email||'';d.querySelector('button').onclick=async()=>{await sb.auth.signOut();location.reload()};document.body.appendChild(d)}
  function showWait(){let w=document.getElementById('lgw');if(!w){w=document.createElement('div');w.id='lgw';w.className='lg-wrap';document.body.appendChild(w)}w.hidden=false;w.innerHTML=`<div class="lg ch">${logoSvg()}<p style="text-align:center;margin:18px 0 6px;opacity:.75">Завантаження…</p></div>`}
  async function start(){if(started)return;started=true;showWait();addLogout();
    try{const {data:ok,error}=await sb.rpc('is_allowed');if(!error&&ok===false){denied(session&&session.user.email);return}}catch(_){}
    try{const {data:r}=await sb.rpc('my_role');role=r||'owner'}catch(_){}
    window.WL_ROLE=role;
    if(IS_F)ss.set('wlBase','f');
    else if(role!=='accountant'){const ch=/[?&]choose/.test(location.search);
      if(!ch&&ss.get('wlBase')==='f'){location.replace('filters.html');return}
      if(ch||!ss.get('wlBase'))await chooseBase()}
    try{await loadAll()}catch(e){Object.values(errs).flat().forEach(f=>f&&f({code:'unavailable',message:e.message}))}
    hideLogin();
    window.WL_NAME=names[((session&&session.user.email)||'').toLowerCase()]||'';window.WL_NAMES=names;
    readyResolve()}
  sb.auth.onAuthStateChange((ev,s)=>{session=s;if(ev==='PASSWORD_RECOVERY'){show('newpass');return}if(s&&ev!=='SIGNED_OUT')start()});
  sb.auth.getSession().then(({data})=>{session=data.session;if(location.hash.includes('type=recovery'))return;if(session)start();else show('login')});
})();
