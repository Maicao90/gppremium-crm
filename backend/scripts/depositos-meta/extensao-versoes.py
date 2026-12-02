# 02/12/2026 (dono: ver quais atendentes estao com a ultima versao da extensao).
# A extensao 1.0.28+ manda "[EXT-LOG][versao-usuario][vX] usuario=ID nome=..." a cada 20 min.
# Este script le o fim do app.log e mantem um JSON pequeno { usuarioId: {versao, nome, visto} } que a tela Usuarios le.
# So leitura do log; nao importa server.ts (nao sobe o CRM).
import json, os, re, subprocess
LOG = '/root/whatsapp-crm/logs/app.log'
SAIDA = '/root/whatsapp-crm/backend/public/anuncios/extensao-versoes.json'
dados = {}
try:
    dados = json.load(open(SAIDA)).get('usuarios', {})
except Exception:
    pass
pad = re.compile(r'^(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d).*\[EXT-LOG\]\[versao-usuario\]\[v([0-9.]+)\] usuario=([^\s\x1b]+) nome=([^\s\x1b]*)')
linhas = subprocess.run(['tail', '-n', '200000', LOG], capture_output=True, text=True, errors='replace').stdout.splitlines()
novos = 0
for l in linhas:
    m = pad.search(l)
    if not m: continue
    quando, versao, uid, nome = m.groups()
    a = dados.get(uid)
    if not a or quando >= a['visto']:
        dados[uid] = {'versao': versao, 'nome': nome.replace('_', ' '), 'visto': quando}
        novos += 1
tmp = SAIDA + '.tmp'
json.dump({'geradoEm': subprocess.run(['date', '+%Y-%m-%d %H:%M:%S'], capture_output=True, text=True).stdout.strip(), 'usuarios': dados}, open(tmp, 'w'), ensure_ascii=False)
os.replace(tmp, SAIDA)
print('atendentes com versao:', len(dados), '| atualizados agora:', novos)
