-- 067 · La encuesta de satisfacción del reporte semanal (Angie, 30/11/2026)
--
-- POR QUE
-- En la llamada del 27/11 con Ash: el cliente no está viendo el valor y nos
-- enteramos tarde. Con el reporte de cada lunes va un link a tres preguntas
-- cortas (conformidad con el servicio, claridad de cómo vienen las campañas y
-- qué mejorar). Las respuestas se ven en la ficha, pestaña «Reportes».
--
-- QUE HAY
-- satisfaccion: una fila por respuesta, atada al reporte de esa semana.
--   RLS prendida; el equipo (rol agencia) lee. Nadie escribe directo.
-- enviar_satisfaccion(token, servicio, claridad, mejora): la llama la página
--   pública r/encuesta.html con el token del link del reporte (el mismo de
--   reporte_publico, 32 hex). Sin token válido no guarda nada. Valida los
--   rangos, corta el texto a 2000 caracteres y acepta hasta 5 respuestas por
--   reporte, para que un link reenviado no llene la tabla.
-- satisfaccion_de_cliente(id): las respuestas de un cliente, para la ficha.
--
-- COMO SE VUELVE ATRAS
--   drop function if exists public.satisfaccion_de_cliente(bigint);
--   drop function if exists public.enviar_satisfaccion(text, int, int, text);
--   drop table if exists public.satisfaccion;

create table if not exists public.satisfaccion (
  id          bigint generated always as identity primary key,
  cliente_id  bigint not null references public.clientes(id) on delete cascade,
  fecha       date   not null,          -- la fecha del reporte que respondió
  servicio    smallint not null check (servicio between 1 and 5),
  claridad    smallint not null check (claridad between 1 and 5),
  mejora      text,
  creado_at   timestamptz not null default now()
);
alter table public.satisfaccion enable row level security;
drop policy if exists agencia_satisfaccion on public.satisfaccion;
create policy agencia_satisfaccion on public.satisfaccion
  for select using (public.es_agencia());
revoke all on public.satisfaccion from anon;

create or replace function public.enviar_satisfaccion(
  p_token text, p_servicio int, p_claridad int, p_mejora text)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_cli bigint; v_fecha date; v_n int;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{32}$' then return false; end if;
  select r.cliente_id, r.fecha into v_cli, v_fecha
    from public.reportes_publicos r where r.token = p_token;
  if v_cli is null then return false; end if;
  if p_servicio is null or p_servicio not between 1 and 5
     or p_claridad is null or p_claridad not between 1 and 5 then
    raise exception 'enviar_satisfaccion: respuestas fuera de rango';
  end if;
  select count(*) into v_n from public.satisfaccion
   where cliente_id = v_cli and fecha = v_fecha;
  if v_n >= 5 then return false; end if;
  insert into public.satisfaccion (cliente_id, fecha, servicio, claridad, mejora)
  values (v_cli, v_fecha, p_servicio, p_claridad,
          nullif(left(btrim(coalesce(p_mejora, '')), 2000), ''));
  return true;
end $$;
revoke all on function public.enviar_satisfaccion(text, int, int, text) from public;
grant execute on function public.enviar_satisfaccion(text, int, int, text) to anon, authenticated, service_role;

create or replace function public.satisfaccion_de_cliente(p_id bigint)
returns table (fecha date, servicio smallint, claridad smallint, mejora text, creado_at timestamptz)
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
    select s.fecha, s.servicio, s.claridad, s.mejora, s.creado_at
      from public.satisfaccion s
     where s.cliente_id = p_id
     order by s.creado_at desc;
end $$;
revoke all on function public.satisfaccion_de_cliente(bigint) from public;
grant execute on function public.satisfaccion_de_cliente(bigint) to authenticated, service_role;
notify pgrst, 'reload schema';
