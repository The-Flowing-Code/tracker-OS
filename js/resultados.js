/* Resultados: el tablero de una pantalla con todo lo de las tres pestañas
   (Angie, 03/12/2026, PDF «Resultados · con todas las métricas de las tres
   pestañas»). Se prueba primero con Logical Minds: solo los clientes de
   RES_PRUEBA ven el botón, en la ficha, pestaña Resultados.

   Lo que el diseño pide y la app no tiene, no se muestra ni se simula:
   - Atribución por primer o último anuncio: GHL guarda un solo toque.
   - «Cómo atiende» (puntajes de WhatsApp y llamadas): nadie lee hoy cada chat.
   - Los pasos del CRM por anuncio o conjunto cuando el lead no trae el anuncio:
     en Logical los de noviembre llegan solo con la campaña. Esos pasos se
     cuentan por campaña y se dice cuántos quedan afuera.

   Todo es declaración: el módulo carga antes que el script principal
   (tests/modulos.test.js) y usa sus funciones recién cuando se abre. */

var RES_PRUEBA=[1783350284169]; // Logical Minds
var _RES_META={};               // 'id|desde|hasta' -> {rows, at} | {pidiendo} | {error}

function resPrueba(c){ return !!c && RES_PRUEBA.indexOf(c.id)>=0; }

function resBotonHtml(c){
  if(!resPrueba(c)) return '';
  return '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:0 0 16px;padding:12px 14px;border:1px solid var(--border);border-radius:12px;background:var(--bg2)">'
    +'<div style="flex:1;min-width:200px;font-size:12.5px;color:var(--text2)"><b style="color:var(--strong)">Tablero nuevo de Resultados</b> · en prueba con este cliente: Meta y el CRM en una sola pantalla.</div>'
    +'<button type="button" class="btn" onclick="resAbrir('+c.id+')">Abrir el tablero nuevo →</button></div>';
}

/* ---------- Abrir, cerrar y estado ---------- */

function resAbrir(cid){
  S._res={cid:cid, camp:'', set:'', ad:'', per:'linea'};
  S.clientId=cid;
  if(typeof fichaCerrar==='function') fichaCerrar();
  var el=document.getElementById('res-pagina');
  if(!el){
    el=document.createElement('div'); el.id='res-pagina';
    el.setAttribute('role','dialog'); el.setAttribute('aria-modal','true');
    document.body.appendChild(el);
  }
  document.body.style.overflow='hidden';
  if(!window._resEsc){
    window._resEsc=function(e){ if(e.key==='Escape' && document.getElementById('res-pagina')) resVolver(); };
    document.addEventListener('keydown', window._resEsc);
  }
  if(!window._resTam){
    window._resTam=function(){ clearTimeout(window._resTamT); window._resTamT=setTimeout(function(){ if(document.getElementById('res-pagina')) resPintar(); }, 200); };
    window.addEventListener('resize', window._resTam);
  }
  resPintar();
  el.scrollTop=0;
}

function resVolver(){
  var el=document.getElementById('res-pagina'), cid=S._res&&S._res.cid;
  if(el) el.remove();
  document.body.style.overflow='';
  if(cid && typeof fichaCliente==='function') fichaCliente(cid, 'resultados');
}

function resFiltro(k, v){
  var r=S._res; if(!r) return;
  r[k]=v;
  if(k==='camp'){ r.set=''; r.ad=''; }
  if(k==='set'){ r.ad=''; }
  resPintar();
}

// Una fila del desglose filtra toda la página por ella.
function resElegir(camp, set, ad){
  var r=S._res; if(!r) return;
  r.camp=camp||''; r.set=set||''; r.ad=ad||''; r.leadF=null;
  resPintar();
  var el=document.getElementById('res-pagina'); if(el) el.scrollTop=0;
}

/* ---------- Fechas ---------- */

function _resDia(s){ return String(s||'').slice(0,10); }
function _resSuma(d, n){ var x=new Date(d+'T12:00:00'); x.setDate(x.getDate()+n); return isoDate(x); }
function _resDias(a, b){ return Math.round((new Date(b+'T12:00:00')-new Date(a+'T12:00:00'))/864e5)+1; }
function _resDM(d){ return d?(d.slice(8,10)+'/'+d.slice(5,7)):''; }
function _resLunes(d){ var x=new Date(d+'T12:00:00'); x.setDate(x.getDate()-((x.getDay()+6)%7)); return isoDate(x); }

// El período elegido, y el anterior del mismo largo, para las flechas.
function _resRango(c, per){
  var hoy=isoDate(new Date()), L=(typeof _linLineas==='function')?_linLineas(c):[], desde, hasta=hoy, et;
  var m=/^L:(.+)$/.exec(per||'');
  if(m){
    var ln=L.filter(function(x){ return x.letra===m[1]; })[0];
    if(ln){ desde=ln.desde; hasta=ln.hasta?_resSuma(ln.hasta,-1):hoy; et='Línea '+ln.letra; }
  }
  var fm=/^F:(\d{4}-\d{2}-\d{2}):(\d{4}-\d{2}-\d{2})$/.exec(per||'');
  if(fm){ desde=fm[1]<=fm[2]?fm[1]:fm[2]; hasta=fm[1]<=fm[2]?fm[2]:fm[1]; et=_resDM(desde)+' al '+_resDM(hasta); }
  var sinAntes=false;
  if(!desde && per==='todo' && L.length){ desde=L[0].desde; et='Todo el histórico'; sinAntes=true; }
  if(!desde && per==='linea' && L.length){ var u=L[L.length-1]; desde=u.desde; et='Desde la línea actual ('+u.letra+')'; }
  if(!desde){ var n=(per==='14'||per==='90')?+per:30; desde=_resSuma(hoy, 1-n); et='Últimos '+n+' días'; }
  if(hasta>hoy) hasta=hoy;
  var largo=_resDias(desde, hasta), pHasta=_resSuma(desde,-1);
  // Todo el histórico no tiene un antes del mismo largo: van sin flechas.
  if(sinAntes) return {desde:desde, hasta:hasta, largo:largo, pDesde:desde, pHasta:_resSuma(desde,-1), et:et, sinAntes:true};
  return {desde:desde, hasta:hasta, largo:largo, pDesde:_resSuma(pHasta, 1-largo), pHasta:pHasta, et:et};
}

/* ---------- Meta: un pedido por día y por anuncio ---------- */

function _resLeads(acts){
  var v={};
  (acts||[]).forEach(function(a){ v[a.action_type]=(v[a.action_type]||0)+(Number(a.value)||0); });
  var lpv=v.landing_page_view||0;
  var leads=v.lead!=null?v.lead:((v['offsite_conversion.fb_pixel_lead']||0)+(v['onsite_conversion.lead_grouped']||0));
  return {leads:leads, lpv:lpv};
}

async function _resPedir(c, d0, d1){
  var k=c.id+'|'+d0+'|'+d1, h=_RES_META[k];
  if(h && (h.pidiendo || (h.rows && Date.now()-h.at<30*60000) || (h.error && Date.now()-h.at<60000))) return;
  if(!c.metaToken || !c.metaAccountId){ _RES_META[k]={error:'El cliente no tiene Meta conectado', at:Date.now()}; return; }
  _RES_META[k]={pidiendo:true, at:Date.now()};
  try{
    var url='https://graph.facebook.com/v25.0/act_'+c.metaAccountId+'/insights?level=ad&time_increment=1&limit=500'
      +'&fields=ad_id,ad_name,adset_id,adset_name,campaign_id,campaign_name,spend,impressions,inline_link_clicks,actions'
      +'&time_range='+encodeURIComponent(JSON.stringify({since:d0, until:d1}))+'&access_token='+c.metaToken;
    var rows=[], pag=0;
    while(url && pag<40){
      var r=await fetch(url), j=await r.json();
      if(j.error) throw new Error(j.error.message||'Meta');
      (j.data||[]).forEach(function(x){
        var a=_resLeads(x.actions);
        rows.push({d:x.date_start, ad:String(x.ad_id), adN:x.ad_name||'', set:String(x.adset_id), setN:x.adset_name||'',
          camp:String(x.campaign_id), campN:x.campaign_name||'', spend:Number(x.spend)||0, imp:Number(x.impressions)||0,
          clk:Number(x.inline_link_clicks)||0, lpv:a.lpv, leads:a.leads});
      });
      url=j.paging&&j.paging.next; pag++;
    }
    _RES_META[k]={rows:rows, at:Date.now()};
  }catch(e){ _RES_META[k]={error:String(e&&e.message||e), at:Date.now()}; }
  if(document.getElementById('res-pagina') && S._res && S._res.cid===c.id) resPintar();
}

/* ---------- Atribución del CRM a la campaña y al anuncio ---------- */

// Los nombres viejos de campañas y conjuntos: el lead guarda el nombre que
// tenía la campaña cuando entró (en Logical, «LogicalMinds & Evolve | Nuevos»
// pasó a llamarse «evolve | logical-minds | frio | web-registro | 2026-10»).
function _resAlias(c){
  var al={};
  (c.metaChanges||[]).forEach(function(x){
    if(!x || x.tipo!=='renombrado') return;
    var m=/antes:\s*(.+)$/.exec(String(x.detalle||''));
    if(m && x.ad) al[_n(m[1])]=_n(x.ad);
  });
  return function(nom){ var v=_n(nom), i=0; while(al[v] && i<5){ v=al[v]; i++; } return v; };
}

function _resOpAd(o){
  var s=o.source||{}, fa=o.formAnswers||{};
  return String(fa.utm_ad||s.adId||s.utmAd||s.utmContent||'').trim();
}

// Dice a qué campaña (nombre normalizado) y a qué anuncio (id de Meta) va cada lead.
function _resAtrib(c, rows){
  var A=(typeof ghlAtribucion==='function')?ghlAtribucion(c):null, alias=_resAlias(c);
  var porNomAd={}, porIdAd={};
  rows.forEach(function(r){ porIdAd[r.ad]=r; porNomAd[_n(r.adN)]=porNomAd[_n(r.adN)]||r; });
  return function(o){
    var camp=A?String(A.campaignOf(o)||''):'';
    var raw=_resOpAd(o), r=null;
    if(raw){
      r=porIdAd[raw]||porNomAd[_n(raw)]||null;
      if(!r && _n(raw).length>=4){
        var vn=_n(raw);
        Object.keys(porNomAd).some(function(k){ if(k.indexOf(vn)>=0||vn.indexOf(k)>=0){ r=porNomAd[k]; return true; } return false; });
      }
    }
    return {camp:camp?alias(camp):(r?alias(r.campN):''), ad:r?r.ad:'', set:r?r.set:'', conAd:!!r};
  };
}

/* ---------- Los números ---------- */

function _resMon(c){ return (typeof fxActiva==='function' && fxActiva(c))?'USD':(c.metaCurrency||'USD'); }
function _resGasto(c, n){ return (typeof aUsd==='function')?Number(aUsd(c, n))||0:n; }
function _resPlata(c, n){ return n==null||!isFinite(n)?'—':_linPlata(n, _resMon(c)); }
function _resNum(n){ return n==null||!isFinite(n)?'—':Math.round(n).toLocaleString('es-AR'); }
function _resPct(n){ return n==null||!isFinite(n)?'—':(n*100).toLocaleString('es-AR',{maximumFractionDigits:n<0.1?1:0})+' %'; }

function _resMetaTot(c, rows){
  var t={spend:0, imp:0, clk:0, lpv:0, leads:0, ads:{}};
  rows.forEach(function(r){ t.spend+=r.spend; t.imp+=r.imp; t.clk+=r.clk; t.lpv+=r.lpv; t.leads+=r.leads; if(r.spend>0) t.ads[r.ad]=1; });
  t.spend=_resGasto(c, t.spend); t.nAds=Object.keys(t.ads).length;
  return t;
}

// Los pasos del CRM de un grupo de leads. Una etapa sin reglas queda en null:
// «no está en el CRM», no cero.
function _resPasos(c, ops){
  var R=getGhlRules(c), A=ghlReglasAcum(R);
  var en=function(l, st){ return l.indexOf(st)>=0; };
  var p={reg:ops.length, agenda:0, vivo:0, noShow:0, calif:R.sql.length?0:null, pres:A.presentaciones.length?0:null, cierre:0, vendido:0};
  ops.forEach(function(o){
    var st=_n(o.pipelineStage), lp=_linPaso(o), won=o.status==='won' || en(R.ganado, st);
    if(lp.agenda) p.agenda++;
    if(lp.vivo) p.vivo++;
    if(R.noShows.length?en(R.noShows, st):/no asisti/i.test(o.pipelineStage||'')) p.noShow++;
    if(p.calif!=null && (won || en(R.sql, st))) p.calif++;
    if(p.pres!=null && (won || en(A.presentaciones, st))) p.pres++;
    if(won){ p.cierre++; p.vendido+=Number(o.monetaryValue)||0; }
  });
  return p;
}

// Filtra lo de Meta y lo del CRM con los filtros de arriba.
function _resCorte(c, todas, atrib, f, d0, d1){
  var al=getActiveLine(c.conversionLines||[]), fuera=(al&&al.excludedCampaigns)||[];
  var rows=todas.filter(function(r){
    return r.d>=d0 && r.d<=d1 && fuera.indexOf(r.camp)<0
      && (!f.camp || r.camp===f.camp) && (!f.set || r.set===f.set) && (!f.ad || r.ad===f.ad);
  });
  var campNom=null;
  if(f.camp){
    var alias=_resAlias(c); campNom={};
    todas.forEach(function(r){ if(r.camp===f.camp) campNom[alias(r.campN)]=1; });
  }
  var sinAd=0;
  var ops=_linOps(c).filter(function(o){
    var d=_resDia(o.createdAt); if(d<d0 || d>d1) return false;
    if(!f.camp && !f.set && !f.ad) return true;
    var a=atrib(o);
    if(f.camp && !(campNom[a.camp] || (a.conAd && todas.some(function(r){ return r.ad===a.ad && r.camp===f.camp; })))) return false;
    if(f.set || f.ad){
      if(!a.conAd){ sinAd++; return false; }
      if(f.set && a.set!==f.set) return false;
      if(f.ad && a.ad!==f.ad) return false;
    }
    return true;
  });
  return {rows:rows, ops:ops, sinAd:sinAd};
}

/* ---------- Piezas de la página ---------- */

// La flecha contra el período anterior. `bueno`: 'baja' (costos), 'sube' o null.
function _resFlecha(cur, prev, bueno){
  if(cur==null || prev==null || !isFinite(cur) || !isFinite(prev) || prev===0) return '';
  var d=(cur-prev)/Math.abs(prev); if(Math.abs(d)<0.005) return '<span class="rs-fl">= 0 %</span>';
  var sube=d>0, ok=bueno==null?null:((bueno==='baja')!==sube);
  return '<span class="rs-fl '+(ok===null?'':(ok?'rs-ok':'rs-mal'))+'">'+(sube?'▲':'▼')+' '+Math.round(Math.abs(d)*100)+' %</span>';
}

function _resSel(et, k, val, ops){
  return '<label class="rs-f"><span>'+et+'</span><select onchange="resFiltro(\''+k+'\',this.value)">'
    +ops.map(function(o){ return '<option value="'+esc(o[0])+'"'+(o[0]===val?' selected':'')+'>'+esc(o[1])+'</option>'; }).join('')
    +'</select></label>';
}

function _resArbolMeta(c){
  var idx={};
  (c.conversionLines||[]).forEach(function(l){
    (l.metaCampaigns||[]).forEach(function(cp){
      idx[cp.id]=idx[cp.id]||cp;
      (cp.adsets||[]).forEach(function(s){
        idx[s.id]=idx[s.id]||s;
        (s.ads||[]).forEach(function(a){ idx[a.id]=idx[a.id]||a; });
      });
    });
  });
  return idx;
}

function _resEstado(x){
  var s=String((x&&(x.effectiveStatus||x.status))||'').toUpperCase();
  return s==='ACTIVE'?'prendido':(s?'apagado':'');
}

function _resEmbudoHtml(c, M, P, pM, pP, ciego){
  var g=M?M.spend:null, pg=pM?pM.spend:null;
  var sinCrmTxt=ciego?'el CRM no dice el anuncio':'no está en el CRM';
  var pl=function(n, uno, varios){ return n+' '+(n===1?uno:varios); };
  var pasos=[
    ['Registro', P.reg, pP.reg, P.reg==null?sinCrmTxt:pl(P.reg,'registro','registros')],
    ['Agenda', P.agenda, pP.agenda, P.agenda==null?sinCrmTxt:pl(P.agenda,'agenda','agendas')],
    ['En vivo', P.vivo, pP.vivo, P.vivo==null?sinCrmTxt:pl(P.vivo,'llamada','llamadas')],
    ['Calificada', P.calif, pP.calif, P.calif==null?sinCrmTxt:pl(P.calif,'calificada','calificadas')],
    ['Presentación', P.pres, pP.pres, P.pres==null?sinCrmTxt:pl(P.pres,'presentación','presentaciones')],
    ['Cierre', P.cierre, pP.cierre, P.cierre==null?sinCrmTxt:pl(P.cierre,'cierre','cierres')]
  ];
  var costos=pasos.map(function(s){ return (g!=null && s[1])?g/s[1]:null; });
  var max=Math.max.apply(null, costos.filter(function(x){ return x!=null; }).concat([1]));
  // Dónde más se corta: el paso con menos pasaje entre los que tienen datos.
  var peor=null;
  [[0,1],[1,2],[2,5]].forEach(function(par){
    var a=pasos[par[0]][1], b=pasos[par[1]][1];
    if(a>=5 && b!=null){ var t=b/a; if(!peor || t<peor.t) peor={t:t, de:pasos[par[0]][0], a:pasos[par[1]][0], n:b, m:a, i:par[1]}; }
  });
  var cel=pasos.map(function(s, i){
    var cost=costos[i], h=cost!=null?Math.max(6, Math.round(cost/max*78)):0;
    var sinCrm=s[1]==null, cero=!sinCrm && !s[1];
    var ant=null; for(var j=i-1;j>=0;j--){ if(pasos[j][1]!=null){ ant=pasos[j][1]; break; } }
    var val=sinCrm?'—':(cero?((g && (i===0 || ant>0))?'más de '+_resPlata(c, g):'—'):_resPlata(c, cost));
    var pc=(pg!=null && s[2])?pg/s[2]:null;
    return '<div class="rs-paso'+(peor&&peor.i===i?' rs-corte':'')+'">'
      +'<div class="rs-barra">'+(h?'<i style="height:'+h+'px"></i>':'<i class="rs-vacia"></i>')+'</div>'
      +'<div class="rs-val'+(cero||sinCrm?' rs-tenue':'')+(/^más/.test(val)?' rs-chico':'')+'">'+val+'</div>'
      +'<div class="rs-et">'+s[0]+'</div><div class="rs-sub">'+esc(s[3])+'</div>'
      +(cost!=null?_resFlecha(cost, pc, 'baja'):'')+'</div>';
  }).join('');
  var vend='<div class="rs-paso"><div class="rs-barra"><i class="rs-vacia"></i></div>'
    +'<div class="rs-val'+(P.vendido?'':' rs-tenue')+'">'+(P.vendido?_linPlata(P.vendido, 'USD'):'—')+'</div>'
    +'<div class="rs-et">Vendido</div><div class="rs-sub">ROAS '+(g&&P.vendido!=null?(P.vendido/g).toLocaleString('es-AR',{maximumFractionDigits:1}):'—')+'x</div></div>';
  return {peor:peor, html:'<div class="rs-embudo"><div class="rs-inv"><div class="rs-et">Inversión</div>'
    +'<div class="rs-big">'+(g!=null?_resPlata(c, g):'…')+'</div>'
    +'<div class="rs-sub">Meta · '+(M?M.nAds:'…')+' anuncios</div>'+(g!=null?_resFlecha(g, pg, null):'')+'</div>'
    +'<div class="rs-pasos">'+cel+vend+'</div></div>'};
}

function _resColsHtml(c, M, P, pM, pP){
  var f=function(et, cur, prev, bueno, fmt){
    return '<div class="rs-fila"><span>'+et+'</span><span>'+_resFlecha(cur, prev, bueno)+'<b>'+fmt(cur)+'</b></span></div>';
  };
  var pl=function(n){ return _resPlata(c, n); }, dv=function(a, b){ return (a!=null && b)?a/b:null; };
  var dvV=function(a, b){ return a?dv(a, b):null; };
  var x=function(n){ return n==null||!isFinite(n)?'—':n.toLocaleString('es-AR',{maximumFractionDigits:1})+'x'; };
  var m=M||{}, pm=pM||{};
  var col=function(t, filas){ return '<div class="rs-col"><div class="rs-colt">'+t+'</div>'+filas.join('')+'</div>'; };
  return '<div class="rs-cols">'
    +col('Atracción · Meta', [
      f('Impresiones', m.imp, pm.imp, 'sube', _resNum),
      f('CPM', dv(m.spend, m.imp/1000), dv(pm.spend, pm.imp/1000), 'baja', pl),
      f('CTR', dv(m.clk, m.imp), dv(pm.clk, pm.imp), 'sube', _resPct),
      f('Costo por visita', dv(m.spend, m.lpv), dv(pm.spend, pm.lpv), 'baja', pl)])
    +col('Top of funnel', [
      f('Agendan (%)', dv(P.agenda, P.reg), dv(pP.agenda, pP.reg), 'sube', _resPct),
      f('Costo por lead en Meta', dv(m.spend, m.leads), dv(pm.spend, pm.leads), 'baja', pl),
      f('Opt-in de la landing', dv(P.reg, m.lpv), dv(pP.reg, pm.lpv), 'sube', _resPct),
      f('Leads en Meta', m.leads, pm.leads, 'sube', _resNum)])
    +col('Middle of funnel', [
      f('Show rate', dv(P.vivo, P.agenda), dv(pP.vivo, pP.agenda), 'sube', _resPct),
      f('No shows', P.noShow, pP.noShow, 'baja', _resNum),
      f('No shows (%)', dv(P.noShow, P.agenda), dv(pP.noShow, pP.agenda), 'baja', _resPct),
      f('Close rate (asistencias)', dv(P.cierre, P.vivo), dv(pP.cierre, pP.vivo), 'sube', _resPct)])
    +col('Bottom of funnel', [
      f('ROAS', dv(P.vendido, m.spend), dv(pP.vendido, pm.spend), 'sube', x),
      f('Ticket promedio', dvV(P.vendido, P.cierre), dvV(pP.vendido, pP.cierre), 'sube', pl),
      f('Revenue por show', dvV(P.vendido, P.vivo), dvV(pP.vendido, pP.vivo), 'sube', pl),
      f('Facturación por agenda', dvV(P.vendido, P.agenda), dvV(pP.vendido, pP.agenda), 'sube', pl)])
    +'</div>';
}

// Semana a semana: el costo por registro y las agendas, con los cambios marcados.
function _resSemanasHtml(c, todas, atrib, f, R){
  var hoy=isoDate(new Date()), ini=_resLunes(R.desde < _resSuma(hoy,-55)?R.desde:_resSuma(hoy,-55));
  var sem=[]; for(var d=ini; d<=hoy; d=_resSuma(d,7)) sem.push({desde:d, hasta:_resSuma(d,6)});
  // Con un conjunto o un anuncio elegido y un CRM que no dice el anuncio, el
  // gráfico pasa a los leads de Meta: si no, quedaba vacío.
  var kT=_resCorte(c, todas, atrib, f, ini, hoy), ciego=!!(f.set||f.ad) && !kT.ops.length && kT.sinAd>0;
  sem.forEach(function(s){
    var k=_resCorte(c, todas, atrib, f, s.desde, s.hasta), P=_resPasos(c, k.ops), MT=_resMetaTot(c, k.rows);
    s.gasto=MT.spend; s.reg=ciego?MT.leads:P.reg; s.ag=ciego?MT.leads:P.agenda;
    s.cpr=s.reg?s.gasto/s.reg:null; s.en=s.hasta>=R.desde && s.desde<=R.hasta;
  });
  // El ancho del dibujo es el de la pantalla: con un ancho fijo, a pantalla
  // completa todo se agrandaba (letras y alto) en vez de estirarse.
  var pg=document.getElementById('res-pagina'), anchoPg=pg?pg.clientWidth:1000;
  var W=Math.max(760, Math.round(anchoPg-80-(S._res&&S._res.letra && anchoPg>1100?456:0))), x0=170, ancho=(W-x0-20)/sem.length, cx=function(i){ return x0+ancho*(i+0.5); };
  var vals=sem.map(function(s){ return s.cpr; }).filter(function(v){ return v!=null; });
  var mx=Math.max.apply(null, vals.concat([1])), my=Math.max.apply(null, sem.map(function(s){ return s.ag; }).concat([1]));
  var y=function(v){ return 165-Math.round(v/mx*100); };
  var pts=sem.map(function(s, i){ return s.cpr==null?null:[cx(i), y(s.cpr)]; });
  var path='', abierto=false;
  pts.forEach(function(p){ if(!p){ abierto=false; return; } path+=(abierto?'L':'M')+p[0]+' '+p[1]; abierto=true; });
  var mon=_resMon(c), svg='<svg viewBox="0 0 '+W+' 330" class="rs-svg" role="img" aria-label="Costo por registro y agendas por semana">';
  sem.forEach(function(s, i){ if(s.en) svg+='<rect x="'+(x0+ancho*i)+'" y="20" width="'+ancho+'" height="285" class="rs-sem-en"/>'; });
  svg+=(ciego?'<text x="0" y="95" class="rs-lab">Costo por lead</text><text x="0" y="112" class="rs-lab2">en Meta, '+mon+'</text>'
      +'<text x="0" y="245" class="rs-lab">Leads en Meta</text><text x="0" y="262" class="rs-lab2">el CRM no dice el anuncio</text>'
    :'<text x="0" y="95" class="rs-lab">Costo por registro</text><text x="0" y="112" class="rs-lab2">Meta ÷ registros del CRM, '+mon+'</text>'
      +'<text x="0" y="245" class="rs-lab">Agendas</text><text x="0" y="262" class="rs-lab2">de los que entraron esa semana</text>')
    +'<line x1="'+x0+'" x2="'+(W-20)+'" y1="180" y2="180" class="rs-eje"/>';
  // Los cambios: el corte de cada línea que cae en el gráfico.
  var cambios=[];
  ((typeof _linLineas==='function')?_linLineas(c):[]).forEach(function(ln){
    if(ln.base || ln.desde<ini) return;
    var txt=ln.items.map(function(x){ return x.texto; }).filter(Boolean);
    cambios.push({d:ln.desde, letra:ln.letra, txt:txt[0]||'cambio', mas:txt.length-1});
  });
  cambios.forEach(function(k, i){
    var dd=_resDias(ini, k.d)-1, xx=x0+ancho*(dd/7);
    var sel=S._res && S._res.letra===k.letra;
    svg+='<line x1="'+xx+'" x2="'+xx+'" y1="30" y2="305" class="rs-mk"/>'
      +'<g class="rs-mkg'+(sel?' rs-on':'')+'" role="button" tabindex="0" onclick="resLetra(\''+esc(k.letra)+'\')" onkeydown="if(event.key===\'Enter\')resLetra(\''+esc(k.letra)+'\')">'
      +'<title>Línea '+esc(k.letra)+' · '+_resDM(k.d)+' · '+esc(k.txt)+'</title>'
      +'<circle cx="'+xx+'" cy="22" r="11" class="rs-mkc"/><text x="'+xx+'" y="26" class="rs-mkt">'+esc(k.letra)+'</text></g>';
  });
  if(path) svg+='<path d="'+path+'" class="rs-linea"/>';
  pts.forEach(function(p, i){ if(p) svg+='<circle cx="'+p[0]+'" cy="'+p[1]+'" r="4.5" class="rs-pt"/><text x="'+p[0]+'" y="'+(p[1]-12)+'" class="rs-ptt">'+esc(_resPlata(c, sem[i].cpr))+'</text>'; });
  sem.forEach(function(s, i){
    var h=Math.round(s.ag/my*60);
    svg+='<rect x="'+(cx(i)-18)+'" y="'+(280-h)+'" width="36" height="'+Math.max(h,2)+'" rx="3" class="rs-bar"/>'
      +'<text x="'+cx(i)+'" y="'+(272-h)+'" class="rs-ptt">'+s.ag+'</text>'
      +'<text x="'+cx(i)+'" y="322" class="rs-lab2" text-anchor="middle">'+_resDM(s.desde)+'</text>'
      +'<title>Semana del '+_resDM(s.desde)+': '+esc(_resPlata(c, s.gasto))+' de inversión, '+(ciego?s.reg+' leads en Meta':s.reg+' registros, '+s.ag+' agendas')+'</title>';
  });
  svg+='</svg>';
  var LL=(typeof _linLineas==='function')?_linLineas(c):[], act=LL[LL.length-1];
  var actTxt=act?((act.items.map(function(x){ return x.texto; }).filter(Boolean)[0])||'Antes del primer cambio'):'';
  var letra=S._res&&S._res.letra, lado=letra?_resLadoHtml(c, todas, atrib, f, letra):'';
  return '<div class="rs-h"><span>Semana a semana · sombreadas las del período</span><span class="rs-tenue">Pasá el mouse por una semana</span></div>'
    +'<div class="rs-semwrap"><div class="rs-semcol"><div class="rs-card rs-scroll">'+svg+'</div>'
    +(act?'<div class="rs-mks"><span>Línea actual <b>'+esc(act.letra)+'</b> · desde '+_resDM(act.desde)+' · <span style="color:var(--strong)">'+esc(actTxt)+'</span></span>'
      +'<span class="rs-tenue">Tocá cualquier letra para ver qué cambió ahí. Todas están en Período.</span></div>':'')
    +'</div>'+lado+'</div>';
}

// El desglose: campaña › conjunto › anuncio. Una fila filtra la página.
function _resDesgloseHtml(c, todas, atrib, f, R, idx){
  var k=_resCorte(c, todas, atrib, {camp:f.camp, set:'', ad:''}, R.desde, R.hasta);
  var mon=_resMon(c), arb={};
  k.rows.forEach(function(r){
    var cp=arb[r.camp]=arb[r.camp]||{id:r.camp, n:r.campN, rows:[], sets:{}};
    cp.rows.push(r);
    var st=cp.sets[r.set]=cp.sets[r.set]||{id:r.set, n:r.setN, rows:[], ads:{}};
    st.rows.push(r);
    (st.ads[r.ad]=st.ads[r.ad]||{id:r.ad, n:r.adN, rows:[]}).rows.push(r);
  });
  var opsCamp=function(cid){ return _resCorte(c, todas, atrib, {camp:cid, set:'', ad:''}, R.desde, R.hasta).ops; };
  var opsDe=function(lvl, id){ return k.ops.filter(function(o){ var a=atrib(o); return a.conAd && a[lvl]===id; }); };
  var hayAd=k.ops.some(function(o){ return atrib(o).conAd; });
  var celdas=function(M, P, conCrm){
    var g=M.spend, cc=function(n){ return n?'<small>'+_resPlata(c, g/n)+'</small>':''; };
    var crm=function(n){ return conCrm?('<b>'+n+'</b>'+cc(n)):'<span class="rs-tenue">—</span>'; };
    return '<td><b>'+_resPlata(c, g)+'</b></td><td><b>'+_resNum(M.leads)+'</b>'+cc(M.leads)+'</td>'
      +'<td>'+crm(P.agenda)+'</td><td>'+crm(P.vivo)+'</td><td>'+crm(P.cierre)+'</td>'
      +'<td>'+(conCrm&&P.vendido?_linPlata(P.vendido,'USD'):'<span class="rs-tenue">—</span>')+'</td>'
      +'<td class="'+(conCrm&&P.vendido&&g&&P.vendido/g>=1?'rs-roas':'rs-tenue')+'">'+(conCrm&&g?(P.vendido/g).toLocaleString('es-AR',{maximumFractionDigits:1})+'x':'—')+'</td>';
  };
  var js=function(s){ return '\''+String(s).replace(/[^0-9A-Za-z_-]/g,'')+'\''; };
  var filas='';
  Object.keys(arb).map(function(id){ return arb[id]; }).sort(function(a,b){ return _resMetaTot(c,b.rows).spend-_resMetaTot(c,a.rows).spend; }).forEach(function(cp){
    var M=_resMetaTot(c, cp.rows), info=idx[cp.id];
    if(M.spend<=0 && !M.leads) return;
    filas+='<tr class="rs-tc'+(f.camp===cp.id?' rs-on':'')+'" onclick="resElegir('+js(cp.id)+')"><td><div class="rs-nom">'+esc(cp.n)+'</div><div class="rs-sub">campaña'+(info?' · '+_resEstado(info):'')+'</div></td>'
      +celdas(M, _resPasos(c, opsCamp(cp.id)), true)+'</tr>';
    Object.keys(cp.sets).map(function(id){ return cp.sets[id]; }).sort(function(a,b){ return _resMetaTot(c,b.rows).spend-_resMetaTot(c,a.rows).spend; }).forEach(function(st){
      var MS=_resMetaTot(c, st.rows), si=idx[st.id]; if(MS.spend<=0 && !MS.leads) return;
      var opt=si&&(si.evento||si.optim)?(' · optimiza a '+(si.evento||si.optim)):'';
      filas+='<tr class="rs-ts'+(f.set===st.id?' rs-on':'')+'" onclick="resElegir('+js(cp.id)+','+js(st.id)+')"><td><div class="rs-nom">'+esc(st.n)+'</div><div class="rs-sub">conjunto'+(si?' · '+_resEstado(si):'')+esc(opt)+'</div></td>'
        +celdas(MS, _resPasos(c, opsDe('set', st.id)), hayAd)+'</tr>';
      var chicos=0;
      Object.keys(st.ads).map(function(id){ return st.ads[id]; }).sort(function(a,b){ return _resMetaTot(c,b.rows).spend-_resMetaTot(c,a.rows).spend; }).forEach(function(ad){
        var MA=_resMetaTot(c, ad.rows), ai=idx[ad.id];
        if(MA.spend<2 && !MA.leads){ if(MA.spend>0) chicos++; return; }
        var th=ai&&ai.thumbnail?'<img src="'+esc(ai.thumbnail)+'" alt="" loading="lazy">':'<span class="rs-thv"></span>';
        filas+='<tr class="rs-ta'+(f.ad===ad.id?' rs-on':'')+'" onclick="resElegir('+js(cp.id)+','+js(st.id)+','+js(ad.id)+')"><td><div class="rs-ad">'+th+'<div><div class="rs-nom">'+esc(ad.n)+'</div><div class="rs-sub">anuncio'+(ai?' · '+_resEstado(ai):'')+'</div></div></div></td>'
          +celdas(MA, _resPasos(c, opsDe('ad', ad.id)), hayAd)+'</tr>';
      });
      if(chicos) filas+='<tr class="rs-ta rs-nada"><td colspan="8">+ '+chicos+' anuncio'+(chicos>1?'s':'')+' que casi no gastaron (menos de '+mon+' 2)</td></tr>';
    });
  });
  if(!filas) filas='<tr><td colspan="8" class="rs-tenue" style="padding:18px">Meta no muestra inversión en este período.</td></tr>';
  return '<div class="rs-h"><span>Desglose · campaña › conjunto › anuncio</span></div>'
    +'<p class="rs-nota">Tocá una fila: la página se filtra por ella. Los leads salen de Meta; agendas, en vivo, cierres y lo vendido, del CRM'
    +(hayAd?'.':', y el CRM solo dice de qué campaña vino cada lead, no de qué anuncio: por eso van por campaña.')+'</p>'
    +'<div class="rs-card rs-scroll"><table class="rs-tabla"><thead><tr><th>Campaña › conjunto › anuncio</th><th>Gasto</th><th>Leads</th><th>Agenda</th><th>En vivo</th><th>Cierres</th><th>Vendido</th><th>ROAS</th></tr></thead>'
    +'<tbody>'+filas+'</tbody></table></div>';
}

function _resCss(){
  return '<style>'
    +'#res-pagina{position:fixed;inset:0;z-index:900;overflow:auto;background:var(--bg);color:var(--text2);font-size:13px}'
    +'#res-pagina .rs-env{width:100%;margin:0;padding:22px clamp(16px,2.5vw,40px) 60px}'
    +'#res-pagina b{color:var(--strong)}'
    +'.rs-top{display:flex;align-items:center;gap:16px;flex-wrap:wrap;justify-content:space-between}'
    +'.rs-top h1{font-size:20px;color:var(--strong);margin:0;font-weight:700;letter-spacing:-0.01em}'
    +'.rs-top .btn{white-space:nowrap}'
    +'.rs-filtros{display:flex;gap:12px;flex-wrap:wrap;margin:20px 0 6px;padding-bottom:18px;border-bottom:1px solid var(--border)}'
    +'.rs-f{display:flex;flex-direction:column;gap:6px;font-size:11.5px;color:var(--text3);min-width:150px;flex:1}'
    +'.rs-f select{background:var(--bg2);color:var(--strong);border:1px solid var(--border);border-radius:9px;padding:9px 10px;font-size:13px;width:100%}'
    +'.rs-nota{font-size:12px;color:var(--text3);margin:8px 0 14px}'
    +'.rs-card{border:1px solid var(--border);border-radius:14px;background:var(--bg2);padding:16px 18px;margin:12px 0 20px}'
    +'.rs-scroll{overflow-x:auto}'
    +'.rs-h{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-top:26px;font-size:11.5px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:var(--text3)}'
    +'.rs-h .rs-alerta{text-transform:none;letter-spacing:0;color:#f5b74a;font-weight:500}'
    +'.rs-que li{padding:11px 0;border-top:1px solid var(--border);list-style:none;display:flex;gap:10px;line-height:1.5}'
    +'.rs-que li:first-child{border-top:0}.rs-que ul{margin:0;padding:0}'
    +'.rs-que li:before{content:"";flex:0 0 8px;height:8px;border-radius:50%;background:#f5b74a;margin-top:6px}'
    +'.rs-que li.rs-aviso{color:#f5b74a}'
    +'.rs-embudo{display:flex;gap:18px;align-items:flex-end;margin:14px 0 18px;overflow-x:auto}'
    +'.rs-inv{flex:0 0 auto;min-width:170px;white-space:nowrap;padding-right:18px;border-right:1px solid var(--border)}'
    +'.rs-big{font-size:30px;font-weight:800;color:var(--accent);letter-spacing:-0.02em;line-height:1.15;margin:4px 0}'
    +'.rs-pasos{display:grid;grid-template-columns:repeat(7,minmax(118px,1fr));gap:12px;flex:1}'
    +'.rs-paso{padding:10px;border-radius:12px;border:1px solid transparent}'
    +'.rs-paso.rs-corte{border-color:rgba(245,183,74,.45);background:rgba(245,183,74,.05)}'
    +'.rs-barra{height:82px;display:flex;align-items:flex-end;margin-bottom:8px}'
    +'.rs-barra i{display:block;width:100%;border-radius:6px 6px 2px 2px;background:linear-gradient(180deg,var(--accent),rgba(200,255,71,.35))}'
    +'.rs-barra i.rs-vacia{height:2px;background:none;border-top:2px dashed var(--border)}'
    +'.rs-val{font-size:18px;font-weight:700;color:var(--strong)}'
    +'.rs-et{font-size:11px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--text2);margin-top:4px}'
    +'.rs-sub{font-size:11.5px;color:var(--text3);margin-top:2px}'
    +'.rs-tenue,.rs-val.rs-tenue{color:var(--text3)}.rs-val.rs-chico{font-size:13.5px;font-weight:600}'
    +'.rs-fl{font-size:11px;color:var(--text3);margin-right:8px;white-space:nowrap}'
    +'.rs-fl.rs-ok{color:var(--accent)}.rs-fl.rs-mal{color:#f5b74a}'
    +'.rs-paso .rs-fl,.rs-inv .rs-fl{display:block;margin-top:4px}'
    +'.rs-banda{border:1px solid rgba(245,183,74,.35);background:rgba(245,183,74,.06);border-radius:12px;padding:12px 16px;margin:6px 0 16px;line-height:1.5}'
    +'.rs-banda b{color:#f5b74a}'
    +'.rs-cols{display:grid;grid-template-columns:repeat(4,minmax(220px,1fr));gap:24px;overflow-x:auto}'
    +'.rs-colt{font-size:11px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--text3);padding-bottom:8px;border-bottom:1px solid var(--border)}'
    +'.rs-fila{display:flex;justify-content:space-between;gap:10px;padding:10px 0;border-bottom:1px solid var(--border);font-size:13px}'
    +'.rs-fila b{font-weight:700}'
    +'.rs-svg{width:100%;min-width:760px;height:auto;display:block}'
    +'.rs-sem-en{fill:rgba(200,255,71,.05)}.rs-eje{stroke:var(--border)}'
    +'.rs-lab{fill:var(--strong);font-size:13px;font-weight:600}.rs-lab2{fill:var(--text3);font-size:11px}'
    +'.rs-linea{fill:none;stroke:var(--accent);stroke-width:2.5}.rs-pt{fill:var(--accent)}'
    +'.rs-ptt{fill:var(--text2);font-size:11.5px;text-anchor:middle}'
    +'.rs-bar{fill:var(--bg3);stroke:var(--border)}'
    +'.rs-mk{stroke:#f5b74a;stroke-dasharray:3 4;opacity:.7}.rs-mkc{fill:var(--bg);stroke:#f5b74a}'
    +'.rs-mkt{fill:#f5b74a;font-size:11px;font-weight:700;text-anchor:middle}'
    +'.rs-mks{display:flex;flex-wrap:wrap;gap:6px 18px;font-size:12px;color:var(--text2);margin:-8px 0 6px}.rs-mks b{color:#f5b74a}'
    +'.rs-tabla{width:100%;border-collapse:collapse;min-width:860px}'
    +'.rs-tabla th{font-size:11.5px;color:var(--text3);font-weight:500;text-align:right;padding:8px 10px;border-bottom:1px solid var(--border)}'
    +'.rs-tabla th:first-child,.rs-tabla td:first-child{text-align:left}'
    +'.rs-tabla td{text-align:right;padding:11px 10px;border-bottom:1px solid var(--border);vertical-align:top}'
    +'.rs-tabla td small{display:block;color:var(--text3);font-size:11px}'
    +'.rs-tabla tr{cursor:pointer}.rs-tabla tr:hover td{background:rgba(255,255,255,.02)}'
    +'.rs-tabla tr.rs-on td{background:rgba(200,255,71,.06)}'
    +'.rs-tabla tr.rs-nada{cursor:default}.rs-tabla tr.rs-nada td{color:var(--text3);font-size:12px}'
    +'.rs-ts td:first-child{padding-left:26px}.rs-ta td:first-child{padding-left:44px}'
    +'.rs-nom{color:var(--strong);font-weight:600}.rs-ts .rs-nom,.rs-ta .rs-nom{font-weight:500}'
    +'.rs-ad{display:flex;gap:10px;align-items:center}.rs-ad img,.rs-thv{width:34px;height:34px;border-radius:6px;object-fit:cover;flex:0 0 34px;background:var(--bg3)}'
    +'.rs-roas{color:var(--accent);font-weight:700}'
    +'.rs-fper{position:relative;flex:0 1 380px}'
    +'.rs-viendo{display:flex;flex-direction:column;gap:6px;flex:1 1 420px;min-width:0}.rs-vlab{font-size:11.5px;color:var(--text3)}'
    +'.rs-chipsf{display:flex;flex-wrap:wrap;align-items:center;gap:6px;min-height:36px}'
    +'.rs-chipf{display:inline-flex;align-items:center;gap:8px;height:32px;padding:0 6px 0 12px;background:rgba(200,255,71,.1);border:1px solid rgba(200,255,71,.45);border-radius:99px;font-size:13px;color:var(--strong)}'
    +'.rs-chipf b{font-size:11px;font-weight:600;letter-spacing:.06em;color:var(--accent)}'
    +'.rs-chipf button{display:grid;place-items:center;width:22px;height:22px;padding:0;background:transparent;border:0;border-radius:50%;color:var(--text2);cursor:pointer;font-size:12px}'
    +'.rs-chipf .rs-chipver{width:auto;padding:0 6px;border-radius:6px;text-decoration:underline;font-size:12px}'
    +'.rs-chipf.rs-nada{background:transparent;border:1px dashed var(--border);color:var(--text2);padding:0 12px}'
    +'.rs-todo{height:32px;padding:0 8px;background:transparent;border:0;color:var(--text2);font-size:12.5px;text-decoration:underline;text-underline-offset:3px;cursor:pointer}'
    +'.rs-mano{height:32px;padding:0 10px;background:transparent;border:1px solid var(--border);border-radius:8px;color:var(--text3);font-size:12.5px;cursor:pointer}'
    +'.rs-pista{flex-basis:100%;font-size:12px;color:var(--text3)}'
    +'.rs-manual{display:flex;flex-wrap:wrap;gap:12px;flex-basis:100%}.rs-manual .rs-f{max-width:300px}'
    +'.rs-perbtn{background:var(--bg2);color:var(--strong);border:1px solid var(--border);border-radius:9px;padding:9px 10px;font-size:13px;width:100%;text-align:left;cursor:pointer;display:flex;justify-content:space-between;gap:8px}'
    +'.rs-perbtn i{font-style:normal;color:var(--text3)}'
    +'.rs-perpop{position:absolute;top:100%;right:0;margin-top:8px;width:min(560px,92vw);z-index:5;background:var(--bg2);border:1px solid var(--border);border-radius:14px;box-shadow:0 18px 50px rgba(0,0,0,.45);color:var(--text2)}'
    +'.rs-chips{display:flex;flex-wrap:wrap;gap:8px;padding:14px}'
    +'.rs-chip{border:1px solid var(--border);background:transparent;color:var(--strong);border-radius:9px;padding:7px 12px;font-size:13px;cursor:pointer}'
    +'.rs-chip.rs-on{background:var(--accent);border-color:var(--accent);color:#0b0d10;font-weight:600}'
    +'.rs-fechas{display:flex;gap:8px;align-items:center;padding:0 14px 12px;flex-wrap:wrap}'
    +'.rs-fechas input{background:var(--bg);color:var(--strong);border:1px solid var(--border);border-radius:8px;padding:6px 8px}'
    +'.rs-linh{display:flex;justify-content:space-between;padding:10px 16px 6px;border-top:1px solid var(--border);font-size:11px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--text3)}'
    +'.rs-lins{max-height:340px;overflow:auto}'
    +'.rs-lin{display:flex;gap:12px;align-items:center;width:100%;text-align:left;background:transparent;border:0;border-top:1px solid var(--border);padding:10px 16px;cursor:pointer;color:inherit}'
    +'.rs-lin:hover{background:rgba(255,255,255,.03)}'
    +'.rs-letra{flex:0 0 30px;height:30px;border-radius:8px;display:flex;align-items:center;justify-content:center;background:var(--bg3);color:var(--strong);font-size:13px}'
    +'.rs-lin.rs-on .rs-letra{background:var(--accent);color:#0b0d10}'
    +'.rs-lt{flex:1;min-width:0;display:flex;flex-direction:column}'
    +'.rs-ltit{color:var(--strong);font-weight:600;font-size:13.5px}.rs-ltit em{font-style:normal;font-weight:400;color:var(--text3)}'
    +'.rs-dur{font-size:12.5px;color:var(--text3);white-space:nowrap}.rs-dur.rs-corta{color:#f5b74a}'
    +'.rs-pernota{padding:12px 16px;border-top:1px solid var(--border);font-size:12px;color:var(--text3);line-height:1.5}'
    +'.rs-semwrap{display:flex;gap:16px;align-items:flex-start}.rs-semcol{flex:1;min-width:0}'
    +'.rs-mkg{cursor:pointer}.rs-mkg:hover .rs-mkc,.rs-mkg.rs-on .rs-mkc{fill:#f5b74a}.rs-mkg:hover .rs-mkt,.rs-mkg.rs-on .rs-mkt{fill:#0b0d10}'
    +'.rs-lado{flex:0 0 440px;max-width:100%;margin-top:12px;display:flex;flex-direction:column;gap:16px;padding:18px;background:var(--bg2);border:1px solid var(--border);border-radius:16px}'
    +'.rs-ladot{display:flex;gap:10px;align-items:flex-start}'
    +'.rs-lletra{flex:0 0 28px;height:28px;border-radius:50%;display:grid;place-items:center;background:rgba(245,183,74,.12);border:1px solid rgba(245,183,74,.5);color:#f5b74a;font-weight:700;font-size:12.5px}'
    +'.rs-x{flex:0 0 30px;height:30px;background:transparent;border:1px solid var(--border);border-radius:8px;color:var(--text2);cursor:pointer}'
    +'.rs-lcamb{margin:-6px 0 0;padding-left:18px;font-size:12px;color:var(--text2);line-height:1.5}'
    +'.rs-vistas{display:grid;grid-template-columns:1fr 1fr;gap:10px}.rs-vista{min-width:0;display:flex;flex-direction:column;gap:8px}'
    +'.rs-vtag{font-size:11px;font-weight:600;letter-spacing:.06em;color:var(--text3)}.rs-vtag.rs-desp{color:var(--accent)}'
    +'.rs-vcaja{display:flex;flex-direction:column;gap:8px;min-height:120px;padding:10px;background:var(--bg);border:1px solid var(--border);border-radius:12px}'
    +'.rs-vac{margin:auto;font-size:12px;color:var(--text3);text-align:center}'
    +'.rs-vad{display:flex;gap:8px;align-items:center;min-width:0}.rs-vad img,.rs-vad .rs-thv{width:40px;height:48px;border-radius:6px;object-fit:cover;flex:0 0 40px;background:var(--bg3)}'
    +'.rs-vad span{min-width:0;display:flex;flex-direction:column}.rs-vad b{font-size:12px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.rs-vad small{font-size:11px;color:var(--text3)}'
    +'.rs-met{display:grid;grid-template-columns:1fr 80px 80px;gap:8px;padding:8px 0;border-top:1px solid var(--border);font-size:13px}.rs-met span:not(:first-child){text-align:right}'
    +'.rs-methead{border-top:0;font-size:11.5px;color:var(--text3)}'
    +'.rs-met .rs-ok b{color:var(--accent)}.rs-met .rs-mal b{color:#f5b74a}'
    +'.rs-leer{margin:8px 0 0;font-size:12.5px;line-height:1.5;color:var(--text2)}'
    +'.btn.rs-prim{background:var(--accent);color:#0b0d10;border-color:var(--accent);font-weight:600}'
    +'@media (max-width:1100px){.rs-semwrap{flex-direction:column}.rs-lado{flex-basis:auto;width:100%}}'
    +'@media (max-width:700px){#res-pagina .rs-env{padding:16px}.rs-inv{flex-basis:130px}.rs-f{max-width:none;min-width:100%}}'
    +'</style>';
}

/* ---------- Una letra del gráfico: antes y después ---------- */

// Tocar una letra filtra la página a esa línea y abre su antes y después
// (diseño «Resultados desde el anuncio», 04/12/2026); tocarla otra vez lo saca.
function resLetra(l){
  var r=S._res; if(!r) return;
  if(r.letra===l){ r.letra=null; if(r.per==='L:'+l) r.per=r.perAntes||'linea'; }
  else { if(!/^L:/.test(r.per)) r.perAntes=r.per; r.letra=l; r.per='L:'+l; }
  resPintar();
}
// Un lead filtra la página a lo que lo trajo: su anuncio si el CRM lo dice; si no, su campaña.
function resLead(id){ var r=S._res; if(!r) return; r.leadF=(r.leadF===id)?null:id; resPintar(); var el=document.getElementById('res-pagina'); if(el) el.scrollTop=0; }
function resQuitar(k){
  var r=S._res; if(!r) return;
  if(k==='lead') r.leadF=null;
  if(k==='sel'){ r.camp=''; r.set=''; r.ad=''; }
  if(k==='linea'){ r.per=r.perAntes||'linea'; r.letra=null; }
  resPintar();
}
function resTodo(){ var r=S._res; if(!r) return; r.camp=''; r.set=''; r.ad=''; r.leadF=null; r.letra=null; if(/^L:/.test(r.per)) r.per=r.perAntes||'linea'; resPintar(); }
function resManual(){ var r=S._res; if(!r) return; r.manual=!r.manual; resPintar(); }

// Lo que muestra el panel: qué cambió, los anuncios que gastaron antes y
// después, y los números de la línea anterior contra los de esta. Los
// volúmenes van por día: las líneas duran distinto.
function _resLadoHtml(c, todas, atrib, f, letra){
  var L=_linLineas(c), i=-1;
  L.forEach(function(x, j){ if(x.letra===letra) i=j; });
  if(i<0) return '';
  var hoy=isoDate(new Date()), ln=L[i], pr=i>0?L[i-1]:null, idx=_resArbolMeta(c);
  var fin=function(x){ return x.hasta?_resSuma(x.hasta,-1):hoy; };
  var d0=todas.reduce(function(m, r){ return (!m || r.d<m)?r.d:m; }, null);
  var tramo=function(x){
    if(!x) return null;
    var desde=(d0 && x.desde<d0)?d0:x.desde, hasta=fin(x);
    if(hasta<desde) return null;
    var K=_resCorte(c, todas, atrib, f, desde, hasta), M=_resMetaTot(c, K.rows), P=_resPasos(c, K.ops), dias=_resDias(desde, hasta);
    var ads={};
    K.rows.forEach(function(r){ if(r.spend>0) ads[r.ad]=(ads[r.ad]||{id:r.ad, n:r.adN, g:0}), ads[r.ad].g+=r.spend; });
    return {desde:desde, hasta:hasta, cortado:desde!==x.desde, dias:dias, M:M, P:P,
      ads:Object.keys(ads).map(function(k){ return ads[k]; }).sort(function(a,b){ return b.g-a.g; })};
  };
  var A=tramo(pr), D=tramo(ln);
  var txt=ln.items.map(function(x){ return x.texto; }).filter(Boolean);
  var tit=ln.base?'Antes del primer cambio':(txt[0]||'Cambio');
  var vista=function(t, et, cls){
    var cuerpo;
    if(!t) cuerpo='<span class="rs-vac">'+(et==='Antes'?'Es la primera línea: no hay un antes.':'Sin datos.')+'</span>';
    else if(!t.ads.length) cuerpo='<span class="rs-vac">Meta no muestra anuncios con gasto.</span>';
    else cuerpo=t.ads.slice(0,4).map(function(a){
      var ai=idx[a.id], th=ai&&ai.thumbnail?'<img src="'+esc(ai.thumbnail)+'" alt="" loading="lazy">':'<span class="rs-thv"></span>';
      return '<div class="rs-vad">'+th+'<span><b>'+esc(a.n)+'</b><small>gastó '+esc(_resPlata(c, _resGasto(c, a.g)))+'</small></span></div>';
    }).join('')+(t.ads.length>4?'<small class="rs-tenue">y '+(t.ads.length-4)+' anuncios más</small>':'');
    return '<div class="rs-vista"><span class="rs-vtag '+cls+'">'+et+(t?' · '+_resDM(t.desde)+' al '+_resDM(t.hasta)+(t.cortado?' (desde lo que trae Meta)':''):'')+'</span><div class="rs-vcaja">'+cuerpo+'</div></div>';
  };
  var dv=function(a, b){ return (a!=null && b)?a/b:null; };
  var met=function(k, fa, fd, bueno, fmt){
    var a=A?fa(A):null, d=D?fd(D):null, cls='';
    if(a!=null && d!=null && isFinite(a) && isFinite(d) && a!==d && bueno) cls=((d<a)===(bueno==='baja'))?'rs-ok':'rs-mal';
    return '<div class="rs-met"><span>'+k+'</span><span class="rs-tenue">'+fmt(a)+'</span><span class="'+cls+'"><b>'+fmt(d)+'</b></span></div>';
  };
  var pl=function(n){ return _resPlata(c, n); }, num1=function(n){ return n==null||!isFinite(n)?'—':n.toLocaleString('es-AR',{maximumFractionDigits:1}); };
  var mets=[
    met('Inversión por día', function(t){ return t.M.spend/t.dias; }, function(t){ return t.M.spend/t.dias; }, null, pl),
    met('Registros por día', function(t){ return t.P.reg==null?null:t.P.reg/t.dias; }, function(t){ return t.P.reg==null?null:t.P.reg/t.dias; }, 'sube', num1),
    met('Costo por registro', function(t){ return dv(t.M.spend, t.P.reg); }, function(t){ return dv(t.M.spend, t.P.reg); }, 'baja', pl),
    met('Costo por lead en Meta', function(t){ return dv(t.M.spend, t.M.leads); }, function(t){ return dv(t.M.spend, t.M.leads); }, 'baja', pl),
    met('Agendas', function(t){ return t.P.agenda; }, function(t){ return t.P.agenda; }, 'sube', _resNum),
    met('CTR', function(t){ return dv(t.M.clk, t.M.imp); }, function(t){ return dv(t.M.clk, t.M.imp); }, 'sube', _resPct)
  ].join('');
  var leer='';
  var ca=A?dv(A.M.spend, A.P.reg):null, cd=D?dv(D.M.spend, D.P.reg):null;
  if(ca!=null && cd!=null){
    var dd=(cd-ca)/ca;
    leer='Con la línea '+esc(ln.letra)+' el costo por registro '+(Math.abs(dd)<0.05?'quedó parecido':(dd<0?'bajó':'subió')+' '+Math.round(Math.abs(dd)*100)+' %')+': de '+esc(pl(ca))+' a '+esc(pl(cd))+'.';
  } else if(!A) leer='Es la primera línea: no hay con qué comparar.';
  else leer='Todavía no hay registros suficientes para comparar el costo.';
  if(D && D.dias<3) leer+=' Duró '+D.dias+(D.dias===1?' día':' días')+': no alcanza para sacar conclusiones, se lee junto con la siguiente.';
  if(D && !ln.hasta && D.dias<14) leer+=' Es la línea actual: lo que entró todavía puede agendar.';
  var fuente=ln.base?'':_resFuente(ln);
  var otros=txt.length>1?'<ul class="rs-lcamb">'+txt.slice(1,8).map(function(t){ return '<li>'+esc(t)+'</li>'; }).join('')+(txt.length>8?'<li class="rs-tenue">y '+(txt.length-8)+' cambios más</li>':'')+'</ul>':'';
  var ads=(/Meta/.test(fuente) && c.metaAccountId)?'<a class="btn" target="_blank" rel="noopener" href="https://adsmanager.facebook.com/adsmanager/manage/campaigns?act='+encodeURIComponent(c.metaAccountId)+'">Ads Manager ↗</a>':'';
  return '<aside class="rs-lado" aria-label="Antes y después" onclick="event.stopPropagation()">'
    +'<div class="rs-ladot"><span class="rs-lletra">'+esc(ln.letra)+'</span><span style="flex:1;min-width:0"><b class="rs-ltit">'+esc(tit)+'</b>'
    +'<span class="rs-sub" style="display:block">'+_resDM(ln.desde)+(ln.hasta?' al '+_resDM(fin(ln)):' a hoy')+(fuente?' · '+esc(fuente):'')+'</span></span>'
    +'<button type="button" class="rs-x" onclick="resLetra(\''+esc(ln.letra)+'\')" aria-label="Cerrar">✕</button></div>'
    +otros
    +'<div class="rs-vistas">'+vista(A, 'Antes', '')+vista(D, 'Después', 'rs-desp')+'</div>'
    +'<div><div class="rs-colt">Qué pasó con los números</div>'
    +'<div class="rs-met rs-methead"><span></span><span>'+(pr?'Línea '+esc(pr.letra):'—')+'</span><span>Línea '+esc(ln.letra)+'</span></div>'+mets
    +'<p class="rs-leer">'+leer+'</p></div>'
    +'<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn rs-prim" onclick="S._res.letra=null;resPer(\'L:'+esc(ln.letra)+'\')">Ver la página desde esta línea</button>'+ads+'</div>'
    +'</aside>';
}

/* ---------- El período: atajos y las líneas de conversión ---------- */

// De dónde salió el cambio de una línea, en palabras del equipo.
function _resFuente(ln){
  var v={};
  (ln.items||[]).forEach(function(x){
    var f=String(x.fuente||'').toLowerCase(), t=String(x.tipo||'').toLowerCase();
    v[t==='landing'?'Landing':(f==='meta'?'Meta':(f==='ghl'?'CRM':'a mano'))]=1;
  });
  return Object.keys(v).join(' · ');
}

function resPerAbrir(ev){
  if(ev) ev.stopPropagation();
  var r=S._res; if(!r) return;
  r.perAbierto=!r.perAbierto; resPintar();
}
function resPer(v){ var r=S._res; if(!r) return; r.per=v; r.perAbierto=false; resPintar(); }
function resPerFechas(){
  var a=document.getElementById('rs-f-desde'), b=document.getElementById('rs-f-hasta');
  if(!a || !b || !a.value || !b.value) return;
  resPer('F:'+a.value+':'+b.value);
}

function _resPerHtml(c, r, R, L){
  var hoy=isoDate(new Date()), ult=L.length?L[L.length-1]:null;
  var boton='<label class="rs-f rs-fper"><span>Período</span><button type="button" class="rs-perbtn" onclick="resPerAbrir(event)" aria-expanded="'+(r.perAbierto?'true':'false')+'">'
    +esc(R.et)+' · '+esc(_resDM(R.desde))+' al '+(R.hasta===hoy?'hoy':esc(_resDM(R.hasta)))+'<i>▾</i></button>';
  if(!r.perAbierto) return boton+'</label>';
  var chip=function(v, t){ return '<button type="button" class="rs-chip'+(r.per===v?' rs-on':'')+'" onclick="resPer(\''+v+'\')">'+t+'</button>'; };
  var fechas=/^F:/.test(r.per)||r.perFechas;
  var lineas=L.slice().reverse().map(function(ln){
    var fin=ln.hasta?_resSuma(ln.hasta,-1):hoy, dias=_resDias(ln.desde, fin), corta=dias<3;
    var txt=ln.items.map(function(x){ return x.texto; }).filter(Boolean);
    var tit=ln.base?'Antes del primer cambio':(txt[0]||'Cambio');
    var on=r.per==='L:'+ln.letra || (r.per==='linea' && ln===ult);
    return '<button type="button" class="rs-lin'+(on?' rs-on':'')+'" onclick="resPer(\'L:'+ln.letra+'\')">'
      +'<b class="rs-letra">'+esc(ln.letra)+'</b>'
      +'<span class="rs-lt"><span class="rs-ltit">'+esc(tit)+(txt.length>1?' <em>(y '+(txt.length-1)+' más)</em>':'')+'</span>'
      +'<span class="rs-sub">'+_resDM(ln.desde)+(fin!==ln.desde?' al '+(ln.hasta?_resDM(fin):'hoy'):'')+(ln.base?'':' · '+esc(_resFuente(ln)))+(ln===ult?' · actual':'')+'</span></span>'
      +'<span class="rs-dur'+(corta?' rs-corta':'')+'">'+dias+(dias===1?' día':' días')+(corta?' · corta':'')+'</span></button>';
  }).join('');
  return boton+'<div class="rs-perpop" onclick="event.stopPropagation()">'
    +'<div class="rs-chips">'+chip('linea','Desde la línea actual'+(ult?' ('+esc(ult.letra)+')':''))+chip('14','Últimos 14 días')+chip('30','Últimos 30 días')
    +chip('90','Últimos 90 días')+chip('todo','Todo el histórico')
    +'<button type="button" class="rs-chip'+(fechas?' rs-on':'')+'" onclick="S._res.perFechas=true;resPintar()">Elegir fechas…</button></div>'
    +(fechas?'<div class="rs-fechas"><input type="date" id="rs-f-desde" value="'+esc(R.desde)+'" max="'+hoy+'"> al <input type="date" id="rs-f-hasta" value="'+esc(R.hasta)+'" max="'+hoy+'">'
      +'<button type="button" class="btn" onclick="resPerFechas()">Aplicar</button></div>':'')
    +'<div class="rs-linh"><span>Líneas de conversión · qué cambió</span><span>Duró</span></div>'
    +'<div class="rs-lins">'+lineas+'</div>'
    +'<div class="rs-pernota">La letra es la misma que marca el gráfico semana a semana. Las líneas de menos de 3 días no alcanzan para sacar conclusiones: se leen junto con la siguiente.</div>'
    +'</div></label>';
}

/* ---------- La página ---------- */

function resPintar(){
  var el=document.getElementById('res-pagina'), r=S._res; if(!el || !r) return;
  var c=DB.clients.find(function(x){ return x.id===r.cid; }); if(!c){ resVolver(); return; }
  var R=_resRango(c, r.per), hoy=isoDate(new Date());
  var d0=R.pDesde < _resSuma(hoy,-62)?R.pDesde:_resLunes(_resSuma(hoy,-62));
  var key=c.id+'|'+d0+'|'+R.hasta, H=_RES_META[key];
  if(!H || (!H.rows && !H.pidiendo && !H.error)) _resPedir(c, d0, R.hasta);
  if(H && H.rows && Date.now()-H.at>30*60000) _resPedir(c, d0, R.hasta);
  var todas=(H&&H.rows)||[], hayMeta=!!(H&&H.rows), idx=_resArbolMeta(c);
  var atrib=_resAtrib(c, todas);
  var f={camp:r.camp, set:r.set, ad:r.ad}, lead=null;
  if(r.leadF){
    lead=_linOps(c).filter(function(o){ return String(o.id)===String(r.leadF); })[0]||null;
    if(lead){
      var la=atrib(lead), alias=_resAlias(c), rc=null;
      if(la.conAd) todas.some(function(x){ if(x.ad===la.ad){ rc=x; return true; } return false; });
      if(rc) f={camp:rc.camp, set:rc.set, ad:rc.ad};
      else {
        var cid=''; todas.some(function(x){ if(la.camp && alias(x.campN)===la.camp){ cid=x.camp; return true; } return false; });
        f={camp:cid, set:'', ad:''};
      }
      lead._de=rc?rc.adN:(la.camp||'');
    } else r.leadF=null;
  }
  var K=_resCorte(c, todas, atrib, f, R.desde, R.hasta), pK=_resCorte(c, todas, atrib, f, R.pDesde, R.pHasta);
  if(R.sinAntes) pK={rows:[], ops:[], sinAd:0};
  var M=hayMeta?_resMetaTot(c, K.rows):null, pM=hayMeta?_resMetaTot(c, pK.rows):null;
  var P=_resPasos(c, K.ops), pP=_resPasos(c, pK.ops);
  var ciego=!!(f.set||f.ad) && !K.ops.length && K.sinAd>0;
  if(ciego){ Object.keys(P).forEach(function(k){ P[k]=null; }); Object.keys(pP).forEach(function(k){ pP[k]=null; }); }

  // Los filtros: lo que Meta muestra en el período, y lo que esté elegido.
  var enP=todas.filter(function(x){ return x.d>=R.desde && x.d<=R.hasta && (x.spend>0 || x.leads>0); });
  var uniq=function(l, id, nom){ var v={}, out=[]; l.forEach(function(x){ if(!v[x[id]]){ v[x[id]]=1; out.push([x[id], x[nom]]); } }); return out; };
  var cs=uniq(enP, 'camp', 'campN'), ss=uniq(enP.filter(function(x){ return !f.camp || x.camp===f.camp; }), 'set', 'setN');
  var as=uniq(enP.filter(function(x){ return (!f.camp || x.camp===f.camp) && (!f.set || x.set===f.set); }), 'ad', 'adN');
  var conSel=function(l, v, todas_){ if(v && !l.some(function(o){ return o[0]===v; })){ var t=todas_.filter(function(x){ return x[0]===v; })[0]; l.push(t||[v, v]); } return l; };
  var L=(typeof _linLineas==='function')?_linLineas(c):[];
  var pers=[['linea','Desde la línea actual'+(L.length?' ('+L[L.length-1].letra+')':'')],['14','Últimos 14 días'],['30','Últimos 30 días'],['90','Últimos 90 días']]
    .concat(L.slice().reverse().map(function(ln){ return ['L:'+ln.letra, 'Línea '+ln.letra+' · '+_resDM(ln.desde)+' al '+(ln.hasta?_resDM(_resSuma(ln.hasta,-1)):'hoy')]; }));
  var todasC=uniq(todas,'camp','campN'), todasS=uniq(todas,'set','setN'), todasA=uniq(todas,'ad','adN');
  // La barra «Viendo»: un chip por filtro, cada uno con su cruz. Las listas
  // quedan en «Elegir a mano»: lo normal es tocar el gráfico, el desglose o un lead.
  var nom=function(l, v){ return ((l.filter(function(x){ return x[0]===v; })[0])||[])[1]||v; };
  var chips=[];
  var chip=function(k, t, q, extra){ return '<span class="rs-chipf"><b>'+k+'</b>'+esc(t)+(extra||'')+'<button type="button" onclick="resQuitar(\''+q+'\')" aria-label="Sacar el filtro">✕</button></span>'; };
  if(lead) chips.push(chip('LEAD', (lead.contactName||lead.name||'Lead')+(lead._de?' · vino de '+lead._de:''), 'lead',
    ' <button type="button" class="rs-chipver" onclick="openOppDetail(\''+esc(String(lead.id))+'\')">ver el lead</button>'));
  else if(f.ad) chips.push(chip('ANUNCIO', nom(todasA, f.ad), 'sel'));
  else if(f.set) chips.push(chip('CONJUNTO', nom(todasS, f.set), 'sel'));
  else if(f.camp) chips.push(chip('CAMPAÑA', nom(todasC, f.camp), 'sel'));
  var mL=/^L:(.+)$/.exec(r.per||'');
  if(mL){ var lnF=L.filter(function(x){ return x.letra===mL[1]; })[0]; var tF=lnF?(lnF.base?'Antes del primer cambio':((lnF.items.map(function(x){ return x.texto; }).filter(Boolean))[0]||'')):'';
    chips.push(chip('LÍNEA', mL[1]+(tF?' · '+tF:''), 'linea')); }
  var filtros='<div class="rs-filtros"><div class="rs-viendo"><span class="rs-vlab">Viendo</span><div class="rs-chipsf">'
    +(chips.length?chips.join('')+'<button type="button" class="rs-todo" onclick="resTodo()">Volver a todo</button>':'<span class="rs-chipf rs-nada">Todo · '+esc(R.et.toLowerCase())+'</span>')
    +'<button type="button" class="rs-mano" onclick="resManual()" aria-expanded="'+(r.manual?'true':'false')+'">Elegir a mano ▾</button></div></div>'
    +_resPerHtml(c, r, R, L)
    +'<span class="rs-pista">Tocá una letra del gráfico, una fila del desglose o un lead y toda la página se filtra sola.</span>'
    +(r.manual?'<div class="rs-manual">'
      +_resSel('Campaña', 'camp', f.camp, [['', 'Todas ('+cs.length+')']].concat(conSel(cs, f.camp, todasC)))
      +_resSel('Conjunto', 'set', f.set, [['', 'Todos ('+ss.length+')']].concat(conSel(ss, f.set, todasS)))
      +_resSel('Anuncio', 'ad', f.ad, [['', 'Todos ('+as.length+')']].concat(conSel(as, f.ad, todasA)))+'</div>':'')
    +'</div><p class="rs-nota">'+esc(_resDM(R.desde))+' al '+esc(_resDM(R.hasta))+(R.sinAntes?' · sin flechas: no hay un período anterior para comparar':' · las flechas comparan con los '+R.largo+' días anteriores ('+_resDM(R.pDesde)+' al '+_resDM(R.pHasta)+')')+'.</p>';

  var nomSel=(f.ad && (todasA.filter(function(x){ return x[0]===f.ad; })[0]||[])[1])
    || (f.set && (todasS.filter(function(x){ return x[0]===f.set; })[0]||[])[1])
    || (f.camp && (todasC.filter(function(x){ return x[0]===f.camp; })[0]||[])[1]) || R.et;
  var E=_resEmbudoHtml(c, M, P, pM, pP, ciego);

  // Qué pasó: armado solo con los números de abajo.
  var que=[];
  if(ciego) que.push('<b>'+esc(nomSel)+': '+(M?_resNum(M.leads)+' leads en Meta'+(M.leads?' a '+esc(_resPlata(c, M.spend/M.leads)):''):'…')+'.</b> Lo que pasó después no se puede ver por anuncio: el CRM no guarda de qué anuncio vino cada lead.');
  else que.push('<b>'+esc(nomSel)+': '+P.reg+' registros'+(M&&P.reg?' a '+esc(_resPlata(c, M.spend/P.reg)):'')+'.</b> '
    +P.agenda+' agendaron, '+P.vivo+' llegaron a la llamada en vivo'+(P.cierre?' y '+P.cierre+(P.cierre===1?' cerró':' cerraron')+(P.vendido?' por '+_linPlata(P.vendido,'USD'):'')+'.':', sin cierres todavía.'));
  if(E.peor) que.push('<b>Donde más se corta: de '+E.peor.de.toLowerCase()+' a '+E.peor.a.toLowerCase()+',</b> '+E.peor.n+' de '+E.peor.m+'.');
  if(K.sinAd && !ciego) que.push('<span class="rs-aviso">'+K.sinAd+' registro'+(K.sinAd>1?'s':'')+' de la campaña no dicen de qué anuncio vinieron: con un conjunto o un anuncio elegido, los pasos del CRM cuentan solo a los que sí lo dicen.</span>');
  if(R.hasta>=_resSuma(hoy,-13)) que.push('<span class="rs-aviso">Lo que entró en las últimas 2 semanas todavía puede agendar o cerrar.</span>');
  var lis=que.map(function(t){ return '<li'+(t.indexOf('rs-aviso')>=0?' class="rs-aviso"':'')+'><div>'+t+'</div></li>'; }).join('');

  // Conjuntos que optimizan a cosas distintas: sus costos no se comparan.
  var opts={};
  K.rows.forEach(function(x){ var s=idx[x.set]; var o=s&&(s.evento||s.optim); if(o && x.spend>0) opts[o]=1; });
  var nOpt=Object.keys(opts);
  var banda=nOpt.length>1?'<div class="rs-banda"><b>Los conjuntos de esta vista optimizan a cosas distintas:</b> '+esc(nOpt.join(', '))+'. Sus costos no se comparan entre sí: miralos por conjunto.</div>':'';

  var estMeta=!H||H.pidiendo?'<p class="rs-nota">Pidiendo los números a Meta…</p>'
    :(H.error?'<div class="rs-banda"><b>Meta no respondió:</b> '+esc(H.error)+'. Lo del CRM sí está.</div>':'');
  var sync=c.ghl&&c.ghl.lastSync?('CRM sincronizado '+(typeof _fmtAgo==='function'?_fmtAgo(c.ghl.lastSync):new Date(c.ghl.lastSync).toLocaleString('es-AR'))):'';

  el.onclick=function(){ if(S._res && S._res.perAbierto){ S._res.perAbierto=false; resPintar(); } };
  el.innerHTML=_resCss()+'<div class="rs-env">'
    +'<div class="rs-top"><div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap"><button type="button" class="btn" onclick="resVolver()">← Volver a la ficha</button>'
    +'<h1>'+esc(c.name)+' · Resultados</h1></div><span class="rs-tenue">'+esc(sync)+'</span></div>'
    +filtros+estMeta
    +'<div class="rs-h"><span>Qué pasó · '+esc(nomSel)+'</span><span class="rs-tenue">Se arma solo con los números de abajo</span></div>'
    +'<div class="rs-card rs-que"><ul>'+lis+'</ul></div>'
    +'<div class="rs-h"><span>De la inversión a la venta · costo de cada paso</span>'+(E.peor?'<span class="rs-alerta">Donde más se corta: de '+esc(E.peor.de.toLowerCase())+' a '+esc(E.peor.a.toLowerCase())+' ('+E.peor.n+' de '+E.peor.m+')</span>':'')+'</div>'
    +E.html+banda
    +_resColsHtml(c, M, P, pM, pP)
    +_resSemanasHtml(c, todas, atrib, f, R)
    +_resDesgloseHtml(c, todas, atrib, f, R, idx)
    +'<div class="rs-h"><span>Contactos · '+K.ops.length+' leads de '+esc(nomSel)+'</span></div>'
    +'<div id="rs-contactos" style="margin-top:12px">'+(typeof ghlPipelineHtml==='function'?ghlPipelineHtml(c, K.ops):'')+'</div>'
    +'</div>';
  // Un lead del tablero filtra la página (su ficha se abre desde el chip).
  var cont=document.getElementById('rs-contactos');
  if(cont) Array.prototype.forEach.call(cont.querySelectorAll('[onclick^="openOppDetail("]'), function(n){
    var m=/openOppDetail\(['"]?([^'")]+)/.exec(n.getAttribute('onclick')||'');
    if(m){ n.removeAttribute('onclick'); n.addEventListener('click', function(){ resLead(m[1]); }); n.title='Filtrar la página por este lead'; }
  });
}
