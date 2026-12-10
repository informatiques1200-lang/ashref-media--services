 
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import { getFirestore, collection, addDoc, getDocs, query, where, orderBy, onSnapshot, doc, updateDoc, setDoc, serverTimestamp, deleteDoc } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';

const root=document.querySelector('#app');
let auth,db,user=null,isAdmin=false,tab='home',services=[],orders=[],expenses=[],unsub=[];

const money=n=>(Number(n)||0).toFixed(2)+' د.ت';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const defaults=[
['تصليح وFormattage PC','تشخيص وصيانة وإعادة تهيئة الحاسوب',0,'💻'],
['طباعة ونسخ وثائق','طباعة ونسخ ومسح ضوئي',0,'🖨️'],
['تصميم بطاقات ومطبوعات','تصميم وطباعة بطاقات وأفيشات',0,'🎨'],
['اشتراك ChatGPT','اشتراك شهري',90,'🤖'],
['اشتراك Gemini','اشتراك شهري',35,'✨']
];

function stopListeners(){
unsub.forEach(f=>f());
unsub=[];
}

function loginView(){
root.innerHTML=`
<section class="panel">
<h2>مرحبا بيك في Achref Service Info</h2>
<p class="muted">اختار طريقة الدخول المناسبة.</p>
<button class="btn full" id="google">المتابعة بواسطة Google</button>
<div class="notice" style="margin-top:12px">الحريف يستعمل حساب Google. بيانات الطلبات تبقى مرتبطة بحسابه.</div>
</section>
<section class="panel">
<h3>دخول الإدارة</h3>
<form id="adminLogin">
<div class="field">
<label>البريد الإلكتروني الإداري</label>
<input name="email" type="email" required placeholder="admin@example.com" class="ltr">
</div>
<div class="field">
<label>كلمة السر</label>
<input name="password" type="password" required>
</div>
<button class="btn full">دخول الإدارة</button>
</form>
<p class="muted">حساب الإدارة يُنشأ في Firebase Authentication، وتُمنح له صلاحية الإدارة من قاعدة البيانات. لا تستعمل كلمة سر محلية داخل التطبيق.</p>
</section>
<p class="muted">إذا كنت صاحب المحل، استعمل البريد الإداري المفعّل من إعداد Firebase.</p>`;

root.querySelector('#google').onclick=async()=>{
try{
await signInWithPopup(auth,new GoogleAuthProvider());
}catch(e){
alert('تعذّر تسجيل Google: '+e.message);
}
};

root.querySelector('#adminLogin').onsubmit=async e=>{
e.preventDefault();
let d=Object.fromEntries(new FormData(e.target));
try{
await signInWithEmailAndPassword(auth,d.email,d.password);
}catch(err){
alert('تعذّر الدخول: '+err.message);
}
};
}

function nav(){
return `
<div class="tabs">
<button data-tab="home" class="${tab==='home'?'active':''}">الرئيسية</button>
<button data-tab="orders" class="${tab==='orders'?'active':''}">طلباتي / الطلبات</button>
${isAdmin?'<button data-tab="manage" class="'+(tab==='manage'?'active':'')+'">الخدمات</button><button data-tab="finance" class="'+(tab==='finance'?'active':'')+'">الحسابات</button>':''}
<button id="logout">خروج</button>
</div>`;
}

function render(){
if(!user){
loginView();
return;
}

let body='';

if(tab==='home'){
body=`
<section class="panel">
<div class="row">
<div class="grow">
<h2>${isAdmin?'لوحة إدارة المحل':'خدماتنا'}</h2>
<p class="muted">${esc(user.displayName||user.email||'')}</p>
</div>
<span class="tag">${isAdmin?'إدارة':'حريف'}</span>
</div>
${isAdmin?`
<div class="stats">
<div class="stat">كل الطلبات<b>${orders.length}</b></div>
<div class="stat">طلبات جديدة<b>${orders.filter(o=>o.status==='جديد').length}</b></div>
<div class="stat">المصاريف<b>${money(expenses.reduce((a,x)=>a+(+x.amount||0),0))}</b></div>
</div>`:''}
</section>

${!isAdmin?`
<section class="panel" id="orderPanel">
<h3>اطلب خدمة</h3>
<form id="orderForm">
<div class="field">
<label>الخدمة</label>
<select name="service">
${services.map(s=>`<option value="${esc(s.name)}">${esc(s.name)} — ${+s.price?money(s.price):'حسب الخدمة'}</option>`).join('')}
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
</section>`:''}

<section class="panel">
<h3>${isAdmin?'آخر الطلبات':'الخدمات المتوفرة'}</h3>
${isAdmin?
orders.slice(0,5).map(orderCard).join('')||'<p class="muted">ما فماش طلبات توّة.</p>':
`
<div class="grid">
${services.map(s=>`
<article class="service"
data-service="${esc(s.name)}"
role="button"
tabindex="0"
title="اضغط لاختيار هذه الخدمة">
<div>${s.icon||'🧰'}</div>
<h3>${esc(s.name)}</h3>
<p class="muted">${esc(s.desc||'')}</p>
<div class="price">${+s.price?money(s.price):'السعر حسب الخدمة'}</div>
</article>
`).join('')}
</div>
<p class="muted" style="margin-top:12px">اضغط على بطاقة الخدمة لاختيارها وإكمال الطلب.</p>
`}
</section>`;
}

if(tab==='orders'){
body=`
<section class="panel">
<h2>${isAdmin?'كل الطلبات':'طلباتي'}</h2>
${orders.map(orderCard).join('')||'<p class="muted">لا توجد طلبات.</p>'}
</section>`;
}

if(tab==='manage'){
body=`
<section class="panel">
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
${services.map(s=>`
<div class="order row">
<span class="grow">${esc(s.name)} · ${money(s.price)}</span>
<button class="btn light" data-price="${s.id}">تعديل السعر</button>
</div>`).join('')}
</section>`;
}

if(tab==='finance'){
body=`
<section class="panel">
<h2>تسجيل مصروف</h2>
<form id="expenseForm">
<div class="field">
<label>البيان</label>
<input name="label" required>
</div>
<div class="field">
<label>المبلغ بالدينار</label>
<input name="amount" type="number" min="0" step="0.01" required>
</div>
<button class="btn">حفظ المصروف</button>
</form>
<h3>المصاريف المسجلة</h3>
${expenses.map(x=>`
<div class="order row">
<span class="grow">${esc(x.label)}</span>
<b>${money(x.amount)}</b>
</div>`).join('')}
</section>`;
}

root.innerHTML=nav()+body;

root.querySelectorAll('[data-tab]').forEach(b=>{
b.onclick=()=>{
tab=b.dataset.tab;
render();
};
});

root.querySelector('#logout').onclick=()=>signOut(auth);

root.querySelector('#orderForm')?.addEventListener('submit',submitOrder);
root.querySelector('#serviceForm')?.addEventListener('submit',addService);
root.querySelector('#expenseForm')?.addEventListener('submit',addExpense);

root.querySelectorAll('[data-status]').forEach(b=>{
b.onclick=()=>changeStatus(b.dataset.status,b.dataset.value);
});

root.querySelectorAll('[data-price]').forEach(b=>{
b.onclick=()=>changePrice(b.dataset.price);
});

// اختيار الخدمة عند الضغط على البطاقة
const chooseService=card=>{
const form=root.querySelector('#orderForm');
if(!form)return;

const select=form.elements.service;
select.value=card.dataset.service;

form.scrollIntoView({behavior:'smooth',block:'center'});

card.classList.add('selected');

root.querySelectorAll('.service').forEach(other=>{
if(other!==card)other.classList.remove('selected');
});

form.elements.phone.focus({preventScroll:true});
};

root.querySelectorAll('.service[data-service]').forEach(card=>{
card.addEventListener('click',()=>chooseService(card));

card.addEventListener('keydown',e=>{
if(e.key==='Enter'||e.key===' '){
e.preventDefault();
chooseService(card);
}
});
});
}

function orderCard(o){
return `
<article class="order">
<div class="row">
<b class="grow">${esc(o.service)}</b>
<span class="status ${o.status==='مكتمل'?'done':o.status==='قيد الإنجاز'?'progress':''}">${esc(o.status||'جديد')}</span>
</div>
<p class="muted">${esc(o.customerName||'')} · ${esc(o.phone||'')}</p>
<p>${esc(o.details||'')}</p>
<small>${o.createdAt?.toDate?.().toLocaleString('fr-TN')||''}</small>
${isAdmin?`
<div class="row" style="margin-top:9px">
<button class="btn light" data-status="${o.id}" data-value="قيد الإنجاز">قيد الإنجاز</button>
<button class="btn gold" data-status="${o.id}" data-value="مكتمل">مكتمل</button>
</div>`:''}
</article>`;
}

async function submitOrder(e){
e.preventDefault();
let d=Object.fromEntries(new FormData(e.target));

try{
await addDoc(collection(db,'orders'),{
...d,
customerUid:user.uid,
customerName:user.displayName||user.email,
status:'جديد',
createdAt:serverTimestamp()
});
alert('وصل طلبك للمحل بنجاح.');
tab='orders';
}catch(err){
alert('ما نجّمش نسجّل الطلب: '+err.message);
}
}

async function addService(e){
e.preventDefault();
let d=Object.fromEntries(new FormData(e.target));

try{
await addDoc(collection(db,'services'),{
...d,
price:+d.price,
icon:'🧰',
createdAt:serverTimestamp()
});
e.target.reset();
}catch(err){
alert(err.message);
}
}

async function addExpense(e){
e.preventDefault();
let d=Object.fromEntries(new FormData(e.target));

try{
await addDoc(collection(db,'expenses'),{
label:d.label,
amount:+d.amount,
createdAt:serverTimestamp()
});
e.target.reset();
}catch(err){
alert(err.message);
}
}

async function changeStatus(id,status){
try{
await updateDoc(doc(db,'orders',id),{status});
}catch(e){
alert(e.message);
}
}

async function changePrice(id){
let s=services.find(x=>x.id===id);
let p=prompt('السعر الجديد بالدينار',s?.price??0);

if(p===null||!Number.isFinite(+p)||+p<0)return;

try{
await updateDoc(doc(db,'services',id),{price:+p});
}catch(e){
alert(e.message);
}
}

async function load(){
stopListeners();
if(!user)return;

try{
let adminSnap=await getDocs(
query(collection(db,'admins'),where('__name__','==',user.uid))
);

isAdmin=!adminSnap.empty;

if(!isAdmin){
await setDoc(doc(db,'users',user.uid),{
displayName:user.displayName||'',
email:user.email||'',
updatedAt:serverTimestamp()
},{merge:true});
}

const serviceRef=collection(db,'services');

unsub.push(onSnapshot(serviceRef,snap=>{
services=snap.docs.map(d=>({id:d.id,...d.data()}));

if(!services.length&&!isAdmin){
services=defaults.map((a,i)=>({
id:'default'+i,
name:a[0],
desc:a[1],
price:a[2],
icon:a[3]
}));
}

render();
}));

let orderRef=isAdmin?
query(collection(db,'orders'),orderBy('createdAt','desc')):
query(collection(db,'orders'),where('customerUid','==',user.uid));

unsub.push(onSnapshot(orderRef,snap=>{
orders=snap.docs.map(d=>({id:d.id,...d.data()}))
.sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));
render();
}));

if(isAdmin){
unsub.push(onSnapshot(collection(db,'expenses'),snap=>{
expenses=snap.docs.map(d=>({id:d.id,...d.data()}));
render();
}));
}

render();

}catch(e){
root.innerHTML=`
<section class="panel">
<h3>تعذّر تحميل البيانات</h3>
<p class="muted">${esc(e.message)}</p>
<p class="notice">تأكد من إعداد Firebase وقواعد Firestore، وأن حساب الإدارة لديه وثيقة admins/{UID}.</p>
</section>`;
}
}

function configReady(){
return firebaseConfig.apiKey&&
!firebaseConfig.apiKey.includes('PASTE_')&&
firebaseConfig.projectId!=='YOUR_PROJECT_ID';
}

if(!configReady()){
root.innerHTML=`
<section class="panel">
<h2>التطبيق جاهز للربط</h2>
<p class="muted">يلزم إدخال إعدادات مشروع Firebase في الملف <b>firebase-config.js</b> قبل تفعيل تسجيل الدخول والمزامنة.</p>
<div class="notice">هذه النسخة لا تتصل بعد بقاعدة بيانات حقيقية لأن بيانات مشروع Firebase تخصّ صاحب المحل ويجب إنشاؤها من حسابه.</div>
<h3>الوظائف المبرمجة</h3>
<p class="muted">دخول Google للحرفاء · دخول بريد/كلمة سر للإدارة · طلبات مشتركة · حالات الطلب · خدمات وأسعار · مصاريف · صلاحيات Firestore.</p>
</section>`;
}else{
const app=initializeApp(firebaseConfig);
auth=getAuth(app);
db=getFirestore(app);

onAuthStateChanged(auth,async u=>{
user=u;

if(!u){
stopListeners();
isAdmin=false;
loginView();
}else{
await load();
}
});
}
