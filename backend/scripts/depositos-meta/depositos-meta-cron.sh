#!/bin/bash
# 01/12/2026 (dono: "os depositos nao estao todos ai" / "e os do google tambem"):
# - Meta: depositos REAIS (funding_event_successful, PIX/cartao) dos ultimos 40 dias.
# - Google (pre-pago): cada aumento do limite de gastos aprovado (account_budget_proposal APPROVED).
# Regrava a tabela Deposito dessas contas no periodo. Nao importa server.ts (nao sobe o CRM).
cd /root/whatsapp-crm/backend
D=/root/whatsapp-crm/backend/scripts/depositos-meta
V=$(grep -o "META_GRAPH_VERSION[^;]*'v[0-9.]*'" src/integracoes/metaAds.ts | grep -o "v[0-9.]*" | head -1)
GV=$(grep -o "GOOGLE_ADS_API_VERSION = 'v[0-9]*'" src/integracoes/googleAds.ts | grep -o "v[0-9]*" | head -1)
DE=$(date -d '-40 days' +%Y-%m-%d)
echo "== $(date '+%d/%m %H:%M') desde $DE"
docker exec gp-postgres-crm psql -U postgres -d testdb -At -F $'\t' -c "select id, nome, credenciais from \"ConexaoAds\" where plataforma ilike 'meta%' and ativo = true" \
  | META_GRAPH_VERSION=${V:-v25.0} DE=$DE node $D/meta-pag.js > /tmp/meta-depositos.log 2>&1
DE=$DE PLAT=meta python3 $D/importa-meta.py
docker exec gp-postgres-crm psql -U postgres -d testdb -At -F $'\t' -c "select id, nome, credenciais from \"ConexaoAds\" where plataforma ilike 'google%' and ativo = true" \
  | GOOGLE_ADS_V=${GV:-v26} DE=$DE node $D/google-dep.js > /tmp/google-depositos.log 2>&1
DE=$DE PLAT=google python3 $D/importa-meta.py
