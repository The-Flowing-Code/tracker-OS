-- 068 · La encuesta del reporte con el diseño de Angie (30/11/2026)
--
-- POR QUE
-- La 067 guardaba tres preguntas fijas. Angie eligió otro diseño: todas las
-- semanas una sola pregunta («¿Cómo sentiste nuestro trabajo esta semana?», 1 a
-- 5; con 3 o menos, «¿Qué faltó?» con opciones) y, en el último resumen del mes,
-- tres más (recomendación de 0 a 10, claridad, soporte y reuniones, y qué
-- cambiaría). Las respuestas van en `respuestas` (jsonb) con su `tipo`.
--
-- QUE CAMBIA
-- satisfaccion: servicio y claridad pasan a opcionales; se suman tipo
--   ('semanal' | 'mensual') y respuestas. Las filas de la 067 quedan como están.
-- enviar_encuesta(token, tipo, respuestas): la llama el reporte desde el link
--   del tracker. Sin token válido no guarda nada. Valida cada número, corta los
--   textos a 2000 caracteres y acepta hasta 10 envíos por reporte.
-- satisfaccion_de_cliente(id): devuelve también tipo y respuestas.
--
-- COMO SE VUELVE ATRAS
--   drop function if exists public.enviar_encuesta(text, text, jsonb);
--   (y volver a correr la 067 para satisfaccion_de_cliente)

alter table public.satisfaccion alter column servicio drop not null;
alter table public.satisfaccion alter column claridad drop not null;
alter table public.satisfaccion add column if not exists tipo text not null default 'semanal'
  check (tipo in ('semanal', 'mensual'));
alter table public.satisfaccion add column if not exists respuestas jsonb;

create or replace function public.enviar_encuesta(p_token text, p_tipo text, p_resp jsonb)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_cli bigint; v_fecha date; v_n int; v_out jsonb := '{}'::jsonb; v_num int; v_txt text; k text;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{32}$' then return false; end if;
  select r.cliente_id, r.fecha into v_cli, v_fecha
    from public.reportes_publicos r where r.token = p_token;
  if v_cli is null then return false; end if;
  if p_tipo not in ('semanal', 'mensual') or p_resp is null or jsonb_typeof(p_resp) <> 'object' then
    raise exception 'enviar_encuesta: pedido inválido';
  end if;
  select count(*) into v_n from public.satisfaccion where cliente_id = v_cli and fecha = v_fecha;
  if v_n >= 10 then return false; end if;

  -- Solo se guardan las claves conocidas, con su rango: nada de lo que mande la
  -- página pasa sin revisar.
  if p_tipo = 'semanal' then
    v_num := (p_resp->>'semana')::int;
    if v_num is null or v_num not between 1 and 5 then raise exception 'enviar_encuesta: semana fuera de rango'; end if;
    v_out := jsonb_build_object('semana', v_num);
    if jsonb_typeof(p_resp->'falto') = 'array' then
      v_out := v_out || jsonb_build_object('falto', (
        select coalesce(jsonb_agg(left(x, 60)), '[]'::jsonb)
          from (select jsonb_array_elements_text(p_resp->'falto') x limit 8) s));
    end if;
    v_txt := nullif(left(btrim(coalesce(p_resp->>'comentario', '')), 2000), '');
    if v_txt is not null then v_out := v_out || jsonb_build_object('comentario', v_txt); end if;
  else
    foreach k in array array['claridad', 'soporte'] loop
      v_num := (p_resp->>k)::int;
      if v_num is not null then
        if v_num not between 1 and 5 then raise exception 'enviar_encuesta: % fuera de rango', k; end if;
        v_out := v_out || jsonb_build_object(k, v_num);
      end if;
    end loop;
    v_num := (p_resp->>'nps')::int;
    if v_num is not null then
      if v_num not between 0 and 10 then raise exception 'enviar_encuesta: nps fuera de rango'; end if;
      v_out := v_out || jsonb_build_object('nps', v_num);
    end if;
    v_txt := nullif(left(btrim(coalesce(p_resp->>'cambio', '')), 2000), '');
    if v_txt is not null then v_out := v_out || jsonb_build_object('cambio', v_txt); end if;
    if v_out = '{}'::jsonb then return false; end if;
  end if;

  insert into public.satisfaccion (cliente_id, fecha, tipo, respuestas, servicio, claridad, mejora)
  values (v_cli, v_fecha, p_tipo, v_out,
          case when p_tipo = 'semanal' then (v_out->>'semana')::smallint end,
          case when p_tipo = 'mensual' then (v_out->>'claridad')::smallint end,
          coalesce(v_out->>'comentario', v_out->>'cambio'));
  return true;
end $$;
revoke all on function public.enviar_encuesta(text, text, jsonb) from public;
grant execute on function public.enviar_encuesta(text, text, jsonb) to anon, authenticated, service_role;

drop function if exists public.satisfaccion_de_cliente(bigint);
create function public.satisfaccion_de_cliente(p_id bigint)
returns table (fecha date, tipo text, respuestas jsonb, servicio smallint, claridad smallint, mejora text, creado_at timestamptz)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.role() <> 'service_role' and not public.es_agencia() then
    raise exception 'satisfaccion_de_cliente: solo el equipo';
  end if;
  return query
    select s.fecha, s.tipo, s.respuestas, s.servicio, s.claridad, s.mejora, s.creado_at
      from public.satisfaccion s
     where s.cliente_id = p_id
     order by s.creado_at desc;
end $$;
revoke all on function public.satisfaccion_de_cliente(bigint) from public;
grant execute on function public.satisfaccion_de_cliente(bigint) to authenticated, service_role;
notify pgrst, 'reload schema';
