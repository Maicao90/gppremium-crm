// So leitura: quantos ANUNCIOS estao rodando agora em cada conta (Meta e Google).
// stdin = linhas "conexaoId \t plataforma \t credenciais" do banco. Nunca imprime token.
// Saida: JSON { geradoEm, contas: { conexaoId: n } } no arquivo passado em SAIDA.
const fs = require('fs');
const linhas = fs.readFileSync(0, 'utf8').trim().split('\n').filter(Boolean);
const MV = process.env.META_GRAPH_VERSION || 'v25.0';
const GV = process.env.GOOGLE_ADS_V || 'v26';

async function meta(c) {
  const token = c.accessToken || c.access_token;
  let conta = String(c.adAccountId || c.ad_account_id || '').trim();
  if (!token || !conta) throw new Error('sem token/conta');
  if (!conta.startsWith('act_')) conta = 'act_' + conta;
  // ACTIVE efetivo = o anuncio, o conjunto e a campanha estao ligados e a conta pode veicular
  const url = `https://graph.facebook.com/${MV}/${conta}/ads?` + new URLSearchParams({
    access_token: token, effective_status: JSON.stringify(['ACTIVE']), summary: 'total_count', limit: '1', fields: 'id',
  });
  const j = await (await fetch(url)).json();
  if (j.error) throw new Error(`${j.error.code} ${String(j.error.message).slice(0, 90)}`);
  return Number(j.summary?.total_count || 0);
}

async function google(c) {
  const cid = String(c.customerId || '').replace(/\D/g, '');
  if (!cid || !c.refreshToken) throw new Error('sem credencial');
  const tk = (await (await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: c.clientId, client_secret: c.clientSecret, refresh_token: c.refreshToken, grant_type: 'refresh_token' }) })).json()).access_token;
  const h = { Authorization: `Bearer ${tk}`, 'developer-token': c.developerToken, 'Content-Type': 'application/json' };
  if (c.loginCustomerId) h['login-customer-id'] = String(c.loginCustomerId).replace(/\D/g, '');
  const q = "SELECT ad_group_ad.ad.id FROM ad_group_ad WHERE ad_group_ad.status = 'ENABLED' AND ad_group.status = 'ENABLED' AND campaign.status = 'ENABLED' AND campaign.serving_status = 'SERVING'";
  let n = 0, pageToken;
  do {
    const j = await (await fetch(`https://googleads.googleapis.com/${GV}/customers/${cid}/googleAds:search`, { method: 'POST', headers: h, body: JSON.stringify({ query: q, ...(pageToken ? { pageToken } : {}) }) })).json();
    if (j.error) throw new Error((j.error.details?.[0]?.errors?.[0]?.message || j.error.message || '').slice(0, 120));
    n += (j.results || []).length; pageToken = j.nextPageToken;
  } while (pageToken);
  // Campanha Performance Max nao tem "anuncio" (usa grupo de recursos): conta cada grupo ativo como 1
  const q2 = "SELECT asset_group.id FROM asset_group WHERE asset_group.status = 'ENABLED' AND campaign.status = 'ENABLED' AND campaign.serving_status = 'SERVING'";
  const j2 = await (await fetch(`https://googleads.googleapis.com/${GV}/customers/${cid}/googleAds:search`, { method: 'POST', headers: h, body: JSON.stringify({ query: q2 }) })).json();
  if (!j2.error) n += (j2.results || []).length;
  return n;
}

(async () => {
  const contas = {};
  for (const l of linhas) {
    const [conexaoId, plataforma, credJson] = l.split('\t');
    let c = {}; try { c = JSON.parse(credJson); } catch { /* */ }
    try {
      contas[conexaoId] = /google/i.test(plataforma) ? await google(c) : await meta(c);
      console.error(`${conexaoId.slice(0, 8)} ${plataforma}: ${contas[conexaoId]} anuncio(s) ativo(s)`);
    } catch (e) { console.error(`${conexaoId.slice(0, 8)} ${plataforma}: erro ${e.message}`); }
  }
  const destino = process.env.SAIDA || '/tmp/anuncios-ativos.json';
  fs.writeFileSync(destino + '.tmp', JSON.stringify({ geradoEm: new Date().toISOString(), contas }));
  fs.renameSync(destino + '.tmp', destino);
})();
