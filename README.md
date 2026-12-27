# Mandacaru

Lembrete de rega com um jardim em pixel art: a planta que está com sede murcha na tela.

![No computador, a casa inteira aberta, com quem está com sede e as próximas regas](docs/arte/computador.png)

![A checagem guiada: o app pergunta da terra e das folhas e explica o que fazer](docs/arte/checagem.png)

![Os quatro lugares da casa, vazios e com plantas](docs/arte/comodos.png)

![As nove formas de planta, bem e com sede, e duas varandas](docs/arte/formas.png)

Na música de Luiz Gonzaga, o mandacaru que floresce na seca é sinal de que a chuva vem. O app faz o mesmo papel: avisa a hora da água.

## O que já faz

- Plantas escolhidas pela aparência: quem não sabe o nome escolhe a mais parecida entre nove formas.
- O app pergunta como estão a terra e as folhas, diz se é hora de regar e por quê, e ajusta a próxima data. Quem já sabe usa dias fixos.
- "Reguei" e "Desfazer".
- Cada planta fica num lugar da casa (varanda, sala, cozinha ou quintal), com cenário próprio e uma gota onde há sede.
- No computador, a casa inteira aberta; no celular, um lugar por vez.
- Tudo em pixel art desenhado por código, sem arquivos de imagem.
- Um aviso por dia no celular, na hora escolhida, só quando alguma planta precisa de você.
- Instalável no celular (PWA), com conta por convite.

A seguir: fotos e histórico, e depois um sensor de umidade. O design está em [`docs/features/01-jardim-e-lembrete.md`](docs/features/01-jardim-e-lembrete.md); as decisões, em [`docs/adr`](docs/adr); o sistema visual, em [`DESIGN.md`](DESIGN.md).

## Como rodar

```bash
make install
cp .env.example .env        # preencha SESSION_SECRET e INVITE_CODE
make dev                    # sem as chaves VAPID, o aviso fica desligado
                            # API em :8000 e telas em :5173
make test                   # servidor e telas, em paralelo
make api-types              # depois de mudar a API: gera os tipos do front
docker compose up --build   # a imagem de produção, local
```

## Fontes tipográficas

Pixelify Sans e Chivo, sob a SIL Open Font License ([licenças](web/public/fonts/LICENSES.txt)).
