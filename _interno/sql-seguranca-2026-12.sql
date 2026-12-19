-- Revisão de segurança (18-19/12/2026) — JÁ APLICADO no Supabase.
-- Resultado do teste: visitante e cliente comum não conseguem ver dados de
-- outras pessoas, se dar saldo/cupom/recompensa, virar admin, mudar preço ou
-- status de pedido, nem usar funções de equipe/admin.
-- Travas extras aplicadas:

-- 1) Funções de gatilho não podem ser chamadas pela internet
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.prorettype = 'trigger'::regtype
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
  end loop;
end $$;

-- 2) Funções internas
revoke execute on function public.clube_missoes_do_mes(date) from public, anon, authenticated;
revoke execute on function public.tratativa_nome(uuid) from public, anon, authenticated;
drop function if exists public.recusar_video_avaliacao();

-- 3) Visitante sem login só usa: is_admin, feed_resumo, feed_avaliacoes,
--    feed_resumo_avaliacoes, clube_resumo e cpf_disponivel
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.prosecdef and p.prorettype <> 'trigger'::regtype
              and p.proname not in ('is_admin', 'feed_resumo', 'feed_avaliacoes', 'feed_resumo_avaliacoes', 'clube_resumo', 'cpf_disponivel')
              and p.proname not in ('clube_missoes_do_mes', 'tratativa_nome')
  loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
  end loop;
end $$;
revoke execute on function public.clube_entregar(uuid) from authenticated;
revoke execute on function public.clube_gasto_mes(uuid, date) from authenticated;
revoke execute on function public.clube_pedidos_mes(uuid, date) from authenticated;
revoke execute on function public.clube_progresso(uuid, date, text) from authenticated;
revoke execute on function public.tratativa_admins() from authenticated;
revoke execute on function public.tratativa_avisar(text[], uuid, text, text, uuid) from authenticated;
revoke execute on function public.tratativa_avisar_prazos() from authenticated;
revoke execute on function public.notificacao_publico(text, integer, integer) from authenticated;
revoke execute on function public.notificacao_enviar_campanha(uuid) from authenticated;
revoke execute on function public.notificacao_processar_agendadas() from authenticated;
revoke execute on function public.notificar(uuid, text, text, text, text) from authenticated;

-- 4) search_path fixo
alter function public.clube_mes_atual() set search_path = public;
alter function public.produto_limpar_texto() set search_path = public;
alter function public.tratativa_historico_fixo() set search_path = public;
alter function public.tratativa_tipo_nome(text) set search_path = public;
alter function public.tratativa_fotos_validas(text[]) set search_path = public;

-- 5) Funções que o site não usa (incrementar_uso_cupom deixava um cliente esgotar cupom público)
revoke execute on function public.incrementar_uso_cupom(uuid) from public, anon, authenticated;
revoke execute on function public.recalcular_nota_produto(bigint) from public, anon, authenticated;
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
