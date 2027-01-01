const WHATSAPP_NUMBER = "201505824214";
const cfg = window.TURKAVO_SUPABASE || {};
let products = [];
let cart = [];
let activeCategory = "الكل";
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;", "'":"&#39;"}[c]));
const $ = id => document.getElementById(id);
const egp = n => Number(n).toLocaleString("ar-EG") + " ج.م";
const configured = () => cfg.url && cfg.publishableKey && !cfg.url.includes("PASTE_") && !cfg.publishableKey.includes("PASTE_");

async function loadProducts() {
  const grid = $("productGrid");
  if (!configured()) {
    grid.innerHTML = '<p class="hint">المتجر يحتاج إدخال بيانات الاتصال بـ Supabase في ملف config.js أولًا.</p>';
    return;
  }
  grid.innerHTML = '<p class="hint">جاري تحميل المنتجات والأسعار...</p>';
  try {
    const base = cfg.url.replace(/\/$/, "");
    const url = `${base}/rest/v1/products?select=id,name,description,category,image_url,product_variants(id,weight_grams,price,stock_quantity)&is_active=eq.true&order=created_at.asc`;
    const response = await fetch(url, { headers: { apikey: cfg.publishableKey, Authorization: `Bearer ${cfg.publishableKey}` } });
    if (!response.ok) throw new Error(`تعذر تحميل المنتجات (${response.status})`);
    const rows = await response.json();
    products = rows.map(p => ({
      id: p.id,
      name: p.name,
      desc: p.description || "",
      category: p.category || "غير مصنف",
      image: p.image_url || "",
      variants: (p.product_variants || []).map(v => ({ id: v.id, weight: `${v.weight_grams} جم`, price: Number(v.price), stock: Number(v.stock_quantity || 0) })).sort((a,b) => parseInt(a.weight)-parseInt(b.weight))
    })).filter(p => p.variants.length);
    if (!products.length) throw new Error("لا توجد منتجات نشطة بأوزان مسجلة في قاعدة البيانات.");
    drawCategoryFilters();
    drawProducts();
  } catch (err) {
    grid.innerHTML = `<p class="hint">${err.message}. راجع API URL وPublishable key وصلاحيات قراءة المنتجات.</p>`;
  }
}
function drawCategoryFilters() {
  const host = $("categoryFilters");
  if (!host) return;
  const cats = ["الكل", ...new Set(products.map(p => p.category).filter(c => c && c !== "غير مصنف"))];
  host.innerHTML = cats.map(c => `<button type="button" class="category-chip ${c===activeCategory?"active":""}" data-category="${esc(c)}">${esc(c)}</button>`).join("");
  host.querySelectorAll("[data-category]").forEach(b => b.onclick = () => { activeCategory=b.dataset.category; drawCategoryFilters(); drawProducts(); });
}
function drawProducts() {
  const shown = activeCategory === "الكل" ? products : products.filter(p => p.category === activeCategory);
  $("productGrid").innerHTML = shown.map(p => { const i=products.indexOf(p); const visual=p.image ? `<img src="${esc(p.image)}" alt="${esc(p.name)}" loading="lazy">` : (p.name.includes("شوكلت") ? "🍫" : "☕"); return `<article class="product-card"><div class="product-visual">${visual}</div><small class="product-category">${esc(p.category)}</small><h3>${esc(p.name)}</h3><p>${esc(p.desc)}</p><label class="variant-label">الوزن<select id="weight-${i}">${p.variants.map((v,j)=>`<option value="${j}" ${v.stock<=0?"disabled":""}>${esc(v.weight)} — ${egp(v.price)} ${v.stock<=0?"(غير متاح)":""}</option>`).join("")}</select></label><button class="gold-button" onclick="addCart(${i})" ${p.variants.every(v=>v.stock<=0)?"disabled":""}>أضف للسلة</button></article>`; }).join("") || '<p class="hint">لا توجد منتجات في هذا القسم حاليًا.</p>';
}
function addCart(index) {
  const p = products[index], v = p.variants[Number($("weight-"+index).value)];
  if (!v || v.stock <= 0) return alert("هذا الوزن غير متاح حاليًا.");
  const key = v.id, old = cart.find(x=>x.key===key);
  if ((old?.qty || 0) >= v.stock) return alert("الكمية المطلوبة أكبر من المخزون المعروض.");
  if (old) old.qty++; else cart.push({key,variantId:v.id,id:p.id,name:p.name,weight:v.weight,price:v.price,stock:v.stock,qty:1});
  drawCart();
}
function drawCart() {
  $("cartCount").textContent = cart.reduce((s,x)=>s+x.qty,0);
  $("cartLines").innerHTML = cart.length ? cart.map(x=>`<div class="cart-line"><div><b>${esc(x.name)}</b><br><small>${esc(x.weight)} × ${x.qty}</small></div><div><b>${egp(x.price*x.qty)}</b><br><button onclick="removeCart('${x.key}')">حذف</button></div></div>`).join("") : '<p class="hint">السلة فارغة.</p>';
  $("cartTotal").textContent = egp(cart.reduce((s,x)=>s+x.price*x.qty,0));
}
function removeCart(key){cart=cart.filter(x=>x.key!==key);drawCart();}
$("openCart").onclick=()=>{$("cartDrawer").classList.add("open");$("overlay").classList.add("show")};
function closeCart(){$("cartDrawer").classList.remove("open");$("overlay").classList.remove("show")}
$("closeCart").onclick=closeCart;$("overlay").onclick=closeCart;
$("goCheckout").onclick=()=>{if(!cart.length)return alert("السلة فارغة");closeCart();$("checkoutModal").classList.add("show")};
$("closeCheckout").onclick=()=>$("checkoutModal").classList.remove("show");
$("contactWhatsApp").href=`https://wa.me/${WHATSAPP_NUMBER}`;
$("checkoutForm").onsubmit = async e => {
  e.preventDefault();
  if (!cart.length) return alert("السلة فارغة.");
  const form = e.currentTarget;
  const button = form.querySelector('button[type="submit"]');
  const f = new FormData(form);
  const payload = {
    full_name: String(f.get("name") || "").trim(),
    phone: String(f.get("phone") || "").trim(),
    city: String(f.get("governorate") || "").trim(),
    address: String(f.get("address") || "").trim(),
    notes: String(f.get("notes") || "").trim(),
    marketing_consent: f.get("marketing") === "on",
    items: cart.map(x => ({ variant_id: x.variantId, quantity: x.qty }))
  };
  button.disabled = true;
  button.textContent = "جارٍ إرسال الطلب...";
  $("formMessage").textContent = "يتم التحقق من الأسعار والمخزون وحفظ الطلب بأمان.";
  try {
    const endpoint = `${cfg.url.replace(/\/$/, "")}/functions/v1/dynamic-responder`;
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: cfg.publishableKey, Authorization: `Bearer ${cfg.publishableKey}` },
      body: JSON.stringify(payload)
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.success !== true) throw new Error(result.error || result.message || `تعذر حفظ الطلب (${response.status})`);
    cart = [];
    drawCart();
    form.reset();
    $("checkoutModal").classList.remove("show");
    closeCart();
    alert(`تم استلام طلبك بنجاح. رقم الطلب: ${result.order_number || result.order_id || "قيد التأكيد"}`);
    await loadProducts();
  } catch (err) {
    $("formMessage").textContent = `لم يتم تأكيد الطلب: ${err.message}. لم نفتح واتساب ولم نعتبر الطلب مسجلًا.`;
  } finally {
    button.disabled = false;
    button.textContent = "تأكيد الطلب";
  }
};
$("productGrid").innerHTML='<p class="hint">جاري تجهيز المتجر...</p>';
drawCart();loadProducts();
