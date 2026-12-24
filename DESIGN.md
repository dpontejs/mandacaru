---
name: Mandacaru
description: Varanda do sertão ao entardecer, em pixel art
colors:
  noite: "#241a35"
  ceu-roxo: "#3a2a5c"
  ceu-brasa: "#dd6a55"
  ceu-sol: "#ffc877"
  cal: "#fff3dc"
  papel: "#fbe9cf"
  tinta: "#2a1b33"
  tinta-suave: "#6a4a5c"
  folha: "#2f6b4a"
  folha-escura: "#245539"
  barro-claro: "#ecd1a8"
  barro-medio: "#e2c08d"
  erro: "#97262b"
typography:
  display:
    fontFamily: "Pixelify Sans"
    fontWeight: 400
  body:
    fontFamily: "Chivo"
    fontSize: "1rem"
    lineHeight: 1.45
spacing:
  sm: "8px"
  md: "16px"
  lg: "24px"
components:
  button-primary:
    backgroundColor: "{colors.folha}"
    textColor: "#ffffff"
  button-primary-hover:
    backgroundColor: "{colors.folha-escura}"
  button-secondary:
    backgroundColor: "{colors.barro-claro}"
    textColor: "{colors.tinta}"
---

# Design System: Mandacaru

## Overview
Uma varanda de casa nordestina no fim da tarde: mureta caiada, ladrilho hidráulico, vasos de barro e a serra ao fundo. O jardim ocupa a tela, e uma caixa de diálogo clara, de jogo antigo, fala da planta escolhida.

Cada lugar da casa tem um cenário visto de frente. Todo vaso fica apoiado: três sobre a mureta ou o móvel, dois embaixo, no chão junto da parede ou numa prateleira. Vaso solto no meio do piso parece flutuar.

## Colors
O fundo do app é **noite**. Só a cena usa as cores do céu. Tudo o que se lê fica em **papel** com texto **tinta**. **Folha** é a cor da ação principal, uma por tela; **barro** é a ação secundária; **erro** só para erro.

## Typography
Pixelify Sans, peso 400, em títulos e botões, a partir de 18 px (mais grossa, o "C" vira "O"). Datas e números ficam em Chivo, porque o "2" da Pixelify se confunde com "8". Chivo em todo o resto, nunca abaixo de 14 px. Campos com 16 px ou mais.

## Layout
**Celular:** cena em cima, caixa sobrepondo 10 px da cena. Deitado, cena à esquerda e caixa à direita.

**Computador e tablet** (700 × 600 ou mais): a casa inteira aberta, quatro cômodos lado a lado, ou dois a dois abaixo de 1100 px. Junto dela, "Com sede hoje", a planta escolhida e "Próximas regas". Formulários e aviso abrem numa gaveta à direita; a casa fica ao fundo, mais apagada e sem receber cliques. Listas em linhas, nunca em colunas estreitas: apelidos têm até 40 letras e aparecem inteiros.

## Elevation & Depth
Sem sombras. A profundidade vem da cena; a caixa se separa pela cor.

## Shapes
Cantos em degrau de 3 px, feitos com `clip-path`, em caixas e botões. Sem `border-radius`.

## Components
- **Caixa:** fala do app. Título em Pixelify, um parágrafo, ações embaixo.
- **Botão:** 46 px de altura; principal em folha, secundário em barro.
- **Campo:** rótulo em cima, borda de 3 px em tinta, erro logo abaixo.
- **Escolha:** botão de barro que fica em tinta com texto branco quando marcado.
- **Estados da planta:** bem (firme); com sede (caída e amarelada); espera checagem (firme, com balão "?"); água demais (meio caída, folhas amarelas e água no pratinho).
- **Planta:** canvas de baixa resolução (1 pixel de arte = 3 de tela), contorno escuro, luz vinda da esquerda.

## Do's and Don'ts
- Faça: mostrar o estado pela planta **e** por texto.
- Faça: escalas inteiras no pixel art, com `image-rendering: pixelated`.
- Não faça: emoji como ícone, texto corrido em fonte pixel, medalhas ou contadores de dias.
