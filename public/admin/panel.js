"use strict";
const el = id => document.getElementById(id);
const fmt = n => Number(n).toLocaleString("es-EC");
const money = cents => (cents / 100).toLocaleString("es-EC", {style:"currency",currency:"USD"});
const rate = (value,total) => total ? (100*value/total).toLocaleString("es-EC",{maximumFractionDigits:1})+" %" : "—";
const date = day => day.slice(8)+"/"+day.slice(5,7);
let range="7", timer, current, previous="";

function node(tag,text,cls) {
  const item=document.createElement(tag);
  if (text!==undefined) item.textContent=text;
  if (cls) item.className=cls;
  return item;
}
function table(id,headers,rows) {
  const t=node("table"), head=t.createTHead().insertRow(), body=t.createTBody();
  for (const name of headers) head.append(node("th",name));
  for (const values of rows) {
    const tr=body.insertRow();
    values.forEach((v,i)=>{
      const cell=tr.insertCell();
      cell.dataset.label=headers[i];
      cell.append(v);
    });
  }
  el(id).replaceChildren(rows.length?t:node("p","Todavía no hay actividad en este período."));
}
function card(title,value,detail) {
  const box=node("div",undefined,"stat");
  box.append(node("p",title),node("span",value,"number"),node("small",detail));
  return box;
}
function metric(value,title) {
  const box=node("div");
  box.append(node("span",value,"number"),node("small",title));
  return box;
}
function chart(data) {
  const lookup=new Map(data.daily.map(row=>[row.day,row]));
  const start=range==="all"?data.daily[0]?.day||data.today:data.from;
  const days=[];
  for(let d=Date.parse(start);d<=Date.parse(data.today);d+=86400000) {
    const day=new Date(d).toISOString().slice(0,10);
    days.push(lookup.get(day)||{day,visits:0,players:0,plays:0,wins:0});
  }
  table("daily",["Fecha","Visitas","Jugadores","Partidas","Victorias"],
    [...days].reverse().map(d=>[d.day,fmt(d.visits),fmt(d.players),fmt(d.plays),fmt(d.wins)]));
  const ns="http://www.w3.org/2000/svg", svg=document.createElementNS(ns,"svg");
  const width=Math.max(el("chart").clientWidth,250), height=205;
  svg.setAttribute("viewBox","0 0 "+width+" 235");
  svg.setAttribute("aria-label","Visitas y jugadores por día. Cifras en la tabla desplegable.");
  svg.setAttribute("role","img");
  function draw(tag,attrs,text) {
    const part=document.createElementNS(ns,tag);
    for(const [k,v] of Object.entries(attrs)) part.setAttribute(k,v);
    if(text!==undefined)part.textContent=text;
    svg.append(part);
    return part;
  }
  const max=days.reduce((v,d)=>Math.max(v,d.visits,d.players),4);
  const step=10**Math.max(0,Math.floor(Math.log10(max/4)));
  const top=4*step*Math.ceil(max/(step*4));
  const left=fmt(top).length*8+12, span=width-left-20;
  const x=i=>left+(days.length===1?span/2:span*i/(days.length-1));
  const y=n=>height-(height-15)*n/top;
  const label={fill:"#546683","font-size":12};
  for(let i=0;i<=4;i++){
    const v=top*i/4;
    draw("line",{x1:left,x2:width-15,y1:y(v),y2:y(v),stroke:"#e0e7f2"});
    draw("text",{...label,x:left-8,y:y(v)+4,"text-anchor":"end"},fmt(v));
  }
  const ticks=Math.min(days.length,Math.max(2,Math.floor(span/54)));
  for(let i=0;i<ticks;i++){
    const index=Math.round(i*(days.length-1)/Math.max(1,ticks-1));
    draw("text",{...label,x:x(index),y:227,"text-anchor":"middle"},date(days[index].day));
  }
  for (const [key,color] of [["visits","#295ad6"],["players","#008673"]]) {
    const points=days.map((d,i)=>x(i)+","+y(d[key])).join(" ");
    draw("polyline",{points,stroke:color,"stroke-width":3,"stroke-linejoin":"round",fill:"none"});
    if(days.length<=31)days.forEach((d,i)=>{
      const dot=draw("circle",{cx:x(i),cy:y(d[key]),r:days.length<=7?4:2.5,fill:color});
      const tip=document.createElementNS(ns,"title");
      tip.textContent=d.day+" · "+fmt(d.visits)+" visitas · "+fmt(d.players)+" jugadores";
      dot.append(tip);
    });
  }
  el("chart").replaceChildren(svg);
}
function render(data) {
  const s=data.summary;
  el("numbers").replaceChildren(
    card("Visitas",fmt(s.visits),fmt(s.today)+" visitas hoy"),
    card("Jugadores únicos",fmt(s.players),fmt(s.visitors)+" visitantes únicos"),
    card("Partidas",fmt(s.plays),fmt(s.wins)+" victorias"),
    card("Recaudación bruta",money(s.cents),fmt(s.founders)+" aportantes únicos"));
  chart(data);
  el("journey").replaceChildren();
  for (const [name,n] of [["Visitantes únicos",s.visitors],["Jugadores únicos",s.players],
    ["Abrieron Apoyar",s.support],["Pagos iniciados",s.checkouts],["Aportes confirmados",s.payments]]) {
    const pair=node("div",undefined,"pair");
    pair.append(node("span",name),node("b",fmt(n)));
    el("journey").append(pair);
  }
  el("rates").replaceChildren(metric(rate(s.starters,s.visitors),"Visitantes que jugaron"),
    metric(rate(s.converted,s.visitors),"Visitantes que aportaron"));
  table("origins",["Origen","Clics","Iniciaron","Aportaron","Tasa"],
    [["map","Mapa"],["play","Partida"]].map(([key,label])=>{
      const {visitors=0,initiated=0,converted=0}=data.supportOrigins?.find(row=>row.origin===key) ?? {};
      return [label,fmt(visitors),fmt(initiated),fmt(converted),rate(converted,visitors)];
    }));
  const sharing=data.sharing;
  el("sharing").replaceChildren(
    metric(fmt(sharing.shared),"Compartieron"),
    metric(fmt(sharing.copied),"Copiaron el enlace"),
    metric(fmt(sharing.arrivals),"Llegaron por el enlace"),
    metric(fmt(sharing.players),"Jugaron desde el enlace"));
  const worlds=["Quilotoa","Pailón del Diablo","Cotopaxi"].map((name,i)=>({
    name,i,players:0,plays:0,wins:0,completions:0,...data.worlds.find(w=>w.world===i)
  })).sort((a,b)=>b.plays-a.plays);
  el("ranking").replaceChildren(...worlds.map(w=>{
    const box=node("div",undefined,"world"), body=node("div"), bar=node("progress");
    bar.max=w.players||1;
    bar.value=w.completions;
    bar.setAttribute("aria-label","Jugadores que completaron "+w.name);
    body.append(node("h3",w.name),node("p",fmt(w.plays)+" partidas · "+fmt(w.wins)+" victorias"),
      bar,node("strong",rate(w.completions,w.players)+" · "+fmt(w.completions)+" de "+fmt(w.players)));
    box.append(node("div",undefined,"island w"+w.i),body);
    return box;
  }));
  table("campaigns",["Campaña","Visitas","Jugadores","Partidas","Victorias","Aportes","Ingresos"],data.campaigns.map(c=>{
    const name=node("div",c.unknown?"Sin atribución":c.campaign||"Sin campaña");
    if(!c.unknown)name.append(node("small",c.source||"Directo o sin fuente"));
    return [name,fmt(c.visits),fmt(c.players),fmt(c.plays),fmt(c.wins),fmt(c.payments),money(c.cents)];
  }));
  el("payments").replaceChildren(metric(fmt(s.payments),"Aportes"),metric(fmt(s.sent),"Correos aceptados"),
    metric(fmt(s.payments-s.sent),"Pendientes de envío"),metric(s.payments?money(s.cents/s.payments):"—","Aporte medio"));
  el("legacy").textContent=data.legacy?"Los registros antiguos de juego solo conservan la fecha UTC. Los nuevos usan la fecha de Quito.":"";
}
async function request(action,fields={},signal) {
  const response=await fetch("api.php",{method:"POST",cache:"no-store",signal,
    headers:{"Content-Type":"application/json","X-Huma-Admin":"1"},body:JSON.stringify({action,...fields})});
  if(response.status===401) {
    const setup=!!(await response.json()).setup;
    el("first").hidden=!setup;
    el("login").elements.code.disabled=!setup;
    el("login").elements.code.required=setup;
    el("passLabel").textContent=setup?"Crea una contraseña (mínimo 12 caracteres)":"Contraseña";
    el("login").elements.password.autocomplete=setup?"new-password":"current-password";
    el("login").elements.password.minLength=setup?12:1;
    el("login").querySelector(".primary").textContent=setup?"Activar y entrar →":"Entrar al panel →";
  }
  if(!response.ok) throw new Error(String(response.status));
  return response.json();
}
function hidePanel() {
  clearTimeout(timer);
  current?.abort();
  el("dashboard").hidden=true;
  el("access").hidden=false;
  previous="";
  for(const id of ["numbers","chart","daily","journey","origins","sharing","ranking","campaigns","payments","rates","updated"]) el(id).replaceChildren();
}
async function refresh() {
  clearTimeout(timer);
  current?.abort();
  const ctrl=current=new AbortController();
  const timeout=setTimeout(()=>ctrl.abort(),15000);
  try {
    const {at,...data}=await request("stats",{range},ctrl.signal);
    if(ctrl!==current)return;
    el("access").hidden=true;
    el("dashboard").hidden=false;
    el("error").hidden=true;
    const snapshot=JSON.stringify(data);
    if(snapshot!==previous){render(data);previous=snapshot;}
    el("live").textContent="En vivo";
    el("updated").textContent=new Date(at*1000).toLocaleTimeString("es-EC",{timeZone:"America/Guayaquil",hour12:false})+
      " · "+fmt(data.summary.recent)+" con actividad en 5 min";
  } catch(e) {
    if(ctrl!==current)return;
    if(e.message==="401"){hidePanel();return;}
    const msg=el("dashboard").hidden?el("notice"):el("error");
    msg.textContent="No se pudo actualizar. Comprueba la conexión e inténtalo de nuevo.";
    msg.hidden=false;
    el("live").textContent="Sin conexión";
  } finally {
    clearTimeout(timeout);
    if(current===ctrl&&!document.hidden&&!el("dashboard").hidden)timer=setTimeout(refresh,10000);
  }
}
el("login").onsubmit=async e=>{
  e.preventDefault();
  const form=e.currentTarget;
  form.querySelector("button").disabled=true;
  el("notice").textContent="";
  current?.abort();
  current=null;
  try {
    await request("login",Object.fromEntries(new FormData(form)));
    form.reset();
    el("first").hidden=true;
    form.elements.code.disabled=true;
    form.elements.password.autocomplete="current-password";
    el("passLabel").textContent="Contraseña";
    form.querySelector("button").textContent="Entrar al panel →";
    await refresh();
  } catch(e) {
    el("notice").textContent=e.message==="429"?"Demasiados intentos. Espera 10 minutos.":
      e.message==="401"?"Revisa tus datos de acceso.":e.message==="422"?"Usa una contraseña distinta del código, de 12 a 72 bytes.":"No se pudo iniciar sesión. Inténtalo de nuevo.";
  } finally {form.querySelector("button").disabled=false;}
};
el("logout").onclick=async()=>{
  hidePanel();
  current=null;
  try { await request("logout"); } catch {el("notice").textContent="No se confirmó el cierre de sesión. Vuelve a conectarte y cierra la sesión.";}
};
el("refresh").onclick=refresh;
for(const button of el("period").children)button.onclick=()=>{
  range=button.dataset.range;
  for(const item of el("period").children)item.setAttribute("aria-pressed",String(item===button));
  refresh();
};
document.addEventListener("visibilitychange",()=>{
  if(document.hidden)clearTimeout(timer);
  else if(!el("dashboard").hidden)refresh();
});
window.addEventListener("pageshow",e=>{if(e.persisted)refresh();});
window.addEventListener("resize",()=>{if(previous&&!el("dashboard").hidden)chart(JSON.parse(previous));});
refresh();
