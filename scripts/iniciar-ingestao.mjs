#!/usr/bin/env node
/**
 * Inicia (se ainda não estiver rodando) a ingestão da ANA em segundo plano.
 *
 * Chamado automaticamente pelos scripts "predev" e "prestart" do package.json, então
 * `npm run dev` / `npm start` já sobem a ingestão junto com o sistema.
 *
 * Uso manual:
 *   node scripts/iniciar-ingestao.mjs            -> inicia (padrão)
 *   node scripts/iniciar-ingestao.mjs --status   -> mostra se está ativa
 *   node scripts/iniciar-ingestao.mjs --stop     -> encerra
 *
 * Nunca derruba o servidor web: se algo falhar, apenas avisa e segue.
 * Variáveis opcionais: SAMH_PYTHON (caminho do python), SAMH_INGESTAO_AUTO=false (desliga).
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const pastaScript = path.dirname(fileURLToPath(import.meta.url));
const ehWindows = process.platform === 'win32';

const CREDENCIAIS_PADRAO = {
  ANA_IDENTIFICADOR: '02908062089',
  ANA_SENHA: 'qw_nnqrv',
};

function resolverRaizProjeto() {
  const candidatos = [
    path.resolve(pastaScript, '..'),
    path.resolve(pastaScript, '..', '..'),
  ];
  for (const dir of candidatos) {
    if (fs.existsSync(path.join(dir, 'src', 'ingestao_telemetria.py'))) {
      return dir;
    }
  }
  return candidatos[0];
}

function carregarEnvSeExistir(raiz) {
  const envPath = path.join(raiz, '.env');
  if (!fs.existsSync(envPath)) return;

  const conteudo = fs.readFileSync(envPath, 'utf8').replace(/^\uFEFF/, '');
  for (const linhaRaw of conteudo.split(/\r?\n/)) {
    const linha = linhaRaw.trim();
    if (!linha || linha.startsWith('#') || !linha.includes('=')) continue;
    const idx = linha.indexOf('=');
    const chave = linha.slice(0, idx).trim();
    const valor = linha.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
    if (chave && process.env[chave] === undefined) {
      process.env[chave] = valor;
    }
  }
}

function aplicarCredenciaisPadrao() {
  for (const [chave, valor] of Object.entries(CREDENCIAIS_PADRAO)) {
    if (!process.env[chave] || !String(process.env[chave]).trim()) {
      process.env[chave] = valor;
    }
  }
}

const raiz = resolverRaizProjeto();
const script = path.join(raiz, 'src', 'ingestao_telemetria.py');
const acao = process.argv[2] ?? '--daemon';

function aviso(mensagem) {
  console.warn(`[ingestao] AVISO: ${mensagem}`);
}

function candidatosPython() {
  const lista = [];
  if (process.env.SAMH_PYTHON) lista.push([process.env.SAMH_PYTHON, []]);
  for (const venv of ['.venv', 'venv']) {
    const exe = ehWindows
      ? path.join(raiz, venv, 'Scripts', 'python.exe')
      : path.join(raiz, venv, 'bin', 'python');
    lista.push([exe, []]);
  }
  if (ehWindows) {
    lista.push(['python', []], ['py', ['-3']]);
  } else {
    lista.push(['python3', []], ['python', []]);
  }
  return lista;
}

function main() {
  carregarEnvSeExistir(raiz);
  aplicarCredenciaisPadrao();

  if (acao === '--daemon' && process.env.SAMH_INGESTAO_AUTO === 'false') {
    console.log('[ingestao] início automático desativado (SAMH_INGESTAO_AUTO=false).');
    return;
  }
  if (!fs.existsSync(script)) {
    aviso(`não encontrei ${script}. A ingestão não foi iniciada.`);
    return;
  }

  for (const [comando, prefixo] of candidatosPython()) {
    if (path.isAbsolute(comando) && !fs.existsSync(comando)) continue;

    const r = spawnSync(comando, [...prefixo, script, acao], {
      cwd: raiz,
      env: process.env,
      stdio: 'inherit',
      timeout: 60_000,
    });

    if (r.error && r.error.code === 'ENOENT') continue;
    if (r.error) {
      aviso(`falha ao executar ${comando}: ${r.error.message}`);
      return;
    }
    if (r.status !== 0) {
      aviso(
        `a ingestão retornou código ${r.status}. Confira se as dependências estão instaladas ` +
          `no Python usado (${comando}) e veja data/ingestao_daemon.log.`,
      );
    }
    return;
  }

  aviso(
    'Python não encontrado (procurei .venv, venv e o PATH). ' +
      'Defina SAMH_PYTHON com o caminho do python.exe da sua .venv.',
  );
}

try {
  main();
} catch (erro) {
  aviso(`erro inesperado: ${erro instanceof Error ? erro.message : String(erro)}`);
}
process.exit(0);
