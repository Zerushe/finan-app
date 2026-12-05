// Leitor de notificações e e-mails dos bancos.
// Recebe o texto bruto (título + corpo) e devolve um lançamento pronto,
// ou null quando o texto não é de um gasto ou recebimento.
// Funciona no navegador (window.lerTextoDoBanco) e no Node (require).
(function (raiz) {
  const MESES = { janeiro: 1, fevereiro: 2, 'março': 3, marco: 3, abril: 4, maio: 5, junho: 6, julho: 7, agosto: 8, setembro: 9, outubro: 10, novembro: 11, dezembro: 12 };

  // "R$ 1.234,56" | "R$ 19,99" | "R$ 10" -> número
  function lerValor(txt) {
    const m = txt.match(/R\$\s*([\d.]+(?:,\d{1,2})?)/i);
    if (!m) return null;
    const v = parseFloat(m[1].replace(/\./g, '').replace(',', '.'));
    return isFinite(v) && v > 0 ? v : null;
  }

  const pad = (n) => String(n).padStart(2, '0');

  // Datas "05/12/2026", "05/12/26" ou "04 de dezembro de 2026"; hora "07:36" ou "06:19:35".
  function lerDataHora(txt, agora) {
    let data = null, hora = null;
    let m = txt.match(/\b(\d{2})\/(\d{2})\/(\d{2}|\d{4})\b/);
    if (m) {
      const ano = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
      data = `${ano}-${m[2]}-${m[1]}`;
    } else if ((m = txt.match(/\b(\d{1,2}) de ([a-zçã]+) de (\d{4})/i)) && MESES[m[2].toLowerCase()]) {
      data = `${m[3]}-${pad(MESES[m[2].toLowerCase()])}-${pad(m[1])}`;
    }
    const h = txt.match(/\b(\d{2}):(\d{2})(?::\d{2})?\b/);
    if (h) hora = `${h[1]}:${h[2]}`;
    if (!data) { const d = agora || new Date(); data = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
    return { data, hora };
  }

  const titulo = (s) => s.toLowerCase().replace(/\s+/g, ' ').trim().replace(/(^|\s)\S/g, c => c.toUpperCase());

  function lerTextoDoBanco(textoBruto, agora) {
    if (!textoBruto || typeof textoBruto !== 'string') return null;
    const txt = textoBruto.replace(/\s+/g, ' ').trim();
    const low = txt.toLowerCase();
    const valor = lerValor(txt);
    if (!valor) return null;
    const { data, hora } = lerDataHora(txt, agora);
    const base = { valor, data, hora, texto_original: textoBruto.slice(0, 500) };

    // Mercado Pago (e-mail): "Seu Pix de R$ 10 foi enviado"
    if (/mercado ?pago/.test(low) || /seu pix de r\$/.test(low)) {
      if (/(foi enviado|você enviou|voce enviou|pagamento (realizado|aprovado))/.test(low))
        return { ...base, banco: 'Mercado Pago', tipo: 'despesa', meio: 'pix', descricao: 'Pix enviado' };
      if (/(recebeu|foi recebido|você recebeu|voce recebeu)/.test(low))
        return { ...base, banco: 'Mercado Pago', tipo: 'receita', meio: 'pix', descricao: 'Pix recebido' };
    }

    const banco = /mercado ?pago/.test(low) ? 'Mercado Pago' : 'Santander';

    // Pix recebido: "PIX recebido em 05/12/2026 as 07:38 no valor de R$ 0,01."
    if (/pix recebido|receber um pix|recebeu um pix/.test(low))
      return { ...base, banco, tipo: 'receita', meio: 'pix', descricao: 'Pix recebido' };

    // Pix enviado: "PIX enviado em 05/12/2026 as 07:36 no valor de R$ 0,10."
    if (/pix enviado|pix foi enviado|pix realizado/.test(low))
      return { ...base, banco, tipo: 'despesa', meio: 'pix', descricao: 'Pix enviado' };

    // Compra no cartão: "Compra no cartão final 3282, de R$ 19,99, em 05/12/26, às 12:40, em SHN PIRASSUNUNG, aprovada."
    let m = txt.match(/compra no cart[aã]o(?: de d[ée]bito| de cr[ée]dito)? final (\d{4}).*?,\s*em ([^,]+?),\s*aprovada/i);
    if (m) {
      const debito = /d[ée]bito/i.test(txt);
      return { ...base, banco, tipo: 'despesa', meio: debito ? 'debito' : 'credito', cartao_final: m[1], descricao: titulo(m[2]) };
    }
    if (/compra aprovada|compra no cart[aã]o/.test(low))
      return { ...base, banco, tipo: 'despesa', meio: /d[ée]bito/.test(low) ? 'debito' : 'credito', descricao: 'Compra no cartão' };

    // Notificação da Carteira (Apple Pay), em linhas: "Cartão Santander" / "Shn Pirassununga. Pirassununga, SP" / "R$ 19,99"
    const linhas = textoBruto.split(/\n|\s\/\s/).map(l => l.trim()).filter(Boolean);
    if (linhas.length >= 2 && /^cart[aã]o /i.test(linhas[0])) {
      const loja = linhas.slice(1).find(l => !/r\$/i.test(l));
      return { ...base, banco: titulo(linhas[0].replace(/^cart[aã]o /i, '')), tipo: 'despesa', meio: 'credito', descricao: loja ? titulo(loja.split('.')[0]) : 'Compra no cartão', origem: 'carteira' };
    }

    return null;
  }

  // Mesmo valor, mesmo dia e hora próxima (até 10 min) = mesmo lançamento.
  function ehDuplicado(novo, existentes) {
    const min = (h) => h ? Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5)) : null;
    return (existentes || []).some(t => {
      if (Math.abs(Number(t.valor) - novo.valor) > 0.005 || t.data !== novo.data) return false;
      const a = min(t.hora), b = min(novo.hora);
      return a == null || b == null || Math.abs(a - b) <= 10;
    });
  }

  // Usa a categoria da última vez que você gastou no mesmo lugar.
  function sugerirCategoria(descricao, transacoes) {
    if (!descricao) return null;
    const chave = descricao.toLowerCase().split(' ')[0];
    const ult = [...(transacoes || [])].reverse().find(t => (t.descricao || '').toLowerCase().startsWith(chave) && t.categoria);
    return ult ? ult.categoria : null;
  }

  const api = { lerTextoDoBanco, ehDuplicado, sugerirCategoria };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else Object.assign(raiz, api);
})(typeof window !== 'undefined' ? window : globalThis);
