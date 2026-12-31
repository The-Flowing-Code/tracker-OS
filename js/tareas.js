/* ── Tareas: una lista, tres vistas (Angie, 29 y 30/11/2026) ─────────────────
   Diseño «Tareas: una lista, tres vistas» (artifact Panel 360 — Rediseño, pantallas
   36 a 40), que salió de las llamadas del 27/11 con Ash y con Agus: «que ticket y la
   lista y todo quede en un solo lugar».

   No hay tres listas que sincronizar. Cada tarea existe una vez —un ticket en
   `c.tasks`, una tarea del Plan en `CSM_ETAPAS` con lo tildado en `c.csmTareas`, lo
   de lanzar en `c.lanz` (que la Lista ya ata al Plan con LZ_RUTA)— y estas pantallas
   la muestran ordenada distinto:
   - Tareas (menú): ¿qué tengo que hacer yo? Por fecha, de todos los clientes.
   - Pipeline › Lista: ¿qué cliente necesita atención? Clientes por prioridad, con lo
     abierto de cada uno a la derecha; «Por lanzar» se ve como tabla, para Ash.
   - Ficha › Plan: ¿en qué etapa está y qué le falta? Por etapa, con los tickets adentro.
   Lo que se tilda en una se tilda en las tres porque se tilda con las mismas funciones
   (toggleTask, csmTildar, lanzGuardar).

   De quién es cada tarea (el diseño la pone a nombre de una persona):
   - un ticket, de su `responsible`;
   - una del Plan de Delivery, de quien lleva al cliente (`c.owner`); sin owner, sin asignar;
   - una del Plan del CSM, de la persona con rol CSM;
   - una del cliente va a «Esperando al cliente» y se le muestra a quien lleva al cliente.
   Las del Plan no tienen fecha: van a «Sin fecha», no se les inventa una.

   «Pedir aprobación» reemplaza el ticket que Ash cargaba a mano para que Angie apruebe
   estáticos, un video o una landing (ver abajo).

   Solo declaraciones: todo lo de la app (DB, S, SB, esc, save…) se usa recién al correr
   (lo controla tests/modulos.test.js). */

var TU_QUE=['Estáticos','Video','Landing','Mensajes o bot','Campaña','Otro'];
var TU_GRUPOS=[['venc','Vencidas'],['hoy','Hoy'],['sem','Esta semana'],['mas','Más adelante'],['sin','Sin fecha'],['esp','Esperando al cliente']];

function _tuL(s){ return String(s||'').toLowerCase().trim(); }
function _tuYo(){ return _tuL((typeof SB==='object'&&SB&&SB.email)||''); }
function _tuCsm(){
  try{ var p=(personas()||[]).filter(function(x){ return x && (x.rolId==='csm'||x.rol==='csm'); })[0]; return p?_tuL(p.email):''; }
  catch(e){ return ''; }
}
function _tuNombre(mail){
  if(!mail) return 'Sin asignar';
  if(mail===_tuYo()) return 'Vos';
  try{ return personaNombre(mail)||mail.split('@')[0]; }catch(e){ return mail.split('@')[0]; }
}
function _tuDia(d){ var x=new Date(d.getFullYear(), d.getMonth(), d.getDate()); return x; }
function _tuCuando(fin){
  if(!fin) return 'sin';
  var hoy=_tuDia(new Date()), d=_tuDia(fin), dias=Math.round((d-hoy)/864e5);
  if(dias<0) return 'venc';
  if(dias===0) return 'hoy';
  if(dias<=7) return 'sem';
  return 'mas';
}
function _tuDueTxt(fin){
  if(!fin) return '';
  var hoy=_tuDia(new Date()), dias=Math.round((_tuDia(fin)-hoy)/864e5);
  if(dias===0) return 'hoy';
  if(dias===1) return 'mañana';
  if(dias===-1) return 'ayer';
  if(dias<0) return 'hace '+(-dias)+' días';
  if(dias<7) return ['domingo','lunes','martes','miércoles','jueves','viernes','sábado'][fin.getDay()];
  return fin.getDate()+'/'+(fin.getMonth()+1);
}

/* Todas las tareas abiertas de los clientes, una sola lista. `etapa` es la clave de
   CSM_ETAPAS: la del Plan, o la etapa en la que está el cliente para un ticket. */
function tuTodas(opts){
  opts=opts||{};
  var out=[], csm=_tuCsm();
  var rows=(typeof _ticketRows==='function')?_ticketRows():[];
  var visto={};
  rows.forEach(function(r){
    var t=r.t, c=r.c;
    if(!c || c.archived || !t || t.deleted || t.archivada || t.archived) return;
    if(!opts.hechas && t.done) return;
    if(!t.delegated && t.estado!=='revision' && !t.done) return;
    var fin=(typeof _dueEnd==='function')?_dueEnd(t.due):null;
    var et=(typeof csmEtapaActual==='function')?csmEtapaActual(c):null;
    // Un pedido de aprobación espera a quien aprueba, no a quien lo pidió.
    var quien=_tuL(t.estado==='revision'?(t.aprobador||t.responsible):t.responsible);
    if(quien && quien.indexOf('@')<0 && typeof _respMail==='function') quien=_tuL(_respMail(quien));
    visto[c.id+':'+t.id]=1;
    out.push({c:c, kind:'ticket', t:t, id:t.id, title:String(t.text||''), tag:t.ticket||'',
      quien:quien, fin:fin, cuando:t.done?'hecha':(t.estado==='revision'?'hoy':_tuCuando(fin)), done:!!t.done,
      etapa:et?et.k:'', aprob:t.estado==='revision'});
  });
  (DB.clients||[]).forEach(function(c){
    if(!c || c.archived || c.bajaAt) return;
    if(typeof esProspecto==='function' && esProspecto(c)) return;
    if(typeof soloCartera==='function' && soloCartera() && typeof esDeMiCartera==='function' && !esDeMiCartera(c)) return;
    var act=(typeof csmEtapaActual==='function')?csmEtapaActual(c):null;
    if(!act) return;
    var etapas=opts.todasLasEtapas?CSM_ETAPAS:[act];
    etapas.forEach(function(et){
      (et.tareas||[]).forEach(function(t){
        if(t.quien==='claude') return;
        var st=(typeof csmTareaEstado==='function')?csmTareaEstado(c, t, et, new Date()):{ok:false};
        if(st.ok && !opts.hechas) return;
        var quien=t.quien==='csm'?csm:(t.quien==='delivery'?_tuL(c.owner):'');
        out.push({c:c, kind:'plan', t:t, id:t.id, title:t.t, tag:'', quien:quien, fin:null,
          cuando:st.ok?'hecha':(t.quien==='cliente'?'esp':'sin'), done:!!st.ok, etapa:et.k,
          cliente:t.quien==='cliente', cada:t.cada||'', auto:!!st.auto});
      });
    });
  });
  return out;
}
/* ¿Es de esta persona? «Esperando al cliente» es de quien lleva al cliente. */
function _tuEsDe(x, mail){
  if(mail==='todos') return true;
  if(x.cliente) return _tuL(x.c.owner)===mail;
  return x.quien===mail;
}

/* Tildar desde cualquier vista: la misma función que la ficha y la lista de tickets. */
function tuTildar(kind, clientId, id, val){
  if(kind==='ticket'){ if(typeof toggleTask==='function') toggleTask(clientId, id, !!val); }
  else if(typeof csmTildar==='function') csmTildar(clientId, String(id), !!val);
  tuRepintar();
}
function tuRepintar(){
  try{
    var v=document.getElementById('cli-ventana');
    if(v && v.dataset.tab==='plan' && typeof fichaCliente==='function') fichaCliente(+v.dataset.cli,'plan');
  }catch(e){}
  if(typeof S==='object' && S.view==='tickets' && typeof showTickets==='function') showTickets();
}

/* «Recordarle por WhatsApp»: copia un solo mensaje con todo lo que falta del
   cliente, para pegarlo en su grupo. No manda nada. */
function tuRecordar(clientId){
  var c=(DB.clients||[]).find(function(x){ return String(x.id)===String(clientId); });
  if(!c) return;
  var falta=tuTodas().filter(function(x){ return x.c===c && x.cliente; }).map(function(x){ return '• '+x.title; });
  if(!falta.length){ if(typeof toast==='function') toast('No hay nada esperando al cliente.'); return; }
  var t='¡Hola! Para seguir avanzando nos falta de tu lado:\n'+falta.join('\n')+'\nCualquier duda, escribinos por acá.';
  if(typeof _copiarTexto==='function') _copiarTexto(t, 'Mensaje copiado: pegalo en el WhatsApp de '+(c.name||'el cliente'));
}

/* Crear una tarea con el cliente ya elegido (el diseño: «se crea en cualquiera y
   hereda el contexto»). Es el mismo «Nueva tarea» de siempre. */
function tuNueva(clientId){
  if(typeof openNewTicketModal!=='function') return;
  openNewTicketModal();
  if(clientId){
    var s=document.getElementById('nt-client');
    if(s){ s.value=String(clientId); if(typeof _ntDestinoCambio==='function') _ntDestinoCambio(); }
  }
}

/* El título de una tarea con sus links clickeables (30/11/2026): cada URL se muestra corta
   (sin https:// ni www.) y abre en otra pestaña; el resto del texto se escapa como siempre. */
function _tuConLinks(t){
  var s=String(t===null||t===undefined?'':t), out='', i=0, m, rx=/https?:\/\/[^\s<>"']+/gi;
  while((m=rx.exec(s))){
    var u=m[0].replace(/[.,;:!?)\]]+$/,'');
    out+=esc(s.slice(i,m.index));
    var corto=u.replace(/^https?:\/\/(www\.)?/i,'');
    if(corto.length>48) corto=corto.slice(0,45)+'…';
    out+='<a href="'+esc(u)+'" target="_blank" rel="noopener" onclick="event.stopPropagation()" style="color:var(--accent)">'+esc(corto)+'</a>';
    i=m.index+u.length; rx.lastIndex=i;
  }
  return out+esc(s.slice(i));
}

function _tuFila(x, conCliente, conQuien){
  var c=x.c, cid=c.id, id=(x.kind==='ticket')?String(x.id):('\''+esc(String(x.id))+'\'');
  var late=(x.cuando==='venc');
  var due=x.aprob?'esperando OK':(x.fin?_tuDueTxt(x.fin):(x.cada?('cada '+x.cada):''));
  var abrir=(x.kind==='ticket')?(' onclick="if(event.target.closest(\'input,a,button\'))return;ticketEditarModal('+cid+','+x.id+')"'):'';
  return '<div class="tu2-row'+(x.done?' hecha':'')+'"'+abrir+'>'
    +'<input type="checkbox" class="tu2-ck"'+(x.done?' checked':'')+(x.auto?' disabled title="Se marca sola"':'')
      +' aria-label="Completar '+esc(x.title)+'" onclick="event.stopPropagation();tuTildar(\''+x.kind+'\','+cid+','+id+',this.checked)">'
    +'<span class="tu2-t">'+_tuConLinks(x.title)+'</span>'
    +(x.tag?'<span class="tu2-tag">'+esc(x.tag)+'</span>':'')
    +(conCliente?'<a class="tu2-cli" href="javascript:void(0)" onclick="event.stopPropagation();fichaCliente('+cid+',\'plan\')">'+esc(c.name||'')+'</a>':'')
    +'<span class="tu2-due">'+(conQuien?esc(x.cliente?'Cliente':_tuNombre(x.quien))+(due?' · ':''):'')
      +'<span'+(late?' style="color:var(--redx)"':(x.aprob?' style="color:var(--amberx)"':''))+'>'+esc(due)+'</span></span>'
  +'</div>';
}

/* ── 37 · Tareas (menú): por persona y fecha ─────────────────────────────── */
function tuQuien(){ var v=(typeof S==='object'&&S&&S.tuQuien)||''; return v||_tuYo()||'todos'; }
function tuSetQuien(v){ S.tuQuien=v; if(typeof showTickets==='function') showTickets(); }

function tuHtml(){
  var todas=tuTodas(), yo=_tuYo(), w=tuQuien(), q=_tuL(S.tkBuscar);
  var gente=[];
  try{ gente=(personas()||[]).map(function(p){ return _tuL(p.email); }).filter(function(m){ return m && m!==yo; }); }catch(e){}
  var P=[[yo||'todos','Mías']].concat(gente.map(function(m){ return [m, _tuNombre(m)]; })).concat([['todos','Todo el equipo']]);
  var chips=P.map(function(p){
    var n=todas.filter(function(x){ return _tuEsDe(x, p[0]); }).length;
    return '<button class="tu2-chip'+(w===p[0]?' on':'')+'" aria-pressed="'+(w===p[0])+'" onclick="tuSetQuien(\''+esc(p[0])+'\')">'+esc(p[1])+' <span>'+n+'</span></button>';
  }).join('');
  var mias=todas.filter(function(x){ return _tuEsDe(x, w); });
  if(q) mias=mias.filter(function(x){ return (_tuL(x.title)+' '+_tuL(x.c.name)+' '+_tuL(x.tag)).indexOf(q)>=0; });
  var grupos=TU_GRUPOS.map(function(g){
    var ts=mias.filter(function(x){ return x.cuando===g[0]; });
    ts.sort(function(a,b){ return (a.fin?a.fin.getTime():9e15)-(b.fin?b.fin.getTime():9e15) || String(a.c.name||'').localeCompare(String(b.c.name||'')); });
    if(!ts.length) return '';
    return '<div class="tu2-gh"><span>'+g[1]+' <span class="n">'+ts.length+'</span></span></div>'
      +ts.map(function(x){ return _tuFila(x, true, w==='todos'); }).join('');
  }).join('');
  return '<div class="tu2">'
    +'<div class="tu2-cab"><div class="tu2-chips" role="group" aria-label="De quién">'+chips+'</div>'
      +'<span style="flex:1"></span>'
      +'<input id="tk-buscar" type="search" autocomplete="off" placeholder="Buscar" value="'+esc(S.tkBuscar||'')+'" oninput="tkBuscar(this.value)" aria-label="Buscar tareas" class="tu2-q">'
      +'<button class="btn btn-sm" onclick="apModal()">Pedir aprobación</button>'
      +'<button class="btn btn-sm btn-primary" onclick="tuNueva()">+ Tarea</button></div>'
    +'<section class="tu2-box">'+(grupos||'<div class="tu2-vacio">Nada pendiente.</div>')+'</section>'
  +'</div>';
}

/* ── 38 · Ficha › Plan con los tickets adentro ─────────────────────────────── */
function tuPlanEtapa(clientId, k){ S._tuPlanSt=S._tuPlanSt||{}; S._tuPlanSt[clientId]=k; S._tuPlanHechas=false; if(typeof fichaCliente==='function') fichaCliente(clientId,'plan'); }
function tuPlanHechas(clientId){ S._tuPlanHechas=!S._tuPlanHechas; if(typeof fichaCliente==='function') fichaCliente(clientId,'plan'); }

function tuPlanHtml(c){
  var act=(typeof csmEtapaActual==='function')?csmEtapaActual(c):null;
  var iAct=act?CSM_ETAPAS.indexOf(act):0;
  var sel=((S._tuPlanSt||{})[c.id])||(act?act.k:CSM_ETAPAS[0].k);
  var et=csmEtapaDef(sel)||CSM_ETAPAS[0], iSel=CSM_ETAPAS.indexOf(et);
  var todas=tuTodas({hechas:true, todasLasEtapas:true}).filter(function(x){ return x.c===c; });
  var yo=_tuYo();
  var pct=function(e){ var ts=todas.filter(function(x){ return x.kind==='plan' && x.etapa===e.k; });
    return ts.length?Math.round(100*ts.filter(function(x){ return x.done; }).length/ts.length):0; };
  var tabs='<div class="tu2-st" role="tablist" aria-label="Etapas">'+CSM_ETAPAS.map(function(e,i){
    var bar=i<iAct?'background:var(--text3)':(i===iAct?('background:linear-gradient(90deg,var(--strong) '+pct(e)+'%,var(--border2) '+pct(e)+'%)'):'background:var(--border)');
    return '<button role="tab" aria-selected="'+(i===iSel)+'" class="'+(i===iSel?'on':'')+'" onclick="tuPlanEtapa('+c.id+',\''+e.k+'\')"><i style="'+bar+'"></i><span>'+esc(e.n)+'</span></button>';
  }).join('')+'</div>';
  // Los tickets van en la etapa en la que está el cliente: es donde se trabajan.
  var deEt=todas.filter(function(x){ return x.etapa===et.k; });
  // Hechas: las del Plan, y los tickets cerrados en los últimos 30 días (los de antes ya no dicen nada).
  var abiertas=deEt.filter(function(x){ return !x.done; }), hechas=deEt.filter(function(x){
    return x.done && (x.kind==='plan' || (x.t.doneAt && (Date.now()-new Date(x.t.doneAt).getTime())<30*864e5)); });
  var plan=deEt.filter(function(x){ return x.kind==='plan'; });
  var linea=esc(et.n)+(plan.length?(' · '+plan.filter(function(x){ return x.done; }).length+' de '+plan.length+' hechas'):'')
    +(iSel>iAct?' · todavía no llegó':'');
  var G=[['Equipo', abiertas.filter(function(x){ return !x.cliente && x.quien!==yo; })],
         ['Tuyas', abiertas.filter(function(x){ return !x.cliente && x.quien===yo; })],
         ['Esperando al cliente', abiertas.filter(function(x){ return x.cliente; })]];
  var grupos=G.map(function(g){
    if(!g[1].length) return '';
    return '<div class="tu2-gh"><span>'+g[0]+' <span class="n">'+g[1].length+'</span></span>'
      +(g[0]==='Esperando al cliente'?'<a href="javascript:void(0)" onclick="tuRecordar('+c.id+')">Recordarle por WhatsApp</a>':'')+'</div>'
      +g[1].map(function(x){ return _tuFila(x, false, true); }).join('');
  }).join('');
  var ver=!!S._tuPlanHechas;
  return '<div class="tu2 tu2-plan">'
    +'<div style="display:flex;justify-content:flex-end;gap:8px;margin-bottom:6px"><button class="btn btn-sm" onclick="apModal(\''+c.id+'\')">Pedir aprobación</button><button class="btn btn-sm" onclick="tuNueva('+c.id+')">+ Tarea</button></div>'
    +tabs
    +'<div class="tu2-linea">'+linea+'</div>'
    +(grupos||'<div class="tu2-vacio" style="border:0;padding:18px 0">'+(hechas.length?'Todo lo de esta etapa está hecho.':'No hay tareas en esta etapa.')+'</div>')
    +(hechas.length?('<button class="tu2-ver" onclick="tuPlanHechas('+c.id+')">'+(ver?'Ocultar hechas':'Ver hechas · '+hechas.length)+'</button>'
      +(ver?hechas.map(function(x){ return _tuFila(x, false, true); }).join(''):'')):'')
  +'</div>';
}

/* ── Prioridad de cada cliente (la sacan sus tareas, nadie la carga a mano) ──── */
/* La encuesta del reporte (migración 068): la última respuesta semanal de cada
   cliente. Se trae una vez cada 10 minutos; si falla, nadie sube por eso. */
function tuSatCargar(){
  if(S._tuSat && (Date.now()-S._tuSat.at)<600000) return;
  S._tuSat={at:Date.now(), por:(S._tuSat&&S._tuSat.por)||{}};
  if(typeof sbFetch!=='function') return;
  sbFetch('satisfaccion?select=cliente_id,fecha,tipo,respuestas,servicio,creado_at&order=creado_at.desc&limit=500')
    .then(function(l){
      var por={};
      (Array.isArray(l)?l:[]).forEach(function(s){
        var n=(s.respuestas&&s.respuestas.semana)||(s.tipo==='semanal'?s.servicio:null);
        if(n && !por[s.cliente_id]) por[s.cliente_id]={n:+n, fecha:s.fecha};
      });
      S._tuSat={at:Date.now(), por:por};
      if(S.view==='tickets' && S.torreVista==='panel360' && typeof showTickets==='function') showTickets();
    }).catch(function(){});
}
function _tuSatDe(c){ return ((S._tuSat||{}).por||{})[c.id]||null; }

function tuPrioridad(c, mias){
  var venc=mias.filter(function(x){ return x.cuando==='venc'; }).length;
  var esp=mias.filter(function(x){ return x.cliente; }).length;
  var sat=_tuSatDe(c), q=(typeof _lanzaCuenta==='function'&&_tuPorLanzar(c))?_lanzaCuenta(c):null;
  var por=[], pr='baja';
  if(venc){ pr='alta'; por.push(venc+' vencida'+(venc===1?'':'s')); }
  if(sat && sat.n<=2){ pr='alta'; por.push('no satisfecho en el reporte'); }
  if(q && q.faltan<0){ pr='alta'; por.push('lanzamiento vencido hace '+(-q.faltan)+' días'); }
  if(pr!=='alta' && q && q.faltan>=0 && q.faltan<7){ pr='media'; por.push('lanza en '+q.faltan+' días'); }
  if(pr!=='alta' && sat && sat.n===3){ pr='media'; por.push('«bien» en el reporte'); }
  if(esp){ if(pr==='baja') pr='media'; por.push('espera '+esp+' cosa'+(esp===1?'':'s')+' del cliente'); }
  return {pr:pr, por:por.join(' · ')||'al día', venc:venc, esp:esp, sat:sat};
}

/* Por lanzar: cliente (no prospecto), con etapa antes de Recurrente y sin
   campañas prendidas. El mismo criterio de «ya lanzó» que la Lista. */
function _tuPorLanzar(c){
  if(!c || c.archived || c.bajaAt) return false;
  if(typeof esProspecto==='function' && esProspecto(c)) return false;
  var e=(typeof csmEtapaActual==='function')?csmEtapaActual(c):null;
  if(!e || e.k==='recurrente') return false;
  try{ if(typeof _yaLanzo==='function' && _yaLanzo(c)) return false; }catch(x){}
  return true;
}

/* ── 39 · Los números de arriba del Pipeline ───────────────────────────────── */
function tuKpisHtml(){
  tuSatCargar();
  var cli=(DB.clients||[]).filter(function(c){ return c && !(typeof esProspecto==='function'&&esProspecto(c)) && !(typeof esAgencia==='function'&&esAgencia(c)); });
  var act=cli.filter(function(c){ return !c.archived && !c.bajaAt; });
  var hace30=Date.now()-30*864e5;
  var bajas=cli.filter(function(c){ var d=c.bajaAt?new Date(c.bajaAt).getTime():0; return d && d>=hace30; });
  var todas=tuTodas();
  var prio=act.map(function(c){ return tuPrioridad(c, todas.filter(function(x){ return x.c===c; })); });
  var alta=prio.filter(function(p){ return p.pr==='alta'; }).length;
  var sats=act.map(_tuSatDe).filter(Boolean), si=sats.filter(function(s){ return s.n>=4; }).length;
  var gar=act.filter(function(c){ return c.garantia; }).length;
  // Cada número se toca y muestra sus clientes (Angie, 04/12/2026: «que dependiendo
  // a qué métrica le doy click me muestre esos clientes, ej. satisfechos los que
  // votaron, los que están en verde o en rojo»). Tocarlo otra vez lo cierra.
  var sel=S.tuKpi||'';
  S._tuAlta=alta;   // lo dice el subtítulo del Pipeline
  /* `v` es el número, `de` lo que va al lado (« / 7» o el anillo) y `bar` la barra
     de abajo: un valor de 0 a 1, o una lista de partes (diseño de Angie, 31/12/2026). */
  var k=function(id,l,v,s,on,de,bar){
    var b='';
    if(Array.isArray(bar)) b='<span class="tu2-bar seg">'+bar.map(function(n){ return '<i style="flex:'+n+'"></i>'; }).join('')+'</span>';
    else if(bar!=null) b='<span class="tu2-bar"><i style="width:'+Math.round(bar*100)+'%"'+(bar?'':' hidden')+'></i></span>';
    return '<button type="button" class="tu2-k tu2-kb'+(on?' on':'')+(sel===id?' sel':'')+'" aria-pressed="'+(sel===id)+'" onclick="tuKpi(\''+id+'\')"><span class="l">'+l+'</span><span class="v"><b>'+v+'</b>'+(de||'')+'</span>'+b+'<span class="s">'+s+'</span></button>'; };
  // Activos por etapa, con el nombre de las columnas del tablero.
  var et=[]; act.forEach(function(c){
    var e=null; try{ e=_p360Etapa(c); }catch(x){}
    if(!e) return; var l=((typeof rutaPadre==='function')&&rutaPadre(e.l))||e.l;   // la subetapa cuenta en su columna
    var y=et.filter(function(z){ return z.l===l; })[0]; if(y) y.n++; else et.push({l:l, n:1}); });
  var orden=(typeof rutaColumnas==='function')?rutaColumnas().map(function(e){ return e.l; }):[];
  et.sort(function(a,b){ return orden.indexOf(a.l)-orden.indexOf(b.l); });
  var pr=act.length?alta/act.length:0, C=2*Math.PI*12;
  var anillo='<svg class="tu2-ring" viewBox="0 0 30 30" aria-hidden="true"><circle class="f" cx="15" cy="15" r="12"/>'+(alta?'<circle class="a" cx="15" cy="15" r="12" stroke-dasharray="'+(C*pr).toFixed(1)+' '+C.toFixed(1)+'"/>':'')+'</svg>';
  var datos={act:act, bajas:bajas, prio:act.map(function(c, i){ return {c:c, p:prio[i]}; }).filter(function(x){ return x.p.pr==='alta'; }),
    sats:act.map(function(c){ return {c:c, s:_tuSatDe(c)}; }).filter(function(x){ return x.s; }), gar:act.filter(function(c){ return c.garantia; })};
  return '<div class="tu2-ks">'
    +k('act','Activos', act.length, et.length?et.map(function(e){ return e.n+' '+esc(String(e.l).toLowerCase().replace(/ y montado del embudo/,'')); }).join(' · '):'sin etapa', false, '', et.length?et.map(function(e){ return e.n; }):null)
    +k('bajas','Bajas · 30 días', bajas.length, bajas.length?bajas.map(function(c){ return esc(c.name||''); }).slice(0,3).join(', '):'✓ Ninguna en el mes')
    +k('sat','Satisfechos', sats.length?si:'—', sats.length?(si+' sí · '+(sats.length-si)+' no, de '+sats.length+' respuestas'):'todavía sin respuestas', false, sats.length?'<small>/ '+sats.length+'</small>':'', sats.length?si/sats.length:null)
    +k('prio','En prioridad', alta, 'alta hoy · '+alta+' de '+act.length+' clientes', false, anillo)
    +k('gar','Garantía', gar, gar?'clientes con garantía activa':'ninguno marcado', false, '', act.length?gar/act.length:null)
  +'</div>'+(sel?_tuKpiPanel(sel, datos):'');
}
function tuKpi(id){ S.tuKpi=(S.tuKpi===id)?'':id; if(typeof showTickets==='function') showTickets(); }
// La lista de los clientes de un número, con un punto verde, naranja o rojo y el porqué.
function _tuKpiPanel(id, D){
  var fecha=function(f){ if(!f) return ''; var d=new Date(f); return isNaN(d)?String(f):(('0'+d.getDate()).slice(-2)+'/'+('0'+(d.getMonth()+1)).slice(-2)); };
  var etapa=function(c){ var et=(typeof csmEtapaActual==='function')?csmEtapaActual(c):null; return et?et.n:''; };
  var fila=function(c, color, por, der){
    return '<button type="button" class="tu2-kf" onclick="fichaCliente('+c.id+')"><span class="tu2-kd" style="background:'+color+'"></span>'
      +'<span class="tu2-kn"><b>'+esc(c.name||'')+'</b><small>'+esc(por||'')+'</small></span><span class="tu2-kr">'+esc(der||'')+'</span></button>'; };
  var V='var(--accent)', R='var(--redx)', A='var(--amberx)', G='var(--text3)';
  var tit='', nota='', filas=[];
  if(id==='act'){ tit='Activos'; nota='Los clientes activos, por etapa.';
    filas=D.act.slice().sort(function(a,b){ return String(etapa(a)).localeCompare(String(etapa(b))) || String(a.name).localeCompare(String(b.name)); })
      .map(function(c){ var s=_tuSatDe(c); return fila(c, s?(s.n>=4?V:R):G, etapa(c), s?('nota '+s.n):''); }); }
  if(id==='bajas'){ tit='Bajas de los últimos 30 días'; nota='Con el motivo que se cargó al darlos de baja.';
    filas=D.bajas.map(function(c){ return fila(c, R, c.bajaMotivo||'sin motivo cargado', 'baja '+fecha(c.bajaAt)); }); }
  if(id==='sat'){ tit='Satisfechos'; nota='Los que respondieron la encuesta del reporte: en verde los satisfechos (4 o 5), en rojo los que no (3 o menos). Cuenta la última respuesta de cada uno.';
    filas=D.sats.slice().sort(function(a,b){ return a.s.n-b.s.n; }).map(function(x){
      return fila(x.c, x.s.n>=4?V:R, x.s.n>=4?'satisfecho':'no satisfecho', 'nota '+x.s.n+(x.s.fecha?' · '+fecha(x.s.fecha):'')); }); }
  if(id==='prio'){ tit='En prioridad alta hoy'; nota='Por qué cada uno está en prioridad alta.';
    filas=D.prio.map(function(x){ return fila(x.c, R, x.p.por||'', etapa(x.c)); }); }
  if(id==='gar'){ tit='Clientes con garantía'; nota='Los que tienen la casilla de garantía marcada en su ficha.';
    filas=D.gar.map(function(c){ var s=_tuSatDe(c); return fila(c, A, etapa(c), s?('nota '+s.n):''); }); }
  return '<div class="tu2-kp"><div class="tu2-kph"><span><b>'+tit+'</b> · '+filas.length+'</span>'
    +'<button type="button" onclick="tuKpi(\''+id+'\')" aria-label="Cerrar">✕</button></div>'
    +'<div class="tu2-kpn">'+nota+'</div>'
    +(filas.length?'<div class="tu2-kl">'+filas.join('')+'</div>':'<div class="tu2-kpn" style="padding:10px 0">No hay clientes acá.</div>')+'</div>';
}

/* ── 36 · Pipeline › Lista: clientes por prioridad, con su panel ────────────── */
function tuListaChip(k){ S.tuListaChip=k; if(typeof showTickets==='function') showTickets(); }
function tuListaSel(id){ S.tuListaSel=String(id); if(typeof showTickets==='function') showTickets(); }

function tuListaHtml(ver, cols){
  tuSatCargar();
  var todas=tuTodas();
  var cs=(ver||[]).map(function(d){ return d.c; }).filter(function(c){ return c && !c.archived && !c.bajaAt && !(typeof esProspecto==='function'&&esProspecto(c)); });
  var data=cs.map(function(c){ var mias=todas.filter(function(x){ return x.c===c; }); return {c:c, mias:mias, p:tuPrioridad(c, mias), lanzar:_tuPorLanzar(c)}; });
  var chip=S.tuListaChip||'prio';
  var F=[['prio','Prioridad',function(d){ return d.p.pr!=='baja'; }],
         ['lanzar','Por lanzar',function(d){ return d.lanzar; }],
         ['venc','Con vencidas',function(d){ return d.p.venc>0; }],
         ['nosat','No satisfechos',function(d){ return d.p.sat && d.p.sat.n<=3; }],
         ['esp','Esperando al cliente',function(d){ return d.p.esp>0; }],
         ['todos','Todos',function(){ return true; }]];
  var chips='<div class="tu2-chips tu2-fchips" role="group" aria-label="Filtro">'+F.map(function(f){
    return '<button class="tu2-chip'+(chip===f[0]?' on':'')+'" aria-pressed="'+(chip===f[0])+'" onclick="tuListaChip(\''+f[0]+'\')">'+f[1]+' <span>'+data.filter(f[2]).length+'</span></button>';
  }).join('')+'</div>';
  if(chip==='lanzar') return chips+tuLanzarTablaHtml(data.filter(function(d){ return d.lanzar; }));
  var fil=data.filter((F.filter(function(f){ return f[0]===chip; })[0]||F[0])[2]);
  var ORD={alta:0, media:1, baja:2};
  fil.sort(function(a,b){ return ORD[a.p.pr]-ORD[b.p.pr] || b.p.venc-a.p.venc || String(a.c.name||'').localeCompare(String(b.c.name||'')); });
  if(!fil.length) return chips+'<div class="tu2-vacio">No hay clientes con este filtro.</div>';
  var sel=fil.filter(function(d){ return String(d.c.id)===String(S.tuListaSel); })[0]||fil[0];
  var izq=['alta','media','baja'].map(function(pr){
    var ds=fil.filter(function(d){ return d.p.pr===pr; });
    if(!ds.length) return '';
    return '<div class="tu2-gh"><span>Prioridad '+pr+' <span class="n">'+ds.length+'</span></span></div>'
      +ds.map(function(d){
        var et=(typeof csmEtapaActual==='function')?csmEtapaActual(d.c):null;
        return '<button class="tu2-crow'+(d===sel?' on':'')+'" data-cli="'+d.c.id+'" onclick="tuListaSel(\''+d.c.id+'\')">'
          +'<span class="tu2-dot '+pr+'"></span><span class="tu2-cn"><b>'+esc(d.c.name||'')+'</b><small>'+esc(d.p.por)+'</small></span>'
          +'<span class="tu2-due">'+esc(et?et.n:'')+'</span></button>';
      }).join('');
  }).join('');
  var c=sel.c, et=(typeof csmEtapaActual==='function')?csmEtapaActual(c):null;
  var G=[['Vencidas',sel.mias.filter(function(x){ return x.cuando==='venc'; })],
         ['Esta semana',sel.mias.filter(function(x){ return x.cuando==='hoy'||x.cuando==='sem'; })],
         ['Sin fecha',sel.mias.filter(function(x){ return x.cuando==='sin'||x.cuando==='mas'; })],
         ['Esperando al cliente',sel.mias.filter(function(x){ return x.cliente; })]];
  var der='<div class="tu2-ph"><div><b>'+esc(c.name||'')+'</b><small>'+esc((et?et.n:'')+(c.contacto?' · '+c.contacto:''))+'</small></div>'
      +'<span style="display:flex;gap:8px"><button class="btn btn-sm" onclick="tuNueva('+c.id+')">+ Tarea</button><button class="btn btn-sm btn-primary" onclick="fichaCliente('+c.id+',\'plan\')">Abrir ficha</button></span></div>'
    +G.map(function(g){
      if(!g[1].length) return '';
      return '<div class="tu2-gh"><span>'+g[0]+' <span class="n">'+g[1].length+'</span></span>'
        +(g[0]==='Esperando al cliente'?'<a href="javascript:void(0)" onclick="tuRecordar('+c.id+')">Recordarle por WhatsApp</a>':'')+'</div>'
        +g[1].map(function(x){ return _tuFila(x, false, true); }).join('');
    }).join('')
    +(sel.lanzar&&typeof _lzReq==='function'?(function(){ var r=_lzReq(c); return '<div class="tu2-linea" style="padding:14px 18px 0">Para lanzar: '+r.hechas+' de '+r.total+(r.faltan.length?(' · faltan '+esc(r.faltan.map(function(x){ return x.l; }).join(', '))):' · listo')+'</div>'; })():'')
    +(sel.mias.length?'':'<div class="tu2-vacio" style="border:0">Nada abierto para este cliente.</div>');
  return chips+'<div class="tu2-split"><div class="tu2-box tu2-izq">'+izq+'</div><div class="tu2-box tu2-der">'+der+'</div></div>';
}

/* ── 40 · Por lanzar en tabla (tipo Excel, para Ashy) ───────────────────────── */
/* Cada celda es la misma columna de la Lista de lanzamientos (`c.lanz`), atada al
   Plan por LZ_RUTA: tocarla cicla pendiente → cliente → listo y se guarda con
   lanzGuardar, así cambia también en Tareas y en el Plan. El embudo no cicla: es un
   tipo (WhatsApp, Agenda…), y se elige en «Completar». */
var TU_LZ=[['accesosMeta','Meta'],['invitadoCrm','CRM'],['dataset','Dataset'],['embudo','Embudo'],['pago','Pago']];
function _tuLzEst(c, k){
  var v=(typeof _lzV==='function')?_lzV(c,k):((c.lanz||{})[k]||'');
  if(k==='embudo') return v?'y':'p';
  if(v==='Sí'||v==='No aplica') return 'y';
  if(v==='Esperando confirmación'||v==='En proceso'||v==='Parcial') return 'c';
  return 'p';
}
function tuLzCiclar(clientId, k){
  var c=(DB.clients||[]).find(function(x){ return String(x.id)===String(clientId); });
  if(!c) return;
  if(k==='embudo'){ if(typeof lz2Completar==='function') lz2Completar(clientId); return; }
  var NEXT={p:'Esperando confirmación', c:'Sí', y:''};
  if(typeof lanzGuardar==='function') lanzGuardar(clientId, k, NEXT[_tuLzEst(c,k)]);
  if(typeof showTickets==='function') showTickets();
}
function tuLanzarTablaHtml(ds){
  var todas=tuTodas();
  var LOOK={p:['—','var(--text3)','pendiente'], c:['cliente','var(--text2)','esperando al cliente'], y:['✓','var(--strong)','listo']};
  var filas=ds.map(function(d){
    var c=d.c, q=(typeof _lanzaCuenta==='function')?_lanzaCuenta(c):null;
    var et=(typeof csmEtapaActual==='function')?csmEtapaActual(c):null;
    var est=TU_LZ.map(function(x){ return _tuLzEst(c, x[0]); });
    var ok=est.filter(function(e){ return e==='y'; }).length;
    var prox=todas.filter(function(x){ return x.c===c && !x.cliente; }).sort(function(a,b){ return (a.cuando==='venc'?0:1)-(b.cuando==='venc'?0:1); })[0];
    var plazo=q?(q.faltan<0?('vencido hace '+(-q.faltan)+' días'):('faltan '+q.faltan+' días')):'—';
    return {c:c, d:q?q.faltan:999, html:'<tr>'
      +'<td><a href="javascript:void(0)" onclick="fichaCliente('+c.id+',\'plan\')"><b>'+esc(c.name||'')+'</b></a><small>'+esc(c.contacto||'—')+'</small></td>'
      +'<td>'+esc(et?et.n:'')+'</td><td>'+esc(_tuNombre(_tuL(c.owner)))+'</td>'
      +'<td style="color:'+(q&&q.faltan<0?'var(--redx)':'var(--text2)')+'">'+plazo+'</td>'
      +TU_LZ.map(function(x,i){ var L=LOOK[est[i]];
        return '<td class="tu2-cel"><button title="'+x[1]+': '+L[2]+'" onclick="tuLzCiclar(\''+c.id+'\',\''+x[0]+'\')" style="color:'+L[1]+'">'+L[0]+'</button></td>'; }).join('')
      +'<td><b>'+ok+'</b>/5</td>'
      +'<td class="tu2-prox">'+(prox?esc(prox.title)+(prox.tag?' ('+esc(prox.tag)+')':''):'—')+'</td></tr>'};
  }).sort(function(a,b){ return a.d-b.d; });
  if(!filas.length) return '<div class="tu2-vacio">No hay clientes por lanzar.</div>';
  return '<div class="tu2-box" style="overflow-x:auto"><table class="tu2-tab"><thead><tr>'
    +'<th>Cliente</th><th>Etapa</th><th>Responsable</th><th>Plazo de lanzamiento</th>'+TU_LZ.map(function(x){ return '<th>'+x[1]+'</th>'; }).join('')+'<th>Listos</th><th>Próximo paso</th>'
    +'</tr></thead><tbody>'+filas.map(function(f){ return f.html; }).join('')+'</tbody></table></div>'
    +'<div class="tu2-linea" style="margin-top:10px">Tocá una celda para cambiarla: — pendiente · cliente esperando al cliente · ✓ listo. Cada celda es una tarea: lo que cambiás acá cambia en Tareas y en el Plan.</div>';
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
