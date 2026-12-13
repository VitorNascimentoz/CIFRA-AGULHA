import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';

const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const VERSAO = 'AV2';
const TAM_SAL = 16;
const TAM_NONCE = 12;
const TAM_TAG = 16;

function agulha(mensagem, chave, inversa) {
  const mascara = [...new Set(chave + ALFABETO)].join('');
  const letras = mensagem.match(/[A-Za-z]/g) ?? [];
  const valores = letras.map(letra => (inversa ? mascara : ALFABETO).indexOf(letra.toUpperCase()));
  const transpor = (entrada, desfazer) => {
    const saida = [];
    for (let inicio = 0; inicio < entrada.length; inicio += 5) {
      const bloco = entrada.slice(inicio, inicio + 5);
      for (let i = 0; i < bloco.length; i++) {
        const j = i % 2 === 0 ? i / 2 : bloco.length - (i + 1) / 2;
        saida[inicio + (desfazer ? j : i)] = bloco[desfazer ? i : j];
      }
    }
    return saida;
  };

  let anterior = 0;
  const estados = (inversa ? transpor(valores, true) : valores).map((valor, i) => {
    const deslocamento = ALFABETO.indexOf(chave[i % chave.length]) + anterior;
    const resultado = inversa ? (valor - deslocamento + 52) % 26 : (valor + deslocamento) % 26;
    anterior = inversa ? valor : resultado;
    return resultado;
  });

  const saida = inversa ? estados : transpor(estados, false);
  const tabela = inversa ? ALFABETO : mascara;
  let i = 0;
  return mensagem.replace(/[A-Za-z]/g, letra => {
    const nova = tabela[saida[i++]];
    return letra === letra.toLowerCase() ? nova.toLowerCase() : nova;
  });
}

function derivar(senha, sal) {
  if (!senha) throw new Error('Informe uma senha.');
  const material = scryptSync(senha, sal, 64, {
    N: 2 ** 17, r: 8, p: 1, maxmem: 256 * 1024 ** 2,
  });
  const chaveAgulha = Array.from(material.subarray(32), byte => ALFABETO[byte % 26]).join('');
  return [material.subarray(0, 32), chaveAgulha];
}

export function cifrar(mensagem, senha) {
  if ([...senha].length < 12) throw new Error('Use uma senha com pelo menos 12 caracteres.');
  const sal = randomBytes(TAM_SAL);
  const nonce = randomBytes(TAM_NONCE);
  const [chaveAES, chaveAgulha] = derivar(senha, sal);
  const texto = Buffer.from(agulha(mensagem, chaveAgulha, false), 'utf8');
  const bloco = Buffer.alloc(Math.ceil((4 + texto.length) / 64) * 64);
  bloco.writeUInt32BE(texto.length);
  texto.copy(bloco, 4);

  const cifra = createCipheriv('aes-256-gcm', chaveAES, nonce, { authTagLength: TAM_TAG });
  cifra.setAAD(Buffer.from(VERSAO));
  const cifrado = Buffer.concat([cifra.update(bloco), cifra.final()]);
  const pacote = Buffer.concat([sal, nonce, cifrado, cifra.getAuthTag()]);
  return VERSAO + '.' + pacote.toString('base64url');
}

export function decifrar(token, senha) {
  const formato = /^AV2\.([A-Za-z0-9_-]+)$/.exec(token.trim());
  if (!formato) throw new Error('Formato inválido. Esperado um código AV2.');
  const pacote = Buffer.from(formato[1], 'base64url');
  const inicio = TAM_SAL + TAM_NONCE;
  const tamanho = pacote.length - inicio - TAM_TAG;
  if (tamanho < 64 || tamanho % 64 !== 0 || pacote.toString('base64url') !== formato[1]) {
    throw new Error('Código incompleto ou inválido.');
  }
  const sal = pacote.subarray(0, TAM_SAL);
  const nonce = pacote.subarray(TAM_SAL, inicio);
  const [chaveAES, chaveAgulha] = derivar(senha, sal);
  const cifra = createDecipheriv('aes-256-gcm', chaveAES, nonce, { authTagLength: TAM_TAG });
  cifra.setAAD(Buffer.from(VERSAO));
  cifra.setAuthTag(pacote.subarray(-TAM_TAG));

  let bloco;
  try {
    bloco = Buffer.concat([cifra.update(pacote.subarray(inicio, -TAM_TAG)), cifra.final()]);
  } catch {
    throw new Error('Senha incorreta ou código alterado.');
  }
  const comprimento = bloco.readUInt32BE();
  if (comprimento > bloco.length - 4) throw new Error('Conteúdo inválido.');
  return agulha(bloco.subarray(4, 4 + comprimento).toString('utf8'), chaveAgulha, true);
}

async function main() {
  const leitor = createInterface({ input: process.stdin, crlfDelay: Infinity });
  const linhas = leitor[Symbol.asyncIterator]();
  async function perguntar(rotulo) {
    process.stdout.write(rotulo);
    const linha = await linhas.next();
    return linha.done ? null : linha.value;
  }

  try {
    const modo = await perguntar('Agulha 2\n[1] Cifrar  [2] Decifrar\n> ');
    if (modo === null) return;
    if (modo !== '1' && modo !== '2') throw new Error('Escolha 1 ou 2.');
    const senha = await perguntar('Senha (visível neste terminal): ');
    if (senha === null) return;
    const entrada = await perguntar(modo === '1' ? 'Mensagem original: ' : 'Código AV2: ');
    if (entrada === null) return;
    console.log(modo === '1' ? cifrar(entrada, senha) : decifrar(entrada, senha));
  } catch (erro) {
    console.error(erro.message);
    process.exitCode = 1;
  } finally {
    leitor.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
