'use strict';
/* Zwei Backends mit gleicher Schnittstelle: Supabase (online) oder Demo (nur dieses Gerät). */
const NAME_RE=/^[A-Za-z0-9_]{3,16}$/;
const store={get(k){try{return JSON.parse(localStorage.getItem(k));}catch(e){return null;}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){mem[k]=v;}}};
const mem={};

function localBackend(){
  const users=()=>store.get('pr_users')||mem.pr_users||{};
  const save=u=>store.set('pr_users',u);
  const links=()=>store.get('pr_friends')||mem.pr_friends||[];
  const hash=s=>{let h=2166136261;for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619);return String(h>>>0);};
  let me=null;
  const remember=id=>{me=id;try{sessionStorage.setItem('pr_me',id||'');}catch(e){}store.set('pr_last',id);};
  const prof=id=>{const u=Object.values(users()).find(u=>u.id===id);return u&&{id:u.id,name:u.name,xp:u.xp,skin:u.skin,hat:u.hat};};
  const patch=f=>{const u=users();const k=Object.keys(u).find(k=>u[k].id===me);if(k){f(u[k]);save(u);}};
  return {
    demo:true,
    async current(){let id=null;try{id=sessionStorage.getItem('pr_me');}catch(e){}id=id??store.get('pr_last');const p=id&&prof(id);if(p)me=id;return p||null;},
    async signUp(name,pw){const u=users(),k=name.toLowerCase();if(u[k])throw new Error('Dieser Name ist schon vergeben.');
      u[k]={id:'u'+Math.random().toString(36).slice(2,10),name,pw:hash(pw),xp:0,skin:'braun',hat:'keiner'};save(u);remember(u[k].id);return prof(me);},
    async signIn(name,pw){const x=users()[name.toLowerCase()];if(!x||x.pw!==hash(pw))throw new Error('Name oder Passwort ist falsch.');remember(x.id);return prof(me);},
    async signOut(){remember('');},
    async saveLook(skin,hat){patch(u=>{u.skin=skin;u.hat=hat;});},
    async addXp(place){const g=XP_FOR_PLACE[place-1]||15;patch(u=>u.xp+=g);return prof(me).xp;},
    async friends(){return links().filter(l=>l.a===me||l.b===me).map(l=>{const o=prof(l.a===me?l.b:l.a);return o&&{id:o.id,name:o.name,status:l.ok?'friend':(l.a===me?'outgoing':'incoming')};}).filter(Boolean);},
    async addFriend(name){const o=users()[name.toLowerCase()];if(!o)throw new Error('Spieler nicht gefunden.');if(o.id===me)throw new Error('Das bist du selbst.');
      const l=links(),x=l.find(l=>(l.a===me&&l.b===o.id)||(l.b===me&&l.a===o.id));
      if(x){if(x.b===me)x.ok=true;}else l.push({a:me,b:o.id,ok:false});store.set('pr_friends',l);},
    async acceptFriend(id){const l=links();for(const x of l)if(x.a===id&&x.b===me)x.ok=true;store.set('pr_friends',l);},
    channel(topic,key){
      const bc=new BroadcastChannel('pr:'+topic),peers=new Map(),h={};let meta=null,dead=false;
      const emit=()=>h.presence&&h.presence(list());
      const list=()=>{const a=[...peers.values()].map(p=>p.meta);if(meta)a.push(meta);return a;};
      const beat=()=>{if(meta)bc.postMessage({k:'hb',key,meta});};
      bc.onmessage=e=>{const m=e.data;if(dead)return;
        if(m.k==='hb'){const isNew=!peers.has(m.key);peers.set(m.key,{meta:m.meta,at:Date.now()});if(isNew)beat();emit();}
        else if(m.k==='bye'){peers.delete(m.key);emit();}
        else if(m.k==='who')beat();
        else if(h.msg)h.msg(m.type,m.data);};
      const iv=setInterval(()=>{beat();let ch=false;for(const[k,p]of peers)if(Date.now()-p.at>5000){peers.delete(k);ch=true;}if(ch)emit();},1000);
      const bye=()=>{if(!dead&&meta)bc.postMessage({k:'bye',key});};
      addEventListener('pagehide',bye);
      return {ready:Promise.resolve().then(()=>bc.postMessage({k:'who'})),
        on(ev,f){h[ev]=f;},list,
        track(m){meta=m;beat();emit();},
        send(type,data){if(!dead)bc.postMessage({k:'msg',type,data});},
        async leave(){bye();dead=true;clearInterval(iv);removeEventListener('pagehide',bye);bc.close();}};
    }
  };
}

function supabaseBackend(sb,domain){
  let me=null;
  const mail=n=>n.toLowerCase()+'@'+domain;
  const de=e=>{const m=e.message||String(e);
    if(/already registered|duplicate|Database error saving/i.test(m))return new Error('Dieser Name ist schon vergeben.');
    if(/Invalid login/i.test(m))return new Error('Name oder Passwort ist falsch.');
    return new Error(m);};
  const ok=r=>{if(r.error)throw de(r.error);return r.data;};
  const load=async()=>{const p=ok(await sb.from('profiles').select('id,username,xp,skin,hat').eq('id',me).single());return {id:p.id,name:p.username,xp:p.xp,skin:p.skin,hat:p.hat};};
  return {
    demo:false,
    async current(){const{data}=await sb.auth.getSession();if(!data.session)return null;me=data.session.user.id;return load();},
    async signUp(name,pw){const d=ok(await sb.auth.signUp({email:mail(name),password:pw,options:{data:{username:name}}}));
      if(!d.session)throw new Error('Bitte in Supabase "Confirm email" ausschalten.');me=d.user.id;return load();},
    async signIn(name,pw){const d=ok(await sb.auth.signInWithPassword({email:mail(name),password:pw}));me=d.user.id;return load();},
    async signOut(){await sb.auth.signOut();me=null;},
    async saveLook(skin,hat){ok(await sb.from('profiles').update({skin,hat}).eq('id',me));},
    async addXp(place){return ok(await sb.rpc('add_xp',{place}));},
    async friends(){const rows=ok(await sb.from('friendships').select('a,b,accepted,pa:profiles!friendships_a_fkey(username),pb:profiles!friendships_b_fkey(username)'));
      return rows.map(r=>({id:r.a===me?r.b:r.a,name:(r.a===me?r.pb:r.pa).username,status:r.accepted?'friend':(r.a===me?'outgoing':'incoming')}));},
    async addFriend(name){const o=ok(await sb.from('profiles').select('id').ilike('username',name.replace(/_/g,'\\_')).maybeSingle());
      if(!o)throw new Error('Spieler nicht gefunden.');if(o.id===me)throw new Error('Das bist du selbst.');
      const have=(await this.friends()).find(f=>f.id===o.id);
      if(have){if(have.status==='incoming')await this.acceptFriend(o.id);return;}
      ok(await sb.from('friendships').insert({a:me,b:o.id}));},
    async acceptFriend(id){ok(await sb.from('friendships').update({accepted:true}).eq('a',id).eq('b',me));},
    channel(topic,key){
      const h={};let meta=null,joined=false,dead=false;
      const ch=sb.channel(topic,{config:{presence:{key},broadcast:{self:false}}});
      const list=()=>Object.values(ch.presenceState()).map(a=>a[a.length-1]);
      ch.on('broadcast',{event:'m'},({payload})=>h.msg&&h.msg(payload.type,payload.data));
      ch.on('presence',{event:'sync'},()=>h.presence&&h.presence(list()));
      const ready=new Promise(res=>ch.subscribe(s=>{if(s==='SUBSCRIBED'){joined=true;if(meta)ch.track(meta);res();}}));
      return {ready,on(ev,f){h[ev]=f;},list,
        track(m){meta=m;if(joined)ch.track(m);},
        send(type,data){if(joined&&!dead)ch.send({type:'broadcast',event:'m',payload:{type,data}});},
        async leave(){dead=true;await sb.removeChannel(ch);}};
    }
  };
}

async function createBackend(){
  const c=window.CONFIG||{};
  if(!c.SUPABASE_URL||!c.SUPABASE_ANON_KEY)return localBackend();
  await new Promise((res,rej)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';s.onload=res;s.onerror=()=>rej(new Error('Supabase konnte nicht geladen werden.'));document.head.appendChild(s);});
  return supabaseBackend(window.supabase.createClient(c.SUPABASE_URL,c.SUPABASE_ANON_KEY,{realtime:{params:{eventsPerSecond:20}}}),c.EMAIL_DOMAIN||'players.pferderennen.app');
}
