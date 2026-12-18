/* app.js —— SPMO 动量监控台（本地实时版）
   数据来自本机 server.py 的 /api/snapshot，每 60 秒读取一次；这里只负责画图和交互。 */
(function(){
'use strict';
/* 演示模式：GitHub Pages 上没有 Python 服务，改读 tools/build_demo.py 导出的静态快照 */
const DEMO=!!window.SPMO_DEMO;
const API={snap:DEMO?'data/snapshot.json':'/api/snapshot'};
let demoStocks=null;
/* 个股详情：实时版请求 /api/stock/代码；演示版一次读入 data/stocks.json（所有个股打包在一个文件里） */
async function fetchStock(t){
  if(!DEMO){const r=await fetch('/api/stock/'+encodeURIComponent(t),{cache:'no-store'});const j=await r.json().catch(()=>({error:'返回格式错误'}));return{ok:r.ok,status:r.status,j};}
  if(!demoStocks){const r=await fetch('data/stocks.json');demoStocks=await r.json();}
  const j=demoStocks[t];return j?{ok:true,status:200,j}:{ok:false,status:404,j:{error:'演示快照里没有 '+t+' 的详情'}};
}
const $=(s,el=document)=>el.querySelector(s);
const $$=(s,el=document)=>Array.from(el.querySelectorAll(s));
const SVGNS='http://www.w3.org/2000/svg';
function svgEl(tag,attrs,children){const e=document.createElementNS(SVGNS,tag);if(attrs)for(const k in attrs)e.setAttribute(k,attrs[k]);if(children)children.forEach(c=>e.appendChild(c));return e;}
function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;}
function gradDef(id){const d=svgEl('defs');const g=svgEl('linearGradient',{id,x1:0,y1:0,x2:0,y2:1});g.appendChild(svgEl('stop',{offset:'0%','stop-color':'var(--accent)','stop-opacity':'.22'}));g.appendChild(svgEl('stop',{offset:'100%','stop-color':'var(--accent)','stop-opacity':'0'}));d.appendChild(g);return d;}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const sign=v=>v>0?'+':v<0?'−':'';
const fmtPct=(v,d=2)=>v==null?'—':sign(v)+Math.abs(v).toFixed(d)+'%';
const fmtSigned=(v,d=2)=>v==null?'—':sign(v)+Math.abs(v).toFixed(d);
const fmtNum=(v,d=2)=>v==null?'—':v.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const compact=v=>v==null?'—':v>=1e9?(v/1e9).toFixed(2)+'B':v>=1e6?(v/1e6).toFixed(2)+'M':v>=1e3?(v/1e3).toFixed(1)+'K':String(Math.round(v));
const pad2=n=>String(n).padStart(2,'0');
const dirCls=v=>v>0.0001?'up':v<-0.0001?'dn':'flat';
const empty=(box,text)=>box.replaceChildren(el('div','empty',text||'暂无数据'));

/* ---------- 数据（由快照填充） ---------- */
const SECTORS={IT:'信息技术',FIN:'金融',IND:'工业',CD:'可选消费',COM:'通信服务',HC:'医疗保健',CS:'必需消费',UT:'公用事业',EN:'能源',MAT:'材料',RE:'房地产',OTH:'其他'};
const N_SESSION=390;
let SPX_W={},H=[],byWeight=[],WSUM=0,META={},MARKET={code:'off',label:'—'},intra=[],DAILY=[],DATES=[],ALERTS=[],hasData=false;
let MKT={},NEWS=[],PF={},COMM={},COMM_EN={},ATTR={},attrWin='d21',newsFilter='all';
const EN=()=>!!(window.I18N&&window.I18N.lang==='en');
/* 解读文字：英文界面用服务器生成的英文版，没有时退回中文（随后由 i18n.js 按词典翻译） */
const C=()=>(EN()&&COMM_EN&&COMM_EN.market)?COMM_EN:COMM;
let ROT={},rotWin='d21',rotSet='styles';
const ETF={prevClose:null,last:null,chg:null,spy:0,open:null,high:null,low:null,vol:null,avgVol:null,aum:null,expense:null,rsi:null};
const S={conv:'us',range:'1M',metric:'day',paused:false};

function applySnapshot(s){
  META=s.meta||{};MARKET=s.market||MARKET;SPX_W=s.spx_sectors||{};
  H=(s.holdings||[]).filter(h=>h.px!=null).map(h=>Object.assign({},h,{spark:(h.spark||[]).filter(v=>v!=null)}));
  byWeight=H.slice().sort((a,b)=>b.w-a.w);WSUM=H.reduce((a,h)=>a+h.w,0);
  Object.assign(ETF,s.etf||{});if(ETF.spy==null)ETF.spy=0;
  intra=(s.intraday||[]).filter(p=>p[1]!=null).map(p=>({i:p[0],spmo:p[1],spy:p[2]==null?0:p[2]}));
  const dd=s.daily||{dates:[],spmo:[],spy:[]};DATES=[];DAILY=[];
  (dd.dates||[]).forEach((d,i)=>{const a=dd.spmo[i],b=(dd.spy||[])[i];if(a==null||b==null)return;DATES.push(new Date(d+'T00:00:00'));DAILY.push({spmo:a,spy:b});});
  ALERTS=s.alerts||[];MKT=s.market_overview||{};NEWS=s.news||[];PF=s.portfolio||{};COMM=s.commentary||{};COMM_EN=s.commentary_en||{};ATTR=s.attribution||{};ROT=s.rotation||{};hasData=true;
}
const minLabel=i=>{const m=570+i;return pad2(Math.floor(m/60))+':'+pad2(m%60);};
const RANGE_DAYS={'5D':5,'1M':21,'3M':63,'1Y':251};
const dateLabel=d=>pad2(d.getMonth()+1)+'/'+pad2(d.getDate());
function rangeSeries(){
  if(S.range==='1D')return intra.map(p=>({lab:minLabel(p.i),spmo:100*(1+p.spmo/100),spy:100*(1+p.spy/100)}));
  if(DAILY.length<2)return[];
  let k;
  if(S.range==='YTD'){const y=new Date().getFullYear();let f=DATES.findIndex(d=>d.getFullYear()===y);if(f<1)f=Math.max(1,DATES.length-21);k=DATES.length-f+1;}
  else k=RANGE_DAYS[S.range]+1;
  k=Math.min(k,DAILY.length);
  const sl=DAILY.slice(-k),ds=DATES.slice(-k),b=sl[0];
  return sl.map((d,i)=>({lab:dateLabel(ds[i]),spmo:d.spmo/b.spmo*100,spy:d.spy/b.spy*100}));
}
const METRIC_NAME={day:'今日涨跌',range:'区间涨跌',rel:'相对 SPY',mom:'动量得分',hi52:'距 52 周高'};
function rangeReturn(h){switch(S.range){case '1D':return h.chg;case '5D':return h.r5;case '1M':return h.r1m;case '3M':return h.r3m;case 'YTD':return h.ytd;default:return h.r1y;}}
function metricValue(h){let v;switch(S.metric){case 'day':v=h.chg;break;case 'range':v=rangeReturn(h);break;case 'rel':v=h.chg==null?null:h.chg-ETF.spy;break;case 'mom':v=h.mom;break;default:v=h.hi52;}return v==null?null:v;}
const DIV_T=[0.25,0.75,1.5,2.5,4];
const RANGE_K={'1D':1,'5D':2,'1M':3,'3M':5,'YTD':8,'1Y':9};
function levelClass(h){
  const v=metricValue(h);if(v==null)return 'lv-0';
  if(S.metric==='mom'){return 'sq-'+clamp(Math.floor((v+0.5)/0.72)+1,1,6);}
  if(S.metric==='hi52'){const a=-v,t=[1,4,8,14,20];let i=0;while(i<5&&a>t[i])i++;return i===0?'lv-0':'lv-dn-'+i;}
  const k=S.metric==='range'?RANGE_K[S.range]:1;const a=Math.abs(v);let i=0;while(i<5&&a>DIV_T[i]*k)i++;
  return i===0?'lv-0':(v>0?'lv-up-':'lv-dn-')+i;
}
function metricText(h){const v=metricValue(h);if(v==null)return '—';return S.metric==='mom'?sign(v)+Math.abs(v).toFixed(2)+'σ':fmtPct(v,1);}

/* ---------- 提示框 ---------- */
const tip=$('#tip');
function tipRow(label,value,keyCls){const r=el('div','t-r');const l=el('span');if(keyCls!==undefined){const k=el('i','key'+(keyCls?' '+keyCls:''));l.appendChild(k);}l.appendChild(document.createTextNode(label));const b=el('b',null,value);r.append(l,b);return r;}
function showTip(build,x,y){tip.replaceChildren();build(tip);tip.hidden=false;placeTip(x,y);}
function placeTip(x,y){const w=tip.offsetWidth,h=tip.offsetHeight;let left=x+14,top=y+14;if(left+w>window.innerWidth-8)left=x-w-14;if(top+h>window.innerHeight-8)top=y-h-14;if(left<4)left=4;if(top<4)top=4;tip.style.left=left+'px';tip.style.top=top+'px';}
function hideTip(){tip.hidden=true;}
function holdingTip(h){return box=>{
  const hd=el('div','t-h');hd.append(el('span',null,h.t+' · '+h.n),el('span',dirCls(h.chg),fmtPct(h.chg)));box.appendChild(hd);
  box.appendChild(el('div','t-s',SECTORS[h.s]+' · 权重 '+h.w.toFixed(2)+'%'));
  box.append(tipRow('价格','$'+fmtNum(h.px)),tipRow('今日贡献',fmtSigned(h.w*h.chg,1)+' bp'),tipRow('区间 '+S.range,fmtPct(rangeReturn(h),1)),tipRow('相对 SPY（今日）',fmtSigned(h.chg-ETF.spy,2)+' pp'),tipRow('动量 z 值',h.mom==null?'—':sign(h.mom)+Math.abs(h.mom).toFixed(2)+'σ'),tipRow('距 52 周高',fmtPct(h.hi52,1)),tipRow('量比（30 日）',h.volr==null?'—':h.volr.toFixed(2)+'×'));
};}

/* ---------- 树图算法 ---------- */
function squarify(items,x,y,w,h){
  const total=items.reduce((s,i)=>s+i.value,0);if(total<=0||w<=0||h<=0)return[];
  const scale=w*h/total;const list=items.map(i=>Object.assign({},i,{area:i.value*scale}));
  const out=[];let row=[];let rx=x,ry=y,rw=w,rh=h;
  const worst=(r,len)=>{const s=r.reduce((a,b)=>a+b.area,0);let mx=0,mn=Infinity;r.forEach(i=>{mx=Math.max(mx,i.area);mn=Math.min(mn,i.area);});if(s===0||len===0||mn===0)return Infinity;return Math.max(len*len*mx/(s*s),s*s/(len*len*mn));};
  const layout=r=>{const s=r.reduce((a,b)=>a+b.area,0);if(s<=0)return;
    if(rw>=rh){const cw=s/rh;let cy=ry;r.forEach(i=>{const ch=i.area/cw;out.push(Object.assign({},i,{x:rx,y:cy,w:cw,h:ch}));cy+=ch;});rx+=cw;rw-=cw;}
    else{const ch=s/rw;let cx=rx;r.forEach(i=>{const cw=i.area/ch;out.push(Object.assign({},i,{x:cx,y:ry,w:cw,h:ch}));cx+=cw;});ry+=ch;rh-=ch;}};
  for(const it of list){const len=Math.max(1,Math.min(rw,rh));if(row.length&&worst(row.concat([it]),len)>worst(row,len)){layout(row);row=[it];}else row.push(it);}
  if(row.length)layout(row);
  return out;
}

/* ---------- 热力图 ---------- */
const heatBox=$('#heat');const cellEls=new Map();
function buildHeat(){
  const W=heatBox.clientWidth,Hh=heatBox.clientHeight;if(!W||!Hh)return;
  heatBox.replaceChildren();cellEls.clear();
  if(!H.length){empty(heatBox,'等待持仓行情…');return;}
  const svg=svgEl('svg',{viewBox:'0 0 '+W+' '+Hh,width:W,height:Hh,class:'heat-svg','aria-label':'SPMO 持仓热力图'});
  const groups={};H.forEach(h=>{(groups[h.s]=groups[h.s]||[]).push(h);});
  const secs=Object.keys(groups).map(k=>({k,value:groups[k].reduce((a,h)=>a+h.w,0),items:groups[k].slice().sort((a,b)=>b.w-a.w)})).sort((a,b)=>b.value-a.value);
  const GAP=8;
  squarify(secs,0,0,W,Hh).forEach(r=>{
    const x=r.x+GAP/2,y=r.y+GAP/2,w=r.w-GAP,h=r.h-GAP;if(w<=4||h<=4)return;
    const g=svgEl('g',{class:'sec'});
    g.appendChild(svgEl('rect',{x,y,width:w,height:h,rx:12,class:'sec-bg'}));
    let top=y+4,hh=h-8;
    if(w>80&&h>60){const t=svgEl('text',{x:x+10,y:y+16,class:'sec-lbl'});t.textContent=SECTORS[r.k]+' '+r.value.toFixed(1)+'%';g.appendChild(t);top=y+24;hh=h-28;}
    squarify(r.items.map(it=>({value:it.w,ref:it})),x+4,top,w-8,hh).forEach(c=>{
      const cx=c.x+2,cy=c.y+2,cw=c.w-4,ch=c.h-4;if(cw<=1||ch<=1)return;
      const cg=svgEl('g',{class:'cell',tabindex:'0',role:'button'});
      cg.appendChild(svgEl('rect',{x:cx,y:cy,width:cw,height:ch,rx:7}));
      const fs=clamp(cw/5,10,17);const tkw=c.ref.t.length*fs*0.62;let vEl=null;
      if(cw>=32&&ch>=24&&tkw<=cw-10){
        const showVal=ch>=44&&cw>=54;const ty=cy+ch/2+(showVal?-2:fs*0.35);
        const tEl=svgEl('text',{x:cx+cw/2,y:ty,'text-anchor':'middle',class:'tk','font-size':fs});tEl.textContent=c.ref.t;cg.appendChild(tEl);
        if(showVal){vEl=svgEl('text',{x:cx+cw/2,y:ty+fs*0.98,'text-anchor':'middle',class:'val','font-size':Math.max(9.5,fs*0.72)});cg.appendChild(vEl);}
      }
      cg.dataset.t=c.ref.t;cellEls.set(c.ref.t,{g:cg,v:vEl});g.appendChild(cg);
    });
    svg.appendChild(g);
  });
  heatBox.appendChild(svg);paintHeat();
}
function paintHeat(){
  H.forEach(h=>{const e=cellEls.get(h.t);if(!e)return;e.g.setAttribute('class','cell '+levelClass(h));if(e.v)e.v.textContent=metricText(h);
    e.g.setAttribute('aria-label',h.t+' '+h.n+'，'+METRIC_NAME[S.metric]+' '+metricText(h)+'，权重 '+h.w.toFixed(1)+'%');});
  paintLegend();
  $('#heat-sub').textContent='面积 = 权重，颜色 = '+METRIC_NAME[S.metric]+(S.metric==='range'?'（'+S.range+'）':'')+' · 按板块分组 · '+H.length+' 只持仓，名单权重合计 '+WSUM.toFixed(1)+'%';
}
function paintLegend(){
  const lg=$('#heat-legend');lg.replaceChildren();
  const sw=el('div','sw');let labL,labR,mid=null;
  if(S.metric==='mom'){for(let i=1;i<=6;i++)sw.appendChild(el('i','sq-'+i));labL='−0.5σ';labR='+3.8σ';}
  else if(S.metric==='hi52'){for(let i=5;i>=1;i--)sw.appendChild(el('i','lv-dn-'+i));sw.appendChild(el('i','lv-0'));labL='−20% 以下';labR='接近 52 周高';}
  else{const k=S.metric==='range'?RANGE_K[S.range]:1;for(let i=5;i>=1;i--)sw.appendChild(el('i','lv-dn-'+i));sw.appendChild(el('i','lv-0'));for(let i=1;i<=5;i++)sw.appendChild(el('i','lv-up-'+i));labL='−'+(4*k)+'%';labR='+'+(4*k)+'%';mid='0';}
  lg.append(el('span','tabular',labL),sw,el('span','tabular',labR));
  if(mid)lg.appendChild(el('span',null,'中性 ±'+(0.25*(S.metric==='range'?RANGE_K[S.range]:1)).toFixed(2)+'% 以内为灰'));
  lg.appendChild(el('span',null,S.metric==='mom'?'一色渐深 = 得分越高':'颜色深浅 = 幅度，方向见符号'));
}
heatBox.addEventListener('pointermove',e=>{const c=e.target.closest('.cell');if(!c){hideTip();return;}const h=H.find(x=>x.t===c.dataset.t);if(h)showTip(holdingTip(h),e.clientX,e.clientY);});
heatBox.addEventListener('pointerleave',hideTip);
heatBox.addEventListener('focusin',e=>{const c=e.target.closest('.cell');if(!c)return;const h=H.find(x=>x.t===c.dataset.t);const b=c.getBoundingClientRect();if(h)showTip(holdingTip(h),b.left+b.width/2,b.top+b.height/2);});
heatBox.addEventListener('focusout',hideTip);
function buildHeatTable(){
  const wrap=$('#heat-table');const tb=el('table','tbl');
  const th=el('thead');th.innerHTML='<tr><th>代码</th><th>名称</th><th>板块</th><th class="num">权重</th><th class="num">价格</th><th class="num">今日</th><th class="num">区间 '+S.range+'</th><th class="num">相对 SPY</th><th class="num">动量 z</th><th class="num">距 52 周高</th></tr>';
  const body=el('tbody');
  byWeight.forEach(h=>{const tr=el('tr');tr.dataset.t=h.t;
    [['tk',h.t],['nm',h.n],['',SECTORS[h.s]],['num',h.w.toFixed(2)+'%'],['num',fmtNum(h.px)],['num '+dirCls(h.chg),fmtPct(h.chg)],['num '+dirCls(rangeReturn(h)),fmtPct(rangeReturn(h),1)],['num '+dirCls(h.chg-ETF.spy),fmtSigned(h.chg-ETF.spy,2)],['num',h.mom==null?'—':sign(h.mom)+Math.abs(h.mom).toFixed(2)],['num',fmtPct(h.hi52,1)]]
      .forEach(([c,v])=>{tr.appendChild(el('td',c||null,v));});
    body.appendChild(tr);});
  tb.append(th,body);wrap.replaceChildren(tb);
}

/* ---------- 条形图工具 ---------- */
function barPathH(x,y,w,h,r,side){r=Math.min(r,w/2,h/2);if(w<=0)return'';
  if(side==='right')return'M'+x+','+y+'H'+(x+w-r)+'A'+r+','+r+',0,0,1,'+(x+w)+','+(y+r)+'V'+(y+h-r)+'A'+r+','+r+',0,0,1,'+(x+w-r)+','+(y+h)+'H'+x+'Z';
  return'M'+(x+w)+','+y+'H'+(x+r)+'A'+r+','+r+',0,0,0,'+x+','+(y+r)+'V'+(y+h-r)+'A'+r+','+r+',0,0,0,'+(x+r)+','+(y+h)+'H'+(x+w)+'Z';}
function barPathV(x,y,w,h,r){r=Math.min(r,w/2,h/2);if(h<=0)return'';
  return'M'+x+','+(y+h)+'V'+(y+r)+'A'+r+','+r+',0,0,1,'+(x+r)+','+y+'H'+(x+w-r)+'A'+r+','+r+',0,0,1,'+(x+w)+','+(y+r)+'V'+(y+h)+'Z';}
function niceTicks(lo,hi,n){const span=(hi-lo)||1;const step0=span/(n-1);const p=Math.pow(10,Math.floor(Math.log10(step0)));const f=step0/p;const step=(f<1.5?1:f<3?2:f<7?5:10)*p;const start=Math.ceil(lo/step)*step;const out=[];for(let v=start;v<=hi+1e-9;v+=step)out.push(+v.toFixed(10));return out;}

/* ---------- 今日贡献度 ---------- */
function contribRows(){const items=H.map(h=>({t:h.t,c:h.w*h.chg,h})).sort((a,b)=>b.c-a.c);const pos=items.filter(i=>i.c>0).slice(0,6),neg=items.filter(i=>i.c<0).slice(-6).reverse();return pos.concat(neg);}
function renderContrib(){
  const box=$('#contrib');const W=box.clientWidth||360;const rows=contribRows();const n=rows.length;if(!n){empty(box);return;}
  const rh=24,mt=4,mb=4,Hh=mt+n*rh+mb;const cx=W/2;const half=(W-16)/2-54;
  const maxAbs=Math.max(1,...rows.map(r=>Math.abs(r.c)));const sc=v=>Math.abs(v)/maxAbs*half;
  const svg=svgEl('svg',{viewBox:'0 0 '+W+' '+Hh,width:W,height:Hh,class:'chart','aria-label':'今日贡献度'});
  svg.appendChild(svgEl('line',{x1:cx,x2:cx,y1:mt,y2:Hh-mb,class:'axis-l'}));
  rows.forEach((r,i)=>{const y=mt+i*rh+5,bh=rh-10,w=Math.max(2,sc(r.c)),up=r.c>0;
    const g=svgEl('g',{class:'brow',tabindex:'0',role:'img','aria-label':r.t+' 贡献 '+fmtSigned(r.c,1)+' bp'});g.dataset.t=r.t;
    g.appendChild(svgEl('rect',{x:0,y:y-5,width:W,height:rh,class:'hit'}));
    g.appendChild(svgEl('path',{d:barPathH(up?cx+1:cx-1-w,y,w,bh,4,up?'right':'left'),class:up?'bar-up':'bar-dn'}));
    const lbl=svgEl('text',{x:up?cx-8:cx+8,y:y+bh/2+4,'text-anchor':up?'end':'start',class:'lbl-t'});lbl.textContent=r.t;g.appendChild(lbl);
    const val=svgEl('text',{x:up?cx+w+8:cx-w-8,y:y+bh/2+4,'text-anchor':up?'start':'end',class:'val-t'});val.textContent=fmtSigned(r.c,1);g.appendChild(val);
    svg.appendChild(g);});
  box.replaceChildren(svg);
  if(!$('#contrib-table').hidden)buildContribTable();
}
$('#contrib').addEventListener('pointermove',e=>{const g=e.target.closest('.brow');if(!g){hideTip();return;}const h=H.find(x=>x.t===g.dataset.t);if(h)showTip(holdingTip(h),e.clientX,e.clientY);});
$('#contrib').addEventListener('pointerleave',hideTip);
$('#contrib').addEventListener('focusin',e=>{const g=e.target.closest('.brow');if(!g)return;const h=H.find(x=>x.t===g.dataset.t);const b=g.getBoundingClientRect();if(h)showTip(holdingTip(h),b.left+b.width/2,b.top+b.height/2);});
$('#contrib').addEventListener('focusout',hideTip);
function buildContribTable(){const wrap=$('#contrib-table');const tb=el('table','tbl');tb.innerHTML='<thead><tr><th>代码</th><th>名称</th><th class="num">权重</th><th class="num">今日</th><th class="num">贡献 (bp)</th></tr></thead>';const body=el('tbody');
  contribRows().forEach(r=>{const tr=el('tr');tr.dataset.t=r.t;[['tk',r.t],['nm',r.h.n],['num',r.h.w.toFixed(2)+'%'],['num '+dirCls(r.h.chg),fmtPct(r.h.chg)],['num '+dirCls(r.c),fmtSigned(r.c,1)]].forEach(([c,v])=>tr.appendChild(el('td',c,v)));body.appendChild(tr);});
  tb.appendChild(body);wrap.replaceChildren(tb);}

/* ---------- 板块偏离 ---------- */
function sectorRows(){const sums={};H.forEach(h=>{sums[h.s]=(sums[h.s]||0)+h.w;});const keys=new Set([...Object.keys(sums),...Object.keys(SPX_W)]);
  return Array.from(keys).map(k=>{const sp=WSUM?(sums[k]||0)/WSUM*100:0;const spx=SPX_W[k]||0;return{k,name:SECTORS[k]||k,spmo:sp,spx,act:sp-spx};}).sort((a,b)=>b.act-a.act);}
function renderSector(){
  const box=$('#sector');const W=box.clientWidth||360;const rows=sectorRows();const n=rows.length;if(!n){empty(box);return;}
  const rh=24,mt=4,mb=4,Hh=mt+n*rh+mb;const lw=72;const cx=lw+(W-lw)/2;const half=(W-lw)/2-46;
  const maxAbs=Math.max(1,...rows.map(r=>Math.abs(r.act)));const sc=v=>Math.abs(v)/maxAbs*half;
  const svg=svgEl('svg',{viewBox:'0 0 '+W+' '+Hh,width:W,height:Hh,class:'chart','aria-label':'板块主动权重'});
  svg.appendChild(svgEl('line',{x1:cx,x2:cx,y1:mt,y2:Hh-mb,class:'axis-l'}));
  rows.forEach((r,i)=>{const y=mt+i*rh+5,bh=rh-10,w=Math.max(2,sc(r.act)),ov=r.act>0;
    const g=svgEl('g',{class:'hbar',tabindex:'0',role:'img','aria-label':r.name+' 主动权重 '+fmtSigned(r.act,1)+' pp'});g.dataset.k=r.k;
    g.appendChild(svgEl('rect',{x:0,y:y-5,width:W,height:rh,class:'hit'}));
    const lbl=svgEl('text',{x:lw-10,y:y+bh/2+4,'text-anchor':'end',class:'lbl-t','font-weight':'500'});lbl.textContent=r.name;g.appendChild(lbl);
    g.appendChild(svgEl('path',{d:barPathH(ov?cx+1:cx-1-w,y,w,bh,4,ov?'right':'left'),class:ov?'bar-ov':'bar-un'}));
    const val=svgEl('text',{x:ov?cx+w+7:cx-w-7,y:y+bh/2+4,'text-anchor':ov?'start':'end',class:'val-t'});val.textContent=fmtSigned(r.act,1);g.appendChild(val);
    svg.appendChild(g);});
  box.replaceChildren(svg);
  const wrap=$('#sector-table');const tb=el('table','tbl');tb.innerHTML='<thead><tr><th>板块</th><th class="num">持仓名单</th><th class="num">S&amp;P 500</th><th class="num">主动权重</th></tr></thead>';const body=el('tbody');
  rows.forEach(r=>{const tr=el('tr');[['',r.name],['num',r.spmo.toFixed(1)+'%'],['num',r.spx.toFixed(1)+'%'],['num',fmtSigned(r.act,1)+' pp']].forEach(([c,v])=>tr.appendChild(el('td',c||null,v)));body.appendChild(tr);});
  tb.appendChild(body);wrap.replaceChildren(tb);
}
$('#sector').addEventListener('pointermove',e=>{const g=e.target.closest('.hbar');if(!g){hideTip();return;}const r=sectorRows().find(x=>x.k===g.dataset.k);if(r)showTip(b=>{const hd=el('div','t-h');hd.append(el('span',null,r.name),el('span',null,fmtSigned(r.act,1)+' pp'));b.appendChild(hd);b.append(tipRow('持仓名单权重',r.spmo.toFixed(1)+'%'),tipRow('S&P 500 权重',r.spx.toFixed(1)+'%'),tipRow('主动权重',fmtSigned(r.act,1)+' pp'));},e.clientX,e.clientY);});
$('#sector').addEventListener('pointerleave',hideTip);

/* ---------- 日内走势 ---------- */
function renderIntraday(){
  const box=$('#intraday');const W=box.clientWidth||600,Hh=240;const m={t:16,r:66,b:24,l:10};const n=intra.length;
  if(n<2||ETF.prevClose==null){empty(box,'等待行情…');return;}
  let lo=0,hi=0;intra.forEach(d=>{lo=Math.min(lo,d.spmo,d.spy);hi=Math.max(hi,d.spmo,d.spy);});const pad=(hi-lo)*0.15||0.2;lo-=pad;hi+=pad;
  const px=i=>m.l+i/(N_SESSION-1)*(W-m.l-m.r);const py=v=>m.t+(hi-v)/(hi-lo)*(Hh-m.t-m.b);
  const svg=svgEl('svg',{viewBox:'0 0 '+W+' '+Hh,width:W,height:Hh,class:'chart','aria-label':'SPMO 日内走势'});
  svg.appendChild(gradDef('grad-intraday'));
  niceTicks(lo,hi,5).forEach(v=>{const y=py(v);svg.appendChild(svgEl('line',{x1:m.l,x2:W-m.r,y1:y,y2:y,class:Math.abs(v)<1e-9?'axis-l':'grid-l'}));const t=svgEl('text',{x:W-m.r+8,y:y+4,class:'axis-t'});t.textContent=fmtPct(v,2);svg.appendChild(t);});
  [0,90,180,270,360].forEach(i=>{const t=svgEl('text',{x:px(i),y:Hh-6,class:'axis-t','text-anchor':i===0?'start':'middle'});t.textContent=minLabel(i);svg.appendChild(t);});
  const tc=svgEl('text',{x:px(389),y:Hh-6,class:'axis-t','text-anchor':'end'});tc.textContent='16:00';svg.appendChild(tc);
  const pc=svgEl('text',{x:m.l+2,y:py(0)-5,class:'axis-t'});pc.textContent='昨收 '+fmtNum(ETF.prevClose);svg.appendChild(pc);
  const pathOf=key=>intra.map((d,j)=>(j?'L':'M')+px(d.i).toFixed(1)+','+py(d[key]).toFixed(1)).join('');
  const last=intra[n-1];
  svg.appendChild(svgEl('path',{d:pathOf('spmo')+'L'+px(last.i).toFixed(1)+','+py(lo).toFixed(1)+'L'+px(intra[0].i).toFixed(1)+','+py(lo).toFixed(1)+'Z',fill:'url(#grad-intraday)'}));
  svg.appendChild(svgEl('path',{d:pathOf('spy'),class:'ln ln-ctx'}));
  svg.appendChild(svgEl('path',{d:pathOf('spmo'),class:'ln ln-spmo'}));
  svg.appendChild(svgEl('circle',{cx:px(last.i),cy:py(last.spmo),r:4.5,class:'mk mk-spmo'}));
  const tag=svgEl('g',{class:'tag'});const ty=clamp(py(last.spmo),m.t+8,Hh-m.b-8);tag.appendChild(svgEl('rect',{x:W-m.r+2,y:ty-10,width:m.r-4,height:20,rx:6}));const tt=svgEl('text',{x:W-m.r+2+(m.r-4)/2,y:ty+4,'text-anchor':'middle'});tt.textContent=fmtNum(ETF.prevClose*(1+last.spmo/100));tag.appendChild(tt);svg.appendChild(tag);
  const cross=svgEl('g',{visibility:'hidden'});const cl=svgEl('line',{y1:m.t,y2:Hh-m.b,class:'cross'});const c1=svgEl('circle',{r:4,class:'mk mk-spmo'});const c2=svgEl('circle',{r:3.5,class:'mk mk-ctx'});cross.append(cl,c1,c2);svg.appendChild(cross);
  const hit=svgEl('rect',{x:m.l,y:m.t,width:W-m.l-m.r,height:Hh-m.t-m.b,class:'hit'});svg.appendChild(hit);
  hit.addEventListener('pointermove',e=>{const b=svg.getBoundingClientRect();const x=(e.clientX-b.left)*(W/b.width);const mm=(x-m.l)/(W-m.l-m.r)*(N_SESSION-1);
    let d=intra[0];for(const p of intra){if(Math.abs(p.i-mm)<Math.abs(d.i-mm))d=p;}const X=px(d.i);
    cl.setAttribute('x1',X);cl.setAttribute('x2',X);c1.setAttribute('cx',X);c1.setAttribute('cy',py(d.spmo));c2.setAttribute('cx',X);c2.setAttribute('cy',py(d.spy));cross.setAttribute('visibility','visible');
    showTip(bx=>{const hd=el('div','t-h');hd.append(el('span',null,minLabel(d.i)+' ET'));bx.appendChild(hd);bx.append(tipRow('SPMO  $'+fmtNum(ETF.prevClose*(1+d.spmo/100)),fmtPct(d.spmo),''),tipRow('SPY',fmtPct(d.spy),'ctx'));},e.clientX,e.clientY);});
  hit.addEventListener('pointerleave',()=>{cross.setAttribute('visibility','hidden');hideTip();});
  box.replaceChildren(svg);
}

/* ---------- 相对表现与回撤 ---------- */
function renderPerf(){
  const box=$('#perf');const W=box.clientWidth||600,Hh=232;const m={t:14,r:52,b:24,l:10};const data=rangeSeries();const n=data.length;
  if(n<2){empty(box,'暂无数据');$('#dd').replaceChildren();$('#perf-legend').replaceChildren();return;}
  let lo=Infinity,hi=-Infinity;data.forEach(d=>{lo=Math.min(lo,d.spmo,d.spy);hi=Math.max(hi,d.spmo,d.spy);});const pad=(hi-lo)*0.12||1;lo-=pad;hi+=pad;
  const px=i=>m.l+i/Math.max(1,n-1)*(W-m.l-m.r);const py=v=>m.t+(hi-v)/(hi-lo)*(Hh-m.t-m.b);
  const svg=svgEl('svg',{viewBox:'0 0 '+W+' '+Hh,width:W,height:Hh,class:'chart','aria-label':'SPMO 与 SPY 相对表现'});
  niceTicks(lo,hi,5).forEach(v=>{const y=py(v);svg.appendChild(svgEl('line',{x1:m.l,x2:W-m.r,y1:y,y2:y,class:Math.abs(v-100)<1e-9?'axis-l':'grid-l'}));const t=svgEl('text',{x:W-m.r+8,y:y+4,class:'axis-t'});t.textContent=v.toFixed(0);svg.appendChild(t);});
  const xtN=Math.min(6,n);for(let j=0;j<xtN;j++){const i=Math.round(j/(xtN-1)*(n-1));const t=svgEl('text',{x:px(i),y:Hh-6,class:'axis-t','text-anchor':j===0?'start':j===xtN-1?'end':'middle'});t.textContent=data[i].lab;svg.appendChild(t);}
  const pathOf=key=>data.map((d,i)=>(i?'L':'M')+px(i).toFixed(1)+','+py(d[key]).toFixed(1)).join('');
  svg.appendChild(svgEl('path',{d:pathOf('spy'),class:'ln ln-spy'}));
  svg.appendChild(svgEl('path',{d:pathOf('spmo'),class:'ln ln-spmo'}));
  const last=data[n-1];
  svg.appendChild(svgEl('circle',{cx:px(n-1),cy:py(last.spy),r:4,class:'mk mk-spy'}));
  svg.appendChild(svgEl('circle',{cx:px(n-1),cy:py(last.spmo),r:4.5,class:'mk mk-spmo'}));
  const cross=svgEl('g',{visibility:'hidden'});const cl=svgEl('line',{y1:m.t,y2:Hh-m.b,class:'cross'});const c1=svgEl('circle',{r:4,class:'mk mk-spmo'});const c2=svgEl('circle',{r:4,class:'mk mk-spy'});cross.append(cl,c1,c2);svg.appendChild(cross);
  const hit=svgEl('rect',{x:m.l,y:m.t,width:W-m.l-m.r,height:Hh-m.t-m.b,class:'hit'});svg.appendChild(hit);
  hit.addEventListener('pointermove',e=>{const b=svg.getBoundingClientRect();const x=(e.clientX-b.left)*(W/b.width);const idx=clamp(Math.round((x-m.l)/(W-m.l-m.r)*(n-1)),0,n-1);const d=data[idx];const X=px(idx);
    cl.setAttribute('x1',X);cl.setAttribute('x2',X);c1.setAttribute('cx',X);c1.setAttribute('cy',py(d.spmo));c2.setAttribute('cx',X);c2.setAttribute('cy',py(d.spy));cross.setAttribute('visibility','visible');
    showTip(bx=>{const hd=el('div','t-h');hd.append(el('span',null,d.lab));bx.appendChild(hd);bx.append(tipRow('SPMO',d.spmo.toFixed(2),''),tipRow('SPY',d.spy.toFixed(2),'cmp'),tipRow('超额',fmtSigned(d.spmo-d.spy,2)+' pp'));},e.clientX,e.clientY);});
  hit.addEventListener('pointerleave',()=>{cross.setAttribute('visibility','hidden');hideTip();});
  box.replaceChildren(svg);
  const lg=$('#perf-legend');lg.replaceChildren();
  const k1=el('span','lg-key');k1.append(el('i'),document.createTextNode('SPMO '),el('b',null,last.spmo.toFixed(1)));
  const k2=el('span','lg-key');k2.append(el('i','cmp'),document.createTextNode('SPY '),el('b',null,last.spy.toFixed(1)));
  const k3=el('span',dirCls(last.spmo-last.spy));k3.textContent='超额 '+fmtSigned(last.spmo-last.spy,1)+' pp';
  lg.append(k1,k2,k3);
  $('#perf-sub').textContent='区间 '+S.range+' 起点 = 100 · 同一坐标轴 · '+data[0].lab+' 至 '+last.lab;
  renderDD(data);
  if(!$('#perf-table').hidden)buildPerfTable(data);
}
function renderDD(data){
  const box=$('#dd');const W=box.clientWidth||600,Hh=96;const m={t:8,r:52,b:18,l:10};const n=data.length;
  let peak=-Infinity;const dd=data.map(d=>{peak=Math.max(peak,d.spmo);return (d.spmo/peak-1)*100;});
  const mn=Math.min(...dd);const lo=Math.min(mn*1.2,-0.5),hi=0;
  const px=i=>m.l+i/Math.max(1,n-1)*(W-m.l-m.r);const py=v=>m.t+(hi-v)/(hi-lo)*(Hh-m.t-m.b);
  const svg=svgEl('svg',{viewBox:'0 0 '+W+' '+Hh,width:W,height:Hh,class:'chart','aria-label':'SPMO 区间回撤'});
  svg.appendChild(svgEl('line',{x1:m.l,x2:W-m.r,y1:py(0),y2:py(0),class:'axis-l'}));
  const t0=svgEl('text',{x:W-m.r+8,y:py(0)+4,class:'axis-t'});t0.textContent='0%';svg.appendChild(t0);
  niceTicks(lo,0,3).filter(v=>v<0).forEach(v=>{svg.appendChild(svgEl('line',{x1:m.l,x2:W-m.r,y1:py(v),y2:py(v),class:'grid-l'}));const t=svgEl('text',{x:W-m.r+8,y:py(v)+4,class:'axis-t'});t.textContent=v.toFixed(0)+'%';svg.appendChild(t);});
  const path=dd.map((v,i)=>(i?'L':'M')+px(i).toFixed(1)+','+py(v).toFixed(1)).join('');
  svg.appendChild(svgEl('path',{d:path+'L'+px(n-1).toFixed(1)+','+py(0).toFixed(1)+'L'+px(0).toFixed(1)+','+py(0).toFixed(1)+'Z',class:'area'}));
  svg.appendChild(svgEl('path',{d:path,class:'ln ln-spmo'}));
  const mi=dd.indexOf(mn);svg.appendChild(svgEl('circle',{cx:px(mi),cy:py(mn),r:4,class:'mk mk-spmo'}));
  const lab=svgEl('text',{x:px(mi)+(mi>n*0.7?-8:8),y:py(mn)+(mn<lo*0.6?-8:12),class:'val-t','text-anchor':mi>n*0.7?'end':'start'});lab.textContent='最大回撤 '+fmtPct(mn,1)+' · '+data[mi].lab;svg.appendChild(lab);
  box.replaceChildren(svg);
}
function buildPerfTable(data){const wrap=$('#perf-table');const tb=el('table','tbl');tb.innerHTML='<thead><tr><th>时间</th><th class="num">SPMO</th><th class="num">SPY</th><th class="num">超额 (pp)</th></tr></thead>';const body=el('tbody');
  const step=data.length>120?Math.ceil(data.length/120):1;
  for(let i=0;i<data.length;i+=step){const d=data[i];const tr=el('tr');[['',d.lab],['num',d.spmo.toFixed(2)],['num',d.spy.toFixed(2)],['num '+dirCls(d.spmo-d.spy),fmtSigned(d.spmo-d.spy,2)]].forEach(([c,v])=>tr.appendChild(el('td',c||null,v)));body.appendChild(tr);}
  tb.appendChild(body);wrap.replaceChildren(tb);}

/* ---------- 动量因子体检 ---------- */
function share(list){const v=list.filter(x=>x!=null);return v.length?v.filter(Boolean).length/v.length*100:null;}
function renderMomentum(){
  const a50=share(H.map(h=>h.a50)),a200=share(H.map(h=>h.a200)),near=share(H.map(h=>h.hi52==null?null:h.hi52>=-5));
  const contribs=H.map(h=>Math.abs(h.w*h.chg)).sort((a,b)=>b-a);const tot=contribs.reduce((a,b)=>a+b,0)||1;const top10=contribs.slice(0,10).reduce((a,b)=>a+b,0)/tot*100;
  const rsi=ETF.rsi;
  const rg=$('#regime');rg.replaceChildren();
  const regime=!H.length?'—':top10>62?'集中驱动':(a50>70&&near>35)?'强势扩散':(a50!=null&&a50<45)?'动量转弱':'温和上行';
  [['动量状态',regime],['前 10 大贡献占比',H.length?top10.toFixed(0)+'%':'—'],['ETF RSI(14)',rsi==null?'—':rsi.toFixed(0)+(rsi>70?' · 超买':rsi<30?' · 超卖':'')]].forEach(([l,v])=>{const d=el('div');d.append(el('div','rl',l),el('div','rv',v));rg.appendChild(d);});
  const br=$('#breadth');br.replaceChildren();
  [['成分股站上 50 日均线',a50,45],['成分股站上 200 日均线',a200,60],['距 52 周高不足 5% 的成分股',near,25]].forEach(([l,v,weak])=>{const mt=el('div','meter'+(v!=null&&v<weak?' weak':''));mt.append(el('span',null,l),el('span','mv',v==null?'—':v.toFixed(0)+'%'));const tr=el('div','track');const f=el('div','fill');f.style.width=(v||0).toFixed(1)+'%';tr.appendChild(f);mt.appendChild(tr);if(v!=null&&v<weak){mt.appendChild(el('div','note','▲ 低于 '+weak+'% 警戒线，宽度偏弱'));}br.appendChild(mt);});
  renderHist();
}
function renderHist(){
  const box=$('#hist');const W=box.clientWidth||400,Hh=132;const m={t:14,r:8,b:22,l:28};
  const vals=H.filter(h=>h.mom!=null);if(!vals.length){empty(box,'需要一年以上的日线才能计算');return;}
  const edges=[-3,-2,-1,-0.5,0,0.5,1,2,3,5];const bins=edges.slice(0,-1).map((e,i)=>({lo:e,hi:edges[i+1],n:0}));
  vals.forEach(h=>{for(const b of bins){if(h.mom>=b.lo&&h.mom<b.hi){b.n++;break;}}});
  const mx=Math.max(1,...bins.map(b=>b.n));const bw=(W-m.l-m.r)/bins.length;const barW=Math.min(24,bw-6);
  const py=v=>m.t+(1-v/mx)*(Hh-m.t-m.b);
  const svg=svgEl('svg',{viewBox:'0 0 '+W+' '+Hh,width:W,height:Hh,class:'chart','aria-label':'动量 z 值分布'});
  niceTicks(0,mx,4).forEach(v=>{svg.appendChild(svgEl('line',{x1:m.l,x2:W-m.r,y1:py(v),y2:py(v),class:v===0?'axis-l':'grid-l'}));const t=svgEl('text',{x:m.l-6,y:py(v)+4,class:'axis-t','text-anchor':'end'});t.textContent=String(v);svg.appendChild(t);});
  const maxI=bins.findIndex(b=>b.n===mx);
  bins.forEach((b,i)=>{const x=m.l+i*bw+(bw-barW)/2;const h=(Hh-m.t-m.b)*b.n/mx;
    const g=svgEl('g',{class:'hbar',tabindex:'0',role:'img','aria-label':'z 值 '+b.lo+' 至 '+b.hi+'：'+b.n+' 只'});g.dataset.i=i;
    g.appendChild(svgEl('rect',{x:m.l+i*bw,y:m.t,width:bw,height:Hh-m.t-m.b,class:'hit'}));
    g.appendChild(svgEl('path',{d:barPathV(x,py(b.n),barW,h,4),class:'bar-seq'}));
    if(i===maxI){const t=svgEl('text',{x:x+barW/2,y:py(b.n)-4,class:'val-t','text-anchor':'middle'});t.textContent=b.n+' 只';svg.appendChild(t);}
    const xl=svgEl('text',{x:m.l+i*bw+bw/2,y:Hh-6,class:'axis-t','text-anchor':'middle'});xl.textContent=(b.lo<0?'−':'')+Math.abs(b.lo);svg.appendChild(xl);
    svg.appendChild(g);});
  svg.querySelectorAll('.hbar').forEach(g=>{const b=bins[+g.dataset.i];const show=(x,y)=>showTip(bx=>{const hd=el('div','t-h');hd.append(el('span',null,'z 值 '+b.lo+' 至 '+b.hi+'σ'));bx.appendChild(hd);bx.append(tipRow('成分股数',b.n+' 只'),tipRow('占比',(b.n/vals.length*100).toFixed(0)+'%'));},x,y);
    g.addEventListener('pointermove',e=>show(e.clientX,e.clientY));g.addEventListener('pointerleave',hideTip);g.addEventListener('focus',()=>{const r=g.getBoundingClientRect();show(r.left+r.width/2,r.top);});g.addEventListener('blur',hideTip);});
  box.replaceChildren(svg);
}

/* ---------- 涨跌幅榜 ---------- */
function sparkSvg(arr){const w=64,h=20;if(arr.length<2){return el('span','sub','—');}const lo=Math.min(...arr),hi=Math.max(...arr);const sp=(hi-lo)||1;const pts=arr.map((v,i)=>[(i/(arr.length-1))*(w-4)+2,h-3-(v-lo)/sp*(h-6)]);
  const svg=svgEl('svg',{viewBox:'0 0 '+w+' '+h,class:'spark','aria-hidden':'true'});svg.appendChild(svgEl('path',{d:pts.map((p,i)=>(i?'L':'M')+p[0].toFixed(1)+','+p[1].toFixed(1)).join('')}));const l=pts[pts.length-1];svg.appendChild(svgEl('circle',{cx:l[0],cy:l[1],r:2.5}));return svg;}
function renderMovers(){
  const box=$('#movers');if(!H.length){empty(box);return;}
  const sorted=H.slice().sort((a,b)=>b.chg-a.chg);const k=Math.min(5,Math.floor(sorted.length/2));const rows=sorted.slice(0,k).concat(sorted.slice(-k));
  const tb=el('table','tbl');tb.innerHTML='<thead><tr><th>代码</th><th>名称</th><th class="num">涨跌</th><th>走势</th><th class="num">权重</th></tr></thead>';const body=el('tbody');
  rows.forEach((h,i)=>{const tr=el('tr');tr.dataset.t=h.t;if(i===k)tr.style.borderTop='2px solid var(--line-2)';
    tr.append(el('td','tk',h.t),el('td','nm',h.n),el('td','num '+dirCls(h.chg),fmtPct(h.chg)));const sc=el('td');sc.appendChild(sparkSvg(h.spark));tr.append(sc,el('td','num',h.w.toFixed(1)+'%'));body.appendChild(tr);});
  tb.appendChild(body);box.replaceChildren(tb);
}

/* ---------- 再平衡观察 ---------- */
function thirdFriday(y,m){const d=new Date(y,m,1);const first=((5-d.getDay())+7)%7+1;return new Date(y,m,first+14);}
function nextRebalance(t){const y=t.getFullYear();return[thirdFriday(y,2),thirdFriday(y,8),thirdFriday(y+1,2)].find(d=>d>t);}
function prevRebalance(t){const y=t.getFullYear();const c=[thirdFriday(y-1,8),thirdFriday(y,2),thirdFriday(y,8)].filter(d=>d<=t);return c[c.length-1];}
const isoDate=d=>d.getFullYear()+'-'+pad2(d.getMonth()+1)+'-'+pad2(d.getDate());
function renderRebalance(){
  const today=new Date();today.setHours(0,0,0,0);const nx=nextRebalance(today),pv=prevRebalance(today);const days=Math.round((nx-today)/864e5);
  const box=$('#rebal');box.replaceChildren();
  const hero=el('div','rb-hero');const big=el('div','big');big.append(document.createTextNode(String(days)),el('small',null,'天后生效'));hero.append(big,el('span','mono','下次 '+isoDate(nx)+' · 上次 '+isoDate(pv)));box.appendChild(hero);
  const p=el('p','rb-method','指数方法：从 S&P 500 中选取动量得分最高的约 100 只股票，按市值 × 动量得分加权；动量得分 = 近 12 个月（剔除最近 1 个月）风险调整后收益。');p.style.marginTop='10px';box.appendChild(p);
  const s=el('div','sub','动量衰减观察（名单内 z 值最低，可能在下次再平衡被剔除）');s.style.marginTop='14px';box.appendChild(s);
  const ul=el('ul','rb-list');ul.style.marginTop='8px';
  const cands=H.filter(h=>h.mom!=null).sort((a,b)=>a.mom-b.mom).slice(0,5);
  if(!cands.length)ul.appendChild(el('li','sub','需要一年以上的日线才能计算'));
  cands.forEach(h=>{const li=el('li');li.dataset.t=h.t;li.append(el('span','tk',h.t),el('span','nm',h.n),el('span','num',sign(h.mom)+Math.abs(h.mom).toFixed(2)+'σ'),el('span','num',fmtPct(h.hi52,0)+' 距高点'));ul.appendChild(li);});
  box.appendChild(ul);
}

/* ---------- 事件流 ---------- */
const feedEl=$('#alerts');let seenAlerts=0;
function renderAlerts(){
  feedEl.replaceChildren();
  if(!ALERTS.length){feedEl.appendChild(el('li','sub','还没有触发任何规则'));return;}
  ALERTS.slice(0,12).forEach((a,i)=>{const li=el('li',i<ALERTS.length-seenAlerts&&seenAlerts?'new':null);
    const chip=el('span','chip '+a.sev,a.sev==='info'?'信息':a.sev==='watch'?'▲ 关注':'● 警示');
    li.append(el('time',null,a.time),chip,el('span',null,a.text));feedEl.appendChild(li);});
  seenAlerts=ALERTS.length;
}

/* ---------- 持仓快照、主视图、KPI ---------- */
const tapeEl=$('#tape');
function buildTape(){tapeEl.replaceChildren();byWeight.slice(0,26).forEach(h=>{const s=el('div','chip-card');s.dataset.t=h.t;s.append(el('span','ck',h.t),el('span','cp',fmtNum(h.px)),el('span','cc '+dirCls(h.chg),fmtPct(h.chg)));tapeEl.appendChild(s);});}
function renderHero(){
  const price=ETF.last;if(price==null)return;
  const abs=ETF.prevClose!=null?price-ETF.prevClose:null;
  $('#px').textContent=fmtNum(price);$('#pxd').className='delta '+dirCls(ETF.chg);$('#pxd-abs').textContent=fmtSigned(abs);$('#pxd-pct').textContent=fmtPct(ETF.chg);
  const pl=ETF.low,ph=ETF.high;
  $('#rng-lo').textContent=fmtNum(pl);$('#rng-hi').textContent=fmtNum(ph);$('#rng-mark').style.left=(pl!=null&&ph>pl?clamp((price-pl)/(ph-pl)*100,0,100):50).toFixed(1)+'%';
  $('#st-open').textContent=fmtNum(ETF.open);$('#st-prev').textContent=fmtNum(ETF.prevClose);$('#st-vol').textContent=compact(ETF.vol);$('#st-avol').textContent=compact(ETF.avgVol);
  const rel=$('#st-rel');rel.textContent=fmtSigned(ETF.chg-ETF.spy,2)+' pp';rel.className=dirCls(ETF.chg-ETF.spy);
  $('#st-aum').textContent=ETF.aum==null?'—':'$'+compact(ETF.aum);
  $('#intraday-sub').textContent='相对昨收的涨跌幅 · 每分钟一点 · SPY 为参考 · 交易日 '+(META.session_date||'');
  $('#mb-px').textContent=fmtNum(price);const mc=$('#mb-chg');mc.textContent=fmtPct(ETF.chg);mc.className='mb-chg tabular '+dirCls(ETF.chg);
}
function renderKPIs(){
  const box=$('#kpis');box.replaceChildren();if(!H.length)return;
  const up=H.filter(h=>h.chg>0.0001).length,dn=H.filter(h=>h.chg<-0.0001).length,fl=H.length-up-dn;
  const top10=byWeight.slice(0,10).reduce((a,h)=>a+h.w,0);
  const rs=rangeSeries();const er=rs.length?rs[rs.length-1].spmo-100:null,sr=rs.length?rs[rs.length-1].spy-100:null;
  const today=new Date();today.setHours(0,0,0,0);const nx=nextRebalance(today);const days=Math.round((nx-today)/864e5);
  const volR=ETF.vol!=null&&ETF.avgVol?ETF.vol/ETF.avgVol:null;const session=intra.length?Math.min(1,(intra[intra.length-1].i+1)/N_SESSION):0;
  const tiles=[
    {l:'涨跌家数（名单 '+H.length+' 只）',v:up+' ↑ · '+dn+' ↓',d:fl+' 平盘',breadth:[up,fl,dn]},
    {l:'成交量',v:compact(ETF.vol),d:(volR==null?'':'为 30 日均量的 '+(volR*100).toFixed(0)+'% · ')+'交易日已过 '+(session*100).toFixed(0)+'%'},
    {l:'相对 SPY 超额（'+S.range+'）',v:er==null?'—':fmtSigned(er-sr,2),unit:er==null?'':'pp',cls:er==null?'':dirCls(er-sr),d:er==null?'暂无区间数据':'SPMO '+fmtPct(er,2)+' · SPY '+fmtPct(sr,2)},
    {l:'资产规模',v:ETF.aum==null?'—':'$'+compact(ETF.aum),d:(ETF.expense!=null?'费率 '+Number(ETF.expense).toFixed(2)+'% · ':'')+'Yahoo Finance'},
    {l:'前十大持仓权重',v:top10.toFixed(1),unit:'%',d:'名单 '+H.length+' 只合计 '+WSUM.toFixed(1)+'%'},
    {l:'距下次再平衡',v:String(days),unit:'天',d:isoDate(nx)+' 收盘后生效'}
  ];
  tiles.forEach(t=>{const d=el('div','tile');d.appendChild(el('div','lbl',t.l));const v=el('div','val'+(t.cls?' '+t.cls:''));v.textContent=t.v;if(t.unit)v.appendChild(el('small',null,t.unit));d.appendChild(v);
    if(t.breadth){const b=el('div','breadth');const tot=t.breadth.reduce((a,c)=>a+c,0)||1;[['bu',t.breadth[0]],['bf',t.breadth[1]],['bd',t.breadth[2]]].forEach(([c,n])=>{if(n>0){const i=el('i',c);i.style.width=(n/tot*100)+'%';b.appendChild(i);}});d.appendChild(b);}
    d.appendChild(el('div','d',t.d));box.appendChild(d);});
}
function renderMeta(){
  $('#meta-holdings').textContent=(META.n_holdings||0)+' 只，权重合计 '+(META.weight_sum||0)+'%；来源 '+(META.holdings_source||'holdings.csv')+(META.holdings_as_of?'，截至 '+META.holdings_as_of:'')+'。再平衡后请替换为 Invesco 官网的完整文件。';
  $('#footer').textContent='行情来自 '+(META.source||'Yahoo Finance')+'，约 1 分钟延迟；交易日 '+(META.session_date||'')+'，报价时间 '+(META.quote_time||'')+' ET。仅供学习与监控使用，不构成投资建议。';
}

/* ---------- 时钟与状态 ---------- */
const fmtET=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour12:false,hour:'2-digit',minute:'2-digit',second:'2-digit'});
function etNow(){const o={};fmtET.formatToParts(new Date()).forEach(p=>{o[p.type]=p.value;});return String(+o.hour%24).padStart(2,'0')+':'+o.minute+':'+o.second;}
function renderClock(){
  /* 演示版：时钟停在快照的报价时间，状态用快照里的交易时段，不假装是实时 */
  const t=DEMO?((META.quote_time||'--:--')+':00'):etNow();
  $('#mkt-status').textContent=MARKET.label;$('#mkt-dot').className='dot '+MARKET.code;$('#et-clock').textContent=t;
  $('#mb-status').textContent=MARKET.label+' · '+t.slice(0,5)+' ET';$('#mb-dot').className='dot '+MARKET.code;
  if(DEMO){const b=$('.status .badge');if(b&&b.textContent.indexOf('演示')<0){b.textContent='演示快照 · Yahoo Finance';b.title='在线演示：静态快照';}}
}
/* ---------- 吸顶导航条 ---------- */
const miniBar=$('#minibar'),navLinks=$$('#mb-nav a'),secHeads=$$('.sec[id]'),mastEl=$('.mast');
let navT=null;
function markNav(){navT=null;
  const on=mastEl.getBoundingClientRect().bottom<0;miniBar.classList.toggle('on',on);miniBar.setAttribute('aria-hidden',String(!on));
  let cur=null;const y=72;secHeads.forEach(s=>{if(s.getBoundingClientRect().top<=y)cur=s.id;});navLinks.forEach(a=>a.classList.toggle('on',a.getAttribute('href')==='#'+cur));}
window.addEventListener('resize',()=>{if(navT==null)navT=setTimeout(markNav,60);});
window.addEventListener('scroll',()=>{if(navT==null)navT=setTimeout(markNav,60);},{passive:true});
markNav();
function setLive(state,text){$('#live-dot').className='dot '+(state==='ok'?'live':state);$('#live-text').textContent=text;}
function showBanner(text){const b=$('#banner');b.textContent=text;b.hidden=false;}
function hideBanner(){$('#banner').hidden=true;}

/* ---------- 今日市场、热点新闻、组合体检、看点 ---------- */
const relTime=ts=>{const d=Date.now()/1000-ts,en=EN();if(d<60)return en?'just now':'刚刚';if(d<3600)return Math.floor(d/60)+(en?' min ago':' 分钟前');if(d<86400)return Math.floor(d/3600)+(en?' h ago':' 小时前');return Math.floor(d/86400)+(en?' d ago':' 天前');};
function renderMarket(){
  const row=$('#indices');row.replaceChildren();
  (MKT.indices||[]).forEach(i=>{const d=el('div','idx');d.appendChild(el('div','il',i.name));
    d.appendChild(el('div','iv',i.kind==='bp'?i.last.toFixed(2)+'%':fmtNum(i.last,i.kind==='pts'?2:0)));
    const c=el('div','ic '+dirCls(i.chg));c.textContent=i.kind==='pct'?fmtPct(i.chg):i.kind==='pts'?fmtSigned(i.chg,2):fmtSigned(i.chg,0)+' bp';d.appendChild(c);row.appendChild(d);});
  if(!(MKT.indices||[]).length)row.appendChild(el('div','sub','暂无指数数据'));
  $('#mkt-sub').textContent='主要指数与板块 ETF · 每 60 秒刷新'+(MKT.as_of?' · 交易日 '+MKT.as_of:'');
  renderSectorsToday();
  $('#mkt-comment').textContent=C().market||'—';
}
function renderSectorsToday(){
  const box=$('#sectors-today');const W=box.clientWidth||500;const secs=MKT.sectors||{};
  const rows=Object.keys(secs).map(k=>({k,name:SECTORS[k]||k,v:secs[k]})).filter(r=>r.v!=null).sort((a,b)=>b.v-a.v);
  if(!rows.length){empty(box,'暂无板块数据');return;}
  const n=rows.length,rh=22,mt=4,mb=4,Hh=mt+n*rh+mb,lw=72,cx=lw+(W-lw)/2,half=(W-lw)/2-46;
  const maxAbs=Math.max(0.5,...rows.map(r=>Math.abs(r.v)));const sc=v=>Math.abs(v)/maxAbs*half;
  const svg=svgEl('svg',{viewBox:'0 0 '+W+' '+Hh,width:W,height:Hh,class:'chart','aria-label':'板块 ETF 今日涨跌'});
  svg.appendChild(svgEl('line',{x1:cx,x2:cx,y1:mt,y2:Hh-mb,class:'axis-l'}));
  rows.forEach((r,i)=>{const y=mt+i*rh+4,bh=rh-8,w=Math.max(2,sc(r.v)),up=r.v>0;
    const g=svgEl('g',{class:'hbar',tabindex:'0',role:'img','aria-label':r.name+' '+fmtPct(r.v)});
    g.appendChild(svgEl('rect',{x:0,y:y-4,width:W,height:rh,class:'hit'}));
    const lbl=svgEl('text',{x:lw-10,y:y+bh/2+4,'text-anchor':'end',class:'lbl-t','font-weight':'500'});lbl.textContent=r.name;g.appendChild(lbl);
    g.appendChild(svgEl('path',{d:barPathH(up?cx+1:cx-1-w,y,w,bh,4,up?'right':'left'),class:up?'bar-up':'bar-dn'}));
    const val=svgEl('text',{x:up?cx+w+7:cx-w-7,y:y+bh/2+4,'text-anchor':up?'start':'end',class:'val-t'});val.textContent=fmtPct(r.v,1);g.appendChild(val);
    svg.appendChild(g);});
  box.replaceChildren(svg);
}
function renderNews(){
  const ul=$('#news');ul.replaceChildren();
  const list=NEWS.filter(n=>(newsFilter==='all'||n.kind===newsFilter)&&!(EN()&&/[\u4e00-\u9fff]/.test(n.title)));
  if(!list.length){ul.appendChild(el('li','sub','暂无新闻'));return;}
  list.slice(0,30).forEach(n=>{const li=el('li','news-item');const a=el('a',null,n.title);a.href=n.url;a.target='_blank';a.rel='noopener noreferrer';li.appendChild(a);
    const meta=el('div','news-meta');meta.append(el('span',null,n.source||''),el('span',null,relTime(n.ts)));
    if(n.kind==='market')meta.appendChild(el('span','tag mk','大盘'));
    (n.tags||[]).slice(0,3).forEach(t=>meta.appendChild(el('span','tag',t)));
    li.appendChild(meta);ul.appendChild(li);});
}
function renderPortfolio(){
  const g=$('#pf-stats');g.replaceChildren();const s=PF||{};
  $('#pf-comment').textContent=C().portfolio||'—';
  if(s.beta==null){g.appendChild(el('div','sub','历史数据不足，暂无组合指标'));return;}
  const items=[['贝塔（相对 SPY）',s.beta.toFixed(2),'日收益回归'],['相关性',s.corr.toFixed(2),'与 SPY'],['跟踪误差',s.te.toFixed(1)+'%','年化'],['同向日占比',(s.hit==null?'—':s.hit.toFixed(0)+'%'),'与 SPY 同涨同跌'],['前十大权重',s.top10.toFixed(1)+'%',s.n+' 只持仓'],
    ['一年收益',fmtPct(s.ret_e,1),'SPY '+fmtPct(s.ret_s,1)],['年化波动',s.vol_e.toFixed(1)+'%','SPY '+s.vol_s.toFixed(1)+'%'],['最大回撤',fmtPct(s.mdd,1),'自 '+s.start],['上行 / 下行捕获',(s.up_cap==null?'—':s.up_cap.toFixed(0)+'%')+' / '+(s.dn_cap==null?'—':s.dn_cap.toFixed(0)+'%'),'相对 SPY'],['有效持股数',s.eff_n==null?'—':String(s.eff_n),'1 ÷ HHI']];
  items.forEach(([l,v,d])=>{const b=el('div','stat');b.append(el('div','sl',l),el('div','sv',v),el('div','sd',d));g.appendChild(b);});
  $('#pf-sub').textContent='过去 '+s.days+' 个交易日（'+s.start+' 至 '+s.end+'），相对 SPY';
}
function renderWatch(){
  const ul=$('#watch');ul.replaceChildren();const list=C().watch||[];
  if(!list.length){ul.appendChild(el('li','sub','暂无看点'));return;}
  list.forEach(w=>{const li=el('li');li.appendChild(el('span','wd',w.when));const t=el('span','wt',w.text);
    if(w.sev&&w.sev!=='info')t.appendChild(el('span','chip '+w.sev,w.sev==='watch'?'▲ 关注':'● 警示'));li.appendChild(t);ul.appendChild(li);});
}
$('#news-filter').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;newsFilter=b.dataset.k;$$('#news-filter button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));renderNews();});

/* ---------- 风格轮动与分化 ---------- */
const WIN_NAME={d1:'今日',d5:'5 日',d21:'21 日',d63:'63 日'};
const RS_DEFS=[['SPMO','SPMO ÷ SPY','ln-spmo','mk-spmo',''],['RSP','等权 ÷ SPY','ln-spy','mk-spy','cmp'],['SPLV','低波 ÷ SPY','ln-ctx','mk-ctx','ctx'],['SMH','半导体 ÷ SPY','ln-ctx ln-dash','mk-ctx','dash']];
function rangeCount(len){
  if(S.range==='1D')return Math.min(len,6);          // 日线序列没有"1 日"视图，退回最近一周
  if(S.range==='YTD')return len;                      // YTD 的起点在 sliceByRange 里按日期找
  return Math.min(len,(RANGE_DAYS[S.range]||21)+1);
}
function sliceByRange(dates){
  let k=rangeCount(dates.length);
  if(S.range==='YTD'){const y=String(new Date().getFullYear());let f=dates.findIndex(d=>d.startsWith(y));if(f<1)f=Math.max(1,dates.length-21);k=dates.length-f+1;}
  return Math.max(0,dates.length-k);
}
function renderRotation(){
  $('#rot-comment').textContent=C().rotation||'—';
  renderRotRegime();renderRotBars();renderRS();renderDisp();renderReversal();
}
function renderRotRegime(){
  const rg=$('#rot-regime');rg.replaceChildren();const d=ROT.dispersion||{},ai=ROT.ai||{};
  const items=[['轮动状态',ROT.regime||'—'],['分化度（今日）',d.today==null?'—':d.today.toFixed(1)+'% · '+(ROT.disp_label||'—')],['AI 链 vs 其余持仓（今日）',ai.ai_d1==null?'—':fmtPct(ai.ai_d1,1)+' / '+fmtPct(ai.rest_d1,1)]];
  items.forEach(([l,v])=>{const b=el('div');b.append(el('div','rl',l),el('div','rv',v));rg.appendChild(b);});
}
function rotRows(){
  if(rotSet==='sectors'){const secs=ROT.sectors||{};return Object.keys(secs).map(k=>({k,name:SECTORS[k]||k,v:secs[k][rotWin],row:secs[k]}));}
  return (ROT.styles||[]).map(s=>({k:s.t,name:s.name,v:s[rotWin],self:s.t==='SPMO',row:s}));
}
function renderRotBars(){
  const box=$('#rot-bars');const W=box.clientWidth||600;
  const rows=rotRows().filter(r=>r.v!=null).sort((a,b)=>b.v-a.v);
  if(!rows.length){empty(box,ROT.error?'风格数据暂不可用：'+ROT.error:'暂无风格数据');return;}
  const n=rows.length,rh=22,mt=4,mb=4,Hh=mt+n*rh+mb,lw=96,cx=lw+(W-lw)/2,half=(W-lw)/2-58;
  const maxAbs=Math.max(0.5,...rows.map(r=>Math.abs(r.v)));const sc=v=>Math.abs(v)/maxAbs*half;
  const svg=svgEl('svg',{viewBox:'0 0 '+W+' '+Hh,width:W,height:Hh,class:'chart','aria-label':'风格 ETF 区间涨跌'});
  svg.appendChild(svgEl('line',{x1:cx,x2:cx,y1:mt,y2:Hh-mb,class:'axis-l'}));
  rows.forEach((r,i)=>{const y=mt+i*rh+4,bh=rh-8,w=Math.max(2,sc(r.v)),up=r.v>0;
    const g=svgEl('g',{class:'hbar',tabindex:'0',role:'img','aria-label':r.name+' '+fmtPct(r.v,1)});
    g.appendChild(svgEl('rect',{x:0,y:y-4,width:W,height:rh,class:'hit'}));
    const lbl=svgEl('text',{x:lw-10,y:y+bh/2+4,'text-anchor':'end',class:'lbl-t','font-weight':r.self?'700':'500'});lbl.textContent=r.name;g.appendChild(lbl);
    g.appendChild(svgEl('path',{d:barPathH(up?cx+1:cx-1-w,y,w,bh,4,up?'right':'left'),class:r.self?'bar-self':up?'bar-up':'bar-dn'}));
    const val=svgEl('text',{x:up?cx+w+7:cx-w-7,y:y+bh/2+4,'text-anchor':up?'start':'end',class:'val-t'});val.textContent=fmtPct(r.v,1);g.appendChild(val);
    const show=e=>showTip(bx=>{const hd=el('div','t-h');hd.append(el('span',null,r.name),el('span',null,r.row.t||r.k));bx.appendChild(hd);
      Object.keys(WIN_NAME).forEach(k=>bx.appendChild(tipRow(WIN_NAME[k],fmtPct(r.row[k],1))));
      if(r.row.dd!=null)bx.appendChild(tipRow('距一年高点',fmtPct(r.row.dd,1)+(r.row.hi_date?' · '+r.row.hi_date.slice(5).replace('-','/'):'')));},e.clientX,e.clientY);
    g.addEventListener('pointermove',show);g.addEventListener('pointerleave',hideTip);
    svg.appendChild(g);});
  box.replaceChildren(svg);
  $('#rot-sub').textContent=(rotSet==='sectors'?'11 只 SPDR 板块 ETF':'风格与主题 ETF')+'的'+WIN_NAME[rotWin]+'涨跌 · 现价每 60 秒，历史每 30 分钟';
}
function rsData(){
  const rs=ROT.rs||{};const dates=rs.dates||[],ser=rs.series||{};
  const keys=RS_DEFS.map(d=>d[0]).filter(k=>ser[k]&&ser[k].length===dates.length);
  if(!keys.length||dates.length<2)return {data:[],keys};
  const start=sliceByRange(dates);const out=[];
  for(let i=start;i<dates.length;i++){if(keys.some(k=>ser[k][i]==null))continue;const p={lab:dateLabel(new Date(dates[i]+'T00:00:00')),d:dates[i]};keys.forEach(k=>{p[k]=ser[k][i];});out.push(p);}
  if(out.length){const base={};keys.forEach(k=>{base[k]=out[0][k];});out.forEach(p=>keys.forEach(k=>{p[k]=p[k]/base[k]*100;}));}
  return {data:out,keys};
}
function renderRS(){
  const box=$('#rs-chart');const lg=$('#rs-legend');const W=box.clientWidth||480,Hh=200;const m={t:12,r:46,b:22,l:8};
  const {data,keys}=rsData();const n=data.length;
  if(n<2){empty(box,'暂无相对强弱数据');lg.replaceChildren();return;}
  let lo=Infinity,hi=-Infinity;data.forEach(d=>keys.forEach(k=>{lo=Math.min(lo,d[k]);hi=Math.max(hi,d[k]);}));const pad=(hi-lo)*0.1||1;lo-=pad;hi+=pad;
  const px=i=>m.l+i/Math.max(1,n-1)*(W-m.l-m.r);const py=v=>m.t+(hi-v)/(hi-lo)*(Hh-m.t-m.b);
  const svg=svgEl('svg',{viewBox:'0 0 '+W+' '+Hh,width:W,height:Hh,class:'chart','aria-label':'相对 SPY 强弱'});
  niceTicks(lo,hi,4).forEach(v=>{const y=py(v);svg.appendChild(svgEl('line',{x1:m.l,x2:W-m.r,y1:y,y2:y,class:Math.abs(v-100)<1e-9?'axis-l':'grid-l'}));const t=svgEl('text',{x:W-m.r+8,y:y+4,class:'axis-t'});t.textContent=v.toFixed(0);svg.appendChild(t);});
  const xtN=Math.min(5,n);for(let j=0;j<xtN;j++){const i=Math.round(j/(xtN-1)*(n-1));const t=svgEl('text',{x:px(i),y:Hh-6,class:'axis-t','text-anchor':j===0?'start':j===xtN-1?'end':'middle'});t.textContent=data[i].lab;svg.appendChild(t);}
  const defs=RS_DEFS.filter(d=>keys.includes(d[0]));
  defs.forEach(([k,,cls])=>svg.appendChild(svgEl('path',{d:data.map((d,i)=>(i?'L':'M')+px(i).toFixed(1)+','+py(d[k]).toFixed(1)).join(''),class:'ln '+cls})));
  const last=data[n-1];defs.forEach(([k,,,mk])=>svg.appendChild(svgEl('circle',{cx:px(n-1),cy:py(last[k]),r:3.5,class:'mk '+mk})));
  const cross=svgEl('g',{visibility:'hidden'});const cl=svgEl('line',{y1:m.t,y2:Hh-m.b,class:'cross'});cross.appendChild(cl);const dots=defs.map(([,,,mk])=>{const c=svgEl('circle',{r:3.5,class:'mk '+mk});cross.appendChild(c);return c;});svg.appendChild(cross);
  const hit=svgEl('rect',{x:m.l,y:m.t,width:W-m.l-m.r,height:Hh-m.t-m.b,class:'hit'});svg.appendChild(hit);
  hit.addEventListener('pointermove',e=>{const b=svg.getBoundingClientRect();const x=(e.clientX-b.left)*(W/b.width);const idx=clamp(Math.round((x-m.l)/(W-m.l-m.r)*(n-1)),0,n-1);const d=data[idx];const X=px(idx);
    cl.setAttribute('x1',X);cl.setAttribute('x2',X);defs.forEach(([k],j)=>{dots[j].setAttribute('cx',X);dots[j].setAttribute('cy',py(d[k]));});cross.setAttribute('visibility','visible');
    showTip(bx=>{const hd=el('div','t-h');hd.append(el('span',null,d.lab));bx.appendChild(hd);defs.forEach(([k,name,,,key])=>bx.appendChild(tipRow(name,d[k].toFixed(1),key)));},e.clientX,e.clientY);});
  hit.addEventListener('pointerleave',()=>{cross.setAttribute('visibility','hidden');hideTip();});
  box.replaceChildren(svg);
  lg.replaceChildren();defs.forEach(([k,name,,,key])=>{const s=el('span','lg-key');s.append(el('i',key||null),document.createTextNode(name+' '),el('b',null,last[k].toFixed(1)));lg.appendChild(s);});
  $('#rs-sub').textContent='ETF ÷ SPY，起点 = 100 · '+data[0].lab+' 至 '+last.lab+'（跟随顶部区间）';
}
function renderDisp(){
  const box=$('#disp-chart');const d=ROT.dispersion||{};const dates=d.dates||[],vals=d.values||[];
  if(dates.length<5){empty(box,'暂无分化度数据');return;}
  const start=sliceByRange(dates);const sl=[];for(let i=start;i<dates.length;i++){if(vals[i]!=null)sl.push({lab:dateLabel(new Date(dates[i]+'T00:00:00')),v:vals[i],sec:(d.sec_range||[])[i],last:i===dates.length-1});}
  const n=sl.length;if(n<2){empty(box,'暂无分化度数据');return;}
  const W=box.clientWidth||480,Hh=150;const m={t:10,r:46,b:22,l:8};const avg=d.avg_1y||0;
  const hi=Math.max(avg*1.2,...sl.map(p=>p.v))*1.08,lo=0;
  const px=i=>m.l+i/Math.max(1,n-1)*(W-m.l-m.r);const py=v=>m.t+(hi-v)/(hi-lo)*(Hh-m.t-m.b);const bw=Math.max(1.5,Math.min(14,(W-m.l-m.r)/n*0.7));
  const svg=svgEl('svg',{viewBox:'0 0 '+W+' '+Hh,width:W,height:Hh,class:'chart','aria-label':'持仓收益离散度'});
  niceTicks(lo,hi,4).forEach(v=>{const y=py(v);svg.appendChild(svgEl('line',{x1:m.l,x2:W-m.r,y1:y,y2:y,class:v===0?'axis-l':'grid-l'}));const t=svgEl('text',{x:W-m.r+8,y:y+4,class:'axis-t'});t.textContent=v.toFixed(1)+'%';svg.appendChild(t);});
  const xtN=Math.min(5,n);for(let j=0;j<xtN;j++){const i=Math.round(j/(xtN-1)*(n-1));const t=svgEl('text',{x:px(i),y:Hh-6,class:'axis-t','text-anchor':j===0?'start':j===xtN-1?'end':'middle'});t.textContent=sl[i].lab;svg.appendChild(t);}
  sl.forEach((p,i)=>{const x=px(i)-bw/2,y=py(p.v),h=py(0)-y;const cls=p.last?'bar-today':p.v>=avg*2?'bar-high':'bar-hist';
    const g=svgEl('g',{class:'hbar'});g.appendChild(svgEl('rect',{x:px(i)-Math.max(bw,8)/2,y:m.t,width:Math.max(bw,8),height:Hh-m.t-m.b,class:'hit'}));
    g.appendChild(svgEl('path',{d:barPathV(x,y,bw,h,2),class:cls}));
    g.addEventListener('pointermove',e=>showTip(bx=>{const hd=el('div','t-h');hd.append(el('span',null,p.lab+(p.last?' · 今日':'')));bx.appendChild(hd);bx.appendChild(tipRow('持仓离散度',p.v.toFixed(2)+'%'));if(p.sec!=null)bx.appendChild(tipRow('板块极差',p.sec.toFixed(2)+' pp'));bx.appendChild(tipRow('一年均值',avg.toFixed(2)+'%'));},e.clientX,e.clientY));
    g.addEventListener('pointerleave',hideTip);svg.appendChild(g);});
  svg.appendChild(svgEl('line',{x1:m.l,x2:W-m.r,y1:py(avg),y2:py(avg),class:'ln-avg'}));
  const at=svgEl('text',{x:W-m.r-4,y:py(avg)-5,class:'val-t','text-anchor':'end'});at.textContent='均值 '+avg.toFixed(1)+'%';svg.appendChild(at);
  box.replaceChildren(svg);
  $('#disp-sub').textContent='持仓单日收益的横截面标准差 · 今日 '+(d.today==null?'—':d.today.toFixed(1)+'%')+' · 一年第 '+(d.pct_rank==null?'—':d.pct_rank.toFixed(0))+' 百分位'+(d.sec_today==null?'':' · 板块极差 '+d.sec_today.toFixed(1)+' pp（均值 '+(d.sec_avg_1y==null?'—':d.sec_avg_1y.toFixed(1))+'）')+' · 橙色 = 超过均值 2 倍';
}
function renderReversal(){
  const g=$('#rev-stats');g.replaceChildren();const rv=ROT.reversal||{},ai=ROT.ai||{};
  const rho=k=>{const r=rv[k]||{};return r.rho==null?'—':fmtSigned(r.rho,2);};
  const cls=v=>v==null?'':v<=-0.3?'neg':v>=0.3?'pos':'';
  const pair=(a,b,d=1)=>(a==null||b==null)?'—':fmtPct(a,d)+' / '+fmtPct(b,d);
  const items=[
    ['秩相关 · 今日',rho('d1'),(rv.d1||{}).n?'n = '+rv.d1.n+' 只':'—',cls((rv.d1||{}).rho)],
    ['秩相关 · 5 日',rho('d5'),'动量 vs 5 日收益',cls((rv.d5||{}).rho)],
    ['秩相关 · 21 日',rho('d21'),'≤ −0.3 即动量反转',cls((rv.d21||{}).rho)],
    ['秩相关 · 63 日',rho('d63'),'动量 vs 63 日收益',cls((rv.d63||{}).rho)],
    ['高 / 低动量三分之一 · 21 日',pair((rv.d21||{}).top,(rv.d21||{}).bottom),'按 12−1 月动量分三组','' ],
    ['AI 链权重',ai.weight==null?'—':ai.weight.toFixed(0)+'%',ai.n?ai.n+' 只持仓':'—',''],
    ['AI 链 / 其余 · 今日',pair(ai.ai_d1,ai.rest_d1),'权重加权',''],
    ['AI 链 / 其余 · 21 日',pair(ai.ai_d21,ai.rest_d21),'63 日 '+pair(ai.ai_d63,ai.rest_d63,0),''],
  ];
  items.forEach(([l,v,d,c])=>{const b=el('div','stat');b.append(el('div','sl',l),el('div','sv'+(c?' '+c:''),v),el('div','sd',d));g.appendChild(b);});
  const wrap=$('#ai-table');const names=ai.names||[];
  if(!names.length){empty(wrap,'暂无 AI 链数据');return;}
  const tb=el('table','tbl');tb.innerHTML='<thead><tr><th>代码</th><th>环节</th><th class="num">权重</th><th class="num">今日</th><th class="num">21 日</th><th class="num">距 52 周高</th></tr></thead>';
  const body=el('tbody');names.forEach(x=>{const tr=el('tr');tr.dataset.t=x.t;const tk=el('td','tk',x.t);if(!x.held)tk.appendChild(el('span','tag ghost',' 非持仓'));tr.appendChild(tk);tr.appendChild(el('td','nm',x.group||''));
    tr.appendChild(el('td','num',x.held?x.w.toFixed(2)+'%':'—'));tr.appendChild(el('td','num '+dirCls(x.d1),fmtPct(x.d1,1)));tr.appendChild(el('td','num '+dirCls(x.d21),fmtPct(x.d21,1)));tr.appendChild(el('td','num '+(x.dd!=null&&x.dd<=-20?'dn':''),fmtPct(x.dd,1)));body.appendChild(tr);});
  tb.appendChild(body);wrap.replaceChildren(tb);
}
/* ---------- 超额收益归因（Brinson） ---------- */
function renderAttr(){
  const g=$('#attr-stats'),box=$('#attr-chart');const a=ATTR[attrWin];
  if(!a||a.error){g.replaceChildren();empty(box,'暂无归因数据');return;}
  const pp=v=>v==null?'—':fmtSigned(v,2)+' pp';const cls=v=>v==null?'':v>0.0001?'pos':v<-0.0001?'neg':'';
  g.replaceChildren();
  [['超额合计',pp(a.excess),'组合（模型） '+fmtPct(a.rp,2)+' · 基准（模型） '+fmtPct(a.rb,2),cls(a.excess)],
   ['板块配置',pp(a.alloc),'板块配置效应',cls(a.alloc)],
   ['选股',pp(a.sel),'选股效应',cls(a.sel)],
   ['交互',pp(a.inter),'交互效应',cls(a.inter)],
   ['实际 SPMO / SPY',fmtPct(a.spmo,2)+' / '+fmtPct(a.spy,2),'ETF','']]
   .forEach(([l,v,d,c])=>{const b=el('div','stat');b.append(el('div','sl',l),el('div','sv'+(c?' '+c:''),v),el('div','sd',d));g.appendChild(b);});
  const rows=(a.rows||[]).filter(r=>r.k!=='OTH'||Math.abs((r.sel||0)+(r.inter||0))>0.005);
  const W=box.clientWidth||560;const rh=30,mt=4,lw=96;const Hh=mt+rows.length*rh+6;const cx=lw+(W-lw)/2;const half=(W-lw)/2-50;
  const vals=rows.flatMap(r=>[r.alloc||0,(r.sel||0)+(r.inter||0)]);const mx=Math.max(0.05,...vals.map(Math.abs));const sc=v=>Math.abs(v)/mx*half;
  const svg=svgEl('svg',{viewBox:'0 0 '+W+' '+Hh,width:W,height:Hh,class:'chart','aria-label':'超额收益归因'});
  svg.appendChild(svgEl('line',{x1:cx,x2:cx,y1:mt,y2:Hh-4,class:'axis-l'}));
  rows.forEach((r,i)=>{const y=mt+i*rh;const g2=svgEl('g',{class:'hbar'});
    g2.appendChild(svgEl('rect',{x:0,y,width:W,height:rh,class:'hit'}));
    const lbl=svgEl('text',{x:lw-10,y:y+rh/2+4,'text-anchor':'end',class:'lbl-t','font-weight':'500'});lbl.textContent=SECTORS[r.k]||r.k;g2.appendChild(lbl);
    [[r.alloc||0,'attr-a',y+5],[(r.sel||0)+(r.inter||0),'attr-s',y+rh/2+1]].forEach(([v,c,yy])=>{const w=Math.max(1.5,sc(v)),up=v>=0;
      g2.appendChild(svgEl('path',{d:barPathH(up?cx+1:cx-1-w,yy,w,rh/2-6,3,up?'right':'left'),class:c}));
      const t=svgEl('text',{x:up?cx+w+6:cx-w-6,y:yy+(rh/2-6)/2+4,'text-anchor':up?'start':'end',class:'val-t'});t.textContent=fmtSigned(v,2);g2.appendChild(t);});
    g2.addEventListener('pointermove',e=>showTip(bx=>{const hd=el('div','t-h');hd.append(el('span',null,SECTORS[r.k]||r.k),el('span',null,fmtSigned((r.alloc||0)+(r.sel||0)+(r.inter||0),2)+' pp'));bx.appendChild(hd);
      bx.append(tipRow('组合权重',r.wp==null?'—':r.wp.toFixed(1)+'%'),tipRow('基准权重',r.wb==null?'—':r.wb.toFixed(1)+'%'),tipRow('持仓板块收益',fmtPct(r.rp,2)),tipRow('板块收益',fmtPct(r.rb,2)),
        tipRow('板块配置效应',fmtSigned(r.alloc,2)+' pp',''),tipRow('选股效应',fmtSigned(r.sel,2)+' pp','cmp'),tipRow('交互效应',fmtSigned(r.inter,2)+' pp'));},e.clientX,e.clientY));
    g2.addEventListener('pointerleave',hideTip);svg.appendChild(g2);});
  box.replaceChildren(svg);
}
$('#attr-win').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;attrWin=b.dataset.w;$$('#attr-win button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));if(hasData)renderAttr();});
$('#rot-win').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;rotWin=b.dataset.w;$$('#rot-win button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));if(hasData)renderRotBars();});
$('#rot-set').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;rotSet=b.dataset.s;$$('#rot-set button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));if(hasData)renderRotBars();});

/* ---------- 个股抽屉 ---------- */
const DW={open:false,t:null,data:null,mode:'price',range:'3M',timer:null,seq:0};
const dwEl=$('#drawer'),dwBg=$('#drawer-bg'),dwBody=$('#dw-body');
const DW_RANGE={'1M':21,'3M':63,'6M':126,'1Y':400};
const dwCls=v=>v==null?'':v>0.0001?'up-ink':v<-0.0001?'dn-ink':'';
const mdLab=s=>s?s.slice(5).replace('-','/'):'';
function stockList(){return byWeight.map(h=>h.t);}
function openStock(t,fromHistory){
  if(!t)return;t=String(t).toUpperCase();hideTip();
  const first=!DW.open;const changed=DW.t!==t;DW.open=true;DW.t=t;
  if(!fromHistory){try{history.pushState({stock:t},'','#stock='+t);}catch(e){}}
  dwEl.hidden=false;dwBg.hidden=false;requestAnimationFrame(()=>{dwEl.classList.add('on');dwBg.classList.add('on');});
  $('#dw-tk').textContent=t;const h=H.find(x=>x.t===t);$('#dw-name').textContent=h?h.n:'加载中…';
  if(first)document.addEventListener('keydown',dwKeys);
  if(changed){DW.data=null;dwBody.replaceChildren(el('div','empty','加载中…'));dwBody.scrollTop=0;}
  loadStock(false);
  clearInterval(DW.timer);if(!DEMO)DW.timer=setInterval(()=>{if(DW.open&&!S.paused)loadStock(true);},60000);
  updateNav();
}
async function loadStock(silent){
  const t=DW.t,seq=++DW.seq;
  try{
    const res=await fetchStock(t);const r={ok:res.ok,status:res.status},j=res.j;
    if(seq!==DW.seq||!DW.open)return;
    if(!r.ok){if(!silent)dwBody.replaceChildren(el('div','empty',j.error||('服务返回 HTTP '+r.status)));return;}
    DW.data=j;renderStock();
  }catch(e){if(seq===DW.seq&&!silent)dwBody.replaceChildren(el('div','empty','加载失败：'+e.message));}
}
function closeStock(fromHistory){
  if(!DW.open)return;DW.open=false;clearInterval(DW.timer);document.removeEventListener('keydown',dwKeys);hideTip();
  dwEl.classList.remove('on');dwBg.classList.remove('on');
  setTimeout(()=>{if(!DW.open){dwEl.hidden=true;dwBg.hidden=true;}},320);
  if(!fromHistory&&location.hash.indexOf('#stock=')===0){try{history.pushState(null,'',location.pathname+location.search);}catch(e){}}
}
function stepStock(dir){const list=stockList();if(!list.length)return;let i=list.indexOf(DW.t);i=i<0?0:(i+dir+list.length)%list.length;openStock(list[i]);}
function updateNav(){const i=stockList().indexOf(DW.t);$('#dw-prev').disabled=i<0;$('#dw-next').disabled=i<0;}
function dwKeys(e){if(e.target&&/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName))return;if(e.key==='Escape')closeStock();else if(e.key==='ArrowLeft')stepStock(-1);else if(e.key==='ArrowRight')stepStock(1);}
$('#dw-close').addEventListener('click',()=>closeStock());dwBg.addEventListener('click',()=>closeStock());
$('#dw-prev').addEventListener('click',()=>stepStock(-1));$('#dw-next').addEventListener('click',()=>stepStock(1));
document.addEventListener('click',e=>{const n=e.target.closest('[data-t]');if(!n||n.closest('#drawer')||e.target.closest('a'))return;openStock(n.dataset.t);});
document.addEventListener('keydown',e=>{if(e.key!=='Enter'||!e.target.closest)return;const n=e.target.closest('[data-t]');if(n&&!n.closest('#drawer'))openStock(n.dataset.t);});
window.addEventListener('popstate',()=>{const m=location.hash.match(/^#stock=([A-Za-z0-9.\-]+)/);if(m)openStock(m[1],true);else closeStock(true);});
function statTile(l,v,d,c){const b=el('div','stat');b.append(el('div','sl',l),el('div','sv'+(c?' '+c:''),v),el('div','sd',d||''));return b;}
function secBox(title,sub,ctl){const s=el('div','dw-sec');const h=el('div','dw-h');const l=el('div');l.appendChild(el('h4',null,title));if(sub)l.appendChild(el('div','sub',sub));h.appendChild(l);if(ctl)h.appendChild(ctl);s.appendChild(h);return s;}
function renderStock(){
  const d=DW.data;if(!d)return;const parts=[];
  $('#dw-name').textContent=d.name||d.t;
  const tags=el('div','dw-tags');
  if(d.sector)tags.appendChild(el('span','tag mk',d.sector));
  if(d.ai)tags.appendChild(el('span','tag','AI 链 · '+d.ai));
  if(d.role)tags.appendChild(el('span','tag mk','权重第 '+d.role.rank_w+' / '+d.role.n));else tags.appendChild(el('span','tag ghost','非持仓 · 风向标'));
  if(d.info&&d.info.industry)tags.appendChild(el('span','sub',d.info.industry));
  const pr=el('div','dw-price');pr.appendChild(el('span','big','$'+fmtNum(d.px)));const dl=el('span','delta '+dirCls(d.chg));dl.append(el('span',null,fmtSigned(d.px-d.prev)),el('span','pct',fmtPct(d.chg)));pr.appendChild(dl);
  const rel=el('div','dw-rel');
  const relItem=(l,v)=>{const s=el('span');s.appendChild(document.createTextNode(l+' '));const b=el('b',dwCls(v));b.textContent=v==null?'—':fmtSigned(v,2)+' pp';s.appendChild(b);return s;};
  rel.append(relItem('相对 SPMO 今日',(d.rel_spmo||{}).d1),relItem('相对 SPY 今日',(d.rel_spy||{}).d1),el('span',null,'昨收 '+fmtNum(d.prev)+' · 报价 '+(d.quote_time||'')+' ET'));
  const intraSec=secBox('日内走势','相对昨收 · 灰线为 SPMO');const ib=el('div','chart-wrap');intraSec.appendChild(ib);
  const ctl=el('div','ctl');const segM=el('div','seg');[['price','价格与均线'],['rel','相对 SPMO / SPY']].forEach(([k,l])=>{const b=el('button',null,l);b.type='button';b.setAttribute('aria-pressed',String(DW.mode===k));b.addEventListener('click',()=>{DW.mode=k;renderStock();});segM.appendChild(b);});
  const segR=el('div','seg');Object.keys(DW_RANGE).forEach(k=>{const b=el('button',null,k);b.type='button';b.setAttribute('aria-pressed',String(DW.range===k));b.addEventListener('click',()=>{DW.range=k;renderStock();});segR.appendChild(b);});
  ctl.append(segM,segR);
  const histSec=secBox('走势',null,ctl);const hl=el('div','legend');const hb=el('div','chart-wrap');histSec.append(hl,hb);
  const retSec=secBox('区间收益','小字为相对 SPMO 的差距（pp）');const rg=el('div','stat-grid cols3');
  [['d1','今日'],['d5','5 日'],['d21','21 日'],['d63','63 日'],['ytd','今年以来'],['d252','一年']].forEach(([k,l])=>{const v=(d.wins||{})[k],r=(d.rel_spmo||{})[k];rg.appendChild(statTile(l,fmtPct(v,1),r==null?'—':'vs SPMO '+fmtSigned(r,1),dwCls(v)));});
  retSec.appendChild(rg);
  let roleSec=null;
  if(d.role){const r=d.role;roleSec=secBox('在 SPMO 里的角色','贡献 = 权重 × 涨跌幅，单位 bp');const g=el('div','stat-grid cols3');
    g.append(statTile('权重',r.w.toFixed(2)+'%','第 '+r.rank_w+' 大，共 '+r.n+' 只'),
      statTile('今日贡献',r.contrib_d1==null?'—':fmtSigned(r.contrib_d1,1)+' bp','SPMO 今日 '+fmtPct(d.etf_chg,2),dwCls(r.contrib_d1)),
      statTile('21 日贡献',r.contrib_d21==null?'—':fmtSigned(r.contrib_d21,0)+' bp','按当前权重近似',dwCls(r.contrib_d21)),
      statTile('动量 z 值',r.mom==null?'—':fmtSigned(r.mom,2)+'σ',r.rank_m?'持仓内第 '+r.rank_m+' / '+r.n_m:'需一年以上日线'),
      statTile('动量分组',r.tercile||'—','按 12−1 月风险调整收益'),
      statTile('下次财报',r.earnings?mdLab(r.earnings):'—',r.days_to_earnings==null?'':r.days_to_earnings>=0?r.days_to_earnings+' 天后':'已过 '+(-r.days_to_earnings)+' 天',(r.days_to_earnings!=null&&r.days_to_earnings>=0&&r.days_to_earnings<=14)?'dn-ink':''));
    roleSec.appendChild(g);}
  const h=d.health||{};const hs=secBox('动量体检','过去一年日线');const hg=el('div','stat-grid cols3');
  hg.append(statTile('距 52 周高',fmtPct(h.hi52,1),h.hi52_date?mdLab(h.hi52_date)+' 创高':'',(h.hi52!=null&&h.hi52<=-20)?'dn-ink':''),
    statTile('距 52 周低',fmtPct(h.lo52,1),h.lo52_date?mdLab(h.lo52_date)+' 见低':''),
    statTile('50 日均线',h.ma50==null?'—':fmtPct(h.ma50,1),h.ma50==null?'':h.ma50>=0?'在均线之上':'在均线之下',dwCls(h.ma50)),
    statTile('200 日均线',h.ma200==null?'—':fmtPct(h.ma200,1),h.ma200==null?'不足 200 天':h.ma200>=0?'在均线之上':'在均线之下',dwCls(h.ma200)),
    statTile('RSI (14)',h.rsi==null?'—':h.rsi.toFixed(0),h.rsi==null?'':h.rsi>=70?'超买区':h.rsi<=30?'超卖区':'中性区',h.rsi>=70?'dn-ink':h.rsi<=30?'up-ink':''),
    statTile('量比',h.volr==null?'—':h.volr.toFixed(2)+'×',h.vol_today?'今日 '+compact(h.vol_today)+' / 30 日均 '+compact(h.avg_vol):'盘前或休市'),
    statTile('贝塔（对 SPY）',h.beta==null?'—':h.beta.toFixed(2),'一年日收益回归'),
    statTile('年化波动',h.vol==null?'—':h.vol.toFixed(0)+'%','与 SPMO 相关 '+(h.corr_spmo==null?'—':h.corr_spmo.toFixed(2))),
    statTile('一年最大回撤',fmtPct(h.mdd,1),'自区间最高点','dn-ink'));
  hs.appendChild(hg);
  const inf=d.info||{};const fs=secBox('基本面','Yahoo Finance · 每日更新');const fg=el('div','stat-grid cols3');
  fg.append(statTile('市值',inf.mcap?'$'+compact(inf.mcap):'—',inf.industry||''),statTile('市盈率',inf.pe==null?'—':inf.pe.toFixed(1),'前瞻 '+(inf.fpe==null?'—':inf.fpe.toFixed(1))),statTile('股息率',inf.dy?inf.dy.toFixed(2)+'%':'—',''));
  fs.appendChild(fg);
  const ns=secBox('相关新闻','Yahoo Finance RSS · 每 10 分钟');const ul=el('ul','dw-news');
  if(!(d.news||[]).length)ul.appendChild(el('li','sub','暂无新闻'));
  (d.news||[]).forEach(n=>{const li=el('li','news-item');const a=el('a',null,n.title);a.href=n.url;a.target='_blank';a.rel='noopener noreferrer';li.appendChild(a);const meta=el('div','news-meta');meta.append(el('span',null,n.source||''),el('span',null,relTime(n.ts)));li.appendChild(meta);ul.appendChild(li);});
  ns.appendChild(ul);
  const foot=el('div','dw-foot','交易日 '+d.session+' · 现价每 60 秒，日线每 30 分钟 · 数字按规则计算，不构成投资建议。');
  parts.push(tags,pr,rel,intraSec,histSec,retSec);if(roleSec)parts.push(roleSec);parts.push(hs,fs,ns,foot);
  dwBody.replaceChildren(...parts);
  renderDwIntra(ib,d);renderDwHist(hb,hl,d);
}
function lastIdx(a){for(let i=a.length-1;i>=0;i--)if(a[i]!=null)return i;return -1;}
function dwLines(box,lines,opts){
  const W=box.clientWidth||440,Hh=opts.h||190;const m={t:12,r:50,b:22,l:8};const n=opts.labels.length;
  let lo=Infinity,hi=-Infinity;lines.forEach(l=>l.vals.forEach(v=>{if(v!=null){lo=Math.min(lo,v);hi=Math.max(hi,v);}}));
  if(!(hi>=lo)||n<2){empty(box,opts.emptyText||'暂无数据');return;}
  if(opts.zero!=null){lo=Math.min(lo,opts.zero);hi=Math.max(hi,opts.zero);}
  const pad=(hi-lo)*.1||1;lo-=pad;hi+=pad;
  const px=i=>m.l+i/Math.max(1,n-1)*(W-m.l-m.r),py=v=>m.t+(hi-v)/(hi-lo)*(Hh-m.t-m.b);
  const svg=svgEl('svg',{viewBox:'0 0 '+W+' '+Hh,width:W,height:Hh,class:'chart','aria-label':opts.label||''});
  niceTicks(lo,hi,4).forEach(v=>{const y=py(v);svg.appendChild(svgEl('line',{x1:m.l,x2:W-m.r,y1:y,y2:y,class:(opts.zero!=null&&Math.abs(v-opts.zero)<1e-9)?'axis-l':'grid-l'}));const t=svgEl('text',{x:W-m.r+6,y:y+4,class:'axis-t'});t.textContent=opts.fmt(v);svg.appendChild(t);});
  const xtN=Math.min(W<380?3:5,n);for(let j=0;j<xtN;j++){const i=Math.round(j/(xtN-1)*(n-1));const t=svgEl('text',{x:px(i),y:Hh-6,class:'axis-t','text-anchor':j===0?'start':j===xtN-1?'end':'middle'});t.textContent=opts.labels[i];svg.appendChild(t);}
  lines.forEach(l=>{let dd='',pen=false;l.vals.forEach((v,i)=>{if(v==null){pen=false;return;}dd+=(pen?'L':'M')+px(i).toFixed(1)+','+py(v).toFixed(1);pen=true;});if(dd)svg.appendChild(svgEl('path',{d:dd,class:'ln '+l.cls}));
    const li=lastIdx(l.vals);if(li>=0&&l.mk)svg.appendChild(svgEl('circle',{cx:px(li),cy:py(l.vals[li]),r:3.5,class:'mk '+l.mk}));});
  const cross=svgEl('g',{visibility:'hidden'});const cl=svgEl('line',{y1:m.t,y2:Hh-m.b,class:'cross'});cross.appendChild(cl);svg.appendChild(cross);
  const hit=svgEl('rect',{x:m.l,y:m.t,width:W-m.l-m.r,height:Hh-m.t-m.b,class:'hit'});svg.appendChild(hit);
  hit.addEventListener('pointermove',e=>{const b=svg.getBoundingClientRect();const x=(e.clientX-b.left)*(W/b.width);const idx=clamp(Math.round((x-m.l)/(W-m.l-m.r)*(n-1)),0,n-1);const X=px(idx);cl.setAttribute('x1',X);cl.setAttribute('x2',X);cross.setAttribute('visibility','visible');
    showTip(bx=>{const hd=el('div','t-h');hd.append(el('span',null,opts.labels[idx]));bx.appendChild(hd);lines.forEach(l=>{const v=l.vals[idx];if(v!=null)bx.appendChild(tipRow(l.label,opts.fmt(v),l.key));});},e.clientX,e.clientY);});
  hit.addEventListener('pointerleave',()=>{cross.setAttribute('visibility','hidden');hideTip();});
  box.replaceChildren(svg);
}
function ffill(a,from,to){let last=null;for(let i=from;i<=to;i++){if(a[i]==null)a[i]=last;else last=a[i];}return a;}
function renderDwIntra(box,d){
  const pts=d.intraday||[];if(pts.length<2){empty(box,'盘前或休市，暂无分钟线');return;}
  const s=new Array(N_SESSION).fill(null),e=new Array(N_SESSION).fill(null);
  pts.forEach(p=>{if(p[1]!=null)s[p[0]]=p[1];});intra.forEach(p=>{e[p.i]=p.spmo;});
  const sl=lastIdx(s),el2=lastIdx(e);ffill(s,pts[0][0],sl);if(el2>=0)ffill(e,intra[0].i,el2);
  const labels=[];for(let i=0;i<N_SESSION;i++)labels.push(minLabel(i));
  dwLines(box,[{vals:e,cls:'ln-ctx',mk:'',label:'SPMO',key:'ctx'},{vals:s,cls:'ln-spmo',mk:'mk-spmo',label:d.t,key:''}],{h:140,labels,fmt:v=>fmtPct(v,2),zero:0,label:d.t+' 日内走势'});
}
function renderDwHist(box,lg,d){
  const sr=d.series||{};const n=(sr.dates||[]).length;if(n<5){empty(box);lg.replaceChildren();return;}
  const k=Math.min(n,DW_RANGE[DW.range]+1);const cut=a=>(a||[]).slice(-k);
  const dates=cut(sr.dates),labels=dates.map(x=>x.slice(5).replace('-','/'));
  lg.replaceChildren();
  const key=(cls,txt,val)=>{const s=el('span','lg-key');s.append(el('i',cls||null),document.createTextNode(txt+' '),el('b',null,val));return s;};
  if(DW.mode==='price'){
    const close=cut(sr.close),ma50=cut(sr.ma50),ma200=cut(sr.ma200);
    dwLines(box,[{vals:ma200,cls:'ln-ma200',label:'200 日均线',key:'ctx'},{vals:ma50,cls:'ln-ma50',label:'50 日均线',key:'cmp'},{vals:close,cls:'ln-spmo',mk:'mk-spmo',label:'收盘',key:''}],{h:200,labels,fmt:v=>fmtNum(v,v>=100?0:2),label:d.t+' 价格'});
    const li=lastIdx(close);lg.append(key('','收盘',fmtNum(close[li])),key('ma50','50 日',ma50[lastIdx(ma50)]==null?'—':fmtNum(ma50[lastIdx(ma50)])),key('ma200','200 日',ma200[lastIdx(ma200)]==null?'—':fmtNum(ma200[lastIdx(ma200)])));
  }else{
    const norm=a=>{const arr=cut(a);const f=arr.findIndex(v=>v!=null);if(f<0||!arr[f])return arr.map(()=>null);return arr.map(v=>v==null?null:v/arr[f]*100);};
    const s=norm(sr.close),p=norm(sr.spmo),y=norm(sr.spy);
    dwLines(box,[{vals:y,cls:'ln-ctx',label:'SPY',key:'ctx'},{vals:p,cls:'ln-spy',mk:'mk-spy',label:'SPMO',key:'cmp'},{vals:s,cls:'ln-spmo',mk:'mk-spmo',label:d.t,key:''}],{h:200,labels,fmt:v=>v.toFixed(0),zero:100,label:d.t+' 相对表现'});
    const a=s[lastIdx(s)],b=p[lastIdx(p)],c=y[lastIdx(y)];
    lg.append(key('',d.t,a==null?'—':a.toFixed(1)),key('cmp','SPMO',b==null?'—':b.toFixed(1)),key('ctx','SPY',c==null?'—':c.toFixed(1)));
    if(a!=null&&b!=null){const dlt=el('span',dwCls(a-b),'相对 SPMO '+fmtSigned(a-b,1)+' pp');lg.appendChild(dlt);}
  }
}

/* ---------- 刷新 ---------- */
function renderAll(){if(!hasData)return;renderClock();renderHero();buildTape();renderKPIs();buildHeat();renderContrib();renderSector();renderPerf();renderMomentum();renderMovers();renderRebalance();renderIntraday();renderAlerts();renderMeta();renderMarket();renderNews();renderPortfolio();renderWatch();renderRotation();renderAttr();}
let retryTimer=null;
async function refresh(force){
  if(S.paused&&!force)return;
  try{
    const r=await fetch(API.snap,{cache:'no-store'});
    const j=await r.json();
    if(!r.ok){
      showBanner(j.error||('服务返回 HTTP '+r.status));
      setLive('wait',hasData?'数据暂不可用，显示上一帧':'数据加载中…');
      if(!hasData){clearTimeout(retryTimer);retryTimer=setTimeout(()=>refresh(true),5000);}
      return;
    }
    const firstData=!hasData;applySnapshot(j);renderAll();
    if(DW.open)updateNav();
    if(firstData){const m=location.hash.match(/^#stock=([A-Za-z0-9.\-]+)/);if(m)openStock(m[1],true);}
    if(DEMO){showBanner('在线演示：这是 '+(META.session_date||'')+' '+(META.quote_time||'')+' ET 的静态快照，不会刷新。在本机运行 server.py 才能看到实时行情。');setLive('wait','演示快照 · 交易日 '+(META.session_date||''));$('#last-upd').textContent=(META.generated_at||'').slice(0,16);return;}
    if(j.stale_error)showBanner('最近一次刷新失败：'+j.stale_error+'（显示的是上一帧）');else hideBanner();
    setLive('ok','Yahoo Finance · 每 60 s 刷新 · 报价 '+(META.quote_time||'')+' ET');
    $('#last-upd').textContent=(META.generated_at||'').slice(11);
  }catch(e){
    showBanner('无法连接本地服务（server.py 是否在运行？）：'+e.message);setLive('err','未连接');
    clearTimeout(retryTimer);retryTimer=setTimeout(()=>refresh(true),10000);
  }
}

/* ---------- 控件 ---------- */
$('#range').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;S.range=b.dataset.r;$$('#range button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));$('#metric-range').textContent='区间 '+S.range;if(!hasData)return;renderPerf();renderKPIs();paintHeat();renderRS();renderDisp();if(!$('#heat-table').hidden)buildHeatTable();});
$('#metric').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;S.metric=b.dataset.m;$$('#metric button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));if(hasData)paintHeat();});
$('#conv').addEventListener('change',e=>{S.conv=e.target.value;document.documentElement.setAttribute('data-conv',S.conv);try{localStorage.setItem('spmo-conv',S.conv);}catch(err){}});
$('#pause').addEventListener('click',e=>{S.paused=!S.paused;e.currentTarget.setAttribute('aria-pressed',String(S.paused));e.currentTarget.textContent=S.paused?'继续刷新':'暂停刷新';if(S.paused)setLive('wait','已暂停刷新');else refresh(true);});
$$('.tgl').forEach(b=>b.addEventListener('click',()=>{const card=b.closest('.card');const on=b.getAttribute('aria-pressed')!=='true';b.setAttribute('aria-pressed',String(on));b.textContent=on?'图形':'表格';
  $$('[data-view]',card).forEach(x=>{x.hidden=on?x.dataset.view!=='table':x.dataset.view!=='chart';});
  const id=b.dataset.card;if(on&&hasData){if(id==='heat')buildHeatTable();if(id==='contrib')buildContribTable();if(id==='perf')buildPerfTable(rangeSeries());}}));
try{const saved=localStorage.getItem('spmo-conv');if(saved&&['us','cn','cvd'].includes(saved)){S.conv=saved;$('#conv').value=saved;document.documentElement.setAttribute('data-conv',saved);}}catch(e){}

document.addEventListener('langchange',()=>{if(hasData)renderAll();if(DW.open&&DW.data)renderStock();});

/* ---------- 启动 ---------- */
$('#metric-range').textContent='区间 '+S.range;
refresh(true);
if(!DEMO)setInterval(()=>refresh(false),60000);else{$("#pause").hidden=true;}
setInterval(renderClock,1000);
let rsT=null;const ro=new ResizeObserver(()=>{if(!hasData)return;clearTimeout(rsT);rsT=setTimeout(()=>{buildHeat();renderContrib();renderSector();renderPerf();renderHist();renderIntraday();renderSectorsToday();renderRotBars();renderRS();renderDisp();renderAttr();},120);});
ro.observe($('.page'));
})();
