#!/bin/bash
# 01/12/2026 (dono: "em vez de campanhas ativas coloque anuncios ativos"):
# conta os anuncios rodando em cada conta Meta/Google e grava um JSON pequeno que a tela Saldos le.
# So leitura nas plataformas; nao importa server.ts (nao sobe o CRM).
cd /root/whatsapp-crm/backend
D=/root/whatsapp-crm/backend/scripts/depositos-meta
V=$(grep -o "META_GRAPH_VERSION[^;]*'v[0-9.]*'" src/integracoes/metaAds.ts | grep -o "v[0-9.]*" | head -1)
GV=$(grep -o "GOOGLE_ADS_API_VERSION = 'v[0-9]*'" src/integracoes/googleAds.ts | grep -o "v[0-9]*" | head -1)
docker exec gp-postgres-crm psql -U postgres -d testdb -At -F $'\t' -c "select id, plataforma, credenciais from \"ConexaoAds\" where ativo = true and (plataforma ilike 'meta%' or plataforma ilike 'google%')" \
  | META_GRAPH_VERSION=${V:-v25.0} GOOGLE_ADS_V=${GV:-v26} SAIDA=/root/whatsapp-crm/backend/public/anuncios/anuncios-ativos.json node $D/anuncios-ativos.js
