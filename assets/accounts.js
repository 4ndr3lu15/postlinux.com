import {callsPage,leaveCall,talking} from "./calls.js?v=8381c22c27";
import {federationsPage} from "./federations.js?v=38c5042057";
// A tab holds a session. The address of the server only comes from this deployment.
const $ = id => document.getElementById(id);
const app = $("app");
const nav = $("nav");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const date = n => new Date(n*1000).toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"});
const address = name => esc(name)+"@postlinux.com";
const base = new URL(".",import.meta.url);
const picture = '<img src="'+new URL("carteira.webp",base)+'" alt="Uma capivara entrega uma carta no Cerrado" width="1536" height="1024">';
const params = new URLSearchParams(location.hash.slice(1));
let invite = params.get("convite") || "";
// andreluis.link sends people here to call: after signing in they land on that page.
let landing = location.hash==="#ligar" ? "calls" : "home";
if (invite || landing==="calls") history.replaceState(null,"",location.pathname);
let token = sessionStorage.getItem("postlinux.session") || "";
let config, me, home, timer, busy=false, receipt;
const offline = "O correio está fora do ar. Tente de novo daqui a pouco.";
const messages = {
  "Someone has that name already.":"Este nome já está em uso.",
  "That name and that password don’t go together.":"Confira seu nome e sua senha.",
  "That name and that code don’t go together.":"Confira seu nome e o código.",
  "A name has from 3 to 30 letters.":"Escolha um nome de 3 a 30 caracteres.",
  "Letters without accents, digits, and a dot or a hyphen between them.":"Use letras sem acento e números. Separe com ponto ou hífen.",
  "A password has at least 15 letters. A few words in a row are good.":"Use pelo menos 15 caracteres.",
  "That one is easy to guess.":"Escolha uma senha mais difícil de adivinhar.",
  "Too many tries. Wait a quarter of an hour.":"Muitas tentativas. Espere 15 minutos.",
  "Sign in again.":"Entre de novo.",
  "There is a character in there that can’t be kept.":"Confira os caracteres do texto.",
  "That is longer than there is room for.":"O texto ficou longo demais.",
  "That password is longer than there is room for.":"Escolha uma senha mais curta.",
  "Only people in this federation read it. Someone who is in can invite you.":"Só quem participa lê esta federação. Peça um convite.",
  "There is no such federation here.":"Esta federação não está aqui.",
  "A site starts with https://":"O site deve começar com https://",
};
function notice(text="", good=false) {
  $("notice").textContent=text;
  $("notice").hidden=!text;
  $("notice").className=good?"good":"";
  if(text) $("notice").scrollIntoView({block:"nearest"});
}
function online(up) {
  $("status").className=up?"up":"down";
  $("status").textContent=up?"Correio online":"Correio fora do ar";
}
async function api(path,body,method=body?"POST":"GET") {
  const headers={"Content-Type":"application/json"};
  if(token && (path.startsWith("me") || method==="DELETE")) headers.Authorization="Bearer "+token;
  let response,data;
  try {
    if(!config?.api || (config.api.endsWith(".trycloudflare.com") && !(config.expires>Date.now()))) throw Error();
    response=await fetch(config.api+"/v1/"+path,{method,headers,body:JSON.stringify(body),
      cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000)});
    if(response.status!==429) data=await response.json();
  } catch { online(false); throw Error(offline); }
  online(true);
  if(response.status===429) throw Error("Muitas tentativas. Aguarde alguns minutos.");
  if(response.status===401) logout();
  if(!response.ok) throw Error(messages[data.error] || data.error || "Tente de novo.");
  return data;
}
const call=(path,body,method)=>api("me/"+path,body,method);
const btn=(key,label,value="",style="link")=>`<button type="button" class="${style}" data-do="${key}" data-value="${esc(value)}">${label}</button>`;
const submit=label=>`<button class="primary">${label}</button>`;
const field=(name,label,attrs="",value="")=>`<label>${label}<input name="${name}" ${attrs} value="${esc(value)}"></label>`;
const password=(label="Senha",fresh=false)=>field(fresh?"new":"password",label,`type="password" required maxlength="400" ${fresh?'minlength="15" autocomplete="new-password"':'autocomplete="current-password"'}`);
const area=(name,label,max,value="")=>`<label>${label}<textarea name="${name}" maxlength="${max}" ${name==="words"?"":"required"}>${esc(value)}</textarea></label>`;
const row=html=>`<div class="row">${html}</div>`;
function login(mode="enter") {
  const join=mode==="join", reset=mode==="recover";
  nav.innerHTML="";
  app.innerHTML=`<div class="welcome">
    <article class="card postcard">${picture}
      <h1>Seu cantinho na internet<span>♥</span></h1>
      <p>Troque e-mails, deixe recados e cuide da sua fazendinha.</p>
    </article>
    <section class="card access">
      <div class="tabs">${btn("login","Entrar","enter",mode==="enter"?"active":"")}${btn("login","Criar conta","join",join?"active":"")}</div>
      <h2>${join?"Chega mais!":reset?"Recuperar acesso":"Que bom te ver!"}</h2>
      <form data-form="${mode}" method="post">
        ${join?'<label>Seu endereço<span class="suffix"><input name="name" minlength="3" maxlength="30" required autocomplete="username" placeholder="seunome" autocapitalize="none"><b>@postlinux.com</b></span></label>':field("name","E-mail ou usuário",'required autocomplete="username" placeholder="seunome@postlinux.com" autocapitalize="none"')}
        ${join?field("shown","Como quer ser chamado?",'maxlength="80" autocomplete="name"'):""}
        ${join && config?.invites ?field("invite","Convite",'required autocomplete="off" placeholder="Código do convite"',invite):""}
        ${reset?field("code","Código de recuperação",'required autocomplete="off"'):""}
        ${join ? field("password","Senha",'required type="password" minlength="15" autocomplete="new-password" placeholder="Pelo menos 15 caracteres"'):reset?password("Nova senha",true):password()}
        ${join?'<small>Teste entre amigos. O correio só entrega entre contas @postlinux.com. A conexão passa pela Cloudflare. André hospeda os dados e pode ler as mensagens. Use uma senha exclusiva e evite dados sensíveis.</small>':""}
        ${submit(join?"Criar minha conta":reset?"Trocar senha":"Entrar")}
      </form>
      ${mode==="enter"?btn("login","Esqueci minha senha","recover"):btn("login","Voltar para entrar","enter")}
    </section></div>`;
}
function logout() {
  leaveCall();
  token=""; me=home=null;
  sessionStorage.removeItem("postlinux.session");
  clearInterval(timer);
  login();
}
async function entered(data) {
  me=data.account;
  token=data.token;
  sessionStorage.setItem("postlinux.session",token);
  invite="";
  if(data.recovery) {
    nav.innerHTML=btn("exit","Sair");
    app.innerHTML=`<section class="card recovery"><h1>Guarde este código</h1><p>É a única maneira de recuperar sua conta. Ele só aparece agora.</p>
      <code id="recovery">${esc(data.recovery)}</code>${row(btn("copy","Copiar código")+btn(landing,"Já guardei","","primary"))}</section>`;
  } else {
    app.innerHTML='<section class="card">Abrindo…</section>';
    try { await go(landing); } catch(e) {if(token) login(); throw e;}
  }
}
const avatar=name=>`<span class="avatar tone${name.charCodeAt(0)%4}">${esc(name[0].toUpperCase())}</span>`;
const person=name=>btn("visit",avatar(name)+esc(name),name,"person");
function shell(page, content) {
  clearInterval(timer);
  const requests=home.people.filter(p=>p.kind==="in").length;
  const tab=(key,label,count)=>btn(key,label+(count?` <b>${count}</b>`:""),"",page===key?"active":"");
  nav.innerHTML=tab("home","Início")+tab("inbox","Correio",home.unread)+tab("friends","Amigos",requests)+tab("federations","Federações")+tab("calls","Ligar")+tab("farm","Fazenda")+tab("settings","Conta")+btn("exit","Sair");
  app.innerHTML=`<div class="desk">
    <aside class="card">${avatar(me.name)}<strong>${esc(me.about.shown||me.name)}</strong><small>${address(me.name)}</small>
    ${btn("compose","Escrever e-mail","","primary")}${btn("inbox","Entrada ("+home.unread+")")}${btn("sent","Enviados")}${btn("settings","Editar perfil")}</aside>
    <section class="card center">${content}</section>
    <div class="rail"><section class="card"><h3>Meus amigos (${friends().length})</h3>
    ${friends().slice(0,8).map(p=>person(p.name)).join("")||"<p>Quem você quer por perto?</p>"}${btn("friends","Ver e adicionar")}</section>
    <section class="card mini">${picture}${btn("farm","Minha fazendinha")}</section></div>
    </div>`;
  window.scrollTo(0,0);
}
const friends=()=>home.people.filter(p=>p.kind==="friend");
function people() {
  const group=(kind,label)=> {
    const all=home.people.filter(p=>p.kind===kind);
    return !all.length?"":`<h3>${label}</h3>`+all.map(({name})=>row((kind==="friend"?person(name):address(name))+
      (kind==="in"?btn("accept","Aceitar",name):"")+btn("remove",kind==="in"?"Recusar":kind==="out"?"Cancelar":"Desfazer",name))).join("");
  };
  shell("friends",`<h1>Amigos</h1><form data-form="ask">${field("to","Adicionar pelo endereço",'required placeholder="amigo@postlinux.com"')}${submit("Enviar pedido")}</form>
    <p>Amigos podem ver seu perfil, sua fazenda e os recados no seu mural.</p>${group("in","Pedidos recebidos")}${group("out","Pedidos enviados")}${group("friend","Minhas amizades")}`);
}
async function profile(name) {
  const mine=name===me.name;
  const {account,scraps,total}=await call("wall",{name});
  const a=account.about;
  shell("home",`<h1>${mine?"Oi, ":""}${esc(a.shown||name)}${mine?"!":""}</h1>
    <p>${[address(name),esc(a.pronouns),esc(a.place),esc(a.language)].filter(Boolean).join(" · ")}</p>
    <div class="prose">${esc(a.words)}</div>${a.site?`<a href="${esc(a.site)}" target="_blank" rel="noopener noreferrer">${esc(a.site)}</a>`:""}
    ${row((mine?btn("settings","Editar perfil"):btn("compose","Enviar e-mail",name))+btn("farm","Fazendinha · "+total+" colheitas",name))}
    <h2>Mural de recados</h2><small>Visível aos amigos de ${esc(name)}.</small>
    ${mine?"":`<form data-form="scrap"><input type="hidden" name="to" value="${esc(name)}">${area("body","Novo recado",500)}${submit("Deixar recado")}</form>`}
    ${scraps.map(s=>`<article class="scrap">${row(avatar(s.author)+esc(s.author)+`<small>${date(s.stamp)}</small>`+(mine||s.author===me.name?btn("erase","Apagar",s.id):""))}<div class="prose">${esc(s.body)}</div></article>`).join("")||"<p>Nenhum recado ainda.</p>"}`);
}
function mailboxNav() {
  return row(btn("inbox","Entrada ("+home.unread+")")+btn("sent","Enviados")+btn("compose","Escrever","","primary"));
}
async function mailbox(sent,before=0) {
  const {letters,more}=await call("mailbox",{sent,before});
  shell("inbox",`<h1>${sent?"Enviados":"Caixa de entrada"}</h1>${mailboxNav()}
    ${letters.map(m=>btn("letter",`<span>${m.unread?"● ":""}${sent?"Para ":""}${esc(m.peer)}</span><small>${date(m.stamp)}</small><span>${esc(m.subject)}</span>`,m.id,"letter"+(m.unread?" unread":""))).join("")||"<p>Sem mensagens por aqui.</p>"}
    ${more?btn(sent?"sent":"inbox","Mais antigas",letters.at(-1).id):""}`);
}
async function letter(id) {
  const m=await call("letter",{id});
  home=await call("home");
  shell("inbox",`${mailboxNav()}<h1>${esc(m.subject)}</h1><p>${m.sent?"Para":"De"} ${address(m.peer)} · ${date(m.stamp)}</p>
    <article class="prose">${esc(m.body)}</article>${row(btn("reply",m.sent?"Escrever de novo":"Responder",m.peer)+btn("delete","Excluir",id))}`);
}
function compose(to,subject="") {
  receipt=crypto.randomUUID();
  shell("inbox",`<h1>Novo e-mail</h1><p>Somente entre contas @postlinux.com.</p><form data-form="send">
    ${field("to","Para",'required placeholder="amigo@postlinux.com"',to?address(to):"")}
    ${field("subject","Assunto",'required maxlength="150"',subject.slice(0,150))}${area("body","Mensagem",6000)}
    ${row(submit("Enviar")+btn("inbox","Cancelar"))}</form>`);
}
async function farm(name) {
  const {plots,total,now}=await call("wall",{name});
  const mine=name===me.name;

  shell("farm",`<h1>Fazenda de ${esc(name)}</h1><p>${total} colheitas. ${mine?"Plante milho e volte em um minuto para colher.":"Passeie pelos canteiros."}</p>
    <div class="land">${picture}</div><div id="plots"></div>${btn("visit","Voltar ao perfil",name)}`);
  showPlots(plots,mine,Date.now()-now*1000);
}
function showPlots(plots,mine,offset,guest=false) {
  clearInterval(timer);
  $("plots").innerHTML=plots.map(()=>'<button><span></span><b></b></button>').join("");
  function draw() {
    plots.forEach((end,i)=>{
      const left=end-Math.floor((Date.now()-offset)/1000);
      const label=!end?(mine?"Plantar":"Livre"):left>0?left+" s":mine?"Colher":"Maduro";
      const plot=$("plots").children[i];
      plot.dataset.do=guest?"guest":end?"harvest":"plant";
      plot.dataset.value=i;
      plot.disabled=!mine||left>0;
      plot.firstChild.textContent=!end?"＋":left>0?"🌱":"🌽";
      plot.lastChild.textContent=label;
      plot.setAttribute("aria-label",`Canteiro ${i+1} · ${label}`);
    });
  }
  draw();
  timer=setInterval(draw,1000);
}
// While the server is offline no credentials are collected. Guest crops stay on this browser.
function guest(slot) {
  const key="postlinux.guest-farm";
  const {plots,total}=JSON.parse(localStorage.getItem(key)||"null")||{plots:Array(6).fill(0),total:0};
  const now=Math.floor(Date.now()/1000);
  let basket=Number(total);
  if(slot!==undefined) {
    if(!plots[slot]) plots[slot]=now+60;
    else if(plots[slot]<=now) {plots[slot]=0;basket++;}
    localStorage.setItem(key,JSON.stringify({plots,total:basket}));
  }
  document.querySelector(".access").innerHTML=`<h2>Fazendinha de visita</h2>
    <p>Plante milho e colha em um minuto.</p><div id="plots"></div>
    <small>${basket} colheitas · Salvo só neste navegador</small>
    <p>As contas estão indisponíveis por enquanto. Guarde seu convite para entrar mais tarde.</p>
    ${btn("reload","Tentar entrar de novo")}
    `;
  showPlots(plots,true,0,true);
}
function settings() {
  const a=me.about;
  shell("settings",`<h1>Minha conta</h1><p>${address(me.name)} · desde ${date(me.since)}</p><h2>Perfil</h2>
    <small>Seus amigos podem ver estes dados.</small><form data-form="profile">
    ${[["shown","Nome",80],["place","Cidade",80],["pronouns","Pronomes",40],["language","Idioma",40],["site","Site",200]].map(([k,l,n])=>field(k,l,`maxlength="${n}" ${k==="site"?'type="url"':""}`,a[k])).join("")}
    ${area("words","Sobre mim",2000,a.words)}${submit("Salvar perfil")}</form>
    <details><summary>Trocar senha</summary><form data-form="password">${password("Senha atual")}${password("Nova senha",true)}${submit("Trocar senha")}</form></details>
    <details><summary>Excluir conta</summary><p>Seu endereço não poderá ser usado de novo. As cópias de e-mails dos outros continuam com eles.</p>
    <form data-form="leave">${password()}${submit("Excluir para sempre")}</form></details>`);
}
// What a page in a file of its own needs of this one.
const desk={call,me:()=>me.name,shell:content=>shell("calls",content),btn,submit,row,area,esc,notice,go:(key,v)=>run(()=>go(key,v))};
async function go(key,v="",data={}) {
  if(talking()&&key!=="calls") {
    if(!confirm("Sair daqui encerra a ligação. Sair mesmo assim?")) return;
    await leaveCall();
  }
  if(key==="guest") return guest(+v);
  if(key==="reload") {
    if(invite) history.replaceState(null,"","#convite="+encodeURIComponent(invite));
    return location.reload();
  }
  if(key==="login") return login(v);
  if(key==="exit") {
    try {await api("sessions",undefined,"DELETE");} finally {logout();}
    return;
  }
  if(["join","enter","recover"].includes(key)) {
    if(data.invite?.startsWith("https://postlinux.com/#convite=")) data.invite=data.invite.split("=")[1];
    const path={join:"accounts",enter:"sessions",recover:"recover"}[key];
    return entered(await api(path,data));
  }
  if(key==="copy") {
    await navigator.clipboard.writeText($("recovery").textContent);
    return notice("Código copiado.",true);
  }
  if(key==="profile") {
    me=await api("me",data,"PUT");
    settings();
    return notice("Perfil salvo.",true);
  }
  if(key==="password") {
    await entered(await call("password",data));
    return notice("Senha trocada. As outras sessões foram encerradas.",true);
  }
  if(key==="leave") {
    if(confirm("Apagar a conta e todo o seu correio?")) {
      await api("me",data,"DELETE");
      logout();
    }
    return;
  }
  if(key==="reply") return compose(v,"Re: "+app.querySelector("h1").textContent.replace(/^Re: /,""));
  if(key==="compose") return compose(v);
  if(key==="send") {
    await call("send",{...data,receipt});
    app.querySelector("form").reset();
    await mailbox(true);
    return notice("E-mail enviado.",true);
  }
  if(key==="delete") {
    if(!confirm("Excluir sua cópia?")) return;
    await call("letter",{id:+v},"DELETE");
    return mailbox(false);
  }
  if(key==="letter") return letter(+v);
  if(key==="scrap") {
    await call("scrap",data);
    return profile(data.to);
  }
  if(key==="erase") {
    const name=app.querySelector('[data-do="farm"]').dataset.value;
    await call("scrap",{id:+v},"DELETE");
    return profile(name);
  }
  if(key==="plant"||key==="harvest") {
    await call("farm",{id:+v,action:key});
    return farm(me.name);
  }
  if(key==="farm") return farm(v||me.name);
  if(key==="visit") return profile(v);
  if(["ask","accept","remove"].includes(key)) {
    if(key==="remove"&&!confirm("Remover esta amizade ou pedido?")) return;
    await call("friend",{to:v||data.to,action:key});
    key="friends";
  }
  home=await call("home");
  if(key==="calls") return callsPage(desk,v,data);
  if(key==="federations") return federationsPage({...desk,shell:content=>shell(key,content)},v);
  if(key==="settings") return settings();
  if(key==="friends") return people();
  if(key==="home") return profile(me.name);
  if(key==="sent"||key==="inbox") return mailbox(key==="sent",+v);
}
async function run(fn) {
  if(busy) return;
  busy=true;
  notice();
  app.setAttribute("aria-busy","true");
  try {await fn();}
  catch(e) {notice(e.message);}
  finally {busy=false;app.removeAttribute("aria-busy");}
}
document.addEventListener("click",e=>{
  const b=e.target.closest("[data-do]");
  if(b) run(()=>go(b.dataset.do,b.dataset.value));
});
document.addEventListener("submit",e=>{
  e.preventDefault();
  run(()=>go(e.target.dataset.form,"",Object.fromEntries(new FormData(e.target))));
});
async function start() {
  try {
    const response=await fetch(new URL("door.json",base),{cache:"no-store"});
    config=await response.json();
    if(!/^(https:\/\/(api\.postlinux\.com|[a-z0-9-]+\.trycloudflare\.com)|http:\/\/127\.0\.0\.1:8790)$/.test(config.api)) throw Error();
  } catch {config=null;online(false);}
  try {
    if(!config || (config.api.startsWith("http:") && location.hostname!=="127.0.0.1")) throw Error();
    const state=await api("state");
    if(!state.open||!state.invites) throw Error();
  } catch {
    config=null;
    online(false);
    login();
    return guest();
  }
  login(invite?"join":"enter");
  if(token&&!invite) {
    me=await api("me");
    await go(landing);
  }
}
// An embedded frame must never offer account forms.
if(app && window.top===window.self) run(start);
window.addEventListener("hashchange",()=>{
  const next=new URLSearchParams(location.hash.slice(1)).get("convite");
  if(!next || !config || busy) return;
  history.replaceState(null,"",location.pathname);
  if(me) return notice("Saia primeiro para usar outro convite.");
  invite=next;
  login("join");
});
