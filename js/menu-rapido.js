/* Menú rápido del cliente (Angie, 31/12/2026: «accesos rápidos como en la Mac»).
   Clic con dos dedos —o botón derecho— sobre un cliente en Tablero, Lista o Pistas.
   No hace nada propio: cada opción llama a la acción que ya existe, con su confirmación.
   «Eliminar» manda a la papelera (7 días), no borra. El escucha está en index.html;
   la fila o la tarjeta lo activa con `data-cli="<id>"`. */
var _MR=null;   // {el, id, desde, foco}
function menuRapidoCerrar(devolver){
  if(!_MR) return;
  var m=_MR; _MR=null;
  m.el.remove();
  document.removeEventListener('mousedown', _mrFuera, true);
  document.removeEventListener('mouseup', _mrSoltar, true);
  document.removeEventListener('keydown', _mrTecla, true);
  document.removeEventListener('scroll', _mrScroll, true);
  window.removeEventListener('resize', menuRapidoCerrar);
  if(devolver===true && m.foco && m.foco.isConnected) m.foco.focus();
}
function _mrFuera(e){ if(_MR && !_MR.el.contains(e.target)) menuRapidoCerrar(); }
function _mrScroll(e){ if(_MR && !_MR.el.contains(e.target)) menuRapidoCerrar(); }
// Como en la Mac: mantener, ir hasta la opción y soltar también la elige.
function _mrSoltar(e){
  if(!_MR || e.button!==2 || Date.now()-_MR.desde<350) return;
  var b=e.target.closest && e.target.closest('.mr-op');
  if(b && _MR.el.contains(b)) b.click();
}
function _mrTecla(e){
  if(!_MR) return;
  if(e.key==='Escape'){ e.preventDefault(); e.stopPropagation(); menuRapidoCerrar(true); return; }
  if(e.key==='Tab'){ menuRapidoCerrar(true); return; }
  if(e.key!=='ArrowDown' && e.key!=='ArrowUp') return;
  e.preventDefault();
  var ops=[].slice.call(_MR.el.querySelectorAll('.mr-op')), i=ops.indexOf(document.activeElement);
  var n=ops[e.key==='ArrowDown'?(i+1)%ops.length:(i<=0?ops.length:i)-1];
  if(n) n.focus();
}
/* Las opciones, en grupos. `etapas` son las columnas del tablero: {l: nombre, drop: etapa}. */
function menuRapidoOpciones(c, etapas, actual){
  return [
    [{k:'ficha', t:'Abrir ficha'}, {k:'plan', t:'Ver sus tareas'}, {k:'resultados', t:'Ver resultados'}],
    [{k:'tarea', t:'Nueva tarea'}, {k:'agendar', t:'Agendar reunión'}, {k:'copiar', t:'Copiar nombre'}],
    [{k:'mover', t:'Mover a', sub:(etapas||[]).map(function(e, i){ return {k:'mover:'+i, t:String(e.l).replace(/ y montado del embudo/i,' y embudo'), on:e.l===actual}; })}],
    [{k:'archivar', t:'Archivar'}, {k:'eliminar', t:'Eliminar', rojo:true}]
  ].map(function(g){ return g.filter(function(o){ return !o.sub || o.sub.length; }); }).filter(function(g){ return g.length; });
}
function menuRapidoHacer(k){
  if(!_MR) return;
  var id=_MR.id;
  if(k==='mover'){
    var s=_MR.el.querySelector('.mr-sub'), b=_MR.el.querySelector('[data-k="mover"]'), ab=s.hidden;
    s.hidden=!ab; b.setAttribute('aria-expanded', String(ab)); _mrUbicar(); return;
  }
  menuRapidoCerrar();
  var c=(DB.clients||[]).find(function(x){ return x.id===id; }); if(!c) return;
  if(k==='ficha') return fichaCliente(id);
  if(k==='plan' || k==='resultados') return fichaCliente(id, k);
  if(k==='tarea') return tuNueva(id);
  if(k==='agendar') return p360Agendar(id, true);
  if(k==='copiar') return _copiarTexto(c.name||'', 'Nombre copiado');
  if(k==='archivar') return p360Archivar(id);
  if(k==='eliminar') return clienteALaPapelera(id);
  if(k.indexOf('mover:')===0){ var e=(S._p3Etapas||[])[+k.slice(6)]; if(e) p360ConfirmarMover(id, e.drop||e.l); }
}
function _mrUbicar(){
  var p=_MR.el, w=p.offsetWidth, h=p.offsetHeight;
  p.style.left=Math.max(8, Math.min(_MR.x, window.innerWidth-w-8))+'px';
  p.style.top=Math.max(8, Math.min(_MR.y, window.innerHeight-h-8))+'px';
}
function menuRapidoAbrir(ev, el){
  var id=+el.dataset.cli, c=(DB.clients||[]).find(function(x){ return x.id===id; });
  if(!c) return;
  ev.preventDefault();
  menuRapidoCerrar();
  var actual=''; try{ var e=_p360Etapa(c); actual=e?(rutaPadre(e.l)||e.l):''; }catch(x){}
  var op=function(o){
    return '<button type="button" class="mr-op'+(o.rojo?' rojo':'')+(o.on?' on':'')+'" role="menuitem" data-k="'+o.k+'"'
      +(o.sub?' aria-haspopup="true" aria-expanded="false"':'')+(o.on?' disabled':'')
      +' onclick="menuRapidoHacer(this.dataset.k)"><span>'+esc(o.t)+'</span>'
      +(o.sub?'<i aria-hidden="true">›</i>':(o.on?'<i>está acá</i>':''))+'</button>'
      +(o.sub?'<div class="mr-sub" hidden>'+o.sub.map(op).join('')+'</div>':''); };
  var p=document.createElement('div');
  p.id='menu-rapido'; p.setAttribute('role','menu'); p.setAttribute('aria-label','Acciones de '+(c.name||''));
  p.innerHTML='<div class="mr-tit">'+esc(c.name||'')+'</div>'
    +menuRapidoOpciones(c, S._p3Etapas, actual).map(function(g){ return '<div class="mr-gr">'+g.map(op).join('')+'</div>'; }).join('');
  p.addEventListener('contextmenu', function(x){ x.preventDefault(); });
  document.body.appendChild(p);
  // Con el teclado (Shift F10) no hay puntero: sale debajo del cliente.
  var r=el.getBoundingClientRect(), tecla=!ev.clientX && !ev.clientY;
  _MR={el:p, id:id, desde:Date.now(), foco:el, x:tecla?r.left:ev.clientX+2, y:tecla?r.bottom+4:ev.clientY+2};
  _mrUbicar();
  if(tecla) p.querySelector('.mr-op').focus();
  document.addEventListener('mousedown', _mrFuera, true);
  document.addEventListener('mouseup', _mrSoltar, true);
  document.addEventListener('keydown', _mrTecla, true);
  document.addEventListener('scroll', _mrScroll, true);
  window.addEventListener('resize', menuRapidoCerrar);
}
