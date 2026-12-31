(() => {
  const cfg = window.TURKAVO_SUPABASE || {};
  const $ = id => document.getElementById(id);
  const msg = (s) => { $('globalMsg').textContent = s || ''; };
  if (!cfg.url || !cfg.publishableKey || !window.supabase) { $('loginMsg').textContent = 'إعدادات الاتصال غير مكتملة.'; return; }
  const db = window.supabase.createClient(cfg.url, cfg.publishableKey);
  let products = [];
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money = n => `${Number(n || 0).toLocaleString('ar-EG')} ج.م`;
  const show = (id, yes) => { $(id).hidden = !yes; };
  async function adminCheck(user) {
    const { data, error } = await db.from('admin_users').select('role').eq('user_id', user.id).maybeSingle();
    if (error || !data || data.role !== 'admin') { await db.auth.signOut(); throw new Error('هذا الحساب غير مسجل كمدير في TURKAVO.'); }
  }
  async function enter(user) {
    await adminCheck(user);
    show('login', false); show('dashboard', true); $('who').textContent = user.email || '';
    await Promise.all([loadOrders(), loadProducts(), loadCustomers()]);
  }
  $('loginForm').addEventListener('submit', async e => {
    e.preventDefault(); $('loginMsg').textContent = 'جارٍ التحقق...';
    const { data, error } = await db.auth.signInWithPassword({ email: $('email').value.trim(), password: $('password').value });
    if (error) { $('loginMsg').textContent = 'تعذر تسجيل الدخول: ' + error.message; return; }
    try { await enter(data.user); $('loginMsg').textContent = ''; } catch (err) { $('loginMsg').textContent = err.message; }
  });
  $('logout').onclick = async () => { await db.auth.signOut(); show('dashboard', false); show('login', true); msg('تم تسجيل الخروج.'); };
  db.auth.getSession().then(async ({data}) => { if (data.session) { try { await enter(data.session.user); } catch(e) { $('loginMsg').textContent = e.message; } } });
  document.querySelectorAll('nav button').forEach(b => b.onclick = () => { document.querySelectorAll('nav button').forEach(x=>x.classList.toggle('active',x===b)); document.querySelectorAll('.tab').forEach(x=>show(x.id,x.id===b.dataset.tab)); });
  async function loadOrders() {
    $('ordersList').textContent = 'جارٍ التحميل...';
    const {data,error}=await db.from('orders').select('id,order_number,status,total_amount,notes,created_at,customers(full_name,phone,city,address),order_items(product_name,weight_grams,quantity,unit_price,line_total)').order('created_at',{ascending:false}).limit(150);
    if(error){$('ordersList').textContent='تعذر تحميل الطلبات: '+error.message;return;}
    if(!data.length){$('ordersList').textContent='لا توجد طلبات حتى الآن.';return;}
    $('ordersList').innerHTML=`<table><thead><tr><th>رقم</th><th>العميل</th><th>التفاصيل</th><th>الإجمالي</th><th>الحالة</th><th>تاريخ الطلب</th></tr></thead><tbody>${data.map(o=>`<tr><td>#${esc(o.order_number ?? o.id.slice(0,8))}</td><td>${esc(o.customers?.full_name)}<br>${esc(o.customers?.phone)}<br>${esc(o.customers?.city)} – ${esc(o.customers?.address)}</td><td>${(o.order_items||[]).map(i=>`${esc(i.product_name)} (${esc(i.weight_grams)} جم) × ${esc(i.quantity)}`).join('<br>')}</td><td>${money(o.total_amount)}</td><td><select data-order="${esc(o.id)}"><option value="new" ${o.status==='new'?'selected':''}>جديد</option><option value="preparing" ${o.status==='preparing'?'selected':''}>قيد التجهيز</option><option value="shipped" ${o.status==='shipped'?'selected':''}>تم الشحن</option><option value="completed" ${o.status==='completed'?'selected':''}>مكتمل</option><option value="cancelled" ${o.status==='cancelled'?'selected':''}>ملغي</option></select></td><td>${new Date(o.created_at).toLocaleString('ar-EG')}</td></tr>`).join('')}</tbody></table>`;
    $('ordersList').querySelectorAll('[data-order]').forEach(s=>s.onchange=async()=>{const {error}=await db.from('orders').update({status:s.value}).eq('id',s.dataset.order);msg(error?'فشل تحديث الحالة: '+error.message:'تم تحديث حالة الطلب.');});
  }
  async function loadProducts(){
    $('productsList').textContent='جارٍ التحميل...';
    const {data,error}=await db.from('products').select('id,name,description,is_active,product_variants(id,weight_grams,price,stock_quantity)').order('created_at');
    if(error){$('productsList').textContent='تعذر تحميل المنتجات: '+error.message;return;}
    products=data||[]; $('variantProduct').innerHTML=products.map(p=>`<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
    $('productsList').innerHTML=products.length?`<table><thead><tr><th>المنتج</th><th>الحالة</th><th>الأوزان / السعر / المخزون</th><th>إجراء</th></tr></thead><tbody>${products.map(p=>`<tr><td>${esc(p.name)}<br><small>${esc(p.description)}</small></td><td>${p.is_active?'نشط':'متوقف'}</td><td>${(p.product_variants||[]).map(v=>`<div class="variantrow"><span>${esc(v.weight_grams)} جم</span> — <input aria-label="السعر" type="number" min="0" step="0.01" value="${esc(v.price)}" data-price="${esc(v.id)}" style="width:90px"> — <input aria-label="المخزون" type="number" min="0" value="${esc(v.stock_quantity)}" data-stock="${esc(v.id)}" style="width:85px"><button class="outline" data-savevariant="${esc(v.id)}">حفظ</button></div>`).join('')||'لا توجد أوزان'}</td><td><button class="outline" data-toggle="${esc(p.id)}" data-active="${p.is_active}">${p.is_active?'إيقاف':'تفعيل'}</button></td></tr>`).join('')}</tbody></table>`:'لا توجد منتجات.';
    $('productsList').querySelectorAll('[data-savevariant]').forEach(b=>b.onclick=async()=>{const id=b.dataset.savevariant;const pr=$('productsList').querySelector(`[data-price="${id}"]`),st=$('productsList').querySelector(`[data-stock="${id}"]`);const {error}=await db.from('product_variants').update({price:Number(pr.value),stock_quantity:Number(st.value)}).eq('id',id);msg(error?'فشل الحفظ: '+error.message:'تم حفظ السعر والمخزون.');});
    $('productsList').querySelectorAll('[data-toggle]').forEach(b=>b.onclick=async()=>{const {error}=await db.from('products').update({is_active:b.dataset.active!=='true'}).eq('id',b.dataset.toggle);msg(error?'فشل تغيير الحالة: '+error.message:'تم تحديث حالة المنتج.');await loadProducts();});
  }
  $('productForm').onsubmit=async e=>{e.preventDefault();const {error}=await db.from('products').insert({name:$('pname').value.trim(),description:$('pdesc').value.trim(),is_active:true});if(error){msg('تعذر إضافة المنتج: '+error.message);return;}e.target.reset();msg('تمت إضافة المنتج.');await loadProducts();};
  $('variantForm').onsubmit=async e=>{e.preventDefault();const {error}=await db.from('product_variants').insert({product_id:$('variantProduct').value,weight_grams:Number($('weight').value),price:Number($('price').value),stock_quantity:Number($('stock').value)});if(error){msg('تعذر إضافة الوزن: '+error.message);return;}e.target.reset();msg('تمت إضافة الوزن.');await loadProducts();};
  async function loadCustomers(){ $('customersList').textContent='جارٍ التحميل...';const {data,error}=await db.from('customers').select('full_name,phone,city,address,marketing_consent,created_at').order('created_at',{ascending:false}).limit(300);if(error){$('customersList').textContent='تعذر تحميل العملاء: '+error.message;return;}$('customersList').innerHTML=data.length?`<table><thead><tr><th>الاسم</th><th>الهاتف</th><th>المدينة</th><th>العنوان</th><th>موافقة تسويقية</th><th>تاريخ التسجيل</th></tr></thead><tbody>${data.map(c=>`<tr><td>${esc(c.full_name)}</td><td>${esc(c.phone)}</td><td>${esc(c.city)}</td><td>${esc(c.address)}</td><td><span class="pill">${c.marketing_consent?'وافق':'لم يوافق'}</span></td><td>${new Date(c.created_at).toLocaleDateString('ar-EG')}</td></tr>`).join('')}</tbody></table>`:'لا يوجد عملاء.'; }
  $('refreshOrders').onclick=loadOrders;$('refreshProducts').onclick=loadProducts;$('refreshCustomers').onclick=loadCustomers;
})();
