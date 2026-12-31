// Pipeline › Pistas: qué hitos se dan por alcanzados y con qué respaldo.
import fs from 'node:fs';
import vm from 'node:vm';
import { describe, it, expect } from 'vitest';

const codigo = fs.readFileSync(new URL('../js/pistas.js', import.meta.url), 'utf8');
function armar(extra = {}) {
  const ctx = vm.createContext({
    S: {}, esc: (x) => String(x), esProspecto: () => false, esAgencia: () => false,
    _ruta: (c) => c.ruta || [], _yaLanzo: (c) => c.al || null, _lanzaCuenta: () => ({ faltan: -4 }),
    csmEtapaDeLabel: (l) => ({ Onboarding: { k: 'onboarding' }, Lanzamiento: { k: 'lanzamiento' } })[l] || null,
    getGhlRules: () => ({ ganado: ['Vendido'], agendas: ['Agendado'] }), ...extra,
  });
  vm.runInContext(codigo, ctx);
  return ctx;
}
const hito = (hs, k) => hs.find((h) => h.k === k);
const ayer = new Date(Date.now() - 864e5).toISOString();
const viejo = new Date(Date.now() - 90 * 864e5).toISOString();

describe('pistas', () => {
  it('lo dado por hecho al mover la tarjeta queda como aproximado', () => {
    const a = armar();
    const h = hito(a.pistaHitos({ rutaMovida: { Onboarding: true }, ruta: [{ l: 'Onboarding', estado: 'hecho', aMano: true, fecha: new Date() }] }), 'onboarding');
    expect(h.ok).toBe(true);
    expect(h.aprox).toBe(true);
  });
  it('una etapa tildada a mano despues del lanzamiento no muestra esa fecha', () => {
    const hs = armar().pistaHitos({ al: { dias: 60, cuantas: 1 }, ruta: [{ l: 'Onboarding', estado: 'hecho', aMano: true, fecha: new Date(ayer) }] });
    expect(hito(hs, 'onboarding').aprox).toBe(true);
    const conLlamada = armar().pistaHitos({ al: { dias: 60, cuantas: 1 }, ruta: [{ l: 'Onboarding', estado: 'hecho', aMano: false, fecha: new Date(ayer) }] });
    expect(hito(conLlamada, 'onboarding').aprox).toBe(false);
  });
  it('no cuenta leads de antes del lanzamiento ni de prueba', () => {
    const a = armar();
    const hs = a.pistaHitos({ al: { dias: 10, cuantas: 1 }, ghl: { opportunities: [
      { createdAt: viejo, status: 'won' }, { createdAt: ayer, status: 'won', contactName: 'PRUEBA Angie' }] } });
    expect(hito(hs, 'lead').ok).toBe(false);
    expect(hito(hs, 'venta').ok).toBe(false);
  });
  it('una venta lo pone en la meta', () => {
    const a = armar();
    const e = a.pistaEstado({ al: { dias: 10, cuantas: 1 }, ghl: { opportunities: [{ createdAt: ayer, pipelineStage: 'Vendido' }] } });
    expect(e.grupo).toBe('meta');
    expect(e.sig).toBe(null);
  });
  it('sin lanzar y vencido, avisa que está tarde', () => {
    const e = armar().pistaEstado({});
    expect(e.pos).toBe(-1);
    expect(e.tono).toBe('tarde');
  });
  it('dibuja un carril por cliente y deja afuera archivados y bajas', () => {
    const html = armar().pistasHtml([{ c: { id: 1, name: 'Uno' } }, { c: { id: 2, name: 'Dos', archived: true } }, { c: { id: 3, name: 'Tres', bajaAt: ayer } }]);
    expect(html.match(/class="pt-f/g)).toHaveLength(1);
  });
});
