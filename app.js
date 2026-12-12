
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {
  getAuth, GoogleAuthProvider, signInWithPopup,
  signInWithEmailAndPassword, signOut, onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {
  getFirestore, collection, addDoc, getDocs, query, where, orderBy,
  onSnapshot, doc, updateDoc, setDoc, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';

const root = document.querySelector('#app');
let auth, db, user = null, isAdmin = false, tab = 'home';
let showAdminLogin = false;
let services = [], orders = [], expenses = [], unsub = [];

const money = n => (Number(n) || 0).toFixed(2) + ' د.ت';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

const defaults = [
  ['تصليح وFormattage PC', 'تشخيص وصيانة وإعادة تهيئة الحاسوب', 0, '💻'],
  ['طباعة ونسخ وثائق', 'طباعة ونسخ ومسح ضوئي', 0, '🖨️'],
  ['تصميم بطاقات ومطبوعات', 'تصميم وطباعة بطاقات وأفيشات', 0, '🎨'],
  ['اشتراك ChatGPT', 'اشتراك شهري', 90, '🤖'],
  ['اشتراك Gemini', 'اشتراك شهري', 35, '✨']
];

function stopListeners() {
  unsub.forEach(fn => fn());
  unsub = [];
}

function publicServices() {
  return services.length ? services : defaults.map((a, i) => ({
    id: 'default' + i,
    name: a[0],
    desc: a[1],
    price: a[2],
    icon: a[3]
  }));
}

function loginView() {
  if (showAdminLogin) {
    root.innerHTML = `
      <section class="panel">
        <h2>🔐 دخول الإدارة</h2>
        <p class="muted">فضاء خاص بصاحب المحل.</p>
        <form id="adminLogin">
          <div class="field">
            <label>البريد الإلكتروني الإداري</label>
            <input name="email" type="email" required placeholder="البريد الإلكتروني" class="ltr">
          </div>
          <div class="field">
            <label>كلمة السر</label>
            <input name="password" type="password" required placeholder="كلمة السر">
          </div>
          <button class="btn full">دخول الإدارة</button>
        </form>
        <button class="btn light full" id="backHome" style="margin-top:12px">العودة إلى الرئيسية</button>
      </section>`;

    root.querySelector('#adminLogin').onsubmit = async e => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(e.target));
      try {
        await signInWithEmailAndPassword(auth, d.email, d.password);
      } catch (err) {
        alert('تعذّر الدخول: ' + err.message);
      }
    };

    root.querySelector('#backHome').onclick = () => {
      showAdminLogin = false;
      loginView();
    };
    return;
  }

  const cards = publicServices().map(s => `
    <article class="service">
      <div>${esc(s.icon || '🧰')}</div>
      <h3>${esc(s.name)}</h3>
      <p>${esc(s.desc || '')}</p>
      <div class="price">${Number(s.price) ? money(s.price) : 'السعر حسب الخدمة'}</div>
    </article>
  `).join('');

  root.innerHTML = `
    <section class="panel" style="background:linear-gradient(135deg,#102d50,#1b5276);color:#fff">
      <span class="tag">مرحبا بيكم</span>
      <h2 style="color:#fff;margin-top:12px">Achref Service Info</h2>
      <h3 style="color:#f0d48b">خدماتك الرقمية الكل في بلاصة واحدة</h3>
      <p style="color:#e1eaf3">صيانة الحواسيب، الطباعة، التصميم والاشتراكات الرقمية بكل سهولة.</p>
      <button class="btn gold full" id="customerLogin">
        🚀 اطلب خدمتك الآن بواسطة Google
      </button>
      <p style="color:#e1eaf3;font-size:.88rem;margin-bottom:0">
        يلزم تسجيل الدخول بحساب Google لإرسال الطلب ومتابعته.
      </p>
    </section>

    <section class="panel">
      <div class="row">
        <div class="grow">
          <h2>🎁 عروضنا الرقمية</h2>
          <p class="muted">اشتراكات شهرية</p>
        </div>
        <span class="tag">عروض</span>
      </div>
      <div class="grid">
        <article class="service">
          <div>🤖</div>
          <h3>اشتراك ChatGPT</h3>
          <p>اشتراك شهري في خدمات الذكاء الاصطناعي.</p>
          <div class="price">90 د.ت / شهرياً</div>
        </article>
        <article class="service">
          <div>✨</div>
          <h3>اشتراك Gemini</h3>
          <p>اشتراك شهري في خدمات Google Gemini.</p>
          <div class="price">35 د.ت / شهرياً</div>
        </article>
      </div>
    </section>

    <section class="panel">
      <h2>🛠️ خدماتنا</h2>
      <p class="muted">اختار الخدمة اللي تحتاجها وابعث طلبك.</p>
      <div class="grid">${cards}</div>
      <button class="btn full" id="orderNow" style="margin-top:18px">
        📩 اطلب خدمة الآن
      </button>
    </section>

    <section class="panel" style="text-align:center">
      <h2>عندك استفسار؟</h2>
      <p class="muted">تواصل معنا مباشرة عبر واتساب.</p>
      <a class="btn full" style="text-decoration:none"
        href="https://wa.me/21657155421"
        target="_blank" rel="noopener noreferrer">
        ☎️ تواصل معنا
      </a>
    </section>

    <div style="text-align:center;margin:20px 0">
      <button class="btn light" id="adminAccess">
        🔐 فضاء الإدارة
      </button>
    </div>`;

  const googleLogin = async () => {
    try {
      await signInWithPopup(auth, new GoogleAuthProvider());
    } catch (e) {
      alert('تعذّر تسجيل Google: ' + e.message);
    }
  };

  root.querySelector('#customerLogin').onclick = googleLogin;
  root.querySelector('#orderNow').onclick = googleLogin;

  root.querySelector('#adminAccess').onclick = () => {
    showAdminLogin = true;
    loginView();
  };
}

function nav() {
  return `<div class="tabs">
    <button data-tab="home" class="${tab === 'home' ? 'active' : ''}">الرئيسية</button>
    <button data-tab="orders" class="${tab === 'orders' ? 'active' : ''}">
      ${isAdmin ? 'كل الطلبات' : 'طلباتي'}
    </button>
    ${isAdmin ? `
      <button data-tab="manage" class="${tab === 'manage' ? 'active' : ''}">الخدمات</button>
      <button data-tab="finance" class="${tab === 'finance' ? 'active' : ''}">الحسابات</button>
    ` : ''}
    <button id="logout">خروج</button>
  </div>`;
}

function dashboardStats() {
  const completed = orders.filter(o => o.status === 'مكتمل');
  const revenue = completed.reduce((sum, o) => sum + (Number(o.amount) || 0), 0);
  const costs = expenses.reduce((sum, x) => sum + (Number(x.amount) || 0), 0);
  const fresh = orders.filter(o => (o.status || 'جديد') === 'جديد').length;

  return `<div class="stats">
    <div class="stat">كل الطلبات<b>${orders.length}</b></div>
    <div class="stat">طلبات جديدة<b>${fresh}</b></div>
    <div class="stat">طلبات مكتملة<b>${completed.length}</b></div>
    <div class="stat">المداخيل<b>${money(revenue)}</b></div>
    <div class="stat">المصاريف<b>${money(costs)}</b></div>
    <div class="stat">الربح الصافي<b>${money(revenue - costs)}</b></div>
  </div>
  <p class="muted" style="margin-top:10px">
    المداخيل محسوبة من مبالغ الطلبات المكتملة فقط.
  </p>`;
}

function render() {
  if (!user) {
    loginView();
    return;
  }

  let body = '';

  if (tab === 'home') {
    body = `<section class="panel">
      <div class="row">
        <div class="grow">
          <h2>${isAdmin ? 'لوحة إدارة المحل' : 'خدماتنا'}</h2>
          <p class="muted">${esc(user.displayName || user.email || '')}</p>
        </div>
        <span class="tag">${isAdmin ? 'إدارة' : 'حريف'}</span>
      </div>
      ${isAdmin ? dashboardStats() : ''}
    </section>

    ${!isAdmin ? `
      <section class="panel" id="orderPanel">
        <h3>اطلب خدمة</h3>
        <form id="orderForm">
          <div class="field">
            <label>الخدمة</label>
            <select name="service">
              ${publicServices().map(s => `
                <option value="${esc(s.name)}">
                  ${esc(s.name)} — ${Number(s.price) ? money(s.price) : 'حسب الخدمة'}
                </option>
              `).join('')}
            </select>
          </div>
          <div class="field">
            <label>رقم الهاتف</label>
            <input name="phone" required inputmode="tel" placeholder="رقم الهاتف">
          </div>
          <div class="field">
            <label>تفاصيل الطلب</label>
            <textarea name="details" rows="3" placeholder="اشرح الخدمة المطلوبة"></textarea>
          </div>
          <button class="btn full">إرسال الطلب</button>
        </form>
      </section>
    ` : ''}

    <section class="panel">
      <h3>${isAdmin ? 'آخر الطلبات' : 'الخدمات المتوفرة'}</h3>
      ${isAdmin
        ? orders.slice(0, 5).map(orderCard).join('') || '<p class="muted">ما فماش طلبات توّة.</p>'
        : `<div class="grid">
          ${publicServices().map(s => `
            <article class="service" data-service="${esc(s.name)}"
              role="button" tabindex="0" title="اضغط لاختيار هذه الخدمة">
              <div>${esc(s.icon || '🧰')}</div>
              <h3>${esc(s.name)}</h3>
              <p>${esc(s.desc || '')}</p>
              <div class="price">${Number(s.price) ? money(s.price) : 'السعر حسب الخدمة'}</div>
            </article>
          `).join('')}
        </div>
        <p class="muted" style="margin-top:12px">
          اضغط على بطاقة الخدمة لاختيارها وإكمال الطلب.
        </p>`
      }
    </section>`;
  }

  if (tab === 'orders') {
    body = `<section class="panel">
      <h2>${isAdmin ? 'كل الطلبات' : 'طلباتي'}</h2>
      ${orders.map(orderCard).join('') || '<p class="muted">لا توجد طلبات.</p>'}
    </section>`;
  }

  if (tab === 'manage') {
    body = `<section class="panel">
      <h2>إدارة الخدمات والأسعار</h2>
      <form id="serviceForm">
        <div class="field">
          <label>اسم الخدمة</label>
          <input name="name" required>
        </div>
        <div class="field">
          <label>الوصف</label>
          <input name="desc">
        </div>
        <div class="field">
          <label>السعر بالدينار</label>
          <input name="price" type="number" min="0" step="0.5" required>
        </div>
        <button class="btn">إضافة خدمة</button>
      </form>
      ${services.map(s => `
        <div class="order row">
          <span class="grow">${esc(s.name)} · ${money(s.price)}</span>
          <button class="btn light" data-price="${s.id}">تعديل السعر</button>
        </div>
      `).join('')}
    </section>`;
  }

  if (tab === 'finance') {
    const totalCosts = expenses.reduce((sum, x) => sum + (Number(x.amount) || 0), 0);

    body = `<section class="panel">
      <h2>الحسابات والمصاريف</h2>
      <p class="muted">إجمالي المصاريف المسجلة: <b>${money(totalCosts)}</b></p>
      <form id="expenseForm">
        <div class="field">
          <label>البيان</label>
          <input name="label" required>
        </div>
        <div class="field">
          <label>المبلغ بالدينار</label>
          <input name="amount" type="number" min="0.01" step="0.01" required>
        </div>
        <button class="btn">حفظ المصروف</button>
      </form>
      <h3>المصاريف المسجلة</h3>
      ${expenses.map(x => `
        <div class="order row">
          <span class="grow">${esc(x.label)}</span>
          <b>${money(x.amount)}</b>
        </div>
      `).join('') || '<p class="muted">ما فماش مصاريف مسجلة.</p>'}
    </section>`;
  }

  root.innerHTML = nav() + body;

  root.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => {
    tab = b.dataset.tab;
    render();
  });

  root.querySelector('#logout').onclick = () => signOut(auth);
  root.querySelector('#orderForm')?.addEventListener('submit', submitOrder);
  root.querySelector('#serviceForm')?.addEventListener('submit', addService);
  root.querySelector('#expenseForm')?.addEventListener('submit', addExpense);

  root.querySelectorAll('[data-status]').forEach(b =>
    b.onclick = () => changeStatus(b.dataset.status, b.dataset.value)
  );
  root.querySelectorAll('[data-price]').forEach(b =>
    b.onclick = () => changePrice(b.dataset.price)
  );
  root.querySelectorAll('[data-amount]').forEach(b =>
    b.onclick = () => changeAmount(b.dataset.amount)
  );

  const chooseService = card => {
    const form = root.querySelector('#orderForm');
    if (!form) return;

    form.elements.service.value = card.dataset.service;
    form.scrollIntoView({ behavior: 'smooth', block: 'center' });
    card.classList.add('selected');

    root.querySelectorAll('.service').forEach(other => {
      if (other !== card) other.classList.remove('selected');
    });

    form.elements.phone.focus({ preventScroll: true });
  };

  root.querySelectorAll('.service[data-service]').forEach(card => {
    card.addEventListener('click', () => chooseService(card));

    card.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        chooseService(card);
      }
    });
  });
}

function orderCard(o) {
  return `<article class="order">
    <div class="row">
      <b class="grow">${esc(o.service)}</b>
      <span class="status ${
        o.status === 'مكتمل' ? 'done' :
        o.status === 'قيد الإنجاز' ? 'progress' : ''
      }">${esc(o.status || 'جديد')}</span>
    </div>
    <p class="muted">${esc(o.customerName || '')} · ${esc(o.phone || '')}</p>
    <p>${esc(o.details || '')}</p>
    <p><b>المبلغ: ${money(o.amount)}</b></p>
    <small>${o.createdAt?.toDate?.().toLocaleString('fr-TN') || ''}</small>
    ${isAdmin ? `
      <div class="row" style="margin-top:9px;flex-wrap:wrap">
        <button class="btn light" data-status="${o.id}" data-value="قيد الإنجاز">قيد الإنجاز</button>
        <button class="btn gold" data-status="${o.id}" data-value="مكتمل">مكتمل</button>
        <button class="btn light" data-amount="${o.id}">تحديد / تعديل المبلغ</button>
      </div>
    ` : ''}
  </article>`;
}

async function submitOrder(e) {
  e.preventDefault();
  const d = Object.fromEntries(new FormData(e.target));
  const selectedService = publicServices().find(s => s.name === d.service);

  try {
    await addDoc(collection(db, 'orders'), {
      ...d,
      amount: Number(selectedService?.price) || 0,
      customerUid: user.uid,
      customerName: user.displayName || user.email,
      status: 'جديد',
      createdAt: serverTimestamp()
    });

    alert('وصل طلبك للمحل بنجاح.');
    tab = 'orders';
  } catch (err) {
    alert('ما نجّمش نسجّل الطلب: ' + err.message);
  }
}

async function addService(e) {
  e.preventDefault();
  const d = Object.fromEntries(new FormData(e.target));

  try {
    await addDoc(collection(db, 'services'), {
      ...d,
      price: Number(d.price),
      icon: '🧰',
      createdAt: serverTimestamp()
    });
    e.target.reset();
  } catch (err) {
    alert(err.message);
  }
}

async function addExpense(e) {
  e.preventDefault();
  const d = Object.fromEntries(new FormData(e.target));

  try {
    await addDoc(collection(db, 'expenses'), {
      label: d.label,
      amount: Number(d.amount),
      createdAt: serverTimestamp()
    });
    e.target.reset();
  } catch (err) {
    alert(err.message);
  }
}

async function changeStatus(id, status) {
  try {
    await updateDoc(doc(db, 'orders', id), { status });
  } catch (e) {
    alert(e.message);
  }
}

async function changeAmount(id) {
  const order = orders.find(o => o.id === id);
  const value = prompt(
    'أدخل المبلغ النهائي للطلب بالدينار التونسي:',
    order?.amount ?? 0
  );

  if (value === null) return;

  const amount = Number(value);

  if (!Number.isFinite(amount) || amount < 0) {
    alert('الرجاء إدخال مبلغ صحيح.');
    return;
  }

  try {
    await updateDoc(doc(db, 'orders', id), { amount });
  } catch (e) {
    alert('تعذّر تحديث المبلغ: ' + e.message);
  }
}

async function changePrice(id) {
  const service = services.find(s => s.id === id);
  const value = prompt('السعر الجديد بالدينار:', service?.price ?? 0);

  if (value === null) return;

  const price = Number(value);

  if (!Number.isFinite(price) || price < 0) {
    alert('الرجاء إدخال سعر صحيح.');
    return;
  }

  try {
    await updateDoc(doc(db, 'services', id), { price });
  } catch (e) {
    alert(e.message);
  }
}

async function load() {
  stopListeners();
  services = [];
  orders = [];
  expenses = [];

  try {
    const adminSnap = await getDocs(
      query(collection(db, 'admins'), where('__name__', '==', user.uid))
    );

    isAdmin = !adminSnap.empty;

    if (!isAdmin) {
      await setDoc(doc(db, 'users', user.uid), {
        displayName: user.displayName || '',
        email: user.email || '',
        updatedAt: serverTimestamp()
      }, { merge: true });
    }

    unsub.push(onSnapshot(collection(db, 'services'), snap => {
      services = snap.docs.map(d => ({
        id: d.id,
        ...d.data()
      }));
      render();
    }));

    const orderRef = isAdmin
      ? query(collection(db, 'orders'), orderBy('createdAt', 'desc'))
      : query(collection(db, 'orders'), where('customerUid', '==', user.uid));

    unsub.push(onSnapshot(orderRef, snap => {
      orders = snap.docs.map(d => ({
        id: d.id,
        ...d.data()
      })).sort((a, b) =>
        (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)
      );
      render();
    }));

    if (isAdmin) {
      unsub.push(onSnapshot(collection(db, 'expenses'), snap => {
        expenses = snap.docs.map(d => ({
          id: d.id,
          ...d.data()
        }));
        render();
      }));
    }

    render();

  } catch (e) {
    root.innerHTML = `<section class="panel">
      <h3>تعذّر تحميل البيانات</h3>
      <p class="muted">${esc(e.message)}</p>
      <p class="notice">
        تأكد من إعداد Firebase وقواعد Firestore،
        وأن حساب الإدارة لديه وثيقة admins/{UID}.
      </p>
    </section>`;
  }
}

function configReady() {
  return firebaseConfig.apiKey &&
    !firebaseConfig.apiKey.includes('PASTE_') &&
    firebaseConfig.projectId !== 'YOUR_PROJECT_ID';
}

if (!configReady()) {
  root.innerHTML = `<section class="panel">
    <h2>التطبيق جاهز للربط</h2>
    <p class="muted">
      يلزم إدخال إعدادات مشروع Firebase في الملف
      <b>firebase-config.js</b>.
    </p>
    <div class="notice">
      لم يتم الاتصال بقاعدة البيانات.
      أدخل إعدادات مشروعك الصحيحة لتفعيل تسجيل الدخول والمزامنة.
    </div>
  </section>`;
} else {
  const app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);

  onAuthStateChanged(auth, async u => {
    user = u;

    if (!u) {
      stopListeners();
      isAdmin = false;
      orders = [];
      expenses = [];
      tab = 'home';
      loginView();
    } else {
      showAdminLogin = false;
      await load();
    }
  });
}
