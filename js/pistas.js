/* ── Pipeline › Pistas (Angie, 31/12/2026) ─────────────────────────────────
   «Una vista más que sea como pistas de carreras por cliente con sus hitos.»
   Un carril por cliente, de la largada (onboarding) a la meta (primera venta).

   No guarda nada propio: los cuatro primeros hitos salen de la ruta (`_ruta`),
   el lanzamiento de las campañas de Meta (`_yaLanzo`) y los tres últimos de
   las oportunidades del CRM creadas desde el lanzamiento.
   - Una etapa dada por hecha al arrastrar la tarjeta (`c.rutaMovida`) lleva la
     fecha del arrastre, no la del hecho: se marca y se dice, sin fecha.
   - La agenda y la venta no tienen fecha propia en el CRM: van sin fecha.
   Solo declaraciones: lo de la app se usa recién al correr. */
var PISTA_HITOS=[
  {k:'onboarding', l:'Onboarding'},
  {k:'estrategia', l:'Estrategia'},
  {k:'sistemas',   l:'Sistemas'},
  {k:'lanzamiento',l:'Lanzamiento'},
  {k:'lead',       l:'Primer lead'},
  {k:'agenda',     l:'Primera agenda'},
  {k:'venta',      l:'Primera venta'}
];

function _pistaFecha(d){
  return (d && !isNaN(d)) ? ('0'+d.getDate()).slice(-2)+'/'+('0'+(d.getMonth()+1)).slice(-2) : '';
}

/* Los hitos de un cliente: {k, l, ok, fecha, aprox}. */
function pistaHitos(c){
  var out={}, mov=(c.rutaMovida && typeof c.rutaMovida==='object')?c.rutaMovida:{};
  var ruta=[]; try{ ruta=_ruta(c)||[]; }catch(e){}
  ruta.forEach(function(x){
    if(x.manual || x.estado!=='hecho') return;
    var e=csmEtapaDeLabel(x.l); if(!e) return;
    var ap=!!(mov[x.l] && x.aMano), y=out[e.k];
    // Con dos registros de la misma etapa gana el comprobado; después, el más viejo.
    if(!y || (y.aprox && !ap) || (y.aprox===ap && x.fecha && y.fecha && x.fecha<y.fecha))
      out[e.k]={fecha:x.fecha||null, aprox:ap, mano:!!x.aMano};
  });
  var al=null; try{ al=_yaLanzo(c); }catch(e){}
  var salio=null;
  if(al){
    if(al.dias!=null){ salio=new Date(); salio.setHours(0,0,0,0); salio.setDate(salio.getDate()-al.dias); }
    out.lanzamiento={fecha:salio, aprox:false};
  }else if(out.lanzamiento && !out.lanzamiento.aprox) salio=out.lanzamiento.fecha;
  /* Tildada a mano el mismo día del lanzamiento o después: es la fecha en que
     se cargó en el tracker (el 02/09 entró media cartera junta), no la del hecho. */
  if(salio) ['onboarding','estrategia','sistemas'].forEach(function(k){
    var y=out[k]; if(!y || !y.mano || !y.fecha) return;
    if(y.fecha>salio || (k!=='sistemas' && y.fecha.getTime()===salio.getTime())){
      y.aprox=true;
      if(!al && y.fecha.getTime()===salio.getTime()) out.lanzamiento.aprox=true;
    }
  });
  if(salio){
    var ops=((c.ghl&&c.ghl.opportunities)||[]).filter(function(o){
      var t=new Date(o.createdAt||'').getTime();
      return !isNaN(t) && t>=salio.getTime() && !/\b(prueba|test)\b/i.test(String(o.contactName||o.name||''));
    });
    if(ops.length){
      var t0=Math.min.apply(null, ops.map(function(o){ return new Date(o.createdAt).getTime(); }));
      out.lead={fecha:new Date(t0), aprox:false};
      var r=getGhlRules(c)||{}, bajo=function(v){ return (v||[]).map(function(x){ return String(x).toLowerCase(); }); };
      var gan=bajo(r.ganado), ag=gan.concat(bajo(r.agendas), bajo(r.llamadaEnVivo), bajo(r.asistencias), bajo(r.noShows), bajo(r.presentaciones));
      var est=function(o){ return String(o.pipelineStage||'').toLowerCase(); };
      if(ops.some(function(o){ return o.status==='won' || ag.indexOf(est(o))>=0; })) out.agenda={fecha:null, aprox:false};
      if(ops.some(function(o){ return o.status==='won' || gan.indexOf(est(o))>=0; })) out.venta={fecha:null, aprox:false};
    }
  }
  return PISTA_HITOS.map(function(h){
    var y=out[h.k];
    return {k:h.k, l:h.l, ok:!!y, fecha:y?y.fecha:null, aprox:!!(y&&y.aprox)};
  });
}

/* Dónde va: el hito más lejano que alcanzó, qué le falta y cómo viene. */
function pistaEstado(c){
  var hs=pistaHitos(c), pos=-1;
  hs.forEach(function(h,i){ if(h.ok) pos=i; });
  var sig=hs[pos+1]||null, tono='', txt='';
  var al=null; try{ al=_yaLanzo(c); }catch(e){}
  if(al) txt=(al.pausado?'Campaña pausada':(al.dias==null?'Al aire':'Al aire hace '+al.dias+' d'));
  else if(hs[3].ok) txt='Sin campaña registrada';
  else{
    var q=null; try{ q=_lanzaCuenta(c); }catch(e){}
    if(q){
      if(q.faltan<0){ txt='Lanzamiento '+(-q.faltan)+' d tarde'; tono='tarde'; }
      else { txt=q.faltan===0?'Lanza hoy':'Lanza en '+q.faltan+' d'; if(q.faltan<7) tono='cerca'; }
    }
  }
  if((al&&al.pausado) || (!al&&hs[3].ok)) tono='cerca';
  return {hitos:hs, pos:pos, sig:sig, txt:txt, tono:tono,
    grupo:pos===hs.length-1?'meta':(hs[3].ok?'aire':'previa')};
}

function pistaChip(k){ S.pistaChip=k; showTickets(); }

function pistasHtml(ver){
  var data=(ver||[]).map(function(d){ return d.c; }).filter(function(c){
    return c && !c.archived && !c.bajaAt && !esProspecto(c) && !esAgencia(c);
  }).map(function(c){ return {c:c, e:pistaEstado(c)}; });
  var chip=S.pistaChip||'todos';
  var F=[['todos','Todos'],['previa','Antes de lanzar'],['aire','Lanzados, sin venta'],['meta','Llegaron a la meta']];
  var es=function(d,k){ return k==='todos' || d.e.grupo===k; };
  var chips='<div class="tu2-chips tu2-fchips" role="group" aria-label="Filtro">'+F.map(function(f){
    return '<button class="tu2-chip'+(chip===f[0]?' on':'')+'" aria-pressed="'+(chip===f[0])+'" onclick="pistaChip(\''+f[0]+'\')">'+f[1]+' <span>'+data.filter(function(d){ return es(d,f[0]); }).length+'</span></button>';
  }).join('')+'</div>';
  var fil=data.filter(function(d){ return es(d,chip); });
  if(!fil.length) return chips+'<div class="tu2-vacio">No hay clientes con este filtro.</div>';
  fil.sort(function(a,b){ return b.e.pos-a.e.pos || String(a.c.name||'').localeCompare(String(b.c.name||'')); });
  var n=PISTA_HITOS.length, x=function(i){ return ((i+.5)/n*100).toFixed(3)+'%'; };
  var filas=fil.map(function(d){
    var c=d.c, e=d.e, meta=e.grupo==='meta';
    var nodos=e.hitos.map(function(h,i){
      var hueco=!h.ok && i<e.pos;
      var t=h.l+': '+(h.ok?(h.aprox?'alcanzado, sin fecha comprobada':(_pistaFecha(h.fecha)||'alcanzado, sin fecha'))
        :(hueco?'sin registro':'pendiente'));
      return '<span class="pt-h'+(h.ok?' ok':'')+(h.aprox?' ap':'')+(hueco?' hu':'')+(i===e.pos?' act':'')+'" style="left:'+x(i)+'" title="'+esc(t)+'">'
        +'<i></i><small>'+(h.ok&&!h.aprox?_pistaFecha(h.fecha):'')+'</small></span>';
    }).join('');
    var lee=esc(c.name||'')+'. '+(e.pos<0?'En la largada':'Llegó a '+e.hitos[e.pos].l)+'. '+(e.sig?'Sigue '+e.sig.l+'. ':'')+esc(e.txt);
    return '<button type="button" class="pt-f'+(meta?' meta':'')+'" data-cli="'+c.id+'" onclick="fichaCliente('+c.id+')" aria-label="'+lee+'">'
      +'<span class="pt-n"><b>'+esc(c.name||'')+'</b><small class="'+e.tono+'">'+esc(e.txt||'Sin fecha de arranque')+'</small></span>'
      +'<span class="pt-p"><span class="pt-av" style="width:'+(meta?'100%':(e.pos<0?'0':x(e.pos)))+'"></span>'+nodos+'</span>'
      +'<span class="pt-s">'+(meta?'<b>En la meta</b>':'<small>Sigue</small>'+esc(e.sig.l))+'</span></button>';
  }).join('');
  return chips+'<div class="pt-scroll"><div class="pt">'
    +'<div class="pt-cab" aria-hidden="true"><span></span><span class="pt-ch">'+PISTA_HITOS.map(function(h,i){ return '<span style="left:'+x(i)+'">'+h.l+'</span>'; }).join('')+'</span><span></span></div>'
    +filas+'</div></div>'
    +'<div class="pt-ley"><span><i class="ok"></i>Alcanzado</span><span><i class="ap"></i>Alcanzado, sin fecha comprobada</span><span><i class="hu"></i>Sin registro</span><span><i></i>Pendiente</span></div>';
}
