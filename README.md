# Cifra Agulha

Projeto da disciplina de Segurança de Sistemas de Informação: a cifra autoral **Agulha V**, sua versão reforçada **Agulha V2** e um jogo ao vivo ("Transmissão secreta") usado na apresentação.

## Estrutura

```
├── iniciar-apresentacao.bat   # inicia o servidor e abre a apresentação (Windows)
├── server/
│   └── agulha_jogo.mjs        # servidor do jogo (Node.js, sem dependências)
├── public/
│   ├── agulha-v-console.html  # apresentação (notebook)
│   ├── celular.html           # tela dos jogadores (celular)
│   ├── agulha.js              # implementação da cifra no navegador
│   └── qrcode.min.js          # geração de QR code
├── cifras/
│   ├── cifra_agulha_v.py      # Agulha V em Python
│   └── agulha_v2.mjs          # Agulha V2 (scrypt + AES-256-GCM)
└── docs/
    ├── Diretrizes do projeto - Segurança de Sistema de Informações.pdf
    └── agulha-v-console-antigo.html
```

## Como rodar

Requer [Node.js](https://nodejs.org).

```bash
node server/agulha_jogo.mjs                     # porta 8080, chave AGULHA
node server/agulha_jogo.mjs --porta 3000 --chave AGULHA --ip 192.168.0.12
```

Abra `http://localhost:8080` no notebook. O QR code do slide "Jogo ao vivo" leva os celulares para `http://IP-DA-REDE:PORTA/celular`.
No Windows, basta dar dois cliques em `iniciar-apresentacao.bat`.

### Cifras

```bash
python cifras/cifra_agulha_v.py
node cifras/agulha_v2.mjs
```
