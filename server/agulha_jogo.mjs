// Servidor do jogo "Transmissão secreta" — sem dependências externas.
// Uso:  node server/agulha_jogo.mjs            (porta 8080, chave AGULHA)
//       node server/agulha_jogo.mjs --porta 3000 --chave AGULHA --ip 192.168.0.12
// Abra http://localhost:PORTA no notebook da apresentação.
// O QR code do slide "Jogo ao vivo" leva os celulares para http://IP-DA-REDE:PORTA/celular.

import http from 'node:http';
import os from 'node:os';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
await import(pathToFileURL(path.join(DIR, 'agulha.js')).href);
const { transform } = globalThis.Agulha;

const arg = (name, fallback) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : fallback; };
const PORT = Number(arg('porta', process.env.PORT || 8080));
const KEY = String(arg('chave', 'AGULHA')).toUpperCase();
if (!/^[A-Z]+$/.test(KEY)) { console.error('A chave deve usar letras de A a Z.'); process.exit(1); }

function lanAddresses() {
  const all = Object.values(os.networkInterfaces()).flat().filter(a => a && a.family === 'IPv4' && !a.internal).map(a => a.address);
  const rank = ip => ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : ip.startsWith('172.') ? 3 : 2;
  return all.sort((a, b) => rank(a) - rank(b));
}
const HOST_IP = arg('ip', lanAddresses()[0] || 'localhost');
const PHONE_URL = `http://${HOST_IP}:${PORT}/celular`;

const FILES = {
  '/': ['agulha-v-console.html', 'text/html'],
  '/celular': ['celular.html', 'text/html'],
  '/agulha.js': ['agulha.js', 'text/javascript'],
  '/qrcode.min.js': ['qrcode.min.js', 'text/javascript'],
};

/* ---------- estado do jogo ---------- */
const MAX_LETTERS = 16, MAX_CHARS = 40;
const players = new Map();          // id -> { nome, pontos }
let round = fresh();
let roundNo = 0;
function fresh() { return { fase: 'espera', emissor: null, frase: '', codigo: '', inicio: 0, acertos: [], tentativas: 0 }; }

const clients = new Set();          // { res, id, tela }
const isLocal = req => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);

function publicState(viewer) {
  const tela = viewer?.tela;
  const me = viewer?.id && players.get(viewer.id);
  const ranking = [...players.entries()].map(([id, p]) => ({ nome: p.nome, pontos: p.pontos, id }))
    .filter(p => p.pontos > 0).sort((a, b) => b.pontos - a.pontos).slice(0, 8).map(({ nome, pontos }) => ({ nome, pontos }));
  return {
    fase: round.fase, rodada: roundNo, chave: KEY, url: PHONE_URL,
    jogadores: players.size,
    emissor: round.emissor ? players.get(round.emissor)?.nome ?? '?' : null,
    codigo: round.codigo,
    inicio: round.inicio,
    acertos: round.acertos.map(a => ({ nome: players.get(a.id)?.nome ?? '?', ms: a.ms })),
    tentativas: round.tentativas,
    frase: round.fase === 'revelada' || (me && round.emissor === viewer.id) ? round.frase : null,
    ranking,
    eu: me ? { nome: me.nome, pontos: me.pontos, emissor: round.emissor === viewer.id, acertou: round.acertos.some(a => a.id === viewer.id),
      posicao: round.acertos.findIndex(a => a.id === viewer.id) + 1, ms: round.acertos.find(a => a.id === viewer.id)?.ms ?? 0 } : null,
    tela: !!tela,
  };
}
function broadcast() {
  for (const c of clients) c.res.write(`data: ${JSON.stringify(publicState(c))}\n\n`);
}

/* Compara ignorando caixa e espaços duplicados. */
const norm = s => String(s).toUpperCase().replace(/\s+/g, ' ').trim();
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').slice(0, n);

const actions = {
  entrar(body) {
    const nome = clean(body.nome, 18).trim();
    if (!nome) throw new Error('Digite um nome.');
    let id = body.id;
    if (id && players.has(id)) players.get(id).nome = nome;
    else { id = randomUUID(); players.set(id, { nome, pontos: 0 }); }
    return { id };
  },
  enviar(body) {
    const p = players.get(body.id);
    if (!p) throw new Error('Entre no jogo primeiro.');
    if (round.fase === 'no-ar') throw new Error(`${players.get(round.emissor)?.nome ?? 'Alguém'} já enviou a frase desta rodada.`);
    const frase = clean(body.frase, MAX_CHARS).replace(/\s+/g, ' ').trim();
    const letras = (frase.match(/[A-Za-z]/g) || []).length;
    if (!letras) throw new Error('Use pelo menos uma letra de A a Z.');
    if (letras > MAX_LETTERS) throw new Error(`Frase longa demais: use até ${MAX_LETTERS} letras (sem contar espaços e acentos).`);
    round = { ...fresh(), fase: 'no-ar', emissor: body.id, frase, codigo: transform(frase, KEY), inicio: Date.now() };
    roundNo++;
    return { codigo: round.codigo };
  },
  tentar(body) {
    const p = players.get(body.id);
    if (!p) throw new Error('Entre no jogo primeiro.');
    if (round.fase !== 'no-ar') throw new Error('Não há código no ar agora.');
    if (round.emissor === body.id) throw new Error('Você é o emissor desta rodada.');
    if (round.acertos.some(a => a.id === body.id)) return { certo: true, ja: true };
    round.tentativas++;
    if (norm(clean(body.resposta, 80)) !== norm(round.frase)) return { certo: false };
    const posicao = round.acertos.push({ id: body.id, ms: Date.now() - round.inicio });
    p.pontos += Math.max(1, 4 - posicao);              // 1º: 3 pts, 2º: 2 pts, demais: 1 pt
    const emissor = players.get(round.emissor);
    if (posicao === 1 && emissor) emissor.pontos += 1;  // emissor ganha 1 se alguém decifrar
    return { certo: true, posicao };
  },
  // Controles do apresentador: só aceitos a partir do próprio notebook.
  revelar(body, req) { if (!isLocal(req)) throw new Error('Só o apresentador.'); if (round.fase === 'no-ar') round.fase = 'revelada'; return {}; },
  nova(body, req) { if (!isLocal(req)) throw new Error('Só o apresentador.'); round = fresh(); return {}; },
  espiar(body, req) { if (!isLocal(req)) throw new Error('Só o apresentador.'); return { frase: round.frase }; },
  zerar(body, req) { if (!isLocal(req)) throw new Error('Só o apresentador.'); players.clear(); round = fresh(); roundNo = 0; return {}; },
};

/* ---------- HTTP ---------- */
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (req.method === 'GET' && FILES[url.pathname]) {
      const [file, type] = FILES[url.pathname];
      res.writeHead(200, { 'content-type': type + '; charset=utf-8', 'cache-control': 'no-store' });
      return res.end(await readFile(path.join(DIR, file)));
    }
    if (req.method === 'GET' && url.pathname === '/api/eventos') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
      const c = { res, id: url.searchParams.get('id'), tela: url.searchParams.has('tela') && isLocal(req) };
      clients.add(c);
      res.write(`retry: 2000\ndata: ${JSON.stringify(publicState(c))}\n\n`);
      const ping = setInterval(() => res.write(': ping\n\n'), 20000);
      req.on('close', () => { clearInterval(ping); clients.delete(c); });
      return;
    }
    const m = url.pathname.match(/^\/api\/(\w+)$/);
    if (req.method === 'POST' && m && actions[m[1]]) {
      let raw = '';
      for await (const chunk of req) { raw += chunk; if (raw.length > 4000) throw new Error('Pedido grande demais.'); }
      const out = actions[m[1]](raw ? JSON.parse(raw) : {}, req);
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, ...out }));
      if (m[1] !== 'espiar') broadcast();
      return;
    }
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); res.end('Não encontrado');
  } catch (e) {
    res.writeHead(400, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: false, erro: e.message }));
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`\nAgulha · Transmissão secreta (chave ${KEY})`);
  console.log(`  Apresentação:  http://localhost:${PORT}`);
  console.log(`  Celulares:     ${PHONE_URL}`);
  const others = lanAddresses().filter(ip => ip !== HOST_IP);
  if (others.length) console.log(`  Outros IPs:    ${others.join(', ')}  (use --ip se o QR não abrir)`);
  console.log('  Os celulares precisam estar na mesma rede Wi-Fi do notebook. Ctrl+C encerra.\n');
});
