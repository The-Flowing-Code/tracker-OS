/* ── Tareas: todo en una sola lista (Angie, 29/11/2026) ─────────────────────
   De las llamadas del 27/11 con Ash y con Agus: «que ticket y la lista y todo
   quede en un solo lugar, y que la chica me pueda pedir aprobaciones de una
   forma un poco más ordenada». Lo pendiente de una persona estaba en tres
   lugares que no se hablaban: los tickets (Panel 360 › Tickets), el Plan de
   cada cliente (la ruta por etapa, js/etapas-csm.js) y lo que le falta para
   lanzar (Pipeline › Lista, js/lista-lanzamientos.js). Angie eligió juntar los
   tres («También lo de lanzar»).

   Esta vista no guarda nada propio: lee lo que ya existe y, al tocar, usa las
   mismas funciones de cada lugar (ticketEditarModal, csmTildar, lz2Completar,
   lzOkModal). Así un tilde acá es el mismo tilde que en la ficha.

   «Pedir aprobación» reemplaza el ticket que Ash cargaba a mano para que Angie
   apruebe estáticos, un video o una landing: queda una tarea «Esperando
   aprobación» a nombre de Angie, que cae en Bandeja › Para aprobar (la misma
   que el OK de lanzamiento) y le avisa por WhatsApp. Aprobar es pasarla a
   Revisada, como cualquier tarea: a quien la pidió le llega la luz verde.

   Solo declaraciones: todo lo de la app (DB, S, SB, esc, save…) se usa recién
   al correr (lo controla tests/modulos.test.js). */

var TU_QUE=['Estáticos','Video','Landing','Mensajes o bot','Campaña','Otro'];

function tuFiltro(){ return (typeof S==='object' && S && S.tuFiltro)||'mias'; }
function tuSetFiltro(v){ S.tuFiltro=v; if(typeof showTickets==='function') showTickets(); }

/* Las tareas del Plan no tienen persona, tienen rol: «Mías» es el rol de quien
   mira. El CSM entra con su cartera; el resto del equipo es Delivery. */
function _tuMiQuien(){ return (typeof soloCartera==='function' && soloCartera())?'csm':'delivery'; }

/* Por lanzar: cliente (no prospecto), con etapa antes de Recurrente y sin
   campañas prendidas. El mismo criterio de «ya lanzó» que la Lista. */
function _tuPorLanzar(c){
  if(!c || c.archived) return false;
  if(typeof esProspecto==='function' && esProspecto(c)) return false;
  var e=(typeof csmEtapaActual==='function')?csmEtapaActual(c):null;
  if(!e || e.k==='recurrente') return false;
  try{ if(typeof _yaLanzo==='function' && _yaLanzo(c)) return false; }catch(x){}
  return true;
}

function _tuTexto(s){ return String(s||'').toLowerCase(); }

/* Junta, por cliente, lo pendiente de los tres lugares. */
function tuDatos(){
  var mias=(tuFiltro()==='mias'), rol=_tuMiQuien();
  var q=_tuTexto(S.tkBuscar).trim();
  var porCli={};
  var de=function(c){
    var k=String(c.id);
    if(!porCli[k]) porCli[k]={c:c, tickets:[], plan:[], lanzar:null, vencidos:0};
    return porCli[k];
  };
  var ahora=new Date();

  // Tickets: los mismos que la lista de Tickets (respeta la cartera del CSM).
  var rows=(typeof _ticketRows==='function')?_ticketRows():[];
  rows.forEach(function(r){
    var t=r.t, c=r.c;
    if(!c || c.archived || !t || t.done || t.deleted || t.archivada || t.archived) return;
    // Un pedido de aprobación no está delegado, pero es un pendiente de alguien.
    if(!t.delegated && t.estado!=='revision') return;
    if(mias && !(typeof _tkEsMio==='function' && _tkEsMio(t))
       && !(t.estado==='revision' && typeof soyYo==='function' && soyYo(t.aprobador||''))) return;
    var g=de(c); g.tickets.push(t);
    var fin=(typeof _dueEnd==='function')?_dueEnd(t.due):null;
    if(fin && fin<ahora) g.vencidos++;
  });

  (DB.clients||[]).forEach(function(c){
    if(!c || c.archived) return;
    if(typeof esProspecto==='function' && esProspecto(c)) return;
    if(typeof soloCartera==='function' && soloCartera()
       && typeof esDeMiCartera==='function' && !esDeMiCartera(c)) return;
    var lanzar=_tuPorLanzar(c);
    // Lo que falta para lanzar: una fila por cliente, con sus chips.
    if(lanzar && typeof _lzReq==='function' && (!mias || rol==='delivery')){
      var r=_lzReq(c);
      var ok=(typeof _lzOkTarea==='function')?_lzOkTarea(c):null;
      var aprobado=ok && (ok.done || ok.estado==='revisada' || ok.estado==='finalizada');
      if(!aprobado) de(c).lanzar={req:r, ok:ok};
    }
    // El Plan: las tareas de la etapa en la que está, sin hacer. Las del cliente
    // y las que arranca Claude solo no son de nadie del equipo.
    var et=(typeof csmEtapaActual==='function')?csmEtapaActual(c):null;
    if(!et) return;
    (et.tareas||[]).forEach(function(t){
      if(t.quien==='cliente' || t.quien==='claude') return;
      if(mias && t.quien!==rol) return;
      // Las que también son columnas de la Lista ya van en la fila «Para lanzar».
      if(lanzar && typeof LZ_RUTA==='object' && LZ_RUTA[t.id]) return;
      var st=(typeof csmTareaEstado==='function')?csmTareaEstado(c, t, et, ahora):{ok:false};
      if(st.ok) return;
      de(c).plan.push({t:t, et:et});
    });
  });

  var out=Object.keys(porCli).map(function(k){ return porCli[k]; }).filter(function(g){
    return g.tickets.length || g.plan.length || g.lanzar;
  });
  if(q){
    out=out.map(function(g){
      if(_tuTexto(g.c.name).indexOf(q)>=0) return g;
      var h={c:g.c, vencidos:g.vencidos,
        tickets:g.tickets.filter(function(t){ return (_tuTexto(t.text)+' '+_tuTexto(t.ticket)).indexOf(q)>=0; }),
        plan:g.plan.filter(function(x){ return _tuTexto(x.t.t).indexOf(q)>=0; }),
        lanzar:(g.lanzar && 'lanzar'.indexOf(q)>=0)?g.lanzar:null};
      return h;
    }).filter(function(g){ return g.tickets.length || g.plan.length || g.lanzar; });
  }
  // Primero los que tienen algo vencido, después los que tienen más cosas.
  out.sort(function(a,b){
    return (b.vencidos-a.vencidos)
      || ((b.tickets.length+b.plan.length+(b.lanzar?1:0))-(a.tickets.length+a.plan.length+(a.lanzar?1:0)))
      || String(a.c.name||'').localeCompare(String(b.c.name||''));
  });
  return out;
}

function _tuChip(txt, tipo){
  return '<span class="tu-chip tu-'+tipo+'">'+esc(txt)+'</span>';
}

function _tuFilaTicket(c, t){
  var fin=(typeof _dueEnd==='function')?_dueEnd(t.due):null, ahora=new Date();
  var venc=t.due?(fin&&fin<ahora?('vencida '+_tkDiasTxt(fin)):('vence '+_tkDiasTxt(fin))):'sin fecha';
  var col=(fin&&fin<ahora)?'var(--redx)':(t.due?'var(--amberx)':'var(--text3)');
  var quien=(typeof personaNombre==='function' && t.responsible)?personaNombre(t.responsible):(String(t.responsible||'').split('@')[0]||'sin asignar');
  var esp=(t.estado==='revision');
  return '<div class="tu-fila" onclick="ticketEditarModal('+c.id+','+t.id+')">'
    +'<span class="tu-ck tu-ck-no" aria-hidden="true"></span>'
    +_tuChip(esp?'Aprobación':('Ticket '+(t.ticket||'')), esp?'ap':'tk')
    +'<span class="tu-txt">'+esc(String(t.text||'').slice(0,160))+'</span>'
    +'<span class="tu-meta">'+esc(quien)+'</span>'
    +(esp?'<span class="tu-meta" style="color:var(--amberx)">esperando OK</span>'
         :'<span class="tu-meta" style="color:'+col+'">'+esc(venc)+'</span>')
  +'</div>';
}

function _tuFilaPlan(c, x){
  var t=x.t;
  return '<div class="tu-fila">'
    +'<button type="button" class="tu-ck" title="Marcar como hecha" aria-label="Marcar como hecha" '
      +'onclick="event.stopPropagation();csmTildar('+c.id+',\''+esc(t.id)+'\',true);showTickets()"></button>'
    +_tuChip('Plan · '+x.et.n, 'pl')
    +'<span class="tu-txt">'+esc(t.t)+'</span>'
    +'<span class="tu-meta">'+esc((typeof CSM_QUIEN==='object' && CSM_QUIEN[t.quien])||t.quien||'')+'</span>'
    +(t.cada?'<span class="tu-meta">cada '+esc(t.cada)+'</span>':'')
  +'</div>';
}

function _tuFilaLanzar(c, L){
  var r=L.req, listo=!r.faltan.length, id=String(c.id).replace(/'/g,'');
  var falta=listo?'Está todo: falta el OK de Angie'
    :('Falta: '+r.faltan.map(function(x){ return x.l; }).join(', '));
  var boton;
  if(listo && L.ok && L.ok.estado==='revision')
    boton='<button class="btn btn-sm" onclick="event.stopPropagation();ticketEditarModal('+c.id+','+L.ok.id+')">Esperando OK</button>';
  else if(listo)
    boton='<button class="btn btn-sm btn-primary" onclick="event.stopPropagation();lzOkModal(\''+id+'\')">Pedir OK</button>';
  else
    boton='<button class="btn btn-sm" onclick="event.stopPropagation();lz2Completar(\''+id+'\')">Completar</button>';
  return '<div class="tu-fila">'
    +'<span class="tu-ck tu-ck-no" aria-hidden="true"></span>'
    +_tuChip('Para lanzar · '+r.hechas+' de '+r.total, 'lz')
    +'<span class="tu-txt">'+esc(falta)+'</span>'
    +boton
  +'</div>';
}

function tuHtml(){
  var gs=tuDatos(), f=tuFiltro();
  var n=gs.reduce(function(a,g){ return a+g.tickets.length+g.plan.length+(g.lanzar?1:0); }, 0);
  var pill=function(k,l){ return '<button class="tu-p'+(f===k?' on':'')+'" onclick="tuSetFiltro(\''+k+'\')">'+l+'</button>'; };
  var cab='<div class="tu-ctrl">'
    +_tkSelectorVistaHtml()
    +'<div class="tu-ps">'+pill('mias','Mías')+pill('todo','Todo el equipo')+'</div>'
    +'<span style="font-size:12px;color:var(--text3)">'+n+' pendiente'+(n===1?'':'s')+'</span>'
    +'<input id="tk-buscar" type="search" autocomplete="off" placeholder="Buscar cliente o tarea" '
      +'value="'+esc(S.tkBuscar||'')+'" oninput="tkBuscar(this.value)" aria-label="Buscar tareas" class="tu-q">'
    +'<span style="flex:1"></span>'
    +'<button class="btn btn-sm btn-primary" onclick="apModal()">Pedir aprobación</button>'
  +'</div>';
  if(!gs.length) return cab+'<div class="tu-vacio">'
    +(f==='mias'?'No tenés nada pendiente. Mirá «Todo el equipo» para ver lo del resto.':'No hay nada pendiente.')+'</div>';
  return cab+gs.map(function(g){
    var c=g.c, et=(typeof csmEtapaActual==='function')?csmEtapaActual(c):null;
    return '<div class="tu-g">'
      +'<div class="tu-gt"><b onclick="fichaCliente('+c.id+')">'+esc(c.name||'')+'</b>'
        +(et?'<span>'+esc(et.n)+'</span>':'')
        +(g.vencidos?'<span style="color:var(--redx)">'+g.vencidos+' vencido'+(g.vencidos===1?'':'s')+'</span>':'')
        +'<span style="flex:1"></span>'
        +'<button class="tu-mini" onclick="apModal(\''+String(c.id).replace(/'/g,'')+'\')">Pedir aprobación</button>'
      +'</div>'
      +(g.lanzar?_tuFilaLanzar(c, g.lanzar):'')
      +g.tickets.map(function(t){ return _tuFilaTicket(c, t); }).join('')
      +g.plan.map(function(x){ return _tuFilaPlan(c, x); }).join('')
    +'</div>';
  }).join('');
}

/* ── Pedir aprobación ─────────────────────────────────────────────────────── */
function apModal(clientId){
  var cs=(DB.clients||[]).filter(function(c){ return c && !c.archived; })
    .sort(function(a,b){ return String(a.name||'').localeCompare(String(b.name||'')); });
  var inp='width:100%;padding:8px 11px;border-radius:var(--radius);border:1px solid var(--border2);'
    +'background:var(--bg3);color:var(--text);font-size:12.5px;font-family:var(--font);box-sizing:border-box';
  var lab=function(t){ return '<div style="font-size:11px;color:var(--text3);text-transform:uppercase;letter-spacing:.06em;margin-bottom:4px">'+t+'</div>'; };
  document.getElementById('modal-root').innerHTML=''
    +'<div class="modal-overlay" onclick="if(event.target===this)closeModal()">'
    +'<div class="modal" style="max-width:520px;width:92%">'
    +'<div style="font-size:15px;font-weight:600;color:var(--strong);margin-bottom:4px">Pedir aprobación</div>'
    +'<div style="font-size:11.5px;color:var(--text3);margin-bottom:14px;line-height:1.55">Le llega a Angie a la Bandeja y por WhatsApp. Cuando lo aprueba, te llega la luz verde.</div>'
    +'<div style="display:flex;flex-direction:column;gap:12px">'
      +'<div>'+lab('Cliente')+'<select id="ap-cli" style="'+inp+'"><option value="">Elegí el cliente</option>'
        +cs.map(function(c){ return '<option value="'+esc(String(c.id))+'"'+(String(c.id)===String(clientId||'')?' selected':'')+'>'+esc(c.name||'')+'</option>'; }).join('')
      +'</select></div>'
      +'<div>'+lab('Qué hay que aprobar')+'<div id="ap-que" style="display:flex;flex-wrap:wrap;gap:6px">'
        +TU_QUE.map(function(q,i){ return '<button type="button" class="tu-p'+(i===0?' on':'')+'" data-q="'+esc(q)+'" '
          +'onclick="[].forEach.call(this.parentNode.children,function(b){b.classList.remove(\'on\')});this.classList.add(\'on\')">'+esc(q)+'</button>'; }).join('')
      +'</div></div>'
      +'<div>'+lab('Link')+'<input id="ap-link" type="url" placeholder="Drive, artifact, Higgsfield, la landing…" style="'+inp+'"></div>'
      +'<div>'+lab('Nota (opcional)')+'<textarea id="ap-nota" rows="3" placeholder="Qué querés que mire, cuáles subirías…" style="'+inp+';resize:vertical"></textarea></div>'
    +'</div>'
    +'<div id="ap-err" style="font-size:11.5px;color:var(--redx);margin-top:10px"></div>'
    +'<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px">'
      +'<button class="btn btn-sm" onclick="closeModal()">Cancelar</button>'
      +'<button class="btn btn-sm btn-primary" onclick="apPedir()">Pedir aprobación</button>'
    +'</div></div></div>';
}

function apPedir(){
  var v=function(id){ return String((document.getElementById(id)||{}).value||'').trim(); };
  var err=function(t){ var e=document.getElementById('ap-err'); if(e) e.textContent=t; };
  var cid=v('ap-cli');
  var c=(DB.clients||[]).find(function(x){ return String(x.id)===cid; });
  if(!c) return err('Elegí el cliente.');
  var on=document.querySelector('#ap-que .on');
  var que=on?on.getAttribute('data-q'):'Otro';
  var link=v('ap-link');
  if(!/^https?:\/\//i.test(link)) return err('Falta el link a lo que hay que aprobar.');
  var at=new Date().toISOString(), por=(typeof SB!=='undefined'&&SB.email)||'';
  var ap={que:que, link:link, nota:v('ap-nota'), por:por, at:at};
  var aprob=(typeof _respMail==='function')?_respMail('Angie'):'Angie';
  var t={id:Date.now()+Math.floor(Math.random()*1000),
    text:'Aprobar '+(que==='Otro'?'':que.toLowerCase()+' ')+'· '+(c.name||'')+(ap.nota?(' — '+ap.nota):''),
    responsible:por||'Ashy', aprobador:aprob, estado:'revision', revisionAt:at, done:false,
    source:'Aprobación', creadoAt:at, aprobacion:ap, attachments:[{url:link, label:que}],
    ticket:(typeof nextTicketFromApp==='function')?('#'+nextTicketFromApp()):''};
  c.tasks=c.tasks||[]; c.tasks.push(t);
  try{ save(); }catch(e){}
  var mandado=_apAvisar(c, t);
  closeModal();
  if(typeof toast==='function') toast(mandado?'Listo: le llegó a Angie a la Bandeja y por WhatsApp.':'Listo: quedó en la Bandeja de Angie.');
  if(typeof showTickets==='function') showTickets();
}

/* El mismo aviso que el OK de lanzamiento (_lzOkAvisar): sin teléfono o sin el
   proxy de GHL no se manda, y la tarea igual queda en la Bandeja. */
function _apAvisar(c, t){
  try{
    var mail=t.aprobador||'', num=(typeof telDe==='function'&&mail)?telDe(mail):'';
    var proxy=(typeof getGhlProxy==='function')?getGhlProxy():{};
    if(!num || !proxy.url) return false;
    if(typeof soyYo==='function' && soyYo(mail)) return true;
    var a=t.aprobacion||{};
    var txt='Para aprobar · '+(c.name||'')+'\n'
      +a.que+': '+a.link+'\n'
      +(a.nota?(a.nota+'\n'):'')
      +'Lo pide '+((typeof personaNombre==='function'&&a.por)?personaNombre(a.por):'el equipo')
      +(t.ticket?(' · '+t.ticket):'')+'. Está en la Bandeja.';
    proxyFetch(proxy.url+'?secret='+encodeURIComponent(proxy.secret)
      +'&action=alert_msg&numero='+encodeURIComponent(num)
      +'&texto='+encodeURIComponent(txt)).catch(function(){});
    a.avisadoAt=new Date().toISOString();
    try{ save(); }catch(e){}
    return true;
  }catch(e){ return false; }
}
