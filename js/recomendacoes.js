// Recomendações simples ("Para você"), sem IA: usa os produtos que a pessoa
// viu, as categorias e marcas de interesse e os "Não gostei" (menu ⋮ do app).
// Fica só neste aparelho (localStorage); não manda nada para o servidor.
(function () {
  const CHAVE = 'zipshop_vistos';
  const MAX = 40;

  function ler(chave) {
    try { return JSON.parse(localStorage.getItem(chave) || '[]'); } catch (e) { return []; }
  }

  // Chamado na página do produto
  window.registrarVisto = function (p) {
    if (!p || p.id == null) return;
    const lista = ler(CHAVE).filter((v) => String(v.id) !== String(p.id));
    lista.unshift({ id: p.id, cat: p.category || null, marca: p.brand || null, t: Date.now() });
    try { localStorage.setItem(CHAVE, JSON.stringify(lista.slice(0, MAX))); } catch (e) {}
  };

  // Devolve até `qtd` produtos para a pessoa (vazio se ela ainda não viu nada)
  window.produtosParaVoce = function (produtos, qtd = 8, esgotado = () => false) {
    const vistos = ler(CHAVE);
    if (!vistos.length || !Array.isArray(produtos)) return [];
    const naoGostei = new Set(ler('zipshop_nao_gostei').map(String));

    // Interesse por categoria e marca: o que foi visto mais recente pesa mais
    const pesoCat = {}, pesoMarca = {};
    vistos.forEach((v, i) => {
      const peso = 1 / (1 + i * 0.15);
      if (v.cat) pesoCat[v.cat] = (pesoCat[v.cat] || 0) + peso;
      if (v.marca) pesoMarca[v.marca] = (pesoMarca[v.marca] || 0) + peso * 0.4;
    });
    // Categoria com "não gostei" perde força
    produtos.forEach((p) => {
      if (naoGostei.has(String(p.id)) && p.category && pesoCat[p.category]) pesoCat[p.category] *= 0.7;
    });
    const vistosRecentes = new Set(vistos.slice(0, 6).map((v) => String(v.id)));

    return produtos
      .filter((p) => !naoGostei.has(String(p.id)) && !esgotado(p))
      .map((p) => {
        let nota = (pesoCat[p.category] || 0) * 3 + (pesoMarca[p.brand] || 0);
        if (vistosRecentes.has(String(p.id))) nota *= 0.35; // acabou de ver: mostra outros primeiro
        if (p.oferta || p.discount > 0) nota *= 1.15;
        return { p, nota };
      })
      .filter((x) => x.nota > 0)
      .sort((a, b) => b.nota - a.nota)
      .slice(0, qtd)
      .map((x) => x.p);
  };
})();
