const WHATSAPP_NUMBER="201505824214";
const cfg=window.TURKAVO_SUPABASE||{};
let products=[],cart=[],activeCategory="الكل",shippingRates={},selectedShippingFee=null;
const $=id=>document.getElementById(id);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const egp=n=>Number(n||0).toLocaleString("ar-EG",{maximumFractionDigits:2})+" ج.م";
const configured=()=>cfg.url&&cfg.publishableKey&&!cfg.url.includes("PASTE_")&&!cfg.publishableKey.includes("PASTE_");
const base=()=>String(cfg.url||"").replace(/\/$/,"");
const headers=()=>({apikey:cfg.publishableKey,Authorization:`Bearer ${cfg.publishableKey}`});
const subtotal=()=>cart.reduce((s,x)=>s+x.price*x.qty,0);
const total=()=>subtotal()+(Number(selectedShippingFee)||0);

function ensureSummaries(){
 if(!$("cartShippingSummary")){
  const d=$("cartDrawer"),b=document.createElement("div");b.id="cartShippingSummary";
  b.style.cssText="border-top:1px solid #b58a45;padding:10px 0;margin-top:10px;color:inherit";
  b.innerHTML='<div style="display:flex;justify-content:space-between"><span>الشحن</span><b id="cartShipping">اختر المحافظة عند الدفع</b></div><div style="display:flex;justify-content:space-between;margin-top:8px"><b>الإجمالي شامل الشحن</b><b id="cartGrandTotal">—</b></div>';
  d.insertBefore(b,$("goCheckout"));
 }
 if(!$("checkoutOrderSummary")){
  const f=$("checkoutForm"),b=document.createElement("section");b.id="checkoutOrderSummary";
  b.style.cssText="border:1px solid #b58a45;border-radius:12px;padding:14px;margin:12px 0;background:#100b08;color:#f4e5c4";
  b.innerHTML='<h3>ملخص الطلب</h3><div style="display:flex;justify-content:space-between"><span>المنتجات</span><b id="checkoutSubtotal">—</b></div><div style="display:flex;justify-content:space-between;margin:7px 0"><span>الشحن</span><b id="checkoutShipping">اختر المحافظة</b></div><hr><div style="display:flex;justify-content:space-between"><b>الإجمالي</b><b id="checkoutGrandTotal">—</b></div>';
  f.insertBefore(b,f.querySelector('button[type="submit"]'));
 }
}

function updateTotals(){
 ensureSummaries();
 const fee=selectedShippingFee===null?"اختر المحافظة":egp(selectedShippingFee);
 if($("cartTotal"))$("cartTotal").textContent=egp(subtotal());
 $("cartShipping").textContent=fee;
 $("cartGrandTotal").textContent=selectedShippingFee===null?"يُحدد بعد اختيار المحافظة":egp(total());
 $("checkoutSubtotal").textContent=egp(subtotal());
 $("checkoutShipping").textContent=fee;
 $("checkoutGrandTotal").textContent=selectedShippingFee===null?"—":egp(total());
}

async function loadShippingRates(){
 if(!configured())return;
 try{
  const r=await fetch(`${base()}/rest/v1/shipping_rates?select=governorate,fee,is_active&is_active=eq.true&fee=not.is.null`,{headers:headers()});
  if(!r.ok)throw Error(`HTTP ${r.status}`);
  const rows=await r.json();shippingRates=Object.fromEntries(rows.map(x=>[x.governorate,Number(x.fee)]));
 }catch(e){console.error("Shipping rates:",e);shippingRates={};}
 updateTotals();
}

function selectShipping(city){
 selectedShippingFee=Object.prototype.hasOwnProperty.call(shippingRates,city)?shippingRates[city]:null;
 updateTotals();
 if($("formMessage"))$("formMessage").textContent=city&&selectedShippingFee===null?"التوصيل غير متاح حاليًا للمحافظة المختارة. اختر محافظة أخرى.":"";
}

async function loadProducts(){
 const grid=$("productGrid");
 if(!configured()){grid.innerHTML='<p class="hint">المتجر يحتاج بيانات الاتصال بـ Supabase في config.js.</p>';return;}
 grid.innerHTML='<p class="hint">جاري تحميل المنتجات والأسعار...</p>';
 try{
  const r=await fetch(`${base()}/rest/v1/products?select=id,name,description,category,image_url,product_variants(id,weight_grams,price,stock_quantity)&is_active=eq.true&order=created_at.asc`,{headers:headers()});
  if(!r.ok)throw Error(`تعذر تحميل المنتجات (${r.status})`);
  const rows=await r.json();
  products=rows.map(p=>({id:p.id,name:p.name,desc:p.description||"",category:p.category||"غير مصنف",image:p.image_url||"",variants:(p.product_variants||[]).map(v=>({id:v.id,weight:`${v.weight_grams} جم`,price:Number(v.price),stock:Number(v.stock_quantity||0)})).sort((a,b)=>parseInt(a.weight)-parseInt(b.weight))})).filter(p=>p.variants.length);
  if(!products.length)throw Error("لا توجد منتجات نشطة بأوزان مسجلة.");
  drawCategoryFilters();drawProducts();
 }catch(e){grid.innerHTML=`<p class="hint">${esc(e.message)}. راجع إعدادات الاتصال والصلاحيات.</p>`;}
}

function drawCategoryFilters(){
 const h=$("categoryFilters");if(!h)return;
 const cats=["الكل",...new Set(products.map(p=>p.category).filter(c=>c&&c!=="غير مصنف"))];
 h.innerHTML=cats.map(c=>`<button type="button" class="category-chip ${c===activeCategory?"active":""}" data-category="${esc(c)}">${esc(c)}</button>`).join("");
 h.querySelectorAll("[data-category]").forEach(b=>b.onclick=()=>{activeCategory=b.dataset.category;drawCategoryFilters();drawProducts();});
}

function drawProducts(){
 const shown=activeCategory==="الكل"?products:products.filter(p=>p.category===activeCategory);
 $("productGrid").innerHTML=shown.map(p=>{
  const i=products.indexOf(p),visual=p.image?`<img src="${esc(p.image)}" alt="${esc(p.name)}" loading="lazy">`:(p.name.includes("شوكلت")?"🍫":"☕");
  return `<article class="product-card"><div class="product-visual">${visual}</div><small class="product-category">${esc(p.category)}</small><h3>${esc(p.name)}</h3><p>${esc(p.desc)}</p><label class="variant-label">الوزن<select id="weight-${i}">${p.variants.map((v,j)=>`<option value="${j}" ${v.stock<=0?"disabled":""}>${esc(v.weight)} — ${egp(v.price)} ${v.stock<=0?"(غير متاح)":""}</option>`).join("")}</select></label><button class="gold-button" onclick="addCart(${i})" ${p.variants.every(v=>v.stock<=0)?"disabled":""}>أضف للسلة</button></article>`;
 }).join("")||'<p class="hint">لا توجد منتجات في هذا القسم حاليًا.</p>';
}

function addCart(i){
 const p=products[i],v=p?.variants[Number($("weight-"+i)?.value)];
 if(!v||v.stock<=0)return alert("هذا الوزن غير متاح حاليًا.");
 const old=cart.find(x=>x.key===v.id);if((old?.qty||0)>=v.stock)return alert("الكمية المطلوبة أكبر من المخزون المتاح.");
 if(old)old.qty++;else cart.push({key:v.id,variantId:v.id,name:p.name,weight:v.weight,price:v.price,stock:v.stock,qty:1});
 drawCart();
}

function changeCartQty(key,delta){
 const x=cart.find(i=>i.key===key);if(!x)return;
 if(x.qty+delta<1)return;
 if(x.qty+delta>x.stock)return alert("لا توجد كمية إضافية متاحة في المخزون.");
 x.qty+=delta;drawCart();
}

function removeCart(key){cart=cart.filter(x=>x.key!==key);drawCart();}

function drawCart(){
 $("cartCount").textContent=cart.reduce((s,x)=>s+x.qty,0);
 $("cartLines").innerHTML=cart.length?cart.map(x=>`<div class="cart-line"><div><b>${esc(x.name)}</b><br><small>${esc(x.weight)} × ${x.qty}</small><div style="display:flex;gap:9px;align-items:center;margin-top:8px"><button type="button" onclick="changeCartQty('${x.key}',-1)">−</button><b>${x.qty}</b><button type="button" onclick="changeCartQty('${x.key}',1)" ${x.qty>=x.stock?"disabled":""}>+</button></div></div><div><b>${egp(x.price*x.qty)}</b><br><button type="button" onclick="removeCart('${x.key}')">حذف</button></div></div>`).join(""):'<p class="hint">السلة فارغة.</p>';
 updateTotals();
}

$("openCart").onclick=()=>{$("cartDrawer").classList.add("open");$("overlay").classList.add("show");};

function closeCart(){$("cartDrawer").classList.remove("open");$("overlay").classList.remove("show");}

$("closeCart").onclick=closeCart;
$("overlay").onclick=closeCart;

$("goCheckout").onclick=()=>{
 if(!cart.length)return alert("السلة فارغة");
 closeCart();
 $("checkoutModal").classList.add("show");
 updateTotals();
};

$("closeCheckout").onclick=()=>$("checkoutModal").classList.remove("show");
$("contactWhatsApp").href=`https://wa.me/${WHATSAPP_NUMBER}`;

const governorate=$("checkoutForm").elements.namedItem("governorate");
governorate.addEventListener("change",()=>selectShipping(governorate.value));

$("checkoutForm").onsubmit=async e=>{
 e.preventDefault();
 if(!cart.length)return alert("السلة فارغة.");

 const form=e.currentTarget;
 const button=form.querySelector('button[type="submit"]');
 const f=new FormData(form);
 const city=String(f.get("governorate")||"").trim();

 selectShipping(city);

 if(selectedShippingFee===null){
  $("formMessage").textContent="التوصيل غير متاح لهذه المحافظة حاليًا. لم يتم إرسال الطلب.";
  return;
 }

 const payload={
  full_name:String(f.get("name")||"").trim(),
  phone:String(f.get("phone")||"").trim(),
  city,
  address:String(f.get("address")||"").trim(),
  notes:String(f.get("notes")||"").trim(),
  marketing_consent:f.get("marketing")==="on",
  items:cart.map(x=>({variant_id:x.variantId,quantity:x.qty,addons:[]}))
 };

 button.disabled=true;
 button.textContent="جارٍ إرسال الطلب...";
 $("formMessage").textContent="يتم التحقق من الأسعار والمخزون والشحن وحفظ الطلب.";

 try{
  const r=await fetch(`${base()}/functions/v1/dynamic-responder`,{
   method:"POST",
   headers:{...headers(),"Content-Type":"application/json"},
   body:JSON.stringify(payload)
  });

  const result=await r.json().catch(()=>({}));

  if(!r.ok||result.success!==true)
   throw Error(result.error||result.message||`تعذر حفظ الطلب (${r.status})`);

  const order=result.order_number||result.order_id||"قيد التأكيد";
  const amount=result.total_amount!=null?egp(result.total_amount):egp(total());

  cart=[];
  drawCart();
  form.reset();
  selectedShippingFee=null;
  updateTotals();
  $("checkoutModal").classList.remove("show");
  closeCart();

  alert(`تم استلام طلبك بنجاح.\nرقم الطلب: ${order}\nالإجمالي: ${amount}`);
  await loadProducts();

 }catch(err){
  $("formMessage").textContent=`لم يتم تأكيد الطلب: ${err.message}. إذا لم تكن متأكدًا من حالة الطلب، راجع لوحة الإدارة قبل إعادة المحاولة.`;
 }
 finally{
  button.disabled=false;
  button.textContent="تأكيد الطلب";
 }
};

ensureSummaries();
drawCart();
loadProducts();
loadShippingRates();
