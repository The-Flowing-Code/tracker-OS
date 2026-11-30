-- 069 · Por qué no salió el reporte semanal de un cliente (Angie, 30/11/2026)
--
-- POR QUE
-- El lunes 30/11 no salieron los reportes de Switcho, Juan Argüello, Nullcash,
-- Metrodev, Hace Click AI y Savia Bot, y el equipo se enteró porque los buscó.
-- A cinco les faltaba conectar GoHighLevel y a Savia se le había vencido la
-- clave de Meta. Angie: «¿podría quedar ese aviso en la zona de reportes?».
-- La rutina `reporte-semanal-clientes` deja acá el motivo y la ficha del
-- cliente lo muestra arriba de la pestaña «Reportes».
--
-- QUE GUARDA (maquina.reporteFalta)
--   fecha   AAAA-MM-DD, el lunes del reporte que no salió
--   motivo  por qué no salió (hasta 200)
--   que     qué hay que hacer para que salga (hasta 300)
--   at      cuándo lo escribió la rutina
-- Con p_motivo null se borra: la rutina lo hace cuando el reporte sale.
--
-- QUIEN ESCRIBE
--   service_role (la rutina) y la agencia desde la app (es_agencia()).
--
-- COMO SE VUELVE ATRAS
--   drop function if exists public.set_reporte_falta(bigint, date, text, text);
--   update public.clientes set maquina = maquina - 'reporteFalta';

create or replace function public.set_reporte_falta(
  p_id     bigint,
  p_fecha  date,
  p_motivo text,
  p_que    text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.role() <> 'service_role' and not public.es_agencia() then
    raise exception 'set_reporte_falta: solo el equipo';
  end if;
  if p_motivo is not null and (p_fecha is null or length(p_motivo) > 200 or length(coalesce(p_que, '')) > 300) then
    raise exception 'set_reporte_falta: fecha obligatoria, motivo hasta 200 y que hasta 300';
  end if;

  update public.clientes
     set maquina = case
           when p_motivo is null then coalesce(maquina, '{}'::jsonb) - 'reporteFalta'
           else jsonb_set(coalesce(maquina, '{}'::jsonb), '{reporteFalta}',
                  jsonb_build_object('fecha', p_fecha, 'motivo', p_motivo, 'que', p_que,
                    'at', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')), true)
         end
   where id = p_id;
  if not found then
    raise exception 'set_reporte_falta: no existe el cliente %', p_id;
  end if;
end $$;

revoke all on function public.set_reporte_falta(bigint, date, text, text) from public;
grant execute on function public.set_reporte_falta(bigint, date, text, text) to service_role, authenticated;

notify pgrst, 'reload schema';
