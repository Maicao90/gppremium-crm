// So leitura: depositos das contas Google pre-pagas = cada aumento do limite de gastos aprovado
// (account_budget_proposal APPROVED, em ordem de data). Nunca imprime token.
const fs = require('fs');
const linhas = fs.readFileSync(0, 'utf8').trim().split('\n').filter(Boolean);
const V = process.env.GOOGLE_ADS_V || 'v26';
const DE = process.env.DE || '2026-09-01';
async function token(c) {
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: c.clientId, client_secret: c.clientSecret, refresh_token: c.refreshToken, grant_type: 'refresh_token' }) });
  return (await r.json()).access_token;
}
async function gaql(c, tk, cid, q) {
  const h = { Authorization: `Bearer ${tk}`, 'developer-token': c.developerToken, 'Content-Type': 'application/json' };
  if (c.loginCustomerId) h['login-customer-id'] = String(c.loginCustomerId).replace(/\D/g, '');
  let out = [], pageToken;
  do {
    const r = await fetch(`https://googleads.googleapis.com/${V}/customers/${cid}/googleAds:search`, { method: 'POST', headers: h, body: JSON.stringify({ query: q, ...(pageToken ? { pageToken } : {}) }) });
    const j = await r.json();
    if (j.error) throw new Error((j.error.details?.[0]?.errors?.[0]?.message || j.error.message || '').slice(0, 140));
    out = out.concat(j.results || []); pageToken = j.nextPageToken;
  } while (pageToken);
  return out;
}
(async () => {
  const saida = [];
  for (const l of linhas) {
    const [conexaoId, nome, credJson] = l.split('\t');
    let c = {}; try { c = JSON.parse(credJson); } catch { /* */ }
    const cid = String(c.customerId || '').replace(/\D/g, '');
    if (!cid || !c.refreshToken) { console.error(`${nome}: sem credencial`); continue; }
    try {
      const tk = await token(c);
      const props = (await gaql(c, tk, cid, "SELECT account_budget_proposal.status, account_budget_proposal.creation_date_time, account_budget_proposal.approved_spending_limit_micros, account_budget_proposal.proposal_type FROM account_budget_proposal"))
        .map((x) => x.accountBudgetProposal)
        .filter((p) => p.status === 'APPROVED' && p.approvedSpendingLimitMicros != null)
        .sort((a, b) => String(a.creationDateTime).localeCompare(String(b.creationDateTime)));
      let anterior = null, n = 0;
      for (const p of props) {
        const lim = Number(p.approvedSpendingLimitMicros) / 1e6;
        if (anterior !== null && lim > anterior) {
          const dia = String(p.creationDateTime).slice(0, 10);
          if (dia >= DE) { saida.push({ conexaoId, loja: nome, quando: String(p.creationDateTime).replace(' ', 'T') + '-03:00', dia, valor: Math.round((lim - anterior) * 100) / 100, via: 'Google' }); n++; }
        }
        if (p.proposalType !== 'CREATE' || anterior === null) anterior = lim;
      }
      console.error(`${nome}: ${props.length} ajuste(s) de limite, ${n} deposito(s) desde ${DE}`);
    } catch (e) { console.error(`${nome}: erro ${e.message}`); }
  }
  fs.writeFileSync('/tmp/google-depositos.json', JSON.stringify(saida, null, 1));
  const porMes = {};
  for (const d of saida) { const k = d.loja + ' | ' + d.dia.slice(0, 7); porMes[k] = Math.round(((porMes[k] || 0) + d.valor) * 100) / 100; }
  console.log(JSON.stringify(porMes, null, 1));
})();
