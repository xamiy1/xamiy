/* XAMİY inventory barcode workflow and quick-sale modal. */
(()=>{
 const tr=(a,b)=>S.p.lang==='ar'?a:b,esc=v=>escX(String(v??''));
 const data=()=>{const d=Dt();d.inventory=d.inventory||[];d.inventoryMovements=d.inventoryMovements||[];return d};
 const baseInventory=P.inventory,basePos=P.pos;
 window.inventoryBarcodeLookup=()=>{
  const input=document.getElementById('invBarcodeScan'),code=(input?.value||'').trim(),box=document.getElementById('inventoryBarcodeResult');if(!box)return;
  if(!code){box.innerHTML='';return}
  const p=data().inventory.find(x=>String(x.barcode||'').trim().toLowerCase()===code.toLowerCase());
  if(p){box.innerHTML='<div class="inventory-barcode-found"><b>'+tr('تم العثور على المنتج','Product found')+': '+esc(p.name)+'</b><p>'+tr('الرصيد الحالي','Current stock')+': '+Number(p.qty||0)+' · '+tr('سعر البيع','Price')+': '+$m(Number(p.price)||0)+'</p><div class="inventory-barcode-qty"><label>'+tr('الكمية المراد إضافتها','Quantity to add')+'<input id="invBarcodeQty" type="number" min="0.001" step="any" value="1"></label><button class="btn" onclick="inventoryAddScannedQuantity('+jq(p.id)+')">'+tr('تأكيد إضافة الكمية','Confirm quantity')+'</button></div></div>';const f=document.getElementById('inventoryProductForm');if(f)f.hidden=true}
  else{box.innerHTML='<div class="inventory-barcode-new"><b>'+tr('باركود غير مسجل','Barcode not registered')+'</b><p>'+tr('أكمل بطاقة المنتج الجديد أدناه. تم إدخال الباركود تلقائياً.','Complete the new product form below. The barcode has been filled in.')+'</p></div>';const f=document.getElementById('inventoryProductForm');if(f){f.hidden=false;f.scrollIntoView({behavior:'smooth',block:'start'})}const b=document.getElementById('ifBarcode');if(b)b.value=code}
 };
 window.inventoryAddScannedQuantity=id=>{const d=data(),p=d.inventory.find(x=>String(x.id)===String(id)),q=Number(document.getElementById('invBarcodeQty')?.value);if(!p||!Number.isFinite(q)||q<=0)return toast(t('bad'));const before=Math.max(0,Number(p.qty)||0),after=before+q;p.qty=after;p.archived=false;d.inventoryMovements.push({id:'scan-in-'+Date.now(),productId:p.id,type:'purchase',delta:q,before,after,note:tr('إضافة كمية عبر مسح الباركود','Quantity added by barcode scan'),at:new Date().toISOString()});save();toast(tr('تمت إضافة الكمية إلى المنتج الموجود','Quantity added to existing product'));nav('inventory')};
 window.inventoryOpenManualProduct=()=>{const f=document.getElementById('inventoryProductForm');if(f){f.hidden=false;f.scrollIntoView({behavior:'smooth',block:'start'})}document.getElementById('ifName')?.focus()};
 window.saveInventoryProduct=()=>window.addInventoryProduct();
 window.addInventoryProduct=()=>{const d=data(),v=id=>document.getElementById(id)?.value.trim()||'',name=v('ifName'),sku=v('ifSku'),barcode=v('ifBarcode'),qty=Number(v('ifQty')),reorder=Number(v('ifReorder')||0),cost=Number(v('ifCost')||0),price=Number(v('ifPrice')),taxRateRaw=v('ifTaxRate'),weightRaw=v('ifWeight'),taxRate=taxRateRaw===''?0:Number(taxRateRaw),weight=weightRaw===''?0:Number(weightRaw);if(!name||!Number.isFinite(qty)||qty<0||!Number.isFinite(reorder)||reorder<0||!Number.isFinite(cost)||cost<0||!Number.isFinite(price)||price<0||!Number.isFinite(taxRate)||taxRate<0||taxRate>100||!Number.isFinite(weight)||weight<0)return toast(t('bad'));const duplicate=d.inventory.find(p=>((sku&&String(p.sku||'').trim().toLowerCase()===sku.toLowerCase())||(barcode&&String(p.barcode||'').trim().toLowerCase()===barcode.toLowerCase())));if(duplicate)return toast(tr('هذا الرمز مرتبط بمنتج موجود. امسح الباركود لإضافة كمية بدلاً من إنشاء منتج مكرر.','This code belongs to an existing product. Scan it to add quantity instead of creating a duplicate.'),true);const p={id:'product-'+Date.now(),name,sku,barcode,category:v('ifCategory'),unit:v('ifUnit')||'unit',qty,reorder,cost,price,description:v('ifDescription'),brand:v('ifBrand'),manufacturer:v('ifManufacturer'),model:v('ifModel'),productType:v('ifProductType'),supplier:v('ifSupplier'),location:v('ifLocation'),expiry:v('ifExpiry'),taxRate,weight,image:v('ifImage'),extraNote:sectionExtraNote()};d.inventory.push(p);d.inventoryMovements.push({id:'opening-'+p.id,productId:p.id,type:'opening',delta:qty,before:0,after:qty,note:tr('رصيد افتتاحي','Opening balance'),at:new Date().toISOString()});save();toast(tr('تم تسجيل المنتج وإضافته إلى المخزون','Product registered and added to inventory'));nav('inventory')};

 window.editInventoryProduct=id=>{
  const p=data().inventory.find(x=>String(x.id)===String(id));if(!p)return;
  document.getElementById('inventoryEditModal')?.remove();
  const fields=[['name',tr('اسم المنتج','Product name'),p.name],['sku','SKU',p.sku],['barcode',tr('الباركود','Barcode'),p.barcode],['category',tr('التصنيف','Category'),p.category],['unit',tr('وحدة القياس','Unit'),p.unit],['brand',tr('العلامة التجارية','Brand'),p.brand],['productType',tr('نوع المنتج','Product type'),p.productType],['manufacturer',tr('الشركة المصنّعة','Manufacturer'),p.manufacturer],['model',tr('الموديل','Model'),p.model],['supplier',tr('المورّد','Supplier'),p.supplier],['location',tr('موقع التخزين / الرف','Storage location / shelf'),p.location],['reorder',tr('حد إعادة الطلب','Reorder level'),p.reorder??0,'number'],['cost',tr('تكلفة الوحدة','Unit cost'),p.cost??0,'number'],['price',tr('سعر البيع','Sale price'),p.price??0,'number'],['taxRate',tr('الضريبة %','Tax rate %'),p.taxRate??0,'number'],['weight',tr('الوزن','Weight'),p.weight??''],['expiry',tr('تاريخ انتهاء الصلاحية','Expiry date'),p.expiry,'date'],['image',tr('رابط صورة المنتج','Product image URL'),p.image],['description',tr('وصف المنتج','Product description'),p.description]];
  const m=document.createElement('div');m.id='inventoryEditModal';m.className='inventory-scan-modal';m.innerHTML='<div class="inventory-edit-dialog"><div class="inventory-scan-head"><b>'+tr('تعديل بطاقة المنتج','Edit product details')+'</b><button class="ib" type="button" onclick="document.getElementById(\'inventoryEditModal\')?.remove()">×</button></div><form id="inventoryEditForm" class="inventory-edit-grid">'+fields.map(([k,label,val,type])=>'<label>'+label+'<input name="'+k+'" type="'+(type||'text')+'" value="'+esc(val)+'" '+(type==='number'?'min="0" step="any"':'')+'></label>').join('')+'<div class="inventory-edit-actions"><button type="button" class="btn g" onclick="document.getElementById(\'inventoryEditModal\')?.remove()">'+tr('إلغاء','Cancel')+'</button><button type="submit" class="btn">'+tr('حفظ التعديلات','Save changes')+'</button></div></form></div>';
  document.body.append(m);m.querySelector('form').addEventListener('submit',e=>{e.preventDefault();const form=e.currentTarget,v=k=>form.elements[k]?.value.trim()||'',num=k=>Number(v(k));const sku=v('sku'),barcode=v('barcode');const duplicate=data().inventory.find(x=>String(x.id)!==String(id)&&((sku&&String(x.sku||'').trim().toLowerCase()===sku.toLowerCase())||(barcode&&String(x.barcode||'').trim().toLowerCase()===barcode.toLowerCase())));if(!v('name')||!Number.isFinite(num('cost'))||num('cost')<0||!Number.isFinite(num('price'))||num('price')<0||!Number.isFinite(num('reorder'))||num('reorder')<0||!Number.isFinite(num('taxRate'))||num('taxRate')<0||num('taxRate')>100||!Number.isFinite(num('weight'))&&v('weight')!==''||Number(v('weight')||0)<0)return toast(tr('تحقق من الحقول الرقمية والاسم','Check the name and numeric fields'),true);if(duplicate)return toast(tr('SKU أو الباركود مستخدم في منتج آخر','SKU or barcode is already used by another product'),true);Object.assign(p,{name:v('name'),sku,barcode,category:v('category'),unit:v('unit')||'unit',brand:v('brand'),productType:v('productType'),manufacturer:v('manufacturer'),model:v('model'),supplier:v('supplier'),location:v('location'),reorder:num('reorder'),cost:num('cost'),price:num('price'),taxRate:num('taxRate'),weight:v('weight')===''?'':num('weight'),expiry:v('expiry'),image:v('image'),description:v('description')});save();m.remove();nav('inventory')});
 };
 const WANTED_NATIVE=['ean_13','ean_8','upc_a','upc_e','code_128','code_39','itf'];
const WANTED_ZXING=['EAN_13','EAN_8','UPC_A','UPC_E','CODE_128','CODE_39','ITF'];
let zxingLoad=null,activeScanClose=null;
function ensureZXing(){
 if(window.ZXing)return Promise.resolve(window.ZXing);
 if(zxingLoad)return zxingLoad;
 zxingLoad=new Promise((res,rej)=>{
  const s=document.createElement('script');
  s.src='assets/vendor/zxing.min.js';
  s.async=true;
  s.onload=()=>window.ZXing?res(window.ZXing):rej(Object.assign(new Error('zxing'),{name:'ZXingLoadError'}));
  s.onerror=()=>rej(Object.assign(new Error('zxing'),{name:'ZXingLoadError'}));
  document.head.appendChild(s);
 });
 return zxingLoad;
}
function cameraError(e){
 const n=e&&e.name;
 if(window.isSecureContext===false)return tr('يتطلب المسح بالكاميرا اتصالاً آمناً (HTTPS).','Camera scanning requires a secure (HTTPS) connection.');
 if(n==='NotAllowedError'||n==='SecurityError')return (window.self!==window.top)
  ? tr('تم رفض إذن الكاميرا. قد تكون الصفحة داخل إطار يمنع الكاميرا — افتح الموقع مباشرة ثم أعد المحاولة.','Camera permission was denied. The page may be embedded in a frame that blocks the camera — open the site directly and try again.')
  : tr('تم رفض إذن الكاميرا. اسمح بالكاميرا من إعدادات المتصفح ثم أعد المحاولة.','Camera permission was denied. Allow camera access in your browser settings and try again.');
 if(n==='NotFoundError'||n==='OverconstrainedError')return tr('لم يتم العثور على كاميرا على هذا الجهاز.','No camera was found on this device.');
 if(n==='NotReadableError'||n==='AbortError')return tr('الكاميرا مشغولة بتطبيق آخر. أغلقه ثم أعد المحاولة.','The camera is busy in another app. Close it and try again.');
 if(n==='ZXingLoadError')return tr('تعذر تحميل محرك المسح. تحقق من الاتصال ثم أعد المحاولة.','Could not load the scanner engine. Check your connection and try again.');
 return tr('تعذر تشغيل الكاميرا. تحقق من الإذن واتصال HTTPS.','Could not start the camera. Check permission and HTTPS access.');
}
async function createNativeScanner(){
 let formats=null;
 try{
  if(typeof BarcodeDetector.getSupportedFormats==='function'){
   const sup=await BarcodeDetector.getSupportedFormats();
   formats=WANTED_NATIVE.filter(f=>sup.includes(f));
  }
 }catch(_){}
 const detector=formats&&formats.length?new BarcodeDetector({formats}):new BarcodeDetector();
 return {name:'native',async detect(video){
  const hits=await detector.detect(video);
  return hits&&hits.length?String(hits[0].rawValue||''):null;
 }};
}
async function createZXingScanner(status){
 if(status)status.textContent=tr('جاري تحميل محرك المسح…','Loading scanner engine…');
 const ZX=await ensureZXing();
 const hints=new Map();
 const fmts=WANTED_ZXING.filter(k=>ZX.BarcodeFormat&&ZX.BarcodeFormat[k]!==undefined).map(k=>ZX.BarcodeFormat[k]);
 if(fmts.length)hints.set(ZX.DecodeHintType.POSSIBLE_FORMATS,fmts);
 hints.set(ZX.DecodeHintType.TRY_HARDER,true);
 const reader=new ZX.MultiFormatReader();
 reader.setHints(hints);
 const canvas=document.createElement('canvas');
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 return {name:'zxing',async detect(video){
  const vw=video.videoWidth,vh=video.videoHeight;
  if(!video.readyState||!vw||!vh)return null;
  const w=Math.min(720,vw),h=Math.max(1,Math.round(w*vh/vw));
  canvas.width=w;canvas.height=h;
  ctx.drawImage(video,0,0,w,h);
  try{
   const src=new ZX.HTMLCanvasElementLuminanceSource(canvas);
   const bitmap=new ZX.BinaryBitmap(new ZX.HybridBinarizer(src));
   const r=reader.decode(bitmap,hints);
   return r?String(r.getText()||''):null;
  }catch(_){try{reader.reset()}catch(__){}return null}
 }};
}
window.startInventoryBarcodeCamera=async()=>{
 if(!navigator.mediaDevices?.getUserMedia)return toast(!window.isSecureContext
  ? tr('يتطلب المسح بالكاميرا اتصالاً آمناً (HTTPS).','Camera scanning requires a secure (HTTPS) connection.')
  : tr('هذا المتصفح لا يدعم الوصول إلى الكاميرا.','This browser cannot access the camera.'),true);
 if(activeScanClose){const prev=activeScanClose;activeScanClose=null;try{prev()}catch(_){}}
 let stream=null;
 const modal=document.createElement('div');
 modal.className='inventory-scan-modal';
 modal.innerHTML='<div class="inventory-scan-dialog"><div class="inventory-scan-head"><b>'+tr('مسح باركود المنتج','Scan product barcode')+'</b><button class="ib" type="button" aria-label="'+tr('إغلاق','Close')+'">×</button></div><video playsinline muted autoplay></video><p class="scan-status">'+tr('جاري تشغيل الكاميرا…','Starting camera…')+'</p></div>';
 document.body.append(modal);
 const video=modal.querySelector('video'),status=modal.querySelector('.scan-status');
 const close=()=>{if(stream)stream.getTracks().forEach(x=>{try{x.stop()}catch(_){}});modal.remove();if(activeScanClose===close)activeScanClose=null};
 activeScanClose=close;
 modal.querySelector('button').onclick=close;
 modal.onclick=e=>{if(e.target===modal)close()};
 try{
  let engine=null;
  try{
   engine=('BarcodeDetector'in window)?await createNativeScanner():await createZXingScanner(status);
  }catch(e){
   if(!('BarcodeDetector'in window))throw e;
   try{engine=await createZXingScanner(status)}catch(_){throw e}
  }
  status.textContent=tr('جاري تشغيل الكاميرا…','Starting camera…');
  stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
  video.srcObject=stream;
  await video.play();
  status.textContent=tr('وجّه الكاميرا نحو الباركود.','Point the camera at the barcode.');
  let errors=0,triedZXing=engine.name==='zxing',lastTick=0;
  while(modal.isConnected){
   if(Date.now()-lastTick>=120){
    lastTick=Date.now();
    try{
     const val=await engine.detect(video);
     errors=0;
     if(val){
      const el=document.getElementById('invBarcodeScan');
      if(el)el.value=val;
      close();
      inventoryBarcodeLookup();
      return;
     }
    }catch(e){
     errors++;
     if(errors>=5){
      if(engine.name==='native'&&!triedZXing){
       triedZXing=true;
       try{engine=await createZXingScanner(status);errors=0;continue}catch(_){throw e}
      }
      throw e;
     }
    }
   }
   await new Promise(r=>requestAnimationFrame(r));
  }
 }catch(e){close();toast(cameraError(e),true)}
};
 window.openQuickSale=()=>{if(cur==='pos'){document.getElementById('posProduct')?.focus();return}if(!document.getElementById('posQuickModal')){const m=document.createElement('div');m.id='posQuickModal';m.className='pos-quick-modal';m.hidden=true;m.innerHTML='<div class="pos-quick-dialog" role="dialog" aria-modal="true" aria-label="'+tr('فاتورة بيع سريعة','Quick sale invoice')+'"><div class="pos-quick-head"><b>'+tr('فاتورة بيع سريعة','Quick sale invoice')+'</b><button class="ib" onclick="closeQuickSale()" aria-label="'+tr('إغلاق','Close')+'">×</button></div><div id="posQuickBody"></div></div>';m.addEventListener('click',e=>{if(e.target===m)closeQuickSale()});document.body.append(m)}window.posQuickMode=true;const m=document.getElementById('posQuickModal');m.hidden=false;document.body.classList.add('pos-quick-open');refreshQuickSale();m.querySelector('.pos-quick-head button')?.focus()};
 window.refreshQuickSale=()=>{const b=document.getElementById('posQuickBody');if(b&&window.posQuickMode)b.innerHTML=P.pos()};
 window.closeQuickSale=()=>{const m=document.getElementById('posQuickModal');if(m)m.remove();window.posQuickMode=false;document.body.classList.remove('pos-quick-open');if(cur==='inventory')nav('inventory');else if(cur==='pos')nav('pos')};
 P.inventory=()=>{let html=baseInventory();if(data().inventoryFoundationEnabled!==true)return html.replace('<h2 class="pt">'+t('inventory')+'</h2>','<h2 class="pt">'+t('inventory')+'</h2><div class="inventory-primary-actions"><button class="btn" onclick="openQuickSale()">＋ '+tr('فاتورة بيع سريعة','Quick sale invoice')+'</button></div>');html=html.replace('<h2 class="pt">'+t('inventory')+'</h2>','<h2 class="pt">'+t('inventory')+'</h2><div class="inventory-primary-actions"><button class="btn" onclick="openQuickSale()">＋ '+tr('فاتورة بيع سريعة','Quick sale invoice')+' <span class=\"xamiy-new-badge\">'+tr('جديد','NEW')+'</span></button><button class="btn g" onclick="inventoryOpenManualProduct()">'+tr('تسجيل منتج جديد','Register new product')+'</button></div><div class="card inventory-barcode-card"><h3>'+tr('تسجيل / البحث بالباركود','Barcode registration / lookup')+'</h3><div class="inventory-barcode-entry"><input id="invBarcodeScan" autocomplete="off" placeholder="'+tr('امسح الباركود أو أدخله هنا','Scan or enter barcode')+'" oninput="inventoryBarcodeLookup()" onkeydown="if(event.key===\'Enter\'){event.preventDefault();inventoryBarcodeLookup()}"><button class="btn g" onclick="startInventoryBarcodeCamera()">'+tr('تصوير الباركود','Scan with camera')+'</button></div><div id="inventoryBarcodeResult" aria-live="polite"></div><small>'+tr('يدعم قارئ الباركود USB الذي يعمل كلوحة مفاتيح، ومسح الكاميرا عبر ماسح مدمج يعمل في كروم وسفاري وفَيَرفكس (يحتاج اتصال HTTPS).','Supports keyboard-emulating USB scanners, plus camera scanning with a built-in decoder that works in Chrome, Safari and Firefox (HTTPS required).')+'</small></div>');html=html.replace('<div class="card inventory-product-form">','<div class="card inventory-product-form" id="inventoryProductForm" hidden>');html=html.replace('onclick="addInventoryProduct()"','onclick="saveInventoryProduct()"');html=html.replace('<input id="ifDescription" placeholder="'+tr('وصف المنتج','Product description')+'">','<input id="ifBrand" placeholder="'+tr('العلامة التجارية','Brand')+'"><input id="ifManufacturer" placeholder="'+tr('الشركة المصنّعة','Manufacturer')+'"><input id="ifModel" placeholder="'+tr('الموديل','Model')+'"><input id="ifProductType" placeholder="'+tr('نوع المنتج','Product type')+'"><input id="ifSupplier" placeholder="'+tr('المورّد','Supplier')+'"><input id="ifLocation" placeholder="'+tr('موقع التخزين / الرف','Storage location / shelf')+'"><input id="ifExpiry" type="date" aria-label="'+tr('تاريخ انتهاء الصلاحية','Expiry date')+'"><input id="ifTaxRate" type="number" min="0" max="100" step="0.01" placeholder="'+tr('الضريبة %','Tax rate %')+'"><input id="ifWeight" type="number" min="0" step="any" placeholder="'+tr('الوزن','Weight')+'"><input id="ifImage" type="url" placeholder="'+tr('رابط صورة المنتج','Product image URL')+'"><input id="ifDescription" placeholder="'+tr('وصف المنتج','Product description')+'">');return html};
 P.pos=()=>{let html=basePos();if(!window.posQuickMode)html=html.replace('<h2 class="pt">','<div class="pos-page-actions"><button class="btn" onclick="openQuickSale()">＋ '+tr('فاتورة بيع سريعة','Quick sale invoice')+'</button></div><h2 class="pt">');return html};
})();