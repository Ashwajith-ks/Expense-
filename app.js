const FIREBASE_VERSION = "13.5.1";
const HOUSE_KEY = "cg-expense-household-v2";
const $ = id => document.getElementById(id);
const fmt = value => "₹" + Number(value || 0).toLocaleString("en-IN", {maximumFractionDigits: 2});
const categories = ["Food & groceries","Rent","Transport","Eating out","Utilities","Shopping","Health","Education loan","EMI","Other"];
const localDateKey = (d=new Date()) => [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
const currentMonth = () => localDateKey().slice(0,7);
let currentUser=null, db=null, f={}, householdId=null, household=null, member=null;
let expenses=[], unsubscribers=[], inviteUrl="";
function gate(mode,error=""){
  $("loading").hidden=mode!=="loading";
  $("setup").hidden=mode!=="setup";
  $("join").hidden=mode!=="join";
  $("gateError").hidden=!error;
  $("gateError").textContent=error;
  $("gate").hidden=mode==="app";
  $("app").hidden=mode!=="app";
}
function inviteParts(){
  const raw=location.hash.startsWith("#join=")?decodeURIComponent(location.hash.slice(6)):"";
  const parts=raw.split(".");
  return parts.length===2&&parts.every(x=>/^[A-Za-z0-9_-]{20,64}$/.test(x))?{houseId:parts[0],inviteId:parts[1]}:null;
}
function refs(id){
  return {
    root:f.doc(db,"households",id),
    member:f.doc(db,"households",id,"members",currentUser.uid),
    expenses:f.collection(db,"households",id,"expenses"),
    invites:f.collection(db,"households",id,"invites")
  };
}
function showError(error, fallback){
  console.error(error);
  const message=error?.code==="permission-denied"
    ?"The secure database blocked this action. Refresh once; if it continues, the app database setup needs fixing."
    :fallback;
  $("gateError").hidden=false;$("gateError").textContent=message;
}
function stopLive(){unsubscribers.forEach(stop=>stop());unsubscribers=[];}
async function openHouse(id){
  const r=refs(id);
  const [m,h]=await Promise.all([f.getDoc(r.member),f.getDoc(r.root)]);
  if(!m.exists()||!h.exists())throw new Error("This device is not connected to the shared tracker. Open Sreya’s invite link once.");
  householdId=id;member=m.data();household=h.data();
  localStorage.setItem(HOUSE_KEY,id);
  history.replaceState(null,"",location.pathname+location.search);
  expenses=[];
  startLive();
}
async function resume(){
  gate("loading");
  const saved=localStorage.getItem(HOUSE_KEY);
  if(saved){
    try{await openHouse(saved);return;}
    catch(error){
      if(["unavailable","deadline-exceeded","network-request-failed"].includes(error?.code)){showError(error,"Could not reopen your tracker. Check your internet and refresh.");return;}
      localStorage.removeItem(HOUSE_KEY);
    }
  }
  const invite=inviteParts();
  if(invite){$("joinName").focus();gate("join");}
  else gate("setup");
}
function startLive(){
  stopLive();
  const r=refs(householdId);
  $("month").value=currentMonth();
  $("date").value=localDateKey();
  $("paidBy").value=member.role==="owner"?"owner":"partner";
  $("paidBy").options[0].text=household.ownerLabel||"You";
  $("paidBy").options[1].text=household.partnerLabel||"Sreya";
  $("invite").hidden=member.role!=="owner"||Number(household.memberCount)>=2;
  $("joined").hidden=Number(household.memberCount)<2;
  $("joined").textContent=member.role==="owner"?"Sreya joined":"Shared with Ashwajith";
  gate("app");
  unsubscribers.push(f.onSnapshot(r.root,snap=>{
    if(!snap.exists()){gate("setup","This shared tracker could not be found.");return;}
    household=snap.data();
    $("invite").hidden=member.role!=="owner"||Number(household.memberCount)>=2;
    $("joined").hidden=Number(household.memberCount)<2;
    $("joined").textContent=member.role==="owner"?"Sreya joined":"Shared with Ashwajith";
  },error=>showError(error,"Couldn't sync the tracker. Check your internet connection.")));
  unsubscribers.push(f.onSnapshot(f.query(r.expenses,f.orderBy("dateKey","desc")),snap=>{
    expenses=snap.docs.map(doc=>({id:doc.id,...doc.data()}));render();
  },error=>showError(error,"Couldn't load expenses. Check your internet connection.")));
}
function setupMonths(){
  const select=$("month"),now=new Date();
  for(let i=0;i<24;i++){
    const d=new Date(now.getFullYear(),now.getMonth()-i,1);
    const key=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0");
    const option=document.createElement("option");
    option.value=key;
    option.textContent=d.toLocaleDateString("en-IN",{month:"long",year:"numeric"});
    select.append(option);
  }
  select.value=currentMonth();
}
function escapeHtml(value){
  return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function render(){
  const month=$("month").value||currentMonth();
  const rows=expenses.filter(item=>(item.dateKey||"").slice(0,7)===month);
  const total=rows.reduce((sum,item)=>sum+Number(item.amount||0),0);
  $("monthTotal").textContent=fmt(total);
  $("entryCount").textContent=rows.length+" expense"+(rows.length===1?"":"s");
  $("monthLabel").textContent=new Date(month+"-02T12:00:00").toLocaleDateString("en-IN",{month:"long",year:"numeric"});
  $("expenseList").innerHTML=rows.map(item=>{
    const payer=item.paidBy==="partner"?(household.partnerLabel||"Sreya"):item.paidBy==="shared"?"Shared":(household.ownerLabel||"You");
    const date=new Date((item.dateKey||localDateKey())+"T12:00:00").toLocaleDateString("en-IN",{day:"numeric",month:"short"});
    return '<article class="row"><div><div class="row-title">'+escapeHtml(item.description)+'</div><div class="row-meta">'+escapeHtml(item.category)+' · '+escapeHtml(payer)+' · '+date+'</div></div><div class="row-amount">'+fmt(item.amount)+'</div></article>';
  }).join("")||'<div class="empty">No expenses for this month. Add your first expense above.</div>';
  const totals={};rows.forEach(item=>totals[item.category]=(totals[item.category]||0)+Number(item.amount||0));
  const sorted=Object.entries(totals).sort((a,b)=>b[1]-a[1]);
  const max=Math.max(1,...sorted.map(row=>row[1]));
  $("categoryTotals").innerHTML=sorted.map(([name,value])=>'<div class="category-line"><div class="category-top"><span>'+escapeHtml(name)+'</span><b>'+fmt(value)+'</b></div><div class="track"><div class="fill" style="width:'+Math.max(2,value/max*100)+'%"></div></div></div>').join("")||'<div class="empty">Category totals appear here as you add expenses.</div>';
}
function toast(message){
  const el=$("toast");el.textContent=message;el.style.display="block";
  clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.style.display="none",2800);
}
$("setupForm").addEventListener("submit",async event=>{
  event.preventDefault();$("gateError").hidden=true;
  const ownerLabel=$("ownerName").value.trim(),partnerLabel=$("partnerName").value.trim();
  if(!currentUser||!ownerLabel||!partnerLabel)return;
  const id=f.doc(f.collection(db,"households")).id,r=refs(id),batch=f.writeBatch(db);
  batch.set(r.root,{name:"Shared expenses",ownerUid:currentUser.uid,ownerLabel,partnerLabel,monthlyIncome:0,memberCount:1,createdAt:f.serverTimestamp()});
  batch.set(r.member,{uid:currentUser.uid,role:"owner",name:ownerLabel,joinedAt:f.serverTimestamp()});
  const button=event.submitter;button.disabled=true;
  let committed=false;
  try{await batch.commit();committed=true;localStorage.setItem(HOUSE_KEY,id);await openHouse(id);}
  catch(error){showError(error,committed?"The tracker was saved but couldn't open. Refresh this page; don't create it again.":"The tracker couldn't be created. Check the connection and try again.");}
  finally{button.disabled=false;}
});
$("joinForm").addEventListener("submit",async event=>{
  event.preventDefault();$("gateError").hidden=true;
  const invite=inviteParts(),name=$("joinName").value.trim();
  if(!invite||!name){showError(new Error("Invalid invitation"),"This invite link is incomplete. Ask Ashwajith to create a new one.");return;}
  const r=refs(invite.houseId),inviteRef=f.doc(db,"households",invite.houseId,"invites",invite.inviteId);
  const button=event.submitter;button.disabled=true;
  try{
    const snap=await f.getDoc(inviteRef),data=snap.data();
    if(!snap.exists()||!data?.active||data?.usedBy)throw new Error("This invitation was already used. Ask Ashwajith to make a fresh one.");
    const batch=f.writeBatch(db);
    batch.update(inviteRef,{usedBy:currentUser.uid,claimedAt:f.serverTimestamp()});
    batch.set(r.member,{uid:currentUser.uid,role:"member",name,joinedAt:f.serverTimestamp(),inviteId:invite.inviteId});
    batch.update(r.root,{memberCount:2});
    await batch.commit();localStorage.setItem(HOUSE_KEY,invite.houseId);await openHouse(invite.houseId);
  }catch(error){showError(error,error.message||"Couldn't join. Ask Ashwajith to create a fresh invite.");}
  finally{button.disabled=false;}
});
$("expenseForm").addEventListener("submit",async event=>{
  event.preventDefault();
  const button=$("save"),description=$("description").value.trim(),amount=Number($("amount").value),dateKey=$("date").value;
  if(!description||!Number.isFinite(amount)||amount<=0||!dateKey)return;
  button.disabled=true;
  try{
    await f.addDoc(refs(householdId).expenses,{
      description,amount,category:$("category").value,
      paidBy:$("paidBy").value,dateKey,
      createdBy:currentUser.uid,createdAt:f.serverTimestamp()
    });
    $("description").value="";$("amount").value="";$("category").value=categories[0];$("date").value=localDateKey();
    toast("Expense added and shared.");
  }catch(error){console.error(error);toast(error?.code==="permission-denied"?"Couldn't save: database permissions need fixing.":"Couldn't save. Check your connection and try again.");}
  finally{button.disabled=false;}
});
$("month").addEventListener("change",render);
$("invite").addEventListener("click",async()=>{
  $("invite").disabled=true;$("copyStatus").textContent="Creating a private invite…";
  if(!householdId||member?.role!=="owner"){toast("Only the tracker owner can invite a partner.");$("invite").disabled=false;return;}
  try{
    const inviteId=crypto.randomUUID().replaceAll("-",""),r=refs(householdId);
    await f.setDoc(f.doc(r.invites,inviteId),{householdId,createdBy:currentUser.uid,createdAt:f.serverTimestamp(),active:true,usedBy:null});
    inviteUrl=location.origin+location.pathname+"#join="+householdId+"."+inviteId;
    $("inviteLink").value=inviteUrl;
    $("copyStatus").textContent="Send this private link to Sreya. She joins once; after that, use the main tracker link.";
    $("inviteDialog").showModal();
  }catch(error){console.error(error);toast(error?.code==="permission-denied"?"Invite blocked by the database. Refresh the app and try again.":"Couldn't create the invite. Check your connection.");}
  finally{$("invite").disabled=false;}
});
$("copyInvite").addEventListener("click",async()=>{
  try{
    await navigator.clipboard.writeText(inviteUrl);
    $("copyStatus").textContent="Invite link copied. Send it privately to Sreya.";
  }catch{
    $("inviteLink").focus();$("inviteLink").select();
    $("copyStatus").textContent="The link is selected. Copy it, then send it to Sreya.";
  }
});
$("closeInvite").addEventListener("click",()=>$("inviteDialog").close());
$("inviteDialog").addEventListener("click",event=>{if(event.target===$("inviteDialog"))$("inviteDialog").close();});
setupMonths();
$("date").value=localDateKey();
async function boot(){
  try{
    const [appSdk,authSdk,storeSdk]=await Promise.all([
      import("https://www.gstatic.com/firebasejs/"+FIREBASE_VERSION+"/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/"+FIREBASE_VERSION+"/firebase-auth.js"),
      import("https://www.gstatic.com/firebasejs/"+FIREBASE_VERSION+"/firebase-firestore.js")
    ]);
    const app=appSdk.initializeApp({
      apiKey:"AIzaSyCQ1dOY1ZH9d2xQKdgAzSul4Yyc2A3cVQY",
      authDomain:"common-ground-expenses.firebaseapp.com",
      projectId:"common-ground-expenses",
      storageBucket:"common-ground-expenses.firebasestorage.app",
      messagingSenderId:"866880389850",
      appId:"1:866880389850:web:e69ef9624b978aa87adbe3"
    });
    const auth=authSdk.getAuth(app);
    db=storeSdk.getFirestore(app);
    f={...storeSdk,...authSdk};
    authSdk.onAuthStateChanged(auth,async user=>{
      currentUser=user;
      if(!user){try{await authSdk.signInAnonymously(auth);}catch(error){showError(error,"Couldn't connect anonymously. Check the connection and allow this site to use Firebase.");}return;}
      try{await resume();}catch(error){showError(error,"Couldn't open this tracker. Check your connection and refresh.");}
    });
  }catch(error){console.error(error);gate("loading","Firebase didn't load. Check your internet connection, then refresh the page.");}
}
boot();


