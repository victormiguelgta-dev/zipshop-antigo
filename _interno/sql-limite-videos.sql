-- Limite de tamanho dos vídeos no armazenamento (aplicado em 16/12/2026).
-- Vídeos de avaliação e de produto: até 10 segundos (conferido na tela)
-- e até 15 MB por arquivo (conferido aqui, no servidor), para o espaço não lotar.
update storage.buckets set file_size_limit = 15728640 where id in ('avaliacoes', 'produtos-videos');
