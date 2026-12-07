/* Запуск у вкладці https://water.net.ua/stats/sales (вхід виконано). Аргументи: M='YYYY-MM', THRU='YYYY-MM-DD'.
   Збирає журнал продажів (сторінки по 2000), зводить по точках і днях, відкриває кабінет і передає дані через postMessage.
   Повертає лише короткий підсумок — без сирих даних. */
async function gwSales(M,THRU){
  const MAP={"•Малоземельная•":"p01","•Урловская•":"p02","•Мишуги•":"p03","•Срибно•14":"p04","•Пчёлка•":"p05","•Пчёлка новая•":"p05","•Ахматова•22":"p06","•Корона•":"p07","•Григоренко•18-А":"p08","•Ахматова•14-Б":"p09","•Ревуцкого•9":"p10","•Ревуцкого•11А":"p11","•Ахматова•13-Д":"p12","•Леси Укр•36-Б":"p13","•ЛесиУкр•36-Б":"p13","•Тимошенко•19":"p14","•Срибно•24":"p15","•Сказка•":"p16","•Ахматова•50":"p17","Бориспільська 6":"p18","Харківське шосе 152":"p19"};
  const D=jQuery('#datatables').DataTable(), wait=()=>new Promise(r=>D.one('draw',r));
  let w=wait();D.page.len(2000).draw();await w;const pages=D.page.info().pages, P={}, miss=new Set();let n=0,first='9';
  for(let p=0;p<pages;p++){if(p){w=wait();D.page(p).draw('page');await w}
    for(const a of D.rows({page:'current'}).data().toArray()){if(a[1]<first)first=a[1];if(a[1].slice(0,7)!==M||a[1].slice(0,10)>THRU)continue;
      const pl=a[9].replace(/\(Point\)$/,''), pid=MAP[pl];if(!pid){miss.add(pl);continue}const dd=a[1].slice(8,10), o=((P[pid]=P[pid]||{})[dd]=P[pid][dd]||[0,0,0]);
      const l=+a[5]||0,s=+a[4]||0;o[0]+=l;if(a[8]==='Банківська картка')o[1]+=s;else if(a[8]==='Готівка')o[2]+=s;n++}}
  for(const v of Object.values(P))for(const k in v)v[k]=v[k].map(x=>Math.round(x*100)/100);
  if(first.slice(0,10)>M+'-01')return {error:'журнал починається з '+first+' — розширте період на сторінці'};
  const win=window.open('https://kleshv.github.io/waterlab/','wlapp');
  const res=await new Promise(r=>{const h=e=>{if(e.data&&e.data.type==='wl-sales-ok'){removeEventListener('message',h);r(e.data.n)}};addEventListener('message',h);
    let t=0;const iv=setInterval(()=>{win.postMessage({type:'wl-sales',month:M,thru:THRU,pts:P},'https://kleshv.github.io');if(++t>40){clearInterval(iv);r('timeout')}},1500);addEventListener('message',e=>{if(e.data&&e.data.type==='wl-sales-ok')clearInterval(iv)})});
  return {rows:n,points:Object.keys(P).length,saved:res,miss:[...miss]};
}
