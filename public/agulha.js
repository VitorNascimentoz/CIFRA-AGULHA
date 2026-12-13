/* Cifra Agulha — mesma lógica do cifra_agulha_v.py.
   Usado pelo console (navegador), pelo celular e pelo servidor do jogo (Node). */
(function (root) {
  'use strict';
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

  function checkKey(key) {
    if (!/^[A-Za-z]+$/.test(key)) throw new Error('A chave deve usar letras de A a Z.');
    return key.toUpperCase();
  }
  const maskOf = key => [...new Set(checkKey(key) + alphabet)].join('');

  /* Ruptura: cada bloco de 5 é lido das pontas para o centro (1,5,2,4,3). */
  function transpose(values, inverse) {
    const output = [];
    for (let start = 0; start < values.length; start += 5) {
      const block = values.slice(start, start + 5);
      for (let i = 0; i < block.length; i++) {
        const j = i % 2 === 0 ? i / 2 : block.length - (i + 1) / 2;
        output[start + (inverse ? j : i)] = block[inverse ? i : j];
      }
    }
    return output;
  }

  function randomSeed() {
    const c = root.crypto;
    if (c?.getRandomValues) { const b = new Uint8Array(1); do c.getRandomValues(b); while (b[0] >= 234); return b[0] % 26; }
    return Math.floor(Math.random() * 26);
  }

  /* Separa a semente "X-" do resto do código. */
  function splitCode(code, mask) {
    if (!/^[A-Za-z]-/.test(code)) throw new Error('Código inválido: ele deve começar com a semente, por exemplo N-...');
    return { seed: mask.indexOf(code[0].toUpperCase()), body: code.slice(2) };
  }

  /* Cifrar: devolve "M[s0]-corpo". Decifrar (inverse): recebe o código com semente. */
  function transform(message, key, inverse = false, seed) {
    key = checkKey(key);
    const mask = maskOf(key);
    let previous;
    if (inverse) ({ seed: previous, body: message } = splitCode(message, mask));
    else previous = seed === undefined ? randomSeed() : ((seed % 26) + 26) % 26;
    const s0 = previous;
    const input = [...message.matchAll(/[A-Za-z]/g)].map(([letter]) =>
      (inverse ? mask : alphabet).indexOf(letter.toUpperCase()));
    const states = (inverse ? transpose(input, true) : input).map((value, i) => {
      const shift = alphabet.indexOf(key[i % key.length]) + previous;
      const state = (inverse ? value - shift + 52 : value + shift) % 26;
      previous = inverse ? value : state;
      return state;
    });
    const output = inverse ? states : transpose(states, false);
    let i = 0;
    const body = message.replace(/[A-Za-z]/g, letter => {
      const next = (inverse ? alphabet : mask)[output[i++]];
      return letter === letter.toLowerCase() ? next.toLowerCase() : next;
    });
    return inverse ? body : mask[s0] + '-' + body;
  }

  /* Folha de cálculo para decifrar à mão: uma linha por letra, já sem a ruptura. */
  function worksheet(code, key) {
    key = checkKey(key);
    const mask = maskOf(key);
    const { seed, body } = splitCode(code, mask);
    const states = transpose([...body.matchAll(/[A-Za-z]/g)].map(([l]) => mask.indexOf(l.toUpperCase())), true);
    let prev = seed;
    const rows = states.map((s, i) => {
      const k = key[i % key.length];
      const row = { s, k, kv: alphabet.indexOf(k), prev };
      prev = s;
      return row;
    });
    return { mask, seed, seedLetter: code[0].toUpperCase(), body, rows };
  }

  /* Recoloca as letras decifradas na estrutura do código (símbolos e caixa). */
  function assemble(body, letters) {
    let i = 0;
    return body.replace(/[A-Za-z]/g, l => {
      const n = (letters[i++] || '_').toUpperCase();
      return l === l.toLowerCase() ? n.toLowerCase() : n;
    });
  }

  root.Agulha = { alphabet, maskOf, transpose, transform, worksheet, assemble, randomSeed };
})(typeof window !== 'undefined' ? window : globalThis);
