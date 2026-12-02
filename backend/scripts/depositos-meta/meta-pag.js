// So leitura: depositos (funding_event_successful) de cada conta Meta conectada, com paginacao.
// Le as credenciais do banco por stdin e NUNCA imprime token. Saida: JSON por linha + resumo.
const fs = require('fs');
const linhas = fs.readFileSync(0, 'utf8').trim().split('\n').filter(Boolean);
const VERSAO = process.env.META_GRAPH_VERSION || 'v21.0';
const DE = process.env.DE || '2026-09-01';
const since = Math.floor(Date.parse(DE + 'T00:00:00-03:00') / 1000);
const until = Math.floor(Date.now() / 1000);
const saida = [];
(async () => {
  for (const l of linhas) {
    const [conexaoId, nome, credJson] = l.split('\t');
    let cred = {}; try { cred = JSON.parse(credJson); } catch { /* */ }
    const token = cred.accessToken || cred.access_token;
    let conta = String(cred.adAccountId || cred.ad_account_id || '').trim();
    if (!token || !conta) { console.error(`${nome}: sem token/conta`); continue; }
    if (!conta.startsWith('act_')) conta = 'act_' + conta;
    let url = `https://graph.facebook.com/${VERSAO}/${conta}/activities?` + new URLSearchParams({ access_token: token, since: String(since), until: String(until), limit: '500', fields: 'event_type,event_time,extra_data' });
    let paginas = 0, achados = 0, maisAntigo = null;
    while (url && paginas < 40) {
      paginas++;
      const j = await (await fetch(url)).json();
      if (j.error) { console.error(`${nome}: erro ${j.error.code} ${String(j.error.message).slice(0, 100)}`); break; }
      for (const e of j.data || []) {
        maisAntigo = e.event_time;
        if (e.event_type !== 'funding_event_successful') continue;
        let x = {}; try { x = JSON.parse(e.extra_data); } catch { /* */ }
        const valor = Number(x.amount || 0) / 100;
        if (!valor) continue;
        achados++;
        saida.push({ conexaoId, loja: nome, quando: e.event_time, valor, via: x.network_id || '' });
      }
      url = j.paging && j.paging.next ? j.paging.next : null;
    }
    console.error(`${nome}: ${paginas} pagina(s), ${achados} deposito(s), atividade mais antiga lida: ${maisAntigo}`);
  }
  fs.writeFileSync('/tmp/meta-depositos.json', JSON.stringify(saida, null, 1));
  const porMes = {};
  for (const d of saida) { const k = d.loja + ' | ' + d.quando.slice(0, 7); porMes[k] = (porMes[k] || 0) + d.valor; }
  console.log(JSON.stringify(porMes, null, 1));
  for (const d of saida.sort((a, b) => a.quando.localeCompare(b.quando))) console.log(`${d.quando.slice(0, 10)} | ${d.loja} | R$ ${d.valor.toFixed(2)} | ${d.via}`);
})();
