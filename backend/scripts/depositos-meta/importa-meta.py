import json, subprocess, uuid, datetime, time, os
DE = os.environ.get('DE', '2026-09-01')
def psql(sql):
    r = subprocess.run(['docker', 'exec', '-i', 'gp-postgres-crm', 'psql', '-U', 'postgres', '-d', 'testdb', '-At', '-F', '\t', '-v', 'ON_ERROR_STOP=1'], input=sql, capture_output=True, text=True)
    if r.returncode != 0: raise SystemExit('ERRO SQL: ' + r.stderr[:400])
    return r.stdout.strip()

deps = json.load(open('/tmp/meta-depositos.json'))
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
        c = [x for x in c if 'meta' in x[1].lower()] or c
    contas.setdefault(c[0][0], []).append(d)
print('contas Meta com deposito:', len(contas))

TS = int(time.time())
ids = "','".join(contas.keys())
backup = psql(f"select id, \"contaId\", valor, data, \"criadoEm\" from \"Deposito\" where \"contaId\" in ('{ids}');")
open(f'/root/backups-depositos/depositos-meta-{TS}.tsv', 'w').write(backup + '\n')
print('backup:', f'/root/backups-depositos/depositos-meta-{TS}.tsv', len(backup.splitlines()), 'linhas')

if not contas:
    raise SystemExit('nada novo do Meta (nao mexi na tabela)')
valores = []
for cid, lst in contas.items():
    for d in lst:
        # data no fuso de Brasilia
        t = datetime.datetime.strptime(d['quando'][:19], '%Y-%m-%dT%H:%M:%S') - datetime.timedelta(hours=3)
        valores.append(f"('{uuid.uuid4()}', '{cid}', {d['valor']:.2f}, '{t.strftime('%Y-%m-%d')}', now())")
sql = f"""begin;
delete from "Deposito" where "contaId" in ('{ids}') and data >= '{DE}';
insert into "Deposito" (id, "contaId", valor, data, "criadoEm") values {', '.join(valores)};
commit;"""
print(psql(sql))
print(psql(f"select left(data,7), count(*), sum(valor) from \"Deposito\" where \"contaId\" in ('{ids}') group by 1 order by 1;"))
