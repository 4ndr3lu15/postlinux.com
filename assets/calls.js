// Ligar: escolher um horário livre do André, ver o que foi marcado e, na hora, a ligação.
// Som e imagem vão direto de um computador ao outro (WebRTC). O servidor só leva as duas cartas que apresentam um ao outro.
const STATE={asked:"Esperando o sim do André",confirmed:"Confirmada",declined:"André não pode nesse horário",cancelled:"Cancelada",past:"Já foi",missed:"Ficou sem resposta"};
const day=new Intl.DateTimeFormat("pt-BR",{weekday:"long",day:"numeric",month:"long"});
const hour=new Intl.DateTimeFormat("pt-BR",{hour:"2-digit",minute:"2-digit"});
const wait=ms=>new Promise(done=>setTimeout(done,ms));
const when=at=>{const d=new Date(at*1000); return `${day.format(d)}, ${hour.format(d)}`;};
let live=null, timer;

export const talking=()=>!!live;

// Ends the call here and lets go of the camera, wherever the page was in it.
export async function leaveCall() {
  clearTimeout(timer);
  const old=live;
  live=null;
  if(!old) return;
  old.pc?.close();
  old.mine?.getTracks().forEach(track=>track.stop());
  try { await old.desk.call("ring",{call:old.id},"DELETE"); } catch { /* the server forgets it by itself */ }
}
addEventListener("pagehide",()=>{ live?.pc?.close(); });

export async function callsPage(desk,v="",data={}) {
  clearTimeout(timer);
  const [what,id]=v.split(":");
  if(live&&!["leave","mic","camera"].includes(what)) return;
  if(what==="ask"||data.topic!==undefined) {
    const {state}=await desk.call("calls",{start:Number(data.start),topic:data.topic});
    await show(desk);
    return desk.notice(state==="confirmed"?"Ligação marcada.":"Pedido enviado. Você recebe a resposta por e-mail aqui no Post Linux.",true);
  }
  if(what==="cancel") {
    if(!confirm("Cancelar esta ligação?")) return;
    await desk.call("calls",{call:id},"DELETE");
    return show(desk);
  }
  if(what==="enter") return enter(desk,id);
  if(what==="leave") { await leaveCall(); return show(desk); }
  if(what==="mic"||what==="camera") return turn(what);
  return show(desk,what==="at"?Number(id):0);
}

async function show(desk,chosen=0) {
  const {btn,esc,row}=desk;
  const page=await desk.call("calls");
  const open=c=>c.state==="confirmed"&&page.now>=c.start-page.early&&page.now<=c.until+page.late;
  const coming=page.mine.filter(c=>["asked","confirmed"].includes(c.state)).sort((a,b)=>a.start-b.start);
  const before=page.mine.filter(c=>!["asked","confirmed"].includes(c.state)).slice(0,5);
  const line=c=>`<article class="scrap">${row(`<strong>${esc(when(c.start))}</strong><small>${STATE[c.state]||""}</small>`)}<div class="prose">${esc(c.topic)}</div>
    ${["asked","confirmed"].includes(c.state)?row((open(c)?btn("calls","Entrar na ligação","enter:"+c.id,"primary"):"")+btn("calls","Cancelar","cancel:"+c.id)):""}</article>`;
  const days=new Map();
  for(const at of page.free) { const name=day.format(new Date(at*1000)); days.set(name,[...(days.get(name)||[]),at]); }
  const times=[...days].map(([name,all])=>`<h3>${esc(name)}</h3><div class="times">${all.map(at=>btn("calls",hour.format(new Date(at*1000)),"at:"+at,at===chosen?"time chosen":"time")).join("")}</div>`).join("");
  desk.shell(`<h1>Ligar para o André</h1>
    ${coming.length?`<h2>Marcadas</h2>${coming.map(line).join("")}<small>A sala abre cinco minutos antes.</small>`:""}
    ${chosen?`<h2>${esc(when(chosen))}</h2><form data-form="calls"><input type="hidden" name="start" value="${chosen}">
      ${desk.area("topic","Sobre o que vamos conversar?",200)}${row(desk.submit(page.how==="book"?"Marcar":"Pedir este horário")+btn("calls","Escolher outro"))}</form>`:""}
    <h2>Horários livres</h2><small>Meia hora de conversa, no horário do seu computador (${esc(Intl.DateTimeFormat().resolvedOptions().timeZone)}).</small>
    ${times||"<p>Nenhum horário livre por agora. Volte outro dia ou mande um e-mail.</p>"}
    ${before.length?`<h2>Antes</h2>${before.map(line).join("")}`:""}`);
  // the door opens, and an answer comes, while the page is open
  const next=coming.length?Math.min(...coming.map(c=>c.state==="asked"||open(c)?60:Math.max(5,c.start-page.early-page.now+1))):0;
  if(next&&!chosen&&next<86400) timer=setTimeout(()=>{ if(!live&&document.querySelector(".times, .scrap")) desk.go("calls"); },Math.min(next,60)*1000);
}

async function enter(desk,id) {
  if(live) return;
  const page=await desk.call("calls");
  const call=page.mine.find(c=>c.id===id);
  if(!call) return show(desk);
  const me=live={desk,id};
  const {btn,row,esc}=desk;
  desk.shell(`<h1>André</h1><p id="line" role="status">Abrindo o microfone e a câmera…</p>
    <div class="faces"><video id="they" autoplay playsinline></video><video id="mine" autoplay playsinline muted></video></div>
    ${row(btn("calls","Desligar microfone","mic")+btn("calls","Desligar câmera","camera")+btn("calls","Encerrar","leave","primary"))}
    <p>${esc(call.topic)}</p>`);
  // the call goes on by itself; the page's buttons stay free
  meet(me,page.ice).catch(async e=>{
    if(live!==me) return;
    await leaveCall();
    await show(desk).catch(()=>{});
    desk.notice(e.message);
  });
}
const say=text=>{ const line=document.getElementById("line"); if(line) line.textContent=text; };

async function meet(me,iceServers) {
  const media=navigator.mediaDevices;
  if(!media||!window.RTCPeerConnection) throw Error("Este navegador não faz ligações.");
  const ask=video=>media.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video});
  let mine;
  try { mine=await ask({width:{ideal:960},height:{ideal:540}}); }
  catch {
    try { mine=await ask(false); say("Sem câmera. Ligando só com a voz…"); }
    catch { throw Error("Libere o microfone para este site e entre de novo."); }
  }
  if(live!==me) return mine.getTracks().forEach(track=>track.stop());
  me.mine=mine;
  document.getElementById("mine").srcObject=mine;
  for(;;) {
    const ended=await talk(me,iceServers);
    if(live!==me) return;
    if(ended==="over") throw Error("A ligação terminou.");
    say("A conexão caiu. Chamando de novo…");
    await wait(1500);
  }
}

// One try, from the ringing to the end of the line. Says how it ended.
async function talk(me,iceServers) {
  const pc=me.pc=new RTCPeerConnection({iceServers,bundlePolicy:"max-bundle"});
  const they=document.getElementById("they");
  pc.ontrack=e=>{ they.srcObject=e.streams[0]; };
  me.mine.getTracks().forEach(track=>pc.addTrack(track,me.mine));
  if(!me.mine.getVideoTracks().length) pc.addTransceiver("video",{direction:"recvonly"});
  await pc.setLocalDescription();
  // every way to reach this computer goes in one letter; a network that never finishes looking has four seconds
  await Promise.race([wait(4000),new Promise(done=>{
    if(pc.iceGatheringState==="complete") done();
    pc.addEventListener("icegatheringstatechange",()=>pc.iceGatheringState==="complete"&&done());
  })]);
  if(live!==me) return "over";
  const ring=offer=>me.desk.call("ring",{call:me.id,offer});
  await ring(pc.localDescription.sdp);
  say("Chamando o André…");
  for(;;) {
    await wait(2000);
    if(live!==me) return "over";
    const {answer,open}=await ring("");
    if(answer) { await pc.setRemoteDescription({type:"answer",sdp:answer}); break; }
    if(!open) throw Error("André não pode atender agora. Tente de novo daqui a pouco ou mande um e-mail.");
  }
  say("Conectando…");
  const from=Date.now();
  let met=0, gone=0;
  for(;;) {
    await wait(1000);
    if(live!==me) return "over";
    const state=pc.connectionState;
    if(state==="connected") {
      met||=Date.now(); gone=0;
      const s=Math.floor((Date.now()-met)/1000);
      say(`Conversando há ${Math.floor(s/60)}:${String(s%60).padStart(2,"0")}`);
      continue;
    }
    if(!met&&(state==="failed"||Date.now()-from>25000)) throw Error("Os dois computadores não se encontraram. Tente em outra rede, como a do celular.");
    if(met) {
      gone||=Date.now();
      if(state==="closed") return "over";
      // hanging up takes the letters away: that is an end, and not a cut line
      const {open}=await ring("").catch(()=>({open:true}));
      if(!open) return "over";
      if(state==="failed"||Date.now()-gone>8000) { pc.close(); return "cut"; }
    }
  }
}

function turn(what) {
  const track=what==="mic"?live?.mine?.getAudioTracks()[0]:live?.mine?.getVideoTracks()[0];
  if(!track) return;
  track.enabled=!track.enabled;
  const button=document.querySelector(`[data-value="${what}"]`);
  if(button) button.textContent=(track.enabled?"Desligar ":"Ligar ")+(what==="mic"?"microfone":"câmera");
}
