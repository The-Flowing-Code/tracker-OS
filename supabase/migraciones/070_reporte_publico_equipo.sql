-- 070 · El equipo puede subir y corregir un reporte semanal (Angie, 30/11/2026)
--
-- POR QUE
-- Hasta acá `set_reporte_publico` (061) solo la podía llamar la rutina de la Mac
-- de Angie, con la clave de administración. El 30/11 Ash corrigió dos reportes
-- y la base le contestó «permission denied»: en la app quedaron los viejos.
-- Desde el 01/12 Ash audita y manda los reportes, así que tiene que poder
-- corregirlos sola. Angie: «Habilitar la subida para el equipo: cualquier
-- cuenta del equipo podría subir o corregir un reporte, pero un cliente no».
--
-- QUE CAMBIA
-- set_reporte_publico: la puede llamar una cuenta del equipo (es_agencia()),
--   además de la rutina. Un cliente sigue sin poder. Si el reporte pasa de
--   300.000 caracteres (el límite de la tabla), el error lo dice en palabras.
--   Se reemplaza el del mismo cliente y fecha: el link no cambia.
--
-- COMO SE VUELVE ATRAS
--   revoke execute on function public.set_reporte_publico(bigint, date, text) from authenticated;
--   (y volver a correr la definición de la 061)

create or replace function public.set_reporte_publico(p_id bigint, p_fecha date, p_html text)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_token text;
begin
  if auth.role() <> 'service_role' and not public.es_agencia() then
    raise exception 'set_reporte_publico: solo el equipo puede subir reportes';
  end if;
  if not exists (select 1 from public.clientes where id = p_id) then
    raise exception 'set_reporte_publico: no existe el cliente %', p_id;
  end if;
  if p_html is null or length(p_html) = 0 then
    raise exception 'set_reporte_publico: el reporte está vacío';
  end if;
  if length(p_html) > 300000 then
    raise exception 'set_reporte_publico: el reporte tiene % caracteres y el máximo es 300.000; achicá las imágenes de los anuncios', length(p_html);
  end if;
  insert into public.reportes_publicos (cliente_id, fecha, html)
       values (p_id, p_fecha, p_html)
  on conflict (cliente_id, fecha)
  do update set html = excluded.html, actualizado_at = now()
  returning token into v_token;
  return v_token;
end $$;
revoke all on function public.set_reporte_publico(bigint, date, text) from public;
grant execute on function public.set_reporte_publico(bigint, date, text) to service_role, authenticated;

notify pgrst, 'reload schema';
