import json, subprocess, uuid, datetime, time, os
DE = os.environ.get('DE', '2026-09-01')
PLAT = os.environ.get('PLAT', 'meta')  # meta | google
ARQ = os.environ.get('ARQ', f'/tmp/{PLAT}-depositos.json')
def psql(sql):
    r = subprocess.run(['docker', 'exec', '-i', 'gp-postgres-crm', 'psql', '-U', 'postgres', '-d', 'testdb', '-At', '-F', '\t', '-v', 'ON_ERROR_STOP=1'], input=sql, capture_output=True, text=True)
    if r.returncode != 0: raise SystemExit('ERRO SQL: ' + r.stderr[:400])
    return r.stdout.strip()

deps = json.load(open(ARQ))
mapa = {}
for linha in psql('select conexao_id, id, nome from "ContaAnuncio" where conexao_id is not null;').splitlines():
    cx, cid, nome = linha.split('\t')
    mapa.setdefault(cx, []).append((cid, nome))
contas = {}
for d in deps:
    c = mapa.get(d['conexaoId'])
    if not c:
        print('sem conta para', d['loja']); continue
    if len(c) > 1:
        c = [x for x in c if PLAT in x[1].lower()] or c
    contas.setdefault(c[0][0], []).append(d)
print(f'contas {PLAT} com deposito:', len(contas))

TS = int(time.time())
ids = "','".join(contas.keys())
backup = psql(f"select id, \"contaId\", valor, data, \"criadoEm\" from \"Deposito\" where \"contaId\" in ('{ids}');")
open(f'/root/backups-depositos/depositos-{PLAT}-{TS}.tsv', 'w').write(backup + '\n')
print('backup:', f'/root/backups-depositos/depositos-{PLAT}-{TS}.tsv', len(backup.splitlines()), 'linhas')

if not contas:
    raise SystemExit(f'nada novo do {PLAT} (nao mexi na tabela)')
valores = []
for cid, lst in contas.items():
    for d in lst:
        # data no fuso de Brasilia
        # Meta vem em UTC (tira 3h); Google ja vem no horario da conta (campo 'dia')
        dia = d.get('dia') or (datetime.datetime.strptime(d['quando'][:19], '%Y-%m-%dT%H:%M:%S') - datetime.timedelta(hours=3)).strftime('%Y-%m-%d')
        valores.append(f"('{uuid.uuid4()}', '{cid}', {d['valor']:.2f}, '{dia}', now())")
sql = f"""begin;
delete from "Deposito" where "contaId" in ('{ids}') and data >= '{DE}';
insert into "Deposito" (id, "contaId", valor, data, "criadoEm") values {', '.join(valores)};
commit;"""
print(psql(sql))
print(psql(f"select left(data,7), count(*), sum(valor) from \"Deposito\" where \"contaId\" in ('{ids}') group by 1 order by 1;"))
