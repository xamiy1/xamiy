/* XAMİY POS foundation — separate from legacy d.pos and legacy invoices. */
(()=>{
 const ar={
  pos:'نقاط البيع',posDesc:'أنشئ عملية بيع من منتجات المخزون وسجّل الدفع وحركة المخزون.',posProducts:'المنتجات',posCart:'سلة البيع',posCustomer:'اسم العميل (اختياري)',posAdd:'إضافة للسلة',posQty:'الكمية',posPrice:'السعر',posSubtotal:'المجموع الفرعي',posDiscount:'خصم %',posTax:'ضريبة %',posTotal:'الإجمالي',posPayment:'طريقة الدفع',posCash:'نقداً',posCard:'بطاقة',posTransfer:'تحويل',posReceived:'المبلغ المستلم',posChange:'الباقي',posComplete:'إتمام البيع',posHistory:'سجل المبيعات',posEmpty:'السلة فارغة. أضف منتجاً للبدء.',posNoProducts:'لا توجد منتجات نشطة في المخزون.',posInsufficient:'الكمية المطلوبة غير متوفرة في المخزون.',posInvalid:'تحقق من الكمية والسعر والخصم والضريبة والمبلغ المستلم.',posDone:'تم تسجيل البيع وتحديث المخزون.',posReceipt:'إيصال',posDate:'التاريخ',posMethod:'الدفع',posItems:'الأصناف',posPaid:'مدفوع',posNoSales:'لا توجد مبيعات بعد.',posNew:'جديد',custPayOver:'المبلغ أكبر من رصيد العميل. لا يمكن استلام أكثر من المستحق.'
 };
 const en={
  pos:'Point of sale',posDesc:'Create a sale from inventory products and record payment and stock movement.',posProducts:'Products',posCart:'Sale cart',posCustomer:'Customer name (optional)',posAdd:'Add to cart',posQty:'Quantity',posPrice:'Price',posSubtotal:'Subtotal',posDiscount:'Discount %',posTax:'Tax %',posTotal:'Total',posPayment:'Payment method',posCash:'Cash',posCard:'Card',posTransfer:'Transfer',posReceived:'Amount received',posChange:'Change',posComplete:'Complete sale',posHistory:'Sales history',posEmpty:'Cart is empty. Add a product to begin.',posNoProducts:'There are no active inventory products.',posInsufficient:'Requested quantity is not available in stock.',posInvalid:'Check quantity, price, discount, tax and amount received.',posDone:'Sale recorded and inventory updated.',posReceipt:'Receipt',posDate:'Date',posMethod:'Payment',posItems:'Items',posPaid:'Paid',posNoSales:'No sales yet.',posNew:'NEW',custPayOver:'Amount exceeds the customer balance. You cannot collect more than the amount due.'
 };
 Object.assign(D.ar,ar);Object.assign(D.en,en);
 for(const k of ['business','advanced']){const a=SEC[k],i=a.indexOf('inventory');if(!a.includes('pos'))a.splice(i>=0?i+1:a.length,0,'pos')}
 const tr=k=>t(k), esc=v=>escX(String(v??''));
 const d=()=>{const x=Dt();x.inventory=x.inventory||[];x.inventoryMovements=x.inventoryMovements||[];x.posSales=x.posSales||[];x.posCart=x.posCart||[];x.customers=x.customers||[];return x};
 const money=n=>$m(Number(n)||0),roundMoney=n=>Math.round((Number(n)+Number.EPSILON)*100)/100;
 const active=()=>d().inventory.filter(p=>!p.archived);
 const cart=()=>d().posCart;
 const rerender=()=>window.posQuickMode&&window.refreshQuickSale?window.refreshQuickSale():nav('pos');
 function totals(){
  const x=d(),sub=roundMoney(cart().reduce((s,l)=>{const p=x.inventory.find(q=>String(q.id)===String(l.productId));return s+(p?Number(p.price||0)*Number(l.qty||0):0)},0));
  const discount=Number(document.getElementById('posDiscount')?.value??0);
  const tax=Number(document.getElementById('posTax')?.value??0);
  const discountAmount=roundMoney(sub*discount/100),taxValue=roundMoney((sub-discountAmount)*tax/100);
  return {sub,discount,tax,discountAmount,taxValue,total:roundMoney(sub-discountAmount+taxValue)};
 }
 function render(){
  const x=d(),products=active(),items=cart(),calc=totals(),method=document.getElementById('posMethod')?.value||'cash';
  const availableProducts=products.filter(p=>Number(p.qty)>0&&Number.isFinite(Number(p.price))&&Number(p.price)>=0);
  const productOptions=availableProducts.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+' · '+money(p.price)+' · '+tr('posQty')+': '+Number(p.qty||0)+'</option>').join('');
  const rows=items.map(l=>{const p=x.inventory.find(q=>String(q.id)===String(l.productId));if(!p)return '';return '<div class="li pos-cart-row"><span><b>'+esc(p.name)+'</b><br><small>'+money(p.price)+' × '+Number(l.qty)+'</small></span><b>'+money(Number(p.price)*Number(l.qty))+'</b><span class="row pos-cart-controls"><button class="chip" onclick="posChangeQty('+jq(p.id)+',-1)" aria-label="−">−</button><button class="chip" disabled>'+Number(l.qty)+'</button><button class="chip" onclick="posChangeQty('+jq(p.id)+',1)" aria-label="+">+</button><button class="chip" onclick="posRemoveItem('+jq(p.id)+')">×</button></span></div>'}).join('');
  const custOpts=(x.customers||[]).map(c=>'<option value="'+esc(c.name)+'">'+esc(c.name)+' — '+money(c.balance||0)+'</option>').join('');
  const sales=x.posSales.slice().reverse().slice(0,30).map(s=>'<div class="li"><span><b>#'+esc(s.number)+'</b> · '+esc(s.customer||'—')+'<br><small>'+esc(new Date(s.createdAt).toLocaleString(S.p.lang==='ar'?'ar':'en'))+' · '+esc(s.paymentMethod)+'</small></span><b>'+money(s.total)+'</b><button class="chip" onclick="sharePOSReceipt('+jq(s.id)+')">'+tr('share')+'</button><button class="chip" onclick="posPrintReceipt('+jq(s.id)+')">'+tr('posReceipt')+'</button><button class="chip" onclick="posPrintBT('+jq(s.id)+')">'+tr('btPrint')+'</button>'+(s.returned?'':'<button class="chip" onclick="posReturnSale('+jq(s.id)+')">'+tr('returnT')+'</button>')+'</div>').join('');
  const headerActions=window.posHeaderActionsHtml?window.posHeaderActionsHtml():'';
  return headerActions+'<h2 class="pt">'+tr('pos')+' <span class="xamiy-new-badge">'+tr('posNew')+'</span></h2><p class="set-help">'+tr('posDesc')+'</p><div class="grid pos-layout"><section class="card pos-products"><h3>'+tr('posProducts')+'</h3>'+(availableProducts.length?'<div class="row"><select id="posProduct">'+productOptions+'</select><input id="posAddQty" type="number" min="0.001" step="any" value="1" aria-label="'+tr('posQty')+'"><button class="btn" onclick="posAddItem()">'+tr('posAdd')+'</button><button class="btn g" onclick="scanBarcodeOnce(\'posBarcodeScanned\')">'+tr('scanT')+'</button></div>':'<p>'+tr('posNoProducts')+'</p>')+'</section><section class="card pos-checkout"><h3>'+tr('posCart')+'</h3><input id="posCustomer" maxlength="120" oninput="posRefreshTotals()" placeholder="'+tr('posCustomer')+'" list="posCustList" value="'+esc(document.getElementById('posCustomer')?.value||'')+'"><datalist id="posCustList">'+custOpts+'</datalist>'+(rows||'<p>'+tr('posEmpty')+'</p>')+'<div class="pos-totals"><div><span>'+tr('posSubtotal')+'</span><b>'+money(calc.sub)+'</b></div><label>'+tr('posDiscount')+'<input id="posDiscount" type="number" min="0" max="100" step="0.01" value="'+calc.discount+'" oninput="posRefreshTotals()"></label><label>'+tr('posTax')+'<input id="posTax" type="number" min="0" max="100" step="0.01" value="'+calc.tax+'" oninput="posRefreshTotals()"></label><div><span>'+tr('posTotal')+'</span><b id="posTotalValue">'+money(calc.total)+'</b></div></div><label>'+tr('posPayment')+'<select id="posMethod" onchange="posRefreshPayment()"><option value="cash" '+(method==='cash'?'selected':'')+'>'+tr('posCash')+'</option><option value="card" '+(method==='card'?'selected':'')+'>'+tr('posCard')+'</option><option value="transfer" '+(method==='transfer'?'selected':'')+'>'+tr('posTransfer')+'</option><option value="credit" '+(method==='credit'?'selected':'')+'>'+tr('posCredit')+'</option></select></label><label>'+tr('posReceived')+'<input id="posReceived" type="number" min="0" step="0.01" oninput="posRefreshTotals()" value="'+(method!=='cash'?roundMoney(calc.total-redeemPreviewVal()):esc(document.getElementById('posReceived')?.value??calc.total))+'"></label><div><span>'+tr('posChange')+'</span><b id="posChangeValue">'+money(Math.max(0,(Number(document.getElementById('posReceived')?.value??calc.total)||0)-(calc.total-redeemPreviewVal())))+'</b></div><label class="row"><input type="checkbox" id="posRedeem" onchange="posRefreshTotals()"> '+tr('loyaltyRedeem')+' · '+tr('loyaltyVal')+'</label><button class="btn" style="width:100%" onclick="posCompleteSale()" '+(!items.length?'disabled':'')+'>'+tr('posComplete')+'</button></section></div><section class="card pos-history"><h3>'+tr('posHistory')+'</h3>'+(sales||'<p>'+tr('posNoSales')+'</p>')+'</section>'+customersHTML();
 }
 window.posAddItem=()=>{
  const x=d(),id=document.getElementById('posProduct')?.value,qty=Number(document.getElementById('posAddQty')?.value),p=x.inventory.find(q=>String(q.id)===String(id)&&!q.archived);
  if(!p||!Number.isFinite(qty)||qty<=0)return toast(tr('posInvalid'));
  const line=cart().find(q=>String(q.productId)===String(id)),next=(line?.qty||0)+qty;
  if(next>Number(p.qty||0))return toast(tr('posInsufficient'));
  if(line)line.qty=next;else cart().push({productId:p.id,qty});
  save();rerender();
 };
 window.posChangeQty=(id,delta)=>{
  const x=d(),line=cart().find(q=>String(q.productId)===String(id)),p=x.inventory.find(q=>String(q.id)===String(id));
  if(!line||!p)return;const next=Number(line.qty)+delta;
  if(next<=0){x.posCart=x.posCart.filter(q=>String(q.productId)!==String(id))}
  else if(next>Number(p.qty||0))return toast(tr('posInsufficient'));else line.qty=next;
  save();rerender();
 };
 window.posRemoveItem=id=>{const x=d();x.posCart=x.posCart.filter(q=>String(q.productId)!==String(id));save();rerender()};
 function redeemPreviewVal(){try{const el=document.getElementById('posRedeem');if(!el||!el.checked)return 0;const nm=(document.getElementById('posCustomer')?.value||'').trim();if(!nm)return 0;const cu=findCust(d(),nm);if(!cu)return 0;const pu=Math.min(Math.floor(Number(cu.points)||0),Math.floor(totals().total*100));return pu/100}catch(e){return 0}}
window.posRefreshTotals=()=>{const c=totals(),v=document.getElementById('posTotalValue'),r=document.getElementById('posReceived'),ch=document.getElementById('posChangeValue');const et=roundMoney(c.total-redeemPreviewVal());if(v)v.textContent=money(et);if(r&&document.getElementById('posMethod')?.value!=='cash')r.value=et;if(ch)ch.textContent=money(Math.max(0,(Number(r?.value)||0)-et))};
 window.posRefreshPayment=()=>{const r=document.getElementById('posReceived');if(r&&document.getElementById('posMethod')?.value!=='cash')r.value=roundMoney(totals().total-redeemPreviewVal());posRefreshTotals()};
 window.posCompleteSale=()=>{
  if(window.posCheckoutBusy)return;window.posCheckoutBusy=true;
  try{const _tier=(typeof planTier==='function')?planTier():'free';const _cap=_tier=='free'?100:_tier=='normal'?500:Infinity;if(_cap!==Infinity){const _x=d(),_mk=ym(new Date()),_cnt=(_x.posSales||[]).filter(sv=>String(sv.createdAt||'').slice(0,7)===_mk).length;if(_cnt>=_cap){window.posCheckoutBusy=false;toast(_tier=='free'?tr('posLimitT'):tr('limitReachedT'));try{window.__openVip&&window.__openVip()}catch(e){}return}}}catch(e){}
  const x=d(),lines=cart().map(l=>{const p=x.inventory.find(q=>String(q.id)===String(l.productId));return p?{productId:p.id,name:p.name,sku:p.sku||'',qty:Number(l.qty),unitPrice:Number(p.price)||0,cost:Number(p.cost)||0}:null}).filter(Boolean);
  const c=totals(),method=document.getElementById('posMethod')?.value||'cash',received=Number(document.getElementById('posReceived')?.value),customer=document.getElementById('posCustomer')?.value.trim()||'';
  const _redeemEl0=document.getElementById('posRedeem');let _redeemVal=0;if(_redeemEl0&&_redeemEl0.checked&&customer){const _pc=findCust(x,customer);if(_pc){const _pu=Math.min(Math.floor(Number(_pc.points)||0),Math.floor(c.total*100));_redeemVal=roundMoney(_pu/100)}}const effTotal=roundMoney(c.total-_redeemVal);
  try{const _rd=document.getElementById('posRedeem');if((method=='credit'||(_rd&&_rd.checked))&&typeof vipAtLeast==='function'&&!vipAtLeast('medium')){window.posCheckoutBusy=false;return}}catch(e){}
  if(!lines.length||lines.length!==cart().length||!Number.isFinite(c.sub)||c.sub<=0||!Number.isFinite(c.total)||c.total<=0||!Number.isFinite(c.discount)||c.discount<0||c.discount>100||!Number.isFinite(c.tax)||c.tax<0||c.tax>100||!Number.isFinite(received)||(method!=='credit'&&received<effTotal)||(method==='credit'&&!customer)||!['cash','card','transfer','credit'].includes(method)){window.posCheckoutBusy=false;return toast(tr('posInvalid'))}
  for(const l of lines){const p=x.inventory.find(q=>String(q.id)===String(l.productId));if(!p||p.archived||!Number.isFinite(l.qty)||l.qty<=0||l.qty>Number(p.qty||0)){window.posCheckoutBusy=false;return toast(tr('posInsufficient'))}}
  const before=lines.map(l=>({line:l,p:x.inventory.find(q=>String(q.id)===String(l.productId))}));
  const id='pos-sale-'+Date.now(),number=(Number(x.nextPosSaleNo)||1),createdAt=new Date().toISOString(),subtotal=c.sub,discountAmount=c.discountAmount,taxAmount=c.taxValue;
  for(const z of before){const p=z.p,old=Number(p.qty)||0;p.qty=old-z.line.qty;x.inventoryMovements.push({id:'pos-move-'+id+'-'+p.id,productId:p.id,type:'sale',delta:-z.line.qty,before:old,after:p.qty,note:'POS #'+number,reference:id,at:createdAt})}
  const sale={id,number,createdAt,customer,lines,subtotal,discountPercent:c.discount,discountAmount,taxPercent:c.tax,taxAmount,total:c.total,paymentMethod:method,amountReceived:roundMoney(received),change:roundMoney(Math.max(0,received-c.total))};
  x.customers=x.customers||[];
  let cust=customer?findCust(x,customer):null;
  if(customer&&!cust){cust={id:'cust-'+Date.now(),name:customer,phone:'',balance:0,points:0,payments:[]};x.customers.push(cust)}
  const redeemEl=document.getElementById('posRedeem');
  if(redeemEl&&redeemEl.checked&&cust){const ptsUsed=Math.min(Math.floor(Number(cust.points)||0),Math.floor(c.total*100));const rv=ptsUsed/100;if(rv>0&&(sale.total-rv)>=0){sale.redeemed=rv;sale.pointsUsed=ptsUsed;sale.total=roundMoney(sale.total-rv);cust.points=Number(cust.points||0)-ptsUsed}}
  if(method!=='credit')sale.change=roundMoney(Math.max(0,received-sale.total));
  if(cust){const earn=Math.floor(sale.total);if(earn>0){cust.points=Number(cust.points||0)+earn;sale.pointsEarned=earn}}
  if(method==='credit'){sale.amountReceived=0;sale.change=0;if(cust)cust.balance=roundMoney((Number(cust.balance)||0)+sale.total)}
  if(!navigator.onLine){sale.offline=true;x.posOffline=x.posOffline||[];x.posOffline.push(sale.id)}
  x.posSales.push(sale);x.nextPosSaleNo=number+1;x.posCart=[];
  x.tx=x.tx||[];if(method!=='credit')x.tx.push({id:Date.now()+1,t:'i',c:'sales',a:sale.total,n:'POS #'+number+(customer?' · '+customer:''),d:new Date().toLocaleDateString(S.p.lang),m:ym(new Date()),extraNote:'POS sale'});
  window.posCheckoutBusy=false;try{typeof audit==='function'&&audit('pos','#'+number)}catch(e){}save();try{runAutoLinks()}catch(e){}if(!navigator.onLine)toast(tr('offlineSale'));else toast(tr('posDone')+(sale.pointsEarned?' · +'+sale.pointsEarned+' '+tr('loyaltyPts'):''));if(window.posQuickMode&&window.closeQuickSale)closeQuickSale();else nav('pos');
 };
 window.sharePOSReceipt=id=>{
  const s=d().posSales.find(q=>String(q.id)===String(id));if(!s)return;
  shareText(tr('posReceipt')+' #'+s.number,[tr('posReceipt')+' #'+s.number,s.customer||'',tr('posTotal')+': '+money(s.total)].join('\n'),invoiceLink({n:s.number,c:s.customer||'',d:new Date(s.createdAt).toLocaleDateString(S.p.lang),a:s.subtotal,r:s.taxPercent,total:s.total,items:(s.lines||[]).slice(0,20).map(l=>({n:String(l.name||'').slice(0,40),q:l.qty,p:l.unitPrice}))}));
 };
 window.posPrintReceipt=id=>{
  const s=d().posSales.find(q=>String(q.id)===String(id));if(!s)return;
  const lines=s.lines.map(l=>'<tr><td>'+esc(l.name)+'</td><td>'+(Number(l.qty)||0)+'</td><td>'+money(l.unitPrice)+'</td><td>'+money(l.qty*l.unitPrice)+'</td></tr>').join('');
  const qrUrl=invoiceLink({n:s.number,c:s.customer||'',d:new Date(s.createdAt).toLocaleDateString(S.p.lang),a:s.subtotal,r:s.taxPercent,total:s.total,items:(s.lines||[]).slice(0,20).map(l=>({n:String(l.name||'').slice(0,40),q:l.qty,p:l.unitPrice}))});const qrHtml=qrImgHtml(qrUrl);
  const w=window.open('','_blank','width=480,height=720');if(!w)return;try{w.opener=null}catch(e){}
  w.document.write('<!doctype html><html lang="'+(S.p.lang==='ar'?'ar':'en')+'" dir="'+(S.p.lang==='ar'?'rtl':'ltr')+'"><meta charset="utf-8"><title>'+tr('posReceipt')+' #'+esc(s.number)+'</title><style>body{font:14px system-ui;padding:20px;color:#111}h2,p{text-align:center}table{width:100%;border-collapse:collapse;margin:16px 0}td,th{border-bottom:1px solid #ddd;padding:7px;text-align:start}.total{font-size:20px;font-weight:bold}</style><h2>XAMİY</h2><p>'+tr('posReceipt')+' #'+esc(s.number)+'</p><p>'+esc(new Date(s.createdAt).toLocaleString(S.p.lang==='ar'?'ar':'en'))+' · '+esc(s.customer)+'</p><table><thead><tr><th>'+tr('posItems')+'</th><th>'+tr('posQty')+'</th><th>'+tr('posPrice')+'</th><th>'+tr('posTotal')+'</th></tr></thead><tbody>'+lines+'</tbody></table><p>'+tr('posSubtotal')+': '+money(s.subtotal)+'</p><p>'+tr('posDiscount')+': '+(Number(s.discountPercent)||0)+'%</p><p>'+tr('posTax')+': '+(Number(s.taxPercent)||0)+'%</p><p class="total">'+tr('posTotal')+': '+money(s.total)+'</p><p>'+tr('posMethod')+': '+esc(s.paymentMethod)+'</p><p>'+tr('posPaid')+': '+money(s.amountReceived)+'</p><p>'+tr('posChange')+': '+money(s.change)+'</p>'+qrHtml+'</html>');w.document.close();w.focus();w.print();
 };
  function customersHTML(){
  const x=d(),cs=x.customers||[];
  const list=cs.map(c=>'<div class="li section-item"><span><b>'+esc(c.name)+'</b>'+(c.phone?'<br><small>'+esc(c.phone)+'</small>':'')+'<br><small>'+tr('custBalance')+': '+money(c.balance||0)+' · '+tr('loyaltyPts')+': '+Number(c.points||0)+'</small></span><span class="row"><button class="chip" onclick="posCustStatement('+jq(c.id)+')">'+tr('custStatement')+'</button>'+(Number(c.balance)>0?'<button class="chip" onclick="posCustPay('+jq(c.id)+')">'+tr('custPay')+'</button><button class="chip" onclick="posCustRemind('+jq(c.id)+')">'+tr('custRemind')+'</button>':'')+'</span></div>').join('');
  return '<section class="card pos-history"><h3>'+tr('customers')+'</h3><div class="row"><input id="posCustName" placeholder="'+tr('posCustomer')+'"><input id="posCustPhone" placeholder="'+tr('custPhone')+'"><button class="btn g" onclick="posCustAdd()">'+tr('add')+'</button></div>'+(list||'<p>'+tr('empty')+'</p>')+'</section>';
 }
 function findCust(x,nm){return (x.customers||[]).find(c=>String(c.name).trim().toLowerCase()===String(nm).trim().toLowerCase())}
 window.posCustAdd=()=>{
  const x=d(),nm=(document.getElementById('posCustName')?.value||'').trim(),ph=(document.getElementById('posCustPhone')?.value||'').trim();
  if(!nm)return toast(tr('posInvalid'));
  x.customers=x.customers||[];let c=findCust(x,nm);
  if(!c){c={id:'cust-'+Date.now(),name:nm,phone:ph,balance:0,points:0,payments:[]};x.customers.push(c)}else if(ph)c.phone=ph;
  save();nav('pos');
 };
 window.posCustStatement=id=>{
  const x=d(),c=(x.customers||[]).find(q=>String(q.id)===String(id));if(!c)return;
  const sales=(x.posSales||[]).filter(s=>String(s.customer||'').trim().toLowerCase()===String(c.name).trim().toLowerCase()&&s.paymentMethod==='credit');
  const pays=c.payments||[];
  const rows=sales.map(s=>'<div class="li"><span>#'+esc(s.number)+' · '+esc(new Date(s.createdAt).toLocaleDateString(S.p.lang))+'</span><b>'+money(s.total)+'</b></div>').join('')+pays.map(p=>'<div class="li"><span>'+tr('custPay')+' · '+esc(new Date(p.at).toLocaleDateString(S.p.lang))+'</span><b class="pos">−'+money(p.amount)+'</b></div>').join('');
  const m=document.createElement('div');m.className='section-modal';m.setAttribute('onclick','if(event.target===this)this.remove()');
  m.innerHTML='<div class="section-modal-dialog"><div class="section-modal-head"><b>'+esc(c.name)+' — '+tr('custStatement')+'</b><button class="ib" onclick="this.closest(\'.section-modal\').remove()">×</button></div><div style="margin-top:.6rem">'+(rows||'<p>'+tr('empty')+'</p>')+'<div class="li"><span><b>'+tr('custBalance')+'</b></span><b>'+money(c.balance||0)+'</b></div></div></div>';
  document.body.appendChild(m);
 };
 window.posCustPay=id=>{
  const x=d(),c=(x.customers||[]).find(q=>String(q.id)===String(id));if(!c)return;
  const v=prompt(tr('custPay')+' — '+c.name,Number(c.balance||0));if(v==null)return;const amt=Number(v);
  if(!(amt>0))return toast(tr('posInvalid'));
  if(amt>roundMoney(Number(c.balance)||0))return toast(tr('custPayOver'));
  c.balance=roundMoney(Math.max(0,(Number(c.balance)||0)-amt));c.payments=c.payments||[];c.payments.push({at:Date.now(),amount:amt});
  x.tx=x.tx||[];x.tx.push({id:Date.now()+1,t:'i',c:'sales',a:amt,n:tr('custPay')+' · '+c.name,d:new Date().toLocaleDateString(S.p.lang),m:ym(new Date()),extraNote:'Customer payment'});
  save();nav('pos');
 };
 window.posCustRemind=id=>{
  const x=d(),c=(x.customers||[]).find(q=>String(q.id)===String(id));if(!c)return;
  let ph=String(c.phone||'').replace(/[^\d]/g,'');
  if(!ph){const v=prompt(tr('custPhone')+' — '+c.name,'');if(v==null)return;ph=String(v).replace(/[^\d]/g,'');if(ph){c.phone=v;save()}}
  if(!ph)return toast(tr('posInvalid'));
  const shop=(typeof U==='function'&&U()&&U().name)||'XAMİY';
  const msg=tr('custDebtMsg').replace('{shop}',shop).replace('{amt}',money(c.balance||0)).replace('{n}','#'+((x.posSales||[]).filter(s=>s.paymentMethod==='credit').slice(-1)[0]?.number||''));
  window.open('https://wa.me/'+ph+'?text='+encodeURIComponent(msg),'_blank');
 };
 function flushPosOffline(){try{const x=d();if(x.posOffline&&x.posOffline.length&&navigator.onLine){const had=x.posOffline.length;x.posSales.forEach(s=>{if(x.posOffline.includes(s.id))delete s.offline});x.posOffline=[];save();if(had)toast(tr('posDone'))}}catch(e){}}
 window.addEventListener('online',flushPosOffline);setTimeout(flushPosOffline,4000);
 window.posPrintBT=async id=>{
  const s=d().posSales.find(q=>String(q.id)===String(id));if(!s)return;
  if(!navigator.bluetooth)return toast(tr('btNoSupport'));
  try{
   const dev=await navigator.bluetooth.requestDevice({acceptAllDevices:true});
   const server=await dev.gatt.connect();
   const services=await server.getPrimaryServices();
   let ch=null;
   for(const sv of services){let cs=[];try{cs=await sv.getCharacteristics()}catch(e){}for(const c of cs){if(c.properties.write||c.properties.writeWithoutResponse){ch=c;break}}if(ch)break}
   if(!ch)throw new Error('no-writable-char');
   const lines=['XAMIY','Receipt #'+s.number,new Date(s.createdAt).toLocaleString(),(s.customer||''),'----------------------'];
   (s.lines||[]).forEach(l=>lines.push(String(l.name)+' x'+l.qty+' = '+money(l.qty*l.unitPrice)));
   lines.push('----------------------','Total: '+money(s.total),'Payment: '+s.paymentMethod,'Thank you');
   const bytes=new TextEncoder().encode(lines.join('\r\n')+'\r\n\r\n');
   for(let i=0;i<bytes.length;i+=100){const chunk=bytes.slice(i,i+100);if(ch.properties.writeWithoutResponse)await ch.writeValueWithoutResponse(chunk);else await ch.writeValue(chunk)}
   toast(tr('posDone'));
  }catch(e){toast(tr('btFail'))}
 };
 window.posReturnSale=id=>{if(typeof vipAtLeast==='function'&&!vipAtLeast('medium'))return;
  const x=d(),s=x.posSales.find(q=>String(q.id)===String(id));if(!s||s.returned)return;
  if(!confirm(tr('returnT')+' #'+s.number))return;
  for(const l of s.lines||[]){const p=x.inventory.find(q=>String(q.id)===String(l.productId));if(p){const before=Number(p.qty)||0;p.qty=before+Number(l.qty||0);x.inventoryMovements.push({id:'pos-ret-'+s.id+'-'+p.id,productId:p.id,type:'return',delta:Number(l.qty||0),before,after:p.qty,note:'POS return #'+s.number,reference:s.id,at:new Date().toISOString()})}}
  s.returned=true;x.tx=x.tx||[];if(s.paymentMethod==='credit'){const cu=s.customer?findCust(x,s.customer):null;if(cu)cu.balance=roundMoney((Number(cu.balance)||0)-Number(s.total||0))}else{x.tx.push({id:Date.now()+1,t:'e',a:s.total,c:'sales',n:tr('returnT')+' #'+s.number,d:new Date().toLocaleDateString(S.p.lang),m:ym(new Date()),extraNote:'POS return'})}
  try{typeof audit==='function'&&audit('pos',tr('returnT')+' #'+s.number)}catch(e){}
  save();nav('pos');
 };
 window.posBarcodeScanned=code=>{
  const x=d(),p=x.inventory.find(q=>!q.archived&&(String(q.barcode||'')===String(code)||String(q.sku||'')===String(code)));
  if(!p)return toast(tr('scanFail'));
  const sel=document.getElementById('posProduct');if(sel)sel.value=String(p.id);
  const q=document.getElementById('posAddQty');if(q)q.value=1;
  posAddItem();
 };
P.pos=render;
})();