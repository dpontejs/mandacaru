# Mandacaru, fatia 1: jardim, lembrete e checagem

- **Data:** 2026-12-24
- **Status:** aprovada
- **ADRs:** 0001 (monólito FastAPI + SQLite, login próprio com convite), a escrever no PR 1

## Objetivo

Lembrar de regar na hora certa e mostrar, pela aparência da planta, se ela precisa de água. Para quem entende pouco de plantas: cada orientação vem com o porquê. O que faria o app falhar mesmo funcionando: mandar regar planta encharcada, ou avisar tanto que a pessoa silencie.

## Abordagens consideradas

- **HortusFox pronto:** rápido, mas sem checagem guiada nem visual próprio. **Módulo do `today`:** reaproveita tudo, mas mistura domínios.
- **App próprio (escolhido pelo usuário):** isolado e serve de portfólio; custa mais um deploy.
- **Visual:** pixel art escolhido entre dois mocks; a alternativa era xilogravura de cordel.

## Fora de escopo

- Prêmios, sequências, coleção. Fotos, histórico em tela, identificação por foto, IA e fichas por espécie (fatia 2). Sensor e bomba (fatia 3). Uso offline e recuperação de senha.

## Como funciona

- **Jardim (tela inicial):** cada planta fica num lugar da casa (varanda, sala, cozinha ou quintal), com cenário próprio; abas ou deslizar trocam de lugar, com uma gota onde há sede. Cabem 5 por cena; a 6ª no mesmo lugar abre outra página. Tocar na planta mostra a fala e as ações na caixa de diálogo. Sem plantas: varanda vazia e "Adicionar planta".
- **Computador:** a casa inteira aberta, com a lista de quem está com sede, a planta escolhida e as próximas regas por dia; planta e aviso abrem numa gaveta ao lado.
- **Planta:** apelido, **forma** (obrigatória, escolhida pelo desenho), espécie (opcional), última rega (ou "não lembro") e modo. Pode ser editada e apagada, com confirmação.
- **Formas (9, cada uma com desenho próprio):** pendente (jiboia, hera), samambaia, folha em pé (espada-de-são-jorge), folha grande (costela-de-adão), haste com folhinhas (zamioculca, árvore-da-felicidade), tempero (manjericão, hortelã, alecrim), cacto (mandacaru), suculenta (babosa, echeveria), com flor (orquídea, violeta, lírio-da-paz, antúrio). Digitar um nome da lista já escolhe a forma; quem não sabe o nome toca em "Não sei o nome" e escolhe a mais parecida.
- **Modo simples:** dias da semana + "Reguei". Regou: a próxima é o primeiro dia marcado depois de hoje. "Algo estranho?" abre a checagem.
- **Modo guiado (o padrão das plantas novas, porque as quatro fontes desaconselham regar por calendário):** intervalo em dias, inicial 7 (cacto e suculenta 14, tempero 2; palpites meus, a checagem corrige). No dia, o app pede a checagem; "Já reguei" fica como ação secundária. Dá para checar antes do dia.
- **Primeira data:** no simples, o primeiro dia marcado a partir de hoje (depois de hoje, se regou hoje). No guiado, última rega + intervalo, nunca antes de hoje; "não lembro" vence hoje.
- **Editar a agenda** recalcula a data pela mesma regra, mas não mexe em planta pendente nem em espera por excesso; depois de uma checagem com terra úmida, respeita a espera. Trocar a forma antes da primeira checagem refaz o intervalo inicial.
- **Desfazer:** se o último evento é a rega de hoje, "Desfazer" apaga esse evento e volta a data anterior (guardada no evento).
- **Atrasada** continua pendente até a pessoa agir; nada é remarcado sozinho.
- **Aparência (`estado`), calculada e nunca gravada:** `encharcada` se a última checagem, posterior à última rega, sugeriu excesso e a próxima data não chegou; `checar` (balão sobre a planta) se venceu e é modo guiado **ou** a última checagem sugeriu excesso; `sede` se venceu e é modo simples, ou se a última checagem deu terra seca; senão `bem`. Ou seja, depois de um excesso, nem o modo simples manda regar sem checar a terra de novo.

| Terra | Folhas normais | Murchas ou amarelas |
|---|---|---|
| Seca | regar | regar; era sede |
| Úmida | esperar | esperar; suspeita de excesso |
| Encharcada | esperar; esvaziar o pratinho (excesso) | esperar; esvaziar e ver o furo do vaso (excesso) |

- **Esperar com suspeita de excesso** marca nova checagem para hoje + espera, nos dois modos. Espera = `min(3, intervalo)` dias, ou 3 no simples.
- **Esperar sem suspeita** nunca antecipa: a próxima é a maior entre a atual e hoje + espera (no simples, o primeiro dia marcado a partir daí).
- **Aprendizado (só no guiado, de 1 a 30 dias, e só se a última rega é conhecida):** esperar → `intervalo = max(intervalo, dias desde a rega + espera)`. Terra seca antes da hora → o intervalo encurta até aquele dia, ou um dia a menos se as folhas já estão ruins. Cada rega encurta no máximo uma vez, e não conta seca achada no próprio dia da rega nem mais de 3 dias depois do previsto (a pessoa esqueceu). Repetir a checagem no mesmo dia corrige a resposta.
- **Cacto e suculenta:** a pergunta é por um palito até o fundo do vaso, não pelo dedo; a terra de cima seca muito antes.
- **Regar** marca a próxima para hoje + intervalo. Checagem que deu "regar" deixa a planta pendente hoje, até o "Reguei".
- **Aviso:** um push por dia, na hora escolhida (padrão 8h), juntando quem está com sede e quem espera checagem. Sem pendente, sem aviso. Se o servidor voltar depois da hora, envia no mesmo dia.

Fontes, relidas em 24/12/2026: [Univ. de Maryland: excesso](https://extension.umd.edu/resource/overwatered-indoor-plants) e [rega](https://extension.umd.edu/resource/watering-indoor-plants), [Iowa State](https://yardandgarden.extension.iastate.edu/how-to/diagnosing-houseplant-problems-related-poor-culture), [RHS](https://rhs.org.uk/plants/types/houseplants/how-to-help-a-poorly-houseplant) e [Univ. de Illinois](https://extension.illinois.edu/houseplants/watering). Os textos e o que cada fonte sustenta estão em `src/mandacaru/cuidados.py`. **Sem fonte, escolha nossa:** os 3 dias de espera e os intervalos iniciais.

## Contratos

React + Vite, FastAPI, SQLite em volume, um contêiner. Login, migrações, push e laço de avisos adaptados do Hachibu. Datas em America/Fortaleza.

- Auth: `POST /api/auth/{signup,login,logout}`, `GET /api/me`; cadastro com convite.
- `GET|POST /api/plantas`, `PATCH|DELETE /api/plantas/{id}` → `PlantaOut{id, apelido, forma, especie|null, lugar, modo, dias_semana, intervalo_dias, proxima_em, estado, pode_desfazer}`
- `POST /api/plantas/{id}/regas` e `DELETE /api/plantas/{id}/regas/ultima` (desfazer) → `PlantaOut` · `POST /api/plantas/{id}/checagens` `{terra, folhas}` → `{veredito, titulo, porque, planta}`
- `GET /api/push/chave`, `POST|DELETE /api/push/inscricao`, `PUT /api/avisos/hora`
- Banco: `users` (+ `hora_aviso`), `plantas`, `eventos` (rega ou checagem, com data e a próxima data anterior), `push_inscricoes`, `avisos_enviados`.
- Erros: 401 sem sessão, 404 planta de outra pessoa, 422 dados inválidos, 409 desfazer sem rega de hoje como último evento, 429 tentativas demais.

## Entregas

1. **Jardim no ar:** login, plantas, cena, modo simples, "Reguei", `DESIGN.md` (skill impeccable) e deploy em `mandacaru.diegoponte.dev` (stack no repositório `infra`). O desenho do mock é portado para TypeScript, gerado por código; faltam 4 das 9 formas.
2. **Aviso no celular.** 3. **Checagem guiada**, modo guiado e aprendizado.

## Critérios de aceite (como testes)

- [ ] `test_simples_vai_para_o_proximo_dia_marcado`: dado seg/qui, quando rega na quinta, então a próxima é segunda.
- [ ] `test_regar_duas_vezes_no_dia_conta_uma`: dado um "Reguei", quando repete sem checagem no meio, então há um só evento e a mesma data.
- [ ] `test_desfazer_devolve_a_data_anterior`: dado "Reguei" por engano numa planta vencida, quando desfaz, então volta a ficar pendente.
- [ ] `test_simples_apos_excesso_pede_checagem`: dado modo simples com excesso há 3 dias, então `estado` é `checar`, não `sede`.
- [ ] `test_checar_cedo_nao_antecipa`: dado intervalo 14, quando úmida + normais no 2º dia, então a próxima não muda.
- [ ] `test_atrasada_continua_com_sede`: dado vencida há 2 dias, então `estado` é `sede`.
- [ ] `test_murcha_com_terra_umida_nao_manda_regar`: dado úmida + murchas, então espera e `encharcada`.
- [ ] `test_esquecer_a_planta_nao_alonga_o_intervalo`: dado intervalo 5 e 12 dias sem rega, quando seca + normais, então segue 5.
- [ ] `test_terra_umida_alonga_o_intervalo`: dado intervalo 5 no 5º dia, quando úmida, então a próxima é em 3 dias e o intervalo é 8.
- [ ] `test_um_aviso_por_dia_com_todas_as_pendentes`: dado 2 pendentes, quando o laço roda duas vezes, então sai 1 push com as duas.
- [ ] `test_outra_pessoa_nao_ve_nem_altera_planta`: dado planta de A, quando B acessa, então 404.

## Verificação ponta a ponta

`make test`; depois, no iPhone com o app instalado: cadastrar uma planta que vence hoje, receber o push, tocar em "Reguei" e ver a planta se recuperar.
