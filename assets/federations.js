// Federações: as comunidades do Monolito. Quem está dentro, o que é canônico, o que espera assinatura, a planta de cada um e o
// livro. Aqui só se lê: quem assina é a chave de cada pessoa, no computador dela, com o Canon.
const short=id=>id.slice(0,10);
const size=n=>n>1e6?(n/1e6).toFixed(1).replace(".",",")+" MB":n>1e3?Math.round(n/1e3)+" KB":n+" bytes";
const plural=(n,one,many)=>n+" "+(n===1?one:many);
const when=n=>new Date(n*1000).toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"});

// Retângulos do tamanho de cada coisa, um ao lado do outro: divide o lado maior em duas metades parecidas.
export function rooms(items,x,y,w,h) {
  if(!items.length) return [];
  if(items.length===1) return [{...items[0],x,y,w,h}];
  const all=items.reduce((sum,it)=>sum+it.size,0);
  let first=0,cut=0;
  while(cut<items.length-1&&(cut===0||first+items[cut].size/2<all/2)) first+=items[cut++].size;
  const part=first/all;
  return w>=h
    ?[...rooms(items.slice(0,cut),x,y,w*part,h),...rooms(items.slice(cut),x+w*part,y,w*(1-part),h)]
    :[...rooms(items.slice(0,cut),x,y,w,h*part),...rooms(items.slice(cut),x,y+h*part,w,h*(1-part))];
}
const bySize=items=>items.filter(it=>it.size>0).sort((a,b)=>b.size-a.size);

export async function federationsPage(desk,id="") {
  const {call,shell,btn,esc,row}=desk;
  if(!id) {
    const {federations,key}=await call("federations");
    shell(`<h1>Federações</h1><p>Gente que escreve código junta e decide junta o que é canônico. Cada linha é assinada por quem a escreveu.</p>
      ${federations.map(f=>`<article class="federation">${btn("federations",`<strong>${esc(f.name)}</strong>`,f.id)}
        <p>${esc(f.about)}</p><small>${plural(f.people,"pessoa","pessoas")} · ${plural(f.canon,"projeto canônico","projetos canônicos")} · ${plural(f.lines,"linha","linhas")}${f.mine==="in"?" · você participa":f.mine==="invited"?" · você tem convite":""}</small></article>`).join("")||"<p>Nenhuma ainda.</p>"}
      <h2>${key?"Sua chave":"Entre com a sua chave"}</h2>${key?`<p class="mono">${esc(key)}</p>`:"<p>Sua chave mora no seu Monolito e nunca sai dele. Ligue-a a esta conta uma vez, no terminal:</p><pre>canon enter "+esc(desk.me())+"</pre>"}
      <small>Para fundar uma federação: <span class="mono">canon found Nome</span></small>`);
    return;
  }
  const f=await call("federation",{book:id});
  const c=f.cover;
  const head=`<h1>${esc(c.name)}</h1><p>${esc(c.about)}</p>`;
  const back=row(btn("federations","Todas as federações"));
  if(!f.people) {
    shell(`${head}<p>Só quem participa lê o livro e o código. Peça um convite a alguém de dentro.</p>${back}`);
    return;
  }
  const by=who=>esc(who.called)+(who.for?`, por ${esc(who.for)}`:"");
  const version=v=>`<article class="scrap version">${row(`<strong>${esc(v.project)}</strong><small class="mono">${short(v.id)}</small>`+(v.canon?'<span class="seal">canônico</span>':""))}
    <div class="prose">${esc(v.intent)}</div><small>${by(v.by)} · ${when(v.time)} · ${plural(v.files,"arquivo","arquivos")}, ${size(v.bytes)}</small>
    ${v.yes.length?`<small>Sim de ${v.yes.map(by).join(" e ")}</small>`:""}${v.no.map(n=>`<small>${by(n.by)} disse não: ${esc(n.why)}</small>`).join("")}
    ${v.open?`<pre>canon show ${short(v.id)}\ncanon yes ${short(v.id)}</pre>`:""}</article>`;
  const canon=f.versions.filter(v=>v.canon), open=f.versions.filter(v=>v.open);
  const plan=person=>{
    const projects=bySize((f.plans[person.did]||[]).map(p=>({...p,size:Object.values(p.folders).reduce((a,b)=>a+b,0)})));
    if(!projects.length) return "";
    const drawn=rooms(projects,0,0,600,300).map(p=>{
      const inside=rooms(bySize(Object.entries(p.folders).map(([name,size])=>({name,size}))),p.x+3,p.y+3,Math.max(p.w-6,1),Math.max(p.h-6,1));
      const fits=p.w>p.project.length*9+16&&p.h>26;
      return `<g><title>${esc(p.project)}: ${size(p.size)}</title><rect class="room" x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}"/>
        ${inside.map(r=>`<rect class="part" x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}"><title>${esc(p.project)}/${esc(r.name)}: ${size(r.size)}</title></rect>`).join("")}
        ${fits?`<text x="${p.x+11}" y="${p.y+23}">${esc(p.project)}</text>`:""}</g>`;
    }).join("");
    return `<h3>${esc(person.called)}</h3><svg class="plan" viewBox="0 0 600 300" role="img" aria-label="Planta de ${esc(person.called)}: ${esc(projects.map(p=>p.project).join(", "))}">${drawn}</svg>`;
  };
  const plans=f.people.map(plan).join("");
  const said=line=>{
    const s=line.says, project=f.versions.find(v=>v.id===s.version)?.project||"";
    const words={"begin":()=>"fundou a federação","person.invite":()=>`convidou ${esc(s.called)}`,"person.join":()=>"entrou","person.leave":()=>"saiu",
      "helper.add":()=>`trouxe ${esc(s.called)} para ajudar`,"helper.remove":()=>"dispensou um ajudante","code.sign":()=>`assinou ${esc(s.project)}: ${esc(s.intent)}`,
      "code.yes":()=>`disse sim a ${esc(project)}`,"code.no":()=>`disse não a ${esc(project)}: ${esc(s.why)}`,"say":()=>esc(s.words),
      "law.change":()=>`propôs mudar a lei: ${esc(s.why)}`,"law.yes":()=>"assinou a mudança da lei"}[line.kind];
    return `<li><small class="mono" title="Cada elo guarda o anterior">${line.n} · ${line.head.slice(0,8)}</small><span><strong>${by(line.by)}</strong> ${words?words():esc(line.kind)}</span><small>${when(line.time)}</small></li>`;
  };
  shell(`${head}<div class="row">${f.people.map(p=>p.account?btn("visit",esc(p.called),p.account,"person"):`<span>${esc(p.called)}</span>`).join("")}</div>
    ${c.mine==="invited"?`<p>Você tem um convite. Para entrar, no terminal:</p><pre>canon join "${esc(c.name)}"</pre>`:""}
    ${open.length?`<h2>Esperando assinatura</h2>${open.map(version).join("")}`:""}
    <h2>Canônico</h2>${canon.map(version).join("")||"<p>Nada ainda. Um código é canônico quando duas pessoas o assinam.</p>"}
    ${plans?`<h2>A planta de cada um</h2>${plans}`:""}
    <h2>O livro</h2><small>Cada elo guarda o anterior. Mude uma letra e todos os seguintes mudam.</small><ol class="book">${f.said.map(said).join("")}</ol>${back}`);
}
