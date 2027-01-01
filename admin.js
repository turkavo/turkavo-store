(() => {
  const cfg = window.TURKAVO_SUPABASE || {};
  const $ = id => document.getElementById(id);
  const msg = s => { $('globalMsg').textContent = s || ''; };

  if (!cfg.url || !cfg.publishableKey || !window.supabase) {
    $('loginMsg').textContent = 'إعدادات الاتصال غير مكتملة.';
    return;
  }

  const db = window.supabase.createClient(
    cfg.url,
    cfg.publishableKey
  );

  let products = [];
  let categories = [];

  const IMAGE_BUCKET = 'product-images';

  const imageUrl = path =>
    db.storage.from(IMAGE_BUCKET).getPublicUrl(path).data.publicUrl;

  const esc = v =>
    String(v ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[c]));

  const money = n =>
    `${Number(n || 0).toLocaleString('ar-EG')} ج.م`;

  const show = (id, yes) => {
    if ($(id)) $(id).hidden = !yes;
  };

  async function uploadProductImage(file) {
    if (!file) return null;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
      throw new Error('اختر صورة JPG أو PNG أو WEBP.');

    if (file.size > 5 * 1024 * 1024)
      throw new Error('حجم الصورة يجب ألا يتجاوز 5 ميجابايت.');

    const ext = file.type === 'image/png'
      ? 'png'
      : file.type === 'image/webp' ? 'webp' : 'jpg';

    const path = `${crypto.randomUUID()}.${ext}`;

    const { error } = await db.storage
      .from(IMAGE_BUCKET)
      .upload(path, file, {
        contentType: file.type,
        upsert: false
      });

    if (error) throw error;

    return imageUrl(path);
  }

  async function refreshCategoryControls() {
    const { data, error } = await db
      .from('product_categories')
      .select('id,name')
      .order('name');

    if (error) throw error;

    categories = data || [];

    const opts = categories.map(c =>
      `<option value="${esc(c.name)}">${esc(c.name)}</option>`
    ).join('');

    if ($('pcategory'))
      $('pcategory').innerHTML = '<option value="">بدون قسم</option>' + opts;

    if ($('oldCategory'))
      $('oldCategory').innerHTML = '<option value="">اختر القسم</option>' + opts;
  }
// =========================
// إدارة الأقسام
// =========================

// إضافة قسم جديد
$('addCategory').onclick = async () => {
  const name = $('addCategoryName').value.trim();

  if (!name) {
    msg('اكتب اسم القسم أولاً.');
    return;
  }

  const { error } = await db
    .from('product_categories')
    .insert({ name });

  if (error) {
    msg('تعذر إضافة القسم: ' + error.message);
    return;
  }

  $('addCategoryName').value = '';

  await refreshCategoryControls();

  msg('تمت إضافة القسم بنجاح.');
};

// تغيير اسم قسم مع تحديث المنتجات المرتبطة به
$('renameCategory').onclick = async () => {
  const oldName = $('oldCategory').value;
  const newName = $('newCategory').value.trim();

  if (!oldName || !newName) {
    msg('اختر القسم واكتب الاسم الجديد.');
    return;
  }

  if (oldName === newName) {
    msg('الاسم الجديد مطابق للاسم الحالي.');
    return;
  }

  const category = categories.find(c => c.name === oldName);

  if (!category) {
    msg('القسم غير موجود.');
    return;
  }

  // تحديث اسم القسم
  const { error } = await db
    .from('product_categories')
    .update({ name: newName })
    .eq('id', category.id);

  if (error) {
    msg('تعذر تغيير اسم القسم: ' + error.message);
    return;
  }

  // تحديث أسماء الأقسام في المنتجات
  const { error: productsError } = await db
    .from('products')
    .update({ category: newName })
    .eq('category', oldName);

  if (productsError) {
    msg('تم تغيير اسم القسم لكن تعذر تحديث المنتجات: ' + productsError.message);
    return;
  }

  $('newCategory').value = '';

  await refreshCategoryControls();
  await loadProducts();

  msg('تم تغيير اسم القسم وتحديث المنتجات المرتبطة به بنجاح.');
};

// حذف قسم مع فصل المنتجات المرتبطة به
$('deleteCategory').onclick = async () => {
  const oldName = $('oldCategory').value;

  if (!oldName) {
    msg('اختر القسم المراد حذفه.');
    return;
  }

  if (!confirm('هل أنت متأكد من حذف القسم؟')) return;

  const category = categories.find(c => c.name === oldName);

  if (!category) {
    msg('القسم غير موجود.');
    return;
  }

  // فصل المنتجات عن القسم قبل حذفه
  const { error: productsError } = await db
    .from('products')
    .update({ category: null })
    .eq('category', oldName);

  if (productsError) {
    msg('تعذر فصل المنتجات عن القسم: ' + productsError.message);
    return;
  }

  // حذف القسم
  const { error } = await db
    .from('product_categories')
    .delete()
    .eq('id', category.id);

  if (error) {
    msg('تعذر حذف القسم: ' + error.message);
    return;
  }

  await refreshCategoryControls();
  await loadProducts();

  msg('تم حذف القسم وفصل المنتجات المرتبطة به بنجاح.');
};
  async function adminCheck(user) {
    const { data, error } = await db
      .from('admin_users')
      .select('role')
      .eq('user_id', user.id)
      .maybeSingle();

    if (error || !data || data.role !== 'admin') {
      await db.auth.signOut();
      throw new Error(
        'هذا الحساب غير مسجل كمدير في TURKAVO.'
      );
    }
  }

  async function enter(user) {
    await adminCheck(user);

    show('login', false);
    show('dashboard', true);

    $('who').textContent = user.email || '';

await Promise.all([
  loadOrders(),
  loadProducts(),
  loadCustomers(),
  refreshCategoryControls()
]);
  }

  $('loginForm').addEventListener('submit', async e => {
    e.preventDefault();

    $('loginMsg').textContent = 'جارٍ التحقق...';

    const { data, error } = await db.auth.signInWithPassword({
      email: $('email').value.trim(),
      password: $('password').value
    });

    if (error) {
      $('loginMsg').textContent =
        'تعذر تسجيل الدخول: ' + error.message;
      return;
    }

    try {
      await enter(data.user);
      $('loginMsg').textContent = '';
    } catch (err) {
      $('loginMsg').textContent = err.message;
    }
  });

  $('logout').onclick = async () => {
    await db.auth.signOut();

    show('dashboard', false);
    show('login', true);

    msg('تم تسجيل الخروج.');
  };

  db.auth.getSession().then(async ({ data }) => {
    if (data.session) {
      try {
        await enter(data.session.user);
      } catch (e) {
        $('loginMsg').textContent = e.message;
      }
    }
  });

  document.querySelectorAll('nav button').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('nav button')
        .forEach(x => x.classList.toggle('active', x === b));

      document.querySelectorAll('.tab')
        .forEach(x => show(x.id, x.id === b.dataset.tab));
    };
  });

  // =========================
  // إدارة الطلبات
  // =========================

  async function loadOrders() {
    $('ordersList').textContent = 'جارٍ التحميل...';

    const { data, error } = await db
      .from('orders')
      .select(`
        id,
        order_number,
        status,
        total_amount,
        notes,
        created_at,
        customers(full_name,phone,city,address),
        order_items(product_name,weight_grams,quantity,unit_price,line_total)
      `)
      .order('created_at', { ascending: false })
      .limit(150);

    if (error) {
      $('ordersList').textContent =
        'تعذر تحميل الطلبات: ' + error.message;
      return;
    }

    if (!data.length) {
      $('ordersList').textContent = 'لا توجد طلبات حتى الآن.';
      return;
    }

    $('ordersList').innerHTML = `
      <table>
        <thead>
          <tr>
            <th>رقم</th>
            <th>العميل</th>
            <th>التفاصيل</th>
            <th>الإجمالي</th>
            <th>الحالة</th>
            <th>تاريخ الطلب</th>
          </tr>
        </thead>
        <tbody>
          ${data.map(o => `
            <tr>
              <td>#${esc(o.order_number ?? o.id.slice(0,8))}</td>
              <td>
                ${esc(o.customers?.full_name)}<br>
                ${esc(o.customers?.phone)}<br>
                ${esc(o.customers?.city)} –
                ${esc(o.customers?.address)}
              </td>
              <td>
                ${(o.order_items || []).map(i =>
                  `${esc(i.product_name)}
                  (${esc(i.weight_grams)} جم)
                  × ${esc(i.quantity)}`
                ).join('<br>')}
              </td>
              <td>${money(o.total_amount)}</td>
              <td>
                <select data-order="${esc(o.id)}">
                  <option value="new" ${o.status==='new'?'selected':''}>جديد</option>
                  <option value="preparing" ${o.status==='preparing'?'selected':''}>قيد التجهيز</option>
                  <option value="shipped" ${o.status==='shipped'?'selected':''}>تم الشحن</option>
                  <option value="completed" ${o.status==='completed'?'selected':''}>مكتمل</option>
                  <option value="cancelled" ${o.status==='cancelled'?'selected':''}>ملغي</option>
                </select>
              </td>
              <td>${new Date(o.created_at).toLocaleString('ar-EG')}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;

    $('ordersList').querySelectorAll('[data-order]')
      .forEach(s => {
        s.onchange = async () => {
          const { error } = await db
            .from('orders')
            .update({ status: s.value })
            .eq('id', s.dataset.order);

          msg(error
            ? 'فشل تحديث الحالة: ' + error.message
            : 'تم تحديث حالة الطلب.');

          if (!error) await loadCustomers();
        };
      });
  }

  // =========================
  // إدارة المنتجات
  // =========================

  async function loadProducts() {
    $('productsList').textContent = 'جارٍ التحميل...';

    const { data, error } = await db
      .from('products')
      .select(`
        id,
        name,
        description,
        category,
        is_active,
        product_variants(id,weight_grams,price,stock_quantity)
      `)
      .order('created_at');

    if (error) {
      $('productsList').textContent =
        'تعذر تحميل المنتجات: ' + error.message;
      return;
    }

    products = data || [];

    $('variantProduct').innerHTML = products.map(p =>
      `<option value="${esc(p.id)}">${esc(p.name)}</option>`
    ).join('');

    $('productsList').innerHTML = products.length
      ? `
        <table>
          <thead>
            <tr>
              <th>المنتج</th>
<th>القسم</th>
<th>الحالة</th>
<th>الأوزان / السعر / المخزون</th>
<th>إجراء</th>
            </tr>
          </thead>
          <tbody>
            ${products.map(p => `
              <tr>
                <td>
  ${esc(p.name)}<br>
  <small>${esc(p.description)}</small>
</td>

<td>
  <select data-category="${esc(p.id)}">
    <option value="">بدون قسم</option>
    ${categories.map(c => `
      <option value="${esc(c.name)}"
        ${p.category === c.name ? 'selected' : ''}>
        ${esc(c.name)}
      </option>
    `).join('')}
  </select>

  <button class="outline" data-savecategory="${esc(p.id)}">
    حفظ القسم
  </button>
</td>

<td>${p.is_active ? 'نشط' : 'متوقف'}</td>
                <td>
                  ${(p.product_variants || []).map(v => `
                    <div class="variantrow">
                      <span>${esc(v.weight_grams)} جم</span> —
                      <input aria-label="السعر"
                        type="number" min="0" step="0.01"
                        value="${esc(v.price)}"
                        data-price="${esc(v.id)}"
                        style="width:90px">
                      —
                      <input aria-label="المخزون"
                        type="number" min="0"
                        value="${esc(v.stock_quantity)}"
                        data-stock="${esc(v.id)}"
                        style="width:85px">
                      <button class="outline"
                        data-savevariant="${esc(v.id)}">
                        حفظ
                      </button>
                    </div>
                  `).join('') || 'لا توجد أوزان'}
                </td>
                <td>
                  <button class="outline"
                    data-toggle="${esc(p.id)}"
                    data-active="${p.is_active}">
                    ${p.is_active ? 'إيقاف' : 'تفعيل'}
                  </button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `
      : 'لا توجد منتجات.';

    $('productsList').querySelectorAll('[data-savevariant]')
      .forEach(b => {
        b.onclick = async () => {
          const id = b.dataset.savevariant;

          const pr = $('productsList')
            .querySelector(`[data-price="${id}"]`);

          const st = $('productsList')
            .querySelector(`[data-stock="${id}"]`);

          const { error } = await db
            .from('product_variants')
            .update({
              price: Number(pr.value),
              stock_quantity: Number(st.value)
            })
            .eq('id', id);

          msg(error
            ? 'فشل الحفظ: ' + error.message
            : 'تم حفظ السعر والمخزون.');
        };
      });
    // حفظ قسم المنتج
    $('productsList').querySelectorAll('[data-savecategory]')
      .forEach(b => {
        b.onclick = async () => {
          const id = b.dataset.savecategory;

          const selectedCategory = $('productsList')
            .querySelector(`[data-category="${id}"]`).value;

          const { error } = await db
            .from('products')
            .update({
              category: selectedCategory || null
            })
            .eq('id', id);

          msg(error
            ? 'تعذر حفظ القسم: ' + error.message
            : 'تم تحديث قسم المنتج بنجاح.');

          if (!error) await loadProducts();
        };
      });
    $('productsList').querySelectorAll('[data-toggle]')
      .forEach(b => {
        b.onclick = async () => {
          const { error } = await db
            .from('products')
            .update({
              is_active: b.dataset.active !== 'true'
            })
            .eq('id', b.dataset.toggle);

          msg(error
            ? 'فشل تغيير الحالة: ' + error.message
            : 'تم تحديث حالة المنتج.');

          if (!error) await loadProducts();
        };
      });
  }

// إضافة منتج مع حفظ القسم والصورة
$('productForm').onsubmit = async e => {
  e.preventDefault();

  const button = e.currentTarget.querySelector('button');
  button.disabled = true;
  button.textContent = 'جارٍ إضافة المنتج...';

  try {
    const name = $('pname').value.trim();
    const description = $('pdesc').value.trim();
    const category = $('pcategory').value || null;
    const file = $('pimage')?.files?.[0] || null;

    if (!name) throw new Error('اكتب اسم المنتج.');

    let uploadedImageUrl = null;

    if (file) {
      uploadedImageUrl = await uploadProductImage(file);
    }

    const { error } = await db.from('products').insert({
      name,
      description,
      category,
      image_url: uploadedImageUrl,
      is_active: true
    });

    if (error) throw error;

    e.currentTarget.reset();
    msg('تمت إضافة المنتج بالقسم والصورة بنجاح.');
    await loadProducts();

  } catch (error) {
    msg('تعذر إضافة المنتج: ' + error.message);
  } finally {
    button.disabled = false;
    button.textContent = 'إضافة المنتج';
  }
};

  // إضافة وزن
  $('variantForm').onsubmit = async e => {
    e.preventDefault();

    const { error } = await db.from('product_variants').insert({
      product_id: $('variantProduct').value,
      weight_grams: Number($('weight').value),
      price: Number($('price').value),
      stock_quantity: Number($('stock').value)
    });

    if (error) {
      msg('تعذر إضافة الوزن: ' + error.message);
      return;
    }

    e.target.reset();
    msg('تمت إضافة الوزن.');

    await loadProducts();
  };

  // =========================
  // نظام العملاء CRM
  // =========================

  async function loadCustomers() {
    const box = $('customersList');

    box.textContent = 'جارٍ تحميل بيانات العملاء...';

    try {
      const { data: customers, error: customerError } = await db
        .from('customers')
        .select(`
          id,
          full_name,
          phone,
          city,
          address,
          marketing_consent,
          created_at
        `)
        .order('created_at', { ascending: false });

      if (customerError) throw customerError;

      const { data: orders, error: orderError } = await db
        .from('orders')
        .select('customer_id,status,total_amount,created_at');

      if (orderError) throw orderError;

      const stats = {};

      (orders || []).forEach(order => {
        const id = order.customer_id;

        if (!id) return;

        if (!stats[id]) {
          stats[id] = {
            completed: 0,
            cancelled: 0,
            total: 0,
            lastPurchase: null
          };
        }

        const s = stats[id];

        if (order.status === 'completed') {
          s.completed++;

          s.total += Number(order.total_amount || 0);

          if (
            !s.lastPurchase ||
            new Date(order.created_at) >
            new Date(s.lastPurchase)
          ) {
            s.lastPurchase = order.created_at;
          }
        }

        if (order.status === 'cancelled') {
          s.cancelled++;
        }
      });

      const totalRevenue = Object.values(stats)
        .reduce((sum, s) => sum + s.total, 0);

      const totalCompleted = Object.values(stats)
        .reduce((sum, s) => sum + s.completed, 0);

      const totalCancelled = Object.values(stats)
        .reduce((sum, s) => sum + s.cancelled, 0);

      box.innerHTML = `
        <div class="stats-grid">

          <div class="stat-card">
            <h3>إجمالي العملاء</h3>
            <strong>${customers.length}</strong>
          </div>

          <div class="stat-card">
            <h3>الطلبات المكتملة</h3>
            <strong>${totalCompleted}</strong>
          </div>

          <div class="stat-card">
            <h3>الطلبات الملغاة</h3>
            <strong>${totalCancelled}</strong>
          </div>

          <div class="stat-card">
            <h3>إجمالي المشتريات المكتملة</h3>
            <strong>${money(totalRevenue)}</strong>
          </div>

        </div>

        <table>
          <thead>
            <tr>
              <th>اسم العميل</th>
              <th>رقم الهاتف</th>
              <th>المدينة</th>
              <th>العنوان</th>
              <th>طلبات مكتملة</th>
              <th>إجمالي المشتريات</th>
              <th>طلبات ملغاة</th>
              <th>آخر شراء</th>
              <th>التصنيف</th>
              <th>التسويق</th>
            </tr>
          </thead>

          <tbody>
            ${customers.map(c => {
              const s = stats[c.id] || {
                completed: 0,
                cancelled: 0,
                total: 0,
                lastPurchase: null
              };

              const type = s.completed >= 2
                ? 'متكرر'
                : 'جديد';

              return `
                <tr>
                  <td>${esc(c.full_name)}</td>
                  <td>${esc(c.phone)}</td>
                  <td>${esc(c.city)}</td>
                  <td>${esc(c.address)}</td>
                  <td>${s.completed}</td>
                  <td>${money(s.total)}</td>
                  <td>${s.cancelled}</td>
                  <td>
                    ${s.lastPurchase
                      ? new Date(s.lastPurchase)
                        .toLocaleDateString('ar-EG')
                      : 'لا يوجد'}
                  </td>
                  <td>${type}</td>
                  <td>
                    ${c.marketing_consent ? 'وافق' : 'لم يوافق'}
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      `;

    } catch (error) {
      box.textContent =
        'حدث خطأ أثناء تحميل العملاء: ' + error.message;
    }
  }

  // =========================
  // أزرار التحديث
  // =========================

  $('refreshOrders').onclick = loadOrders;
  $('refreshProducts').onclick = loadProducts;
  $('refreshCustomers').onclick = loadCustomers;

})();
