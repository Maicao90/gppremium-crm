#!/bin/bash
# 01/12/2026 (dono: "os depositos nao estao todos ai"): busca no Meta os depositos REAIS (PIX/cartao,
# atividade funding_event_successful) dos ultimos 40 dias e regrava na tabela Deposito das contas Meta.
# Nao importa server.ts (nao sobe o CRM). So leitura no Meta; escrita so na tabela Deposito.
cd /root/whatsapp-crm/backend
D=/root/whatsapp-crm/backend/scripts/depositos-meta
V=$(grep -o "META_GRAPH_VERSION[^;]*'v[0-9.]*'" src/integracoes/metaAds.ts | grep -o "v[0-9.]*" | head -1)
DE=$(date -d '-40 days' +%Y-%m-%d)
docker exec gp-postgres-crm psql -U postgres -d testdb -At -F $'\t' -c "select id, nome, credenciais from \"ConexaoAds\" where plataforma ilike 'meta%' and ativo = true" \
  | META_GRAPH_VERSION=${V:-v25.0} DE=$DE node $D/meta-pag.js > /tmp/meta-depositos.log 2>&1
DE=$DE python3 $D/importa-meta.py
