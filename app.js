import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, onAuthStateChanged, signInAnonymously } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, updateDoc, addDoc, collection, query, orderBy, onSnapshot, serverTimestamp, writeBatch } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCQ1dOY1ZH9d2xQKdgAzSul4Yyc2A3cVQY",
  authDomain: "common-ground-expenses.firebaseapp.com",
  projectId: "common-ground-expenses",
  storageBucket: "common-ground-expenses.firebasestorage.app",
  messagingSenderId: "866880389850",
  appId: "1:866880389850:web:e69ef9624b978aa87adbe3"
};
const firebaseApp = initializeApp(firebaseConfig);
const auth = getAuth(firebaseApp);
const db = getFirestore(firebaseApp);
const HOUSE_KEY = "cg-active-household-v1";
const $ = id => document.getElementById(id);
const fmt = n => "₹" + Number(n || 0).toLocaleString("en-IN", {maximumFractionDigits: 2});
const categories = ["Food & groceries","Rent","Housing","Transport","Eating out","Utilities","Shopping","Health","Entertainment","Education loan","EMI","Loan payment","Other"];
const icons = {"Food & groceries":"🛒","Rent":"⌂","Housing":"⌂","Transport":"↗","Eating out":"☕","Utilities":"⚡","Shopping":"◇","Health":"✳","Entertainment":"♫","Education loan":"▣","EMI":"▤","Loan payment":"⌁","Other":"•"};
let currentUser = null, householdId = null, household = null, member = null;
let state = {expenses:[], loans:[]}, unsubscribers = [];
const monthSelect = $("monthSelect");
const localDateKey = d => [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
const todayKey = () => localDateKey(new Date());
function setGate(mode, message) {
  $("gateConnecting").hidden = mode !== "connecting";
  $("gateCreate").hidden = mode !== "create";
  $("gateJoin").hidden = mode !== "join";
  $("gateError").hidden = !message;
  $("gateError").textContent = message || "";
  $("connectGate").hidden = mode === "home";
  $("appShell").hidden = mode !== "home";
}
function inviteParts() {
  const raw = location.hash.startsWith("#join=") ? decodeURIComponent(location.hash.slice(6)) : "";
  const bits = raw.split(".");
  return bits.length === 2 && bits.every(x => /^[A-Za-z0-9_-]{20,64}$/.test(x)) ? {houseId:bits[0],inviteId:bits[1]} : null;
}
function refs(id) {
  const root = doc(db,"households",id);
  return {root, member:doc(db,"households",id,"members",currentUser.uid),
    expenses:collection(db,"households",id,"expenses"), loans:collection(db,"households",id,"loans"),
    invites:collection(db,"households",id,"invites")};
}
async function recoverSession() {
  setGate("connecting");
  if (!currentUser) return;
  const invite = inviteParts();
  const saved = localStorage.getItem(HOUSE_KEY);
  if (saved) {
    try {
      const r = refs(saved), [m,h] = await Promise.all([getDoc(r.member),getDoc(r.root)]);
      if (m.exists() && h.exists()) { householdId=saved; member=m.data(); household=h.data(); startLive(); return; }
    } catch (error) { console.warn(error); }
    localStorage.removeItem(HOUSE_KEY);
  }
  if (invite) { $("joinName").value = ""; $("joinName").focus(); setGate("join"); }
  else setGate("create");
}
function stopLive() { unsubscribers.forEach(fn=>fn()); unsubscribers=[]; }
async function openHouse(id, role) {
  const r=refs(id);
  const [m,h] = await Promise.all([getDoc(r.member),getDoc(r.root)]);
  if (!m.exists() || !h.exists()) throw new Error("This account is not a member of that household.");
  householdId=id; member=m.data(); household=h.data();
  localStorage.setItem(HOUSE_KEY,id);
  history.replaceState(null,"",location.pathname+location.search);
  state={expenses:[],loans:[]}; startLive();
}
function startLive() {
  stopLive();
  const r=refs(householdId);
  setGate("home");
  $("houseLabel").textContent=household.name || "Shared household";
  $("ownerAvatar").textContent=(household.ownerLabel||"A").slice(0,1).toUpperCase();
  $("partnerAvatar").textContent=(household.partnerLabel||"S").slice(0,1).toUpperCase();
  $("profileAvatar").textContent=(member.name||"Y").slice(0,1).toUpperCase();
  $("profileName").textContent=member.name || "Household member";
  $("memberLabel").textContent=household.memberCount >= 2 ? "Both connected" : "Invite partner";
  $("inviteBtn").hidden = member.role !== "owner" || household.memberCount >= 2;
  $("editIncome").hidden = member.role !== "owner";
  $("paidBy").options[0].textContent=(household.ownerLabel||"You");
  $("paidBy").options[1].textContent=(household.partnerLabel||"Partner");
  $("paidBy").value=member.role==="owner"?"owner":"partner";
  unsubscribers.push(onSnapshot(r.root,snap=>{
    if(!snap.exists()) { setGate("create","This household is no longer available."); return; }
    household=snap.data(); $("houseLabel").textContent=household.name||"Shared household";
    $("ownerAvatar").textContent=(household.ownerLabel||"A").slice(0,1).toUpperCase();
    $("partnerAvatar").textContent=(household.partnerLabel||"S").slice(0,1).toUpperCase();
    $("memberLabel").textContent=household.memberCount>=2?"Both connected":"Invite partner";
    $("inviteBtn").hidden=member.role!=="owner"||household.memberCount>=2;
    render();
  },err=>showSyncError(err)));
  unsubscribers.push(onSnapshot(query(r.expenses,orderBy("dateKey","desc")),snap=>{
    state.expenses=snap.docs.map(d=>({id:d.id,...d.data()})); render();
  },err=>showSyncError(err)));
  unsubscribers.push(onSnapshot(r.loans,snap=>{
    state.loans=snap.docs.map(d=>({id:d.id,...d.data()})); render();
  },err=>showSyncError(err)));
}
function showSyncError(error) {
  console.error(error);
  const pill=document.querySelector(".sync-pill");
  if(pill){pill.innerHTML='<span class="sync-dot" style="background:#c45757"></span> Sync issue';pill.style.color="#a43f46";}
  toast("Could not sync. Check your connection and Firestore rules.");
}
function setupMonths() {
  const now=new Date();
  for(let i=0;i<18;i++){const d=new Date(now.getFullYear(),now.getMonth()-i,1),o=document.createElement("option");o.value=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0");o.textContent=d.toLocaleDateString("en-IN",{month:"long",year:"numeric"});monthSelect.append(o);}
}
function chosen(){return monthSelect.value}
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function paidLabel(value){return value==="shared"?"Shared":value==="partner"?(household?.partnerLabel||"Partner"):(household?.ownerLabel||"You")}
function render(){
  if(!household)return;
  const m=chosen(), ex=state.expenses.filter(e=>(e.dateKey||"").slice(0,7)===m);
  const spent=ex.reduce((sum,e)=>sum+Number(e.amount||0),0), income=Number(household.monthlyIncome||0), savings=income-spent;
  $("subtitle").textContent=new Date(m+"-02T12:00:00").toLocaleDateString("en-IN",{month:"long",year:"numeric"})+" · A clear picture of where it’s going.";
  $("income").textContent=fmt(income);$("spent").textContent=fmt(spent);$("savings").textContent=fmt(savings);
  $("savingsRate").textContent=(income?Math.max(0,savings/income*100):0).toFixed(0)+"%";
  $("spendNote").textContent=ex.length+" expense"+(ex.length===1?"":"s")+" across "+new Set(ex.map(e=>e.category)).size+" categories";
  const balance=state.loans.reduce((sum,l)=>sum+Number(l.balance||0),0);
  $("loanBalance").textContent=fmt(balance);$("leftAmount").innerHTML=fmt(savings)+"<small>available to save</small>";
  $("budgetTotal").textContent=fmt(income);
  const current=new Date(),daysInMonth=new Date(Number(m.slice(0,4)),Number(m.slice(5,7)),0).getDate();
  const elapsed=m===localDateKey(current).slice(0,7)?Math.min(current.getDate(),daysInMonth):daysInMonth;
  const pace=spent/Math.max(1,elapsed),forecast=pace*daysInMonth,remaining=Math.max(1,daysInMonth-elapsed);
  const todaySpend=ex.filter(e=>e.dateKey===todayKey()).reduce((sum,e)=>sum+Number(e.amount),0);
  const dailyRoom=Math.max(0,(income-spent)/remaining);
  let coach=spent===0?"Start by adding your spending. Your savings estimate will update as you log rent, loan payments, EMI and daily purchases.":
    forecast>income?"At this pace, spending may reach "+fmt(forecast)+" this month, above your "+fmt(income)+" income. Review the largest category and aim for about "+fmt(dailyRoom)+" per day.":
    "You have logged "+fmt(todaySpend)+" today. Month-end spending may be about "+fmt(forecast)+", leaving around "+fmt(income-forecast)+" to save. Try to stay within "+fmt(dailyRoom)+" per day.";
  $("coachInsight").textContent=coach;
  const rows=ex.map(e=>'<tr><td><div class="merchant"><span class="merchant-icon">'+(icons[e.category]||"•")+'</span>'+esc(e.description)+'</div></td><td><span class="tag">'+esc(e.category)+'</span></td><td><div class="person"><span class="avatar '+(e.paidBy==="partner"?"a2":"a1")+'">'+esc(paidLabel(e.paidBy).slice(0,1).toUpperCase())+'</span>'+esc(paidLabel(e.paidBy))+'</div></td><td>'+new Date((e.dateKey||todayKey())+"T12:00:00").toLocaleDateString("en-IN",{day:"numeric",month:"short"})+'</td><td class="spent">'+fmt(e.amount)+'</td></tr>').join("");
  $("expenseRows").innerHTML=rows;$("emptyState").style.display=ex.length?"none":"block";
  const totals={};ex.forEach(e=>totals[e.category]=(totals[e.category]||0)+Number(e.amount));
  const sorted=Object.entries(totals).sort((a,b)=>b[1]-a[1]).slice(0,7),cap=Math.max(1,...sorted.map(x=>x[1])),colors=["","gold","rose","blue"];
  $("categoryList").innerHTML=sorted.map(([name,val],i)=>'<div class="category-row"><div class="category-info"><span>'+esc(name)+'</span><span>'+fmt(val)+'</span></div><div class="track"><div class="fill '+colors[i%4]+'" style="width:'+Math.max(2,val/cap*100)+'%"></div></div></div>').join("")||'<div style="padding:10px 20px 18px;font-size:13px;color:#718078">Add expenses to see your category breakdown.</div>';
  const weeks=[0,0,0,0,0];ex.forEach(e=>{const day=Number((e.dateKey||"").slice(8,10));if(day)weeks[Math.min(4,Math.floor((day-1)/7))]+=Number(e.amount);});
  const max=Math.max(1,...weeks);$("weeklyList").innerHTML=weeks.slice(0,Math.ceil(daysInMonth/7)).map((v,i)=>'<div class="week-row"><span>Week '+(i+1)+'</span><div class="week-track"><div class="week-fill" style="width:'+Math.max(v?3:0,v/max*100)+'%"></div></div><span class="week-val">'+fmt(v)+'</span></div>').join("");
  $("loanList").innerHTML=state.loans.length?state.loans.map(l=>'<div class="loan-box" style="margin-bottom:9px"><div class="loan-title">'+esc(l.name)+'<small>'+fmt(l.payment)+'/mo</small></div><div class="loan-num">'+fmt(l.balance)+' <small>remaining</small></div><div class="track"><div class="fill gold" style="width:'+Math.max(8,Math.min(100,100-Number(l.balance||0)/Math.max(balance,1)*100))+'%"></div></div><div class="loan-meta">Monthly payment: '+fmt(l.payment)+'</div></div>').join(""):'<div style="font-size:13px;color:#718078;padding:3px 0 10px">No loans added.</div>';
}
function toast(text){const t=$("toast");t.textContent=text;t.classList.add("show");clearTimeout(toast.timer);toast.timer=setTimeout(()=>t.classList.remove("show"),2600)}
function showModal(id,show=true){$(id).classList.toggle("show",show)}
function localError(error){console.error(error);toast(error?.code==="permission-denied"?"Access blocked. Check that the secure Firestore rules are published.":"Could not save. Check your connection and try again.")}
$("createHouseForm").addEventListener("submit",async e=>{
  e.preventDefault();$("gateError").hidden=true;
  try{
    const id=doc(collection(db,"households")).id,ownerLabel=$("yourName").value.trim(),partnerLabel=$("partnerName").value.trim();
    const income=Math.max(0,Number($("incomeInput").value||0)),batch=writeBatch(db),r=refs(id);
    batch.set(r.root,{name:$("householdName").value.trim(),ownerUid:currentUser.uid,ownerLabel,partnerLabel,monthlyIncome:income,memberCount:1,createdAt:serverTimestamp()});
    batch.set(r.member,{uid:currentUser.uid,role:"owner",name:ownerLabel,joinedAt:serverTimestamp()});
    await batch.commit();await openHouse(id,"owner");
  }catch(error){$("gateError").hidden=false;$("gateError").textContent=error?.code==="permission-denied"?"Firestore security rules are not published yet. Ask the app owner to finish setup.":"Household could not be created. Check Firebase setup and try again.";console.error(error);}
});
$("joinHouseForm").addEventListener("submit",async e=>{
  e.preventDefault();$("gateError").hidden=true;const invite=inviteParts();if(!invite){$("gateError").hidden=false;$("gateError").textContent="This invitation link is incomplete. Ask the household owner for a new link.";return;}
  try{
    const r=refs(invite.houseId),inviteRef=doc(db,"households",invite.houseId,"invites",invite.inviteId),inviteSnap=await getDoc(inviteRef);
    if(!inviteSnap.exists()||!inviteSnap.data().active||inviteSnap.data().usedBy){throw new Error("This invitation has already been used or revoked.");}
    const batch=writeBatch(db);
    batch.update(inviteRef,{usedBy:currentUser.uid,claimedAt:serverTimestamp()});
    batch.set(r.member,{uid:currentUser.uid,role:"member",name:$("joinName").value.trim(),joinedAt:serverTimestamp(),inviteId:invite.inviteId});
    batch.update(r.root,{memberCount:2});
    await batch.commit();await openHouse(invite.houseId,"member");
  }catch(error){$("gateError").hidden=false;$("gateError").textContent=error.message||"Could not join. The link may be expired, used, or Firebase rules are not ready.";console.error(error);}
});
$("inviteBtn").addEventListener("click",async()=>{
  if(!householdId||member.role!=="owner"||household.memberCount>=2){toast("Your partner is already connected.");return;}
  try{
    const inviteId=crypto.randomUUID().replaceAll("-",""),r=refs(householdId);
    await setDoc(doc(r.invites,inviteId),{householdId,createdBy:currentUser.uid,createdAt:serverTimestamp(),active:true,usedBy:null});
    const link=location.origin+location.pathname+"#join="+householdId+"."+inviteId;
    await navigator.clipboard.writeText(link);toast("Private invite link copied. Share it directly with your partner.");
  }catch(error){localError(error);}
});
$("editIncome").addEventListener("click",async()=>{
  const v=prompt("Enter your monthly household income (₹):",String(household.monthlyIncome||0));
  if(v===null)return;const n=Number(v);if(!Number.isFinite(n)||n<0||n>10000000){toast("Enter an income between ₹0 and ₹1,00,00,000.");return;}
  try{await updateDoc(doc(db,"households",householdId),{monthlyIncome:n});toast("Monthly income updated.");}catch(error){localError(error);}
});
$("addBtn").onclick=$("mobileAdd").onclick=()=>{ $("paidBy").value=member?.role==="owner"?"owner":"partner";$("expenseDate").value=todayKey();showModal("expenseModal");};
$("loanBtn").onclick=()=>showModal("loanModal");
document.querySelectorAll("[data-close]").forEach(b=>b.onclick=()=>b.closest(".overlay").classList.remove("show"));
document.querySelectorAll(".overlay").forEach(o=>o.onclick=e=>{if(e.target===o)o.classList.remove("show");});
$("expenseForm").addEventListener("submit",async e=>{
  e.preventDefault();const submit=e.submitter;submit.disabled=true;
  try{await addDoc(refs(householdId).expenses,{description:$("description").value.trim(),amount:Number($("amountInput").value),category:$("category").value,paidBy:$("paidBy").value,dateKey:$("expenseDate").value,createdBy:currentUser.uid,createdAt:serverTimestamp()});e.target.reset();$("expenseDate").value=todayKey();showModal("expenseModal",false);toast("Expense synced for both of you.");}
  catch(error){localError(error);}finally{submit.disabled=false;}
});
$("loanForm").addEventListener("submit",async e=>{
  e.preventDefault();const submit=e.submitter;submit.disabled=true;
  try{await addDoc(refs(householdId).loans,{name:$("loanName").value.trim(),balance:Number($("loanInput").value),payment:Number($("loanPayment").value),createdBy:currentUser.uid,createdAt:serverTimestamp()});e.target.reset();showModal("loanModal",false);toast("Loan synced.");}
  catch(error){localError(error);}finally{submit.disabled=false;}
});
function go(id){$(id).scrollIntoView({behavior:"smooth",block:"start"});}
["navTransactions","viewAll","mobileTx"].forEach(id=>{const el=$(id);if(el)el.onclick=()=>go("transactionsPanel")});
["navBudgets","navReports","mobileReports"].forEach(id=>{const el=$(id);if(el)el.onclick=()=>go("analyticsPanel")});
["navHome","mobileHome"].forEach(id=>{const el=$(id);if(el)el.onclick=()=>window.scrollTo({top:0,behavior:"smooth"})});
monthSelect.onchange=render;setupMonths();
onAuthStateChanged(auth,async user=>{
  currentUser=user;
  if(!user){try{await signInAnonymously(auth);}catch(error){setGate("connecting","Secure sign-in is not enabled yet. The app owner must turn on Anonymous sign-in in Firebase Authentication.");console.error(error);}return;}
  try{await recoverSession();}catch(error){console.error(error);setGate("create","Could not open the shared ledger. Check your internet and invitation link.");}
});

