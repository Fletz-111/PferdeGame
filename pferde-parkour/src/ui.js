'use strict';
/* Konto, Menü, Matchmaking, Freunde, Belohnungen */
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
let api=null, user=null, inbox=null, online=null, lobby=null, party=null, searchTimer=null, registerMode=true;

function show(id){for(const s of document.querySelectorAll('.screen'))s.hidden=s.id!==id;}
function sheet(html){$('sheetBody').innerHTML=html;$('sheet').hidden=false;}
function closeSheet(){$('sheet').hidden=true;}
function toast(msg){const t=$('toast');t.textContent=msg;t.hidden=false;clearTimeout(t.tm);t.tm=setTimeout(()=>t.hidden=true,2800);}
const fail=e=>toast(e.message||'Etwas ist schiefgelaufen.');
const meta=extra=>Object.assign({id:user.id,name:user.name,skin:user.skin,hat:user.hat},extra);

/* ---- Konto ---- */
function authMode(reg){registerMode=reg;$('authTitle').textContent=reg?'Konto erstellen':'Anmelden';$('authGo').textContent=reg?'Los geht’s':'Anmelden';
  $('authSwitch').textContent=reg?'Ich habe schon ein Konto':'Neues Konto erstellen';$('authError').textContent='';}
$('authSwitch').onclick=()=>authMode(!registerMode);
$('authForm').onsubmit=async e=>{e.preventDefault();
  const n=$('name').value.trim(),pw=$('pw').value,err=$('authError');
  if(!NAME_RE.test(n)){err.textContent='Name: 3–16 Zeichen, nur Buchstaben, Zahlen und _';return;}
  if(pw.length<6){err.textContent='Passwort: mindestens 6 Zeichen';return;}
  $('authGo').disabled=true;err.textContent='';
  try{user=await (registerMode?api.signUp(n,pw):api.signIn(n,pw));await enter();}catch(x){err.textContent=x.message;}
  $('authGo').disabled=false;};

async function enter(){
  inbox=api.channel('user:'+user.id,user.id);
  inbox.on('msg',(type,d)=>{if(type!=='invite'||race)return;
    sheet(`<h2>${esc(d.from)} lädt dich ein</h2><button class="primary" id="acc">Mitspielen</button><button class="link" id="no">Ablehnen</button>`);
    $('acc').onclick=()=>joinParty(String(d.code),false);$('no').onclick=closeSheet;});
  online=api.channel('online',user.id);
  await online.ready;online.track({id:user.id});
  online.on('presence',()=>{if($('friendList'))renderFriendList();});
  menu();
}

/* ---- Menü ---- */
function menu(){
  show('menu');closeSheet();preview.skin=user.skin;preview.hat=user.hat;
  $('who').textContent=user.name;
  const lv=levelOf(user.xp),into=user.xp%XP_PER_LEVEL;
  $('level').textContent='Level '+lv;$('xp').textContent=into+' / '+XP_PER_LEVEL+' XP';$('fill').style.width=into/XP_PER_LEVEL*100+'%';
  const gifts=rewards().filter(g=>g.level>1);
  $('gifts').innerHTML=gifts.map(g=>`<button class="gift ${g.level<=lv?'open':''}" data-k="${g.kind}" data-v="${g.key}" aria-label="${g.name}, Level ${g.level}">
    <span>${g.level<=lv?g.icon:'🎁'}</span><small>Lv ${g.level}</small></button>`).join('');
  for(const b of $('gifts').children)b.onclick=()=>{const g=gifts.find(g=>g.key===b.dataset.v);
    if(g.level>lv){toast(`${g.name} gibt es ab Level ${g.level}`);return;}equip(g.kind,g.key);toast(g.name+' angezogen');};
  const next=gifts.findIndex(g=>g.level>lv);if(next>1)$('gifts').scrollLeft=(next-1)*68;
  api.friends().then(f=>$('badge').hidden=!f.some(x=>x.status==='incoming')).catch(()=>{});
}
function rewards(){
  const out=[];
  for(const[key,h]of Object.entries(HATS))out.push({kind:'hat',key,name:h.name,level:h.level,icon:h.icon});
  for(const[key,s]of Object.entries(SKINS))out.push({kind:'skin',key,name:s.name,level:s.level,icon:s.horn?'🦄':'🐴'});
  return out.sort((a,b)=>a.level-b.level);
}
function equip(kind,key){user[kind]=key;preview[kind]=key;api.saveLook(user.skin,user.hat).catch(fail);}
function wardrobe(){
  const lv=levelOf(user.xp),row=(kind,obj)=>Object.entries(obj).map(([k,o])=>`<button class="chip ${user[kind]===k?'sel':''}" data-k="${kind}" data-v="${k}" ${o.level>lv?'disabled':''}>
    ${kind==='skin'?`<i style="background:#${o.coat.toString(16).padStart(6,'0')}"></i>`:o.icon} ${o.name}${o.level>lv?` 🔒 ${o.level}`:''}</button>`).join('');
  sheet(`<h2>Dein Pferd</h2><h3>Farbe</h3><div class="chips">${row('skin',SKINS)}</div><h3>Hut</h3><div class="chips">${row('hat',HATS)}</div>
    <button class="primary" id="ok">Fertig</button><button class="link" id="out">Abmelden</button>`);
  for(const b of document.querySelectorAll('.chip'))b.onclick=()=>{equip(b.dataset.k,b.dataset.v);wardrobe();};
  $('ok').onclick=closeSheet;
  $('out').onclick=async()=>{await api.signOut();await inbox.leave();await online.leave();user=null;closeSheet();authMode(false);show('auth');};
}

/* ---- Schnelles Spiel ---- */
async function quickPlay(){
  cancelSearch();
  sheet(`<h2 id="st">Suche Spieler …</h2><div class="spinner" id="spin"></div><p id="sub"></p><div id="acts"><button class="link" id="stop">Abbrechen</button></div>`);
  $('stop').onclick=()=>{cancelSearch();closeSheet();};
  const ch=lobby=api.channel('lobby',user.id), since=Date.now(), mine=meta({since});
  let gather=null,aloneSince=Date.now();
  ch.on('msg',(type,d)=>{if(lobby===ch&&type==='match'&&d.players.some(p=>p.id===user.id))launch(d);});
  await ch.ready;if(lobby!==ch)return;ch.track(mine);
  searchTimer=setInterval(()=>{
    const peers=ch.list().slice().sort((a,b)=>a.since-b.since||(a.id<b.id?-1:1));
    if(peers.length<2){gather=null;
      if(Date.now()-aloneSince>20000){
        clearInterval(searchTimer);ch.leave();lobby=null;
        $('st').textContent='Zurzeit sind keine Spieler online';$('spin').hidden=true;$('sub').textContent='';
        $('acts').innerHTML=`<button class="primary" id="again">Nochmal suchen</button><button class="secondary" id="solo">Alleine üben</button><button class="link" id="stop">Zurück</button>`;
        $('again').onclick=quickPlay;$('solo').onclick=()=>launch({seed:newSeed(),players:[meta()]});$('stop').onclick=closeSheet;
      }
      else $('sub').textContent='';
      return;}
    aloneSince=Date.now();
    $('sub').textContent=Math.min(4,peers.length)+' / 4 Spieler – gleich geht’s los';
    if(peers[0].id!==user.id){gather=null;return;}
    gather=gather||Date.now();
    if(peers.length>=4||Date.now()-gather>4000){
      const d={room:code(8),seed:newSeed(),players:peers.slice(0,4)};ch.send('match',d);launch(d);}
  },400);
}
function cancelSearch(){clearInterval(searchTimer);if(lobby){lobby.leave();lobby=null;}if(party){party.ch.leave();party=null;}}
const newSeed=()=>1+Math.floor(Math.random()*1e9);
const code=n=>Array.from({length:n},()=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random()*32)]).join('');

/* ---- Mit Freunden ---- */
function friendsPlay(){
  sheet(`<h2>Mit Freunden spielen</h2><button class="primary" id="mk">Raum erstellen</button>
    <form id="jf" class="row"><input id="jc" maxlength="4" placeholder="Code" autocapitalize="characters" autocomplete="off"><button class="secondary">Beitreten</button></form>
    <button class="link" id="x">Zurück</button>`);
  $('mk').onclick=()=>joinParty(code(4),true);
  $('jf').onsubmit=e=>{e.preventDefault();const c=$('jc').value.trim().toUpperCase();if(c.length===4)joinParty(c,false);};
  $('x').onclick=closeSheet;
}
async function joinParty(c,host){
  cancelSearch();
  const ch=api.channel('party:'+c,user.id),me=party={ch,code:c,host,invited:new Set(),friends:[]};
  sheet(`<h2>Raum <span class="code">${esc(c)}</span></h2><div id="members"></div>
    ${host?'<button class="primary" id="go" disabled>Rennen starten</button><h3>Freunde einladen</h3><div id="friendList"></div>':'<p id="hint">Warte, bis der Gastgeber startet …</p>'}
    <button class="link" id="x">Verlassen</button>`);
  $('x').onclick=()=>{cancelSearch();closeSheet();};
  let found=host;
  const render=()=>{if(party!==me||!$('members'))return;const l=ch.list().slice().sort((a,b)=>a.since-b.since);
    if(l.some(m=>m.host))found=true;
    $('members').innerHTML=l.map(m=>`<span class="member">${m.host?'⭐ ':''}${esc(m.name)}</span>`).join('');
    if(host)$('go').disabled=l.length<2;};
  ch.on('presence',render);
  ch.on('msg',(type,d)=>{if(party===me&&type==='match'){if(d.players.some(p=>p.id===user.id))launch(d);else toast('Der Raum ist voll (4 Spieler).');}});
  await ch.ready;if(party!==me)return;ch.track(meta({host,since:Date.now()}));render();
  if(host){
    $('go').onclick=()=>{const l=ch.list().slice().sort((a,b)=>(b.host?1:0)-(a.host?1:0)||a.since-b.since).slice(0,4);
      const d={room:code(8),seed:newSeed(),players:l};ch.send('match',d);setTimeout(()=>launch(d),150);};
    me.friends=(await api.friends().catch(()=>[])).filter(f=>f.status==='friend');renderFriendList();
  } else setTimeout(()=>{if(party===me&&!found&&$('hint'))$('hint').textContent='Diesen Raum gibt es gerade nicht. Stimmt der Code?';},4000);
}
function renderFriendList(){
  const el=$('friendList');if(!el||!party)return;
  const on=new Set(online.list().map(m=>m.id));
  el.innerHTML=party.friends.length?party.friends.map(f=>`<div class="friend"><span><i class="${on.has(f.id)?'on':''}"></i>${esc(f.name)}</span>
    <button class="small" data-id="${f.id}" ${!on.has(f.id)||party.invited.has(f.id)?'disabled':''}>${party.invited.has(f.id)?'Gesendet':on.has(f.id)?'Einladen':'Offline'}</button></div>`).join('')
    :'<p>Noch keine Freunde. Gib ihnen einfach den Raum-Code.</p>';
  for(const b of el.querySelectorAll('button'))b.onclick=async()=>{
    party.invited.add(b.dataset.id);renderFriendList();
    const ch=api.channel('user:'+b.dataset.id,user.id),c=party.code;await ch.ready;ch.send('invite',{from:user.name,code:c});setTimeout(()=>ch.leave(),800);};
}
async function friendsSheet(){
  let list=[];try{list=await api.friends();}catch(e){fail(e);}
  const label={friend:'Freund',outgoing:'Angefragt'};
  sheet(`<h2>Freunde</h2><form id="af" class="row"><input id="an" maxlength="16" placeholder="Spielername" autocapitalize="off" autocomplete="off"><button class="secondary">Hinzufügen</button></form>
    <div>${list.map(f=>`<div class="friend"><span>${esc(f.name)}</span>${f.status==='incoming'?`<button class="small" data-id="${f.id}">Annehmen</button>`:`<em>${label[f.status]}</em>`}</div>`).join('')}</div>
    <button class="link" id="x">Zurück</button>`);
  $('af').onsubmit=async e=>{e.preventDefault();const n=$('an').value.trim();if(!NAME_RE.test(n))return toast('Bitte einen gültigen Namen eingeben.');
    try{await api.addFriend(n);toast('Anfrage gesendet');friendsSheet();}catch(x){fail(x);}};
  for(const b of document.querySelectorAll('#sheetBody .small'))b.onclick=async()=>{try{await api.acceptFriend(b.dataset.id);friendsSheet();menu();friendsSheet();}catch(x){fail(x);}};
  $('x').onclick=()=>{closeSheet();menu();};
}

/* ---- Rennen ---- */
function launch(d){
  cancelSearch();closeSheet();show('');
  const ch=d.room?api.channel('race:'+d.room,user.id):null;
  startRace({seed:d.seed,players:d.players,me:user.id,channel:ch,onEnd:finishRace});
}
async function finishRace(res){
  stopRace();show('menu');
  const before=levelOf(user.xp),old=user.xp;
  try{user.xp=await api.addXp(res.solo||res.place===null?4:res.place);}catch(e){fail(e);}
  menu();const lv=levelOf(user.xp);
  const title=res.solo?'Geschafft!':res.place===null?'Zeit abgelaufen':res.place===1?'🏆 Gewonnen!':res.place+'. Platz';
  const unlocked=rewards().filter(g=>g.level>before&&g.level<=lv);
  sheet(`<h2>${title}</h2><ol>${res.rows.map(r=>`<li class="${r.me?'me':''}"><span>${esc(r.name)}</span><span>${r.time===null?'–':r.time.toFixed(1)+' s'}</span></li>`).join('')}</ol>
    <p class="gain">+${user.xp-old} XP</p>${unlocked.map(g=>`<p>🎁 Neu freigeschaltet: <b>${g.name}</b></p>`).join('')}
    <button class="primary" id="again">Nochmal</button><button class="link" id="x">Menü</button>`);
  $('again').onclick=res.solo?()=>launch({seed:newSeed(),players:[meta()]}):quickPlay;$('x').onclick=closeSheet;
}

$('play').onclick=quickPlay;$('withFriends').onclick=friendsPlay;$('addFriend').onclick=friendsSheet;$('skinBtn').onclick=wardrobe;
$('quit').onclick=()=>{stopRace();menu();};

(async()=>{
  if(!R){$('authError').textContent='Dein Browser unterstützt kein WebGL 2.';return;}
  requestAnimationFrame(frame);authMode(true);
  try{api=await createBackend();$('demo').hidden=!api.demo;user=await api.current();if(user)await enter();else show('auth');}
  catch(e){show('auth');$('authError').textContent=e.message;}
})();
