// Menú rápido del cliente: qué ofrece y a qué acción llama cada opción.
import fs from 'node:fs';
import vm from 'node:vm';
import { describe, it, expect } from 'vitest';

const codigo = fs.readFileSync(new URL('../js/menu-rapido.js', import.meta.url), 'utf8');
function armar() {
  const hecho = [];
  const f = (n) => (...a) => { hecho.push([n, ...a]); };
  const ctx = vm.createContext({
    DB: { clients: [{ id: 7, name: 'Uno' }] }, S: { _p3Etapas: [{ l: 'Onboarding' }, { l: 'Optimización', drop: 'Recurrente' }] },
    document: { removeEventListener() {} }, window: { removeEventListener() {} },
    fichaCliente: f('ficha'), p360Archivar: f('archivar'), clienteALaPapelera: f('papelera'), deleteClient: f('borrar'),
    p360ConfirmarMover: f('mover'), tuNueva: f('tarea'), p360Agendar: f('agendar'), _copiarTexto: f('copiar'),
  });
  vm.runInContext(codigo, ctx);
  return { ctx, hecho, hacer: (k) => { vm.runInContext('_MR={id:7, el:{remove(){}}}', ctx); ctx.menuRapidoHacer(k); } };
}
describe('menú rápido', () => {
  it('marca la etapa en la que ya está y saca «Mover a» si no hay etapas', () => {
    const { ctx } = armar();
    const mover = ctx.menuRapidoOpciones({}, ctx.S._p3Etapas, 'Onboarding').flat().find((o) => o.k === 'mover');
    expect(mover.sub.map((o) => o.on)).toEqual([true, false]);
    expect(ctx.menuRapidoOpciones({}, [], '').flat().some((o) => o.k === 'mover')).toBe(false);
  });
  it('eliminar manda a la papelera y nunca borra directo', () => {
    const { hecho, hacer } = armar();
    hacer('eliminar'); hacer('archivar');
    expect(hecho).toEqual([['papelera', 7], ['archivar', 7]]);
  });
  it('mover usa la etapa donde suelta la columna', () => {
    const { hecho, hacer } = armar();
    hacer('mover:1'); hacer('mover:0');
    expect(hecho).toEqual([['mover', 7, 'Recurrente'], ['mover', 7, 'Onboarding']]);
  });
});
