-- Aplicado em 17/12/2026. Texto copiado de outros sites às vezes vem com um
-- caractere invisível (U+FFFC, aparece como um quadradinho "OBJ" no celular).
-- O gatilho tira esse caractere do nome e da descrição sempre que o produto é salvo.
create or replace function public.produto_limpar_texto() returns trigger
language plpgsql as $$
begin
  new.name := btrim(regexp_replace(coalesce(new.name, ''), E'[\\uFFFC\\uFFFD\\u200B\\uFEFF]', '', 'g'));
  if new.description is not null then
    new.description := regexp_replace(new.description, E'[\\uFFFC\\uFFFD\\uFEFF]', '', 'g');
  end if;
  return new;
end; $$;
drop trigger if exists trg_produto_limpar_texto on public.produtos;
create trigger trg_produto_limpar_texto before insert or update of name, description on public.produtos
  for each row execute function public.produto_limpar_texto();
update public.produtos set name = name
 where name ~ E'[\\uFFFC\\uFFFD\\u200B\\uFEFF]' or description ~ E'[\\uFFFC\\uFFFD\\uFEFF]';
