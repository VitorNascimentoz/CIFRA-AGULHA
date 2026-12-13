"""Cifra Agulha — protótipo didático de cifragem reversível."""

import secrets
import string

ALFABETO = string.ascii_uppercase


def ordem_do_bloco(tamanho):
    """Percorre o bloco das pontas para o centro."""
    ordem = []
    esquerda, direita = 0, tamanho - 1
    while esquerda < direita:
        ordem.extend((esquerda, direita))
        esquerda += 1
        direita -= 1
    if esquerda == direita:
        ordem.append(esquerda)
    return ordem


def transpor(valores, inversa=False):
    resultado = []
    for inicio in range(0, len(valores), 5):
        bloco = valores[inicio:inicio + 5]
        ordem = ordem_do_bloco(len(bloco))
        if inversa:
            restaurado = [0] * len(bloco)
            for posicao, valor in zip(ordem, bloco):
                restaurado[posicao] = valor
            resultado.extend(restaurado)
        else:
            resultado.extend(bloco[posicao] for posicao in ordem)
    return resultado


def transformar(mensagem, chave, decifrar=False, semente=None):
    """Transforma letras A–Z e preserva a caixa de cada posição.

    Ao cifrar, uma semente sorteada (0–25) vira o estado inicial s0 e é
    enviada na frente do código como "M[s0]-". Assim a mesma frase gera um
    código diferente a cada envio e a primeira letra nunca sai repetida.
    """
    if not chave or any(letra not in string.ascii_letters for letra in chave):
        raise ValueError("Use uma chave com uma ou mais letras de A a Z.")
    chave = chave.upper()
    mascara = "".join(dict.fromkeys(chave + ALFABETO))
    deslocamentos = [ALFABETO.index(letra) for letra in chave]

    if decifrar:
        if len(mensagem) < 2 or mensagem[0] not in string.ascii_letters or mensagem[1] != "-":
            raise ValueError("Código inválido: ele deve começar com a semente, por exemplo K-...")
        anterior = mascara.index(mensagem[0].upper())
        mensagem = mensagem[2:]
    else:
        anterior = secrets.randbelow(26) if semente is None else semente % 26
        prefixo = mascara[anterior] + "-"

    posicoes = [
        i for i, caractere in enumerate(mensagem)
        if caractere in string.ascii_letters
    ]
    entrada = [mensagem[i].upper() for i in posicoes]
    valores = []

    if decifrar:
        estados = transpor([mascara.index(letra) for letra in entrada], inversa=True)
        for i, estado in enumerate(estados):
            deslocamento = deslocamentos[i % len(chave)]
            valores.append((estado - deslocamento - anterior) % 26)
            anterior = estado
        saida = [ALFABETO[valor] for valor in valores]
    else:
        for i, letra in enumerate(entrada):
            deslocamento = deslocamentos[i % len(chave)]
            estado = (ALFABETO.index(letra) + deslocamento + anterior) % 26
            valores.append(estado)
            anterior = estado
        saida = [mascara[valor] for valor in transpor(valores)]

    resultado = list(mensagem)
    for posicao, letra in zip(posicoes, saida):
        resultado[posicao] = letra.lower() if mensagem[posicao].islower() else letra
    return "".join(resultado) if decifrar else prefixo + "".join(resultado)


def main():
    print("Cifra Agulha")
    while True:
        modo = input("\n[1] Cifrar e conferir  [2] Decifrar  [0] Sair\n> ").strip()
        if modo == "0":
            break
        if modo not in ("1", "2"):
            print("Escolha 1, 2 ou 0.")
            continue
        chave = input("Chave (A–Z): ").strip()
        entrada = input("Mensagem original: " if modo == "1" else "Mensagem cifrada: ")
        try:
            resultado = transformar(entrada, chave, decifrar=(modo == "2"))
            if modo == "1":
                print("Mensagem cifrada:", resultado)
                resultado = transformar(resultado, chave, decifrar=True)
            print("Mensagem recuperada:", resultado)
        except ValueError as erro:
            print(erro)


if __name__ == "__main__":
    main()
