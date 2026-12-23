/* XAMİY dashboard enhancement layer — kept separate from core app logic */
function dashChartPrefs(){const d={barType:'bar',period:6,metric:'both',source:'finance',incomeColor:'#20b981',expenseColor:'#f4728b',donutMetric:'expense',donutPalette:'vivid'};S.p.dashboardCharts=Object.assign(d,S.p.dashboardCharts||{});return S.p.dashboardCharts}
function dashMetricLabel(metric,c){const m={staff:['staff','payroll'],attendance:['att','hrs'],inventory:['inventory','stock'],invoices:['inv','amt']};return t((m[c.source]||['tin','tout'])[metric==='income'?0:1])}
function dashRows(){const c=dashChartPrefs(),d=Dt(),n=Math.max(3,Math.min(12,+c.period||6));if(c.source==='staff'){const st=d.staff||[];return[{label:t('staff'),income:st.length,expense:st.reduce((s,q)=>s+(+q.s||0),0)}]}if(c.source==='attendance'){const at=d.att||[];return[{label:t('att'),income:at.length,expense:at.reduce((s,q)=>s+(+q.h||0),0)}]}if(c.source==='inventory'){const iv=d.inventory||[];return[{label:t('inventory'),income:iv.length,expense:iv.reduce((s,q)=>s+(+q.qty||0),0)}]}if(c.source==='invoices'){const iv=d.inv||[];return[{label:t('inv'),income:iv.length,expense:iv.reduce((s,q)=>s+(+q.a||0),0)}]}const a=[];for(let j=n-1;j>=0;j--){const dt=new Date();dt.setDate(1);dt.setMonth(dt.getMonth()-j);const m=ym(dt),x=d.tx.filter(q=>q.m===m);a.push({label:dt.toLocaleDateString(S.p.lang,{month:'short'}),income:x.filter(q=>q.t==='i').reduce((s,q)=>s+q.a,0),expense:x.filter(q=>q.t==='e').reduce((s,q)=>s+q.a,0)})}return a}
function dashBarChart(rows,c){const w=620,h=230,l=22,r=14,top=18,ph=170,step=(w-l-r)/rows.length,keys=c.metric==='both'?['income','expense']:[c.metric],max=Math.max(1,...rows.flatMap(x=>keys.map(k=>Math.abs(k==='net'?x.income-x.expense:x[k])))),y=v=>top+ph-Math.max(0,v)/max*ph;let marks='';if(c.barType==='line'||c.barType==='area'){marks=keys.map(k=>{const color=k==='income'?c.incomeColor:c.expenseColor,pts=rows.map((v,i)=>[l+step*(i+.5),y(k==='net'?v.income-v.expense:v[k])]),pointStr=pts.map(p=>p.join(',')).join(' '),area=c.barType==='area'?'<polygon class="chart-area-fade" points="'+(l+step*.5)+','+(top+ph)+' '+pointStr+' '+(l+step*(rows.length-.5))+','+(top+ph)+'" fill="'+color+'" opacity=".13"/>':'';return area+'<polyline class="chart-line-draw" pathLength="1" fill="none" stroke="'+color+'" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" points="'+pointStr+'"/>'+pts.map(p=>'<circle class="chart-point" cx="'+p[0]+'" cy="'+p[1]+'" r="4" fill="'+color+'"/>').join('')}).join('')}else marks=rows.map((v,i)=>keys.map((k,j)=>{const value=Math.abs(k==='net'?v.income-v.expense:v[k]),bw=Math.min(25,step/(keys.length+1)),x=l+step*i+step*.18+j*(bw+5),height=value/max*ph,color=k==='income'?c.incomeColor:c.expenseColor;return '<rect class="chart-bar" style="--bar-delay:'+(i*55+j*80)+'ms" x="'+x+'" y="'+(top+ph-height)+'" width="'+bw+'" height="'+height+'" rx="5" fill="'+color+'"/>'}).join('')).join('');return '<svg class="dash-chart-svg" viewBox="0 0 '+w+' '+h+'" role="img" aria-label="'+t('dashChart')+'"><path d="M'+l+' '+(top+ph)+'H'+(w-r)+'" stroke="var(--b)"/>'+marks+rows.map((v,i)=>'<text x="'+(l+step*(i+.5))+'" y="214" text-anchor="middle" fill="var(--mu)" font-size="12">'+escX(v.label)+'</text>').join('')+'</svg>'}
function dashDonutChart(){const c=dashChartPrefs(),d=Dt(),type=c.donutMetric==='income'?'i':'e',palette=c.donutPalette==='soft'?['#8fa9f8','#b39ae9','#e7a4c5','#e8bd83','#a7d6b2','#85c9c5','#9bc9e8','#b5bac8']:['#20b981','#60a5fa','#a78bfa','#f472b6','#fb923c','#facc15','#2dd4bf','#818cf8'];let items=[];if(c.source==='staff'){const st=d.staff||[];items=Array.from(new Set(st.map(x=>x.r||'Other'))).map((k,i)=>({k,v:st.filter(x=>(x.r||'Other')===k).length,color:palette[i%palette.length]}))}else if(c.source==='inventory'){const iv=d.inventory||[];items=[{k:'In stock',v:iv.reduce((s,x)=>s+(+x.qty||0),0),color:palette[0]},{k:'Low stock',v:iv.filter(x=>(+x.qty||0)<=(+x.reorder||0)).length,color:palette[1]}]}else if(c.source==='attendance'){const at=d.att||[];items=Array.from(new Set(at.map(x=>x.n||'Unknown'))).map((k,i)=>({k,v:at.filter(x=>(x.n||'Unknown')===k).reduce((s,x)=>s+(+x.h||0),0),color:palette[i%palette.length]}))}else if(c.source==='invoices'){const iv=d.inv||[];items=[{k:'Paid',v:iv.filter(x=>x.p).reduce((s,x)=>s+(+x.a||0),0),color:palette[0]},{k:'Unpaid',v:iv.filter(x=>!x.p).reduce((s,x)=>s+(+x.a||0),0),color:palette[1]}].filter(x=>x.v>0)}else{const data=d.tx.filter(x=>x.t===type);items=cats().map((k,i)=>({k,v:data.filter(x=>(x.c||'other')===k).reduce((s,x)=>s+x.a,0),color:palette[i%palette.length]})).filter(x=>x.v>0)}const total=items.reduce((s,x)=>s+x.v,0);let off=0;const arcs=items.map(x=>{const p=x.v/(total||1)*100,z='<circle class="donut-arc" r="15.9" cx="21" cy="21" fill="none" stroke="'+x.color+'" stroke-width="6" pathLength="100" style="--arc:'+p+'%;--arc-delay:'+(off*6)+'ms" stroke-dasharray="'+p+' '+(100-p)+'" stroke-dashoffset="'+(25-off)+'"/>';off+=p;return z}).join('');return items.length?'<div class="dash-donut-wrap"><div class="donut-visual"><svg viewBox="0 0 42 42" role="img" aria-label="'+t('dashDonut')+'">'+arcs+'<circle r="10" cx="21" cy="21" fill="var(--c)"/></svg><b>'+(['finance','invoices'].includes(c.source)?$m(total):Math.round(total).toLocaleString())+'</b></div><div class="lgd">'+items.map(x=>'<div><i style="background:'+x.color+'"></i><span>'+escX(c.source==='finance'?cn(x.k):x.k)+'</span><b style="margin-inline-start:auto">'+(['finance','invoices'].includes(c.source)?$m(x.v):Math.round(x.v).toLocaleString())+'</b></div>').join('')+'</div></div>':'<p class="set-help">'+t('empty')+'</p>'}
function dashCompactMoney(n){
 const value=Number(n)||0;if(Math.abs(value)<1000000)return $m(value);
 const locale=S.p.lang==='ar'?'ar-u-nu-latn':'en';
 try{return new Intl.NumberFormat(locale,{style:'currency',currency:U()?.cur||'USD',notation:'compact',compactDisplay:'short',maximumFractionDigits:1}).format(value)}catch(e){return $m(value)}
}
function dashBalanceDonut(income,expense,c){
 const salesValue=Math.max(0,income),purchaseValue=Math.max(0,expense),total=salesValue+purchaseValue;
 const sales=total?salesValue/total*100:0,purchases=total?purchaseValue/total*100:0;
 return '<div class="dash-balance-donut"><div class="dash-hero-ring"><svg viewBox="0 0 42 42" role="img" aria-label="'+t('dashSales')+' '+sales.toFixed(0)+'% / '+t('dashPurchases')+' '+purchases.toFixed(0)+'%"><circle cx="21" cy="21" r="15.9" fill="none" stroke="rgba(255,255,255,.10)" stroke-width="4.6"/><circle class="dash-hero-arc" cx="21" cy="21" r="15.9" pathLength="100" fill="none" stroke="'+c.incomeColor+'" stroke-width="4.6" stroke-linecap="butt" style="--arc:'+sales+';--offset:0"/><circle class="dash-hero-arc dash-hero-arc-second" cx="21" cy="21" r="15.9" pathLength="100" fill="none" stroke="'+c.expenseColor+'" stroke-width="4.6" stroke-linecap="butt" style="--arc:'+purchases+';--offset:'+(-sales)+'"/></svg><div class="dash-hero-center"><div class="dash-hero-stat"><div class="dash-hero-stat-head"><i style="background:'+c.incomeColor+'"></i><span>'+t('dashSales')+'</span><small>'+sales.toFixed(0)+'%</small></div><b class="dash-hero-amount" data-count="'+salesValue+'" title="'+$m(salesValue)+'">'+dashCompactMoney(salesValue)+'</b></div><div class="dash-hero-stat"><div class="dash-hero-stat-head"><i style="background:'+c.expenseColor+'"></i><span>'+t('dashPurchases')+'</span><small>'+purchases.toFixed(0)+'%</small></div><b class="dash-hero-amount" data-count="'+purchaseValue+'" title="'+$m(purchaseValue)+'">'+dashCompactMoney(purchaseValue)+'</b></div></div></div></div>';
}
function dashLayoutPrefs(){
 const d={sections:['hero','kpis','actions','chart','recent'],hidden:[],actions:['income','expense','tx','rep','bud','wal','goals','calc'],hiddenActions:['goals','calc']};
 const s=S.p.dashboardLayout=Object.assign({},d,S.p.dashboardLayout||{});
 for(const k of ['sections','actions'])if(!Array.isArray(s[k])||!s[k].length)s[k]=d[k].slice();
 for(const k of ['hidden','hiddenActions'])if(!Array.isArray(s[k]))s[k]=[];
 return s;
}
const DASH_SEC_LABELS={hero:()=>t('dashSecHero'),kpis:()=>t('dashSecKpis'),actions:()=>t('dashSecActions'),chart:()=>t('dashTrend'),recent:()=>t('tx')};
const DASH_ACTION_POOL=['income','expense','tx','rep','bud','wal','goals','calc'];
const DASH_ACTION_LABELS={income:()=>t('qIncome'),expense:()=>t('qExpense'),tx:()=>t('tx'),rep:()=>t('rep'),bud:()=>t('bud'),wal:()=>t('wal'),goals:()=>t('goals'),calc:()=>t('calc')};
function dashActionAvailable(k){return SEC[sec()].indexOf(k)>=0}
function dashQuick(k){
 if(k==='income'||k==='expense'){nav('tx');const tt=document.getElementById('tt');if(tt)tt.value=k==='income'?'i':'e';const ta=document.getElementById('ta');if(ta)ta.focus();return}
 if(dashActionAvailable(k))nav(k);
}
function dashLayoutMove(kind,idx,dir){
 const L=dashLayoutPrefs(),arr=L[kind],j=idx+dir;
 if(j<0||j>=arr.length)return;
 const x=arr[idx];arr[idx]=arr[j];arr[j]=x;
 save();nav(cur);
}
function dashLayoutToggle(kind,id){
 const L=dashLayoutPrefs(),h=L[kind==='sections'?'hidden':'hiddenActions'],i=h.indexOf(id);
 if(i>=0)h.splice(i,1);else h.push(id);
 save();nav(cur);
}
function dashLayoutReset(){
 S.p.dashboardLayout={sections:['hero','kpis','actions','chart','recent'],hidden:[],actions:['income','expense','tx','rep','bud','wal','goals','calc'],hiddenActions:['goals','calc']};
 save();nav(cur);
}
function dashKpis(i,o,d){
 const net=i-o,n=(d.tx||[]).length;
 const cell=(icon,label,value,cls)=>'<div class="dash-kpi '+cls+'"><span class="dash-kpi-icon">'+ic(icon,18)+'</span><div class="dash-kpi-copy"><small>'+label+'</small><h3>'+value+'</h3></div></div>';
 return cell('plus',t('tin'),$m(i),'k-in')+cell('minus',t('tout'),$m(o),'k-out')+cell('swap',t('bal'),$m(net),'k-net')+cell('tx',t('tx'),String(n),'k-n');
}
function dashActions(){
 const L=dashLayoutPrefs();
 return L.actions.filter(a=>DASH_ACTION_POOL.indexOf(a)>=0&&!L.hiddenActions.includes(a)).map(a=>{
  const av=dashActionAvailable(a),primary=a==='income'||a==='expense',icon=a==='income'?'plus':a==='expense'?'minus':a;
  return '<button class="dash-action'+(primary?(a==='income'?' primary':' out'):'')+(av?'':' off')+'"'+(av?'':' disabled')+' onclick="dashQuick(\''+a+'\')">'+ic(icon,17)+'<span>'+DASH_ACTION_LABELS[a]()+'</span></button>';
 }).join('');
}
P.dash=()=>{const d=Dt(),i=sum(d.tx,'i'),o=sum(d.tx,'e'),k=sec(),c=dashChartPrefs(),rows=dashRows(),keys=c.metric==='both'?['income','expense']:[c.metric];const L=dashLayoutPrefs();const blocks={hero:()=>'<section class="bal dash-balance dash-balance-hero" style="--g:'+SG[k]+'"><div class="dash-balance-main"><div class="dash-balance-copy"><div class="dash-hero-head"><span class="tg">'+ic(SI[k],16)+'<span>'+t('bal')+'</span></span><span class="dash-live-dot">●</span></div><div class="bn" data-count="'+(i-o)+'">'+$m(i-o)+'</div><p class="dash-balance-caption">'+t('dashBalanceCaption')+'</p></div>'+dashBalanceDonut(i,o,c)+'</div></section>',kpis:()=>'<div class="dash-kpis">'+dashKpis(i,o,d)+'</div>',actions:()=>'<div class="dash-actions">'+dashActions()+'</div>',chart:()=>'<div class="dash-charts-grid"><section class="card dash-chart-card"><div class="dash-chart-head"><div><h3>'+t('dashTrend')+'</h3><small>'+t('dashTrendSub')+'</small></div><span class="dash-chart-tag">'+t(c.barType==='line'?'dashLine':c.barType==='area'?'dashArea':'dashBars')+'</span></div>'+dashBarChart(rows,c)+'<div class="dash-legend">'+keys.map(x=>'<span><i style="background:'+(x==='income'?c.incomeColor:c.expenseColor)+'"></i>'+dashMetricLabel(x,c)+'</span>').join('')+'</div></section></div>',recent:()=>'<div class="card dash-recent"><div class="dash-recent-head"><h4>'+t('tx')+'</h4><button class="dash-more" onclick="nav(\'tx\')">'+t('more')+'</button></div>'+txList(d.tx.slice(-6).reverse(),0)+'</div>'};const html=L.sections.filter(s=>blocks[s]&&!L.hidden.includes(s)).map(s=>blocks[s]()).join('');return html?'<div class="dash-stack">'+html+'</div>':'<div class="card dash-empty">'+t('dashEmptyHint')+'</div>';};
P.acc=()=>{const u=U(),ms=mySecs();const secLbl=x=>x=='businesspro'?t('s4'):t('s'+SN[x]);const secsShow=ms.slice();if(entitled()&&!secsShow.includes('businesspro'))secsShow.push('businesspro');
const editForm=accEdit?`<div class="accEdit"><label>${t('name')}<input id="accName" value="${escX(u.name||'')}" autocomplete="name"></label><label>${t('cur')}<select id="accCur">${curOpts(u.cur)}</select></label><div class="row"><button class="btn" onclick="accSave()">${t('saveChanges')}</button><button class="btn g" onclick="accToggleEdit()">${t('cancel')}</button></div></div>`:'';
return `<h2 class="pt">${t('acc')}</h2>
<div class="card accprof">
<div class="li acchead"><span><b>${escX(u.name)}</b><br><small dir="ltr">${escX(S.sess)}</small></span><button class="ib" onclick="accToggleEdit()" aria-label="${t('editProfile')}" title="${t('editProfile')}">${penIc}</button></div>
<div class="li"><span>${t('email')}</span><b dir="ltr">${escX(S.sess)}</b></div>
<div class="li"><span>${t('secH2')}</span><b>${secsShow.map(secLbl).join(' · ')}</b></div>
<div class="li"><span>${t('cur')}</span><b>${escX(u.cur||'USD')}</b></div>
<div class="li"><span>${t('langLbl')}</span><b>${S.p.lang=='ar'?'العربية':'English'}</b></div>
<div class="li"><span>${t('nrTx')}</span><b>${(secData('personal').tx||[]).length}</b></div>
<div class="li"><span>${t('nrLinks')}</span><b>${links().length}</b></div>
<div class="li"><span>${t('nrBiz')}</span><b>${bizList().length-1}</b></div>
<div class="li"><span>${t('lmCo')}</span><b>${bpOwned().length}</b></div>
${editForm}
</div>
<h4 style="margin:1.4rem 0 .6rem">${t('secH2')}</h4>
<div class="secs accsecs">
<button class="btn bigsec ${sec()=='personal'?'':'g'}" onclick="setSec('personal')">${ic('user',16)} ${t('s1')}${sec()=='personal'?' ✓':''}</button>
<button class="btn bigsec ${entitled()?'':'g'}" onclick="${entitled()?'openBP()':"nav('cust')"}">${ic('pro',16)} ${t('s4')}${entitled()?' ✓':' — '+t('secOffLbl')}</button>
</div>
<p class="set-help">${t('switchHint')}</p>
<div class="row" style="margin-top:.6rem"><button class="btn g" onclick="nav('cust')">${ic('cust',16)} ${t('cust')}</button></div>
${bpOwned().length?`<h4 style="margin:1.4rem 0 .6rem">${t('s4')} — ${t('bpCompanies')}</h4><div class="card">${bpOwned().map(c=>`<div class="li"><span>${escX(c.name)} <small>(${t(c.kind=='store'?'bizStore':'bizCompany')})</small></span><button class="btn g sm" onclick="openBP()">${t('bpOpen')}</button></div>`).join('')}</div>`:''}
<h4 style="margin:1.4rem 0 .6rem">${t('linkSecs')}</h4>
<div class="card qk">
<div class="row"><label>${t('qkFrom')}<select id="qkFrom"><option value="personal">${t('s1')}</option><option value="businesspro">${t('s4')}</option></select></label><label>${t('qkTo')}<select id="qkTo"><option value="businesspro">${t('s4')}</option><option value="personal">${t('s1')}</option></select></label></div>
<div class="row"><label>${t('qkKind')}<select id="qkKind"><option value="inc">${t('qkInc')}</option><option value="exp">${t('qkExp')}</option></select></label><label>${t('qkAmt')}<input id="qkAmt" type="number" min="0" step="any" placeholder="0"></label></div>
<input id="qkNote" placeholder="${t('qkNoteP')}">
<div class="row"><button class="btn" onclick="quickTransfer()">${ic('link',16)} ${t('qkExec')}</button><button class="btn g" onclick="nav('link')">${t('openLinkFull')}</button></div>
</div>
<h4 style="margin:1.4rem 0 .6rem">${t('changePw')}</h4>
<div class="card">
<input id="cpCur" type="password" placeholder="${t('curPw')}" autocomplete="current-password">
<input id="cpNew" type="password" placeholder="${t('newPw')}" autocomplete="new-password">
<input id="cpNew2" type="password" placeholder="${t('newPw2')}" autocomplete="new-password">
<button class="btn" onclick="chgPw()">${t('changePw')}</button>
</div>
<div class="row" style="margin-top:1rem">
<button class="btn g" onclick="swap()">${ic('swap',16)} ${t('switch')}</button>
<button class="btn g neg" onclick="resetDataAll()">${ic('trash',16)} ${t('resetAll')}</button>
<button class="btn g" onclick="logout()">${ic('out',16)} ${t('logout')}</button>
</div><div class="account-backup">${P.backup()}</div>`};
function setDashChart(k,v){const c=dashChartPrefs();c[k]=k==='period'?Number(v):v;save();nav(cur==='dash'?'dash':'set')}
const baseSettingsRenderer=P.set;
P.set=function(){
 if(settingsPage==='layout'){
  const L=dashLayoutPrefs(),back=S.p.lang==='ar'?'رجوع':'Back';
  const row=(kind,id,idx,label)=>{const hiddenList=kind==='sections'?L.hidden:L.hiddenActions,isHidden=hiddenList.includes(id),avail=kind==='actions'?dashActionAvailable(id):true;return '<div class="layout-row'+(isHidden?' hidden-row':'')+(avail?'':' off')+'"><span class="layout-label">'+label+(avail?'':' <small>'+t('dashUnavailable')+'</small>')+(isHidden?' <b class="layout-hidden-tag">'+t('dashHidden')+'</b>':'')+'</span><span class="layout-ctrls"><button class="ib" onclick="dashLayoutMove(\''+kind+'\','+idx+',-1)"'+(idx===0?' disabled':'')+' aria-label="Up">'+ic('up',16)+'</button><button class="ib" onclick="dashLayoutMove(\''+kind+'\','+idx+',1)"'+(idx===L[kind].length-1?' disabled':'')+' aria-label="Down">'+ic('down',16)+'</button><button class="ib" onclick="dashLayoutToggle(\''+kind+'\',\''+id+'\')" aria-label="Toggle">'+ic(isHidden?'eyeOff':'eye',16)+'</button></span></div>'};
  const secRows=L.sections.map((id,idx)=>row('sections',id,idx,DASH_SEC_LABELS[id]?DASH_SEC_LABELS[id]():id)).join('');
  const actRows=L.actions.map((id,idx)=>row('actions',id,idx,DASH_ACTION_LABELS[id]?DASH_ACTION_LABELS[id]():id)).join('');
  return '<div class="settings-head settings-subhead"><button class="settings-back" onclick="settingsBack()">‹ <span>'+back+'</span></button><div class="settings-page-title"><h2 class="pt">'+t('dashLayout')+'</h2></div></div><p class="set-help">'+t('dashLayoutDesc')+'</p><div class="card settings-card layout-card"><h3 class="layout-title">'+t('dashBlocksT')+'</h3>'+secRows+'</div><div class="card settings-card layout-card"><h3 class="layout-title">'+t('dashActionsT')+'</h3>'+actRows+'</div><div class="row" style="margin-top:1rem"><button class="btn g" onclick="dashLayoutReset()">'+ic('swap',16)+' '+t('dashReset')+'</button></div>';
 }
 if(settingsPage==='charts'){
  const c=dashChartPrefs(),swatches=['#20b981','#38bdf8','#818cf8','#a78bfa','#f472b6','#fb923c','#facc15','#f45c78'];
  const select=(key,label,opts)=>'<label>'+label+'<select onchange="setDashChart(\''+key+'\',this.value)">'+opts.map(([v,l])=>'<option value="'+v+'" '+(c[key]===v?'selected':'')+'>'+l+'</option>').join('')+'</select></label>';
  const palette=(key,label)=>'<div class="color-choice"><span>'+label+'</span><div class="color-swatches">'+swatches.map(x=>'<button type="button" class="color-swatch '+(c[key]===x?'selected':'')+'" style="--swatch:'+x+'" onclick="setDashChart(\''+key+'\',\''+x+'\')" aria-label="'+x+'"></button>').join('')+'<label class="custom-color" title="'+t('dashCustomColor')+'">＋<input type="color" value="'+c[key]+'" onchange="setDashChart(\''+key+'\',this.value)"></label></div></div>';
  const back=S.p.lang==='ar'?'رجوع':'Back';
  return '<div class="settings-head settings-subhead"><button class="settings-back" onclick="settingsBack()">‹ <span>'+back+'</span></button><div class="settings-page-title"><h2 class="pt">'+t('charts')+'</h2></div></div><div class="card settings-card"><section class="set-section"><h3>'+t('dashTrend')+'</h3>'+select('barType',t('dashChartType'),[['bar',t('dashBars')],['line',t('dashLine')],['area',t('dashArea')]])+select('source',t('dashSource'),[['finance',t('dashFinance')],['staff',t('staff')],['attendance',t('att')],['inventory',t('inventory')],['invoices',t('inv')]])+select('period',t('dashPeriod'),[['3','3'],['6','6'],['12','12']])+select('metric',t('dashMetric'),[['both',t('dashBoth')],['income',dashMetricLabel('income',c)],['expense',dashMetricLabel('expense',c)]])+'<div class="dash-color-settings">'+palette('incomeColor',t('tin'))+palette('expenseColor',t('tout'))+'</div><p class="set-help">'+t('dashColorHelp')+'</p></section></div>';
 }
 let html=baseSettingsRenderer();
 if(settingsPage==='home')html=html.slice(0,-6)+'<button class="settings-link" onclick="settingsPage=\'layout\';nav(\'set\')"><span class="settings-link-icon">✦</span><span class="settings-link-copy"><b>'+t('dashLayout')+'</b><small>'+(S.p.lang==='ar'?'رتّب العناصر والأزرار كما تشاء':'Reorder and shape your home')+'</small></span><span class="settings-chevron">‹</span></button>'+'<button class="settings-link" onclick="settingsPage=\'charts\';nav(\'set\')"><span class="settings-link-icon">◷</span><span class="settings-link-copy"><b>'+t('charts')+'</b><small>'+(S.p.lang==='ar'?'تخصيص الرسوم والبيانات والألوان':'Customize charts, data and colors')+'</small></span><span class="settings-chevron">‹</span></button></div>';
 return html;
};
Object.assign(D.ar,{dashSales:'المبيعات',dashPurchases:'المشتريات',dashBalanceCaption:'إجمالي المبيعات والمشتريات',dashTrend:'الحركة المالية',dashTrendSub:'ملخص شهري للدخل والمصروفات',dashBreakdown:'توزيع التصنيفات',dashChart:'الرسم البياني',dashDonut:'الرسم الدائري',dashBars:'أعمدة',dashLine:'خطي',dashArea:'مساحة',dashSource:'مجموعة البيانات',dashFinance:'المالية',dashCustomColor:'لون مخصص',dashColorHelp:'اختر لوناً جاهزاً أو افتح منتقي اللون المخصص.',dashChartType:'شكل الرسم',dashPeriod:'الفترة بالأشهر',dashMetric:'البيانات المعروضة',dashBoth:'البيانات معاً',dashDonutMetric:'مصدر التوزيع',dashPalette:'ألوان الرسم',dashVivid:'ألوان واضحة',dashSoft:'ألوان هادئة',dashDonutHelp:'يُقسّم الرسم وفق تصنيفات الدخل أو المصروفات المسجلة.',dashLayout:'تخصيص الصفحة الرئيسية',dashLayoutDesc:'رتّب العناصر كما تشاء بالأزرار، أخفِ ما لا تحتاجه، وخصص الأزرار السريعة.',dashBlocksT:'عناصر الصفحة',dashActionsT:'الأزرار المتاحة',dashSecHero:'بطاقة الرصيد',dashSecKpis:'الإحصائيات',dashSecActions:'الأزرار السريعة',dashReset:'إعادة الترتيب الافتراضي',dashHidden:'مخفي',dashUnavailable:'غير متاح في هذا القسم',dashEmptyHint:'كل عناصر الصفحة مخفية — يمكنك إظهارها من الإعدادات.',qIncome:'دخل جديد',qExpense:'مصروف جديد',charts:'الرسوم البيانية'});
Object.assign(D.en,{dashSales:'Sales',dashPurchases:'Purchases',dashBalanceCaption:'Total sales and purchases',dashTrend:'Activity overview',dashTrendSub:'Monthly overview of recorded data',dashBreakdown:'Category breakdown',dashChart:'Chart',dashDonut:'Doughnut chart',dashBars:'Bars',dashLine:'Line',dashArea:'Area',dashSource:'Data set',dashFinance:'Finance',dashCustomColor:'Custom color',dashColorHelp:'Choose a preset color or open the custom color picker.',dashChartType:'Chart style',dashPeriod:'Period in months',dashMetric:'Displayed data',dashBoth:'Both series',dashDonutMetric:'Breakdown source',dashPalette:'Chart palette',dashVivid:'Vivid',dashSoft:'Soft',dashDonutHelp:'Grouped by recorded categories.',dashLayout:'Customize home',dashLayoutDesc:'Reorder blocks the way you want, hide what you do not need, and shape the quick actions.',dashBlocksT:'Page blocks',dashActionsT:'Available buttons',dashSecHero:'Balance card',dashSecKpis:'Stats',dashSecActions:'Quick actions',dashReset:'Reset layout',dashHidden:'Hidden',dashUnavailable:'Not available in this section',dashEmptyHint:'All home blocks are hidden — unhide them in Settings.',qIncome:'Add income',qExpense:'Add expense',charts:'Charts'});
for(const k of Object.keys(SEC)){SEC[k]=SEC[k].filter(x=>x!=='backup')}
const baseNavForCounters=nav;function animateDashCounters(){document.querySelectorAll('#main [data-count]').forEach(el=>{const target=Number(el.dataset.count)||0,duration=1150,start=performance.now(),money=el.classList.contains('bn')||el.classList.contains('dash-hero-amount'),fmt=v=>money?dashCompactMoney(v):Math.round(v).toLocaleString(S.p.lang==='ar'?'ar-u-nu-latn':'en');function tick(now){const p=Math.min(1,(now-start)/duration),ease=1-Math.pow(1-p,3);el.textContent=fmt(target*ease);if(p<1)requestAnimationFrame(tick)}el.textContent=fmt(0);requestAnimationFrame(tick)})}
nav=function(k){baseNavForCounters(k);if(k==='dash')animateDashCounters()};
if(S.sess&&U()&&U().plan)nav(cur);
