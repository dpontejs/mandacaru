# Jardim no ar (entrega 1): plano de implementação

> **Para quem executar:** SUB-SKILL OBRIGATÓRIA: superpowers:executing-plans, tarefa por tarefa. Os passos usam caixas (`- [ ]`).

**Objetivo:** app instalável em `mandacaru.diegoponte.dev` onde a pessoa cadastra plantas, vê o jardim em pixel art e marca "Reguei" nos dias certos.

**Arquitetura:** FastAPI + SQLite servindo o build do React, um contêiner (monólito, molde do Hachibu em `~/hachibu`). As regras de data são funções puras em `agenda.py`; o desenho é gerado por código num canvas de baixa resolução.

**Stack:** Python 3.12, uv, FastAPI, argon2, itsdangerous; React 19, React Router 7, Vite, Vitest.

**Spec:** `docs/features/01-jardim-e-lembrete.md`

## Restrições globais

- Só a entrega 1: sem modo guiado, checagem, "Algo estranho?" nem push. As colunas deles entram nas migrações das entregas 2 e 3.
- Datas em `America/Fortaleza`, formato `AAAA-MM-DD`. Dias da semana de 0 (segunda) a 6 (domingo).
- Formas: `pendente`, `samambaia`, `folha_em_pe`, `folha_grande`, `haste`, `tempero`, `cacto`, `suculenta`, `flor`.
- `user_id` vem só da sessão. Planta de outra pessoa responde 404.
- Interface em português, sem premiação. Alvos de toque de 44 px, contraste AA, `prefers-reduced-motion`.
- Commits `feat: ...` sem escopo e sem linha de coautoria. Trabalho no branch `jardim-no-ar`.

## Foco da revisão

1. Toque duplo rápido em "Reguei" registra uma rega só (Tarefa 2).
2. Perto da meia-noite, "hoje" é o dia de Fortaleza, não o UTC (Tarefa 2).
3. Apelido longo ou com acentos não quebra a caixa de diálogo (Tarefa 5).
4. Com 6 plantas ou ao apagar a última da 2ª cena, o jardim não fica numa cena vazia (Tarefa 5).
5. Falha de rede ao tocar em "Reguei" mostra erro e não finge que regou (Tarefa 5).

---

### Tarefa 1: servidor com login

**Arquivos:** criar `pyproject.toml`, `Makefile`, `README.md`, `.env.example`, `src/mandacaru/{__init__,app,config,db,auth}.py`, `src/mandacaru/migrations/001_inicial.sql`, `tests/{__init__,conftest,test_auth,test_db}.py`.

**Produz:** `create_app(settings) -> FastAPI`, `from_env()`, `Settings(db_path, session_secret, invite_code, app_tz="America/Fortaleza", cookie_secure=True, static_dir=None)`, `Db`, `UserId`, fixture `make_user(email) -> TestClient`.

- [ ] Copiar de `~/hachibu/src/hachibu` e enxugar: `db.py` igual; `auth.py` com cookie `mandacaru_session`, salt próprio e `GET /api/me -> {email}`; `app.py` só com auth, `/healthz` e `_servir_spa`. `001_inicial.sql` cria só `users`.
- [ ] Escrever e ver falhar: `test_cadastro_exige_convite` (403), `test_senha_curta_e_recusada` (422), `test_login_errado_da_401`, `test_sem_sessao_da_401`, `test_cinco_falhas_bloqueiam` (6ª tentativa dá 429), `test_migrar_duas_vezes_nao_repete`.
- [ ] Implementar até `uv run pytest` passar, e `uv run ruff check` limpo. Commit `feat: servidor com cadastro por convite e login`.

### Tarefa 2: agenda e plantas

**Arquivos:** criar `src/mandacaru/{agenda,plantas}.py`, `migrations/002_plantas.sql`, `tests/{test_agenda,test_plantas}.py`; ligar o router em `app.py`.

**Produz:**
- `agenda.proxima_marcada(dias: list[int], apos: date) -> date`: primeiro dia marcado estritamente depois de `apos`.
- `agenda.primeira_data(dias, hoje, regou_hoje: bool) -> date` · `agenda.estado(proxima: date, hoje: date) -> Literal["bem","sede"]`
- `plantas.hoje_local(request) -> date`, dependência que os testes trocam por `dependency_overrides`.
- `PlantaIn{apelido 1..40, forma, especie|null até 60, dias_semana 1..7 dias únicos, ultima_rega|null, nunca futura}`; `PlantaPatch` igual, tudo opcional e sem `ultima_rega`.
- `PlantaOut{id, apelido, forma, especie, dias_semana, proxima_em, estado, pode_desfazer}`
- Tabelas `plantas(id, user_id, apelido, forma, especie, dias_semana JSON, proxima_em, criado_em)` e `eventos(id, planta_id ON DELETE CASCADE, tipo 'rega', data, proxima_antes, criado_em)`.

Regras: regar e desfazer rodam em `BEGIN IMMEDIATE`. `ultima_rega` informada no cadastro vira evento, com `proxima_antes = primeira_data(dias, hoje, False)`. Mudar `dias_semana` recalcula a data só se a planta não estiver pendente.

- [ ] Testes de `agenda`: seg/qui regada na quinta 2026-12-24 → 2026-12-28; só quinta regada na quinta → 2026-12-31; `primeira_data` na quinta marcada → hoje, ou 28 se regou hoje; vencida há 2 dias → `sede`.
- [ ] Testes da API: `test_regar_duas_vezes_no_dia_conta_uma`, `test_desfazer_devolve_a_data_anterior`, `test_desfazer_sem_rega_de_hoje_da_409`, `test_editar_dias_nao_mexe_em_pendente`, `test_editar_dias_recalcula_quem_esta_bem`, `test_ultima_rega_futura_da_422`, `test_outra_pessoa_nao_ve_nem_altera_planta` (GET sem a planta; PATCH, DELETE, rega e desfazer dão 404).
- [ ] Foco 1: `test_regas_simultaneas_gravam_um_evento` (duas threads, um evento). Foco 2: `test_hoje_e_o_dia_de_fortaleza` (2026-12-25 01:00 UTC → 2026-12-24).
- [ ] Ver falhar, implementar, passar. Commit `feat: plantas com dias fixos, rega e desfazer`.

### Tarefa 3: base visual, entrada e instalação

**Arquivos:** criar `PRODUCT.md`, `DESIGN.md`, `web/` (config do Vite e TypeScript do Hachibu), `web/src/{main.tsx,api.ts,theme.css,ui.tsx}`, `web/src/pages/{Entrar,Cadastro}.tsx` com testes, `web/public/{manifest.webmanifest,icons,fonts}`.

**Produz:** `api.ts` com `entrar`, `cadastrar`, `sair`, `eu`, `listarPlantas`, `criarPlanta`, `editarPlanta`, `apagarPlanta`, `regar`, `desfazerRega`, tipos `Planta` e `Forma`, `ApiError{status, campos}`; 401 leva a `/entrar`. `ui.tsx` com `Botao`, `Caixa` (diálogo de canto em pixel), `Campo`.

- [ ] Usar a skill impeccable para registrar produto e sistema visual a partir do mock (`.superpowers/mock-pixel.html`): céu do entardecer, caixa clara, Pixelify Sans em títulos e botões, Chivo no texto. O mock é a referência aprovada; não abrir nova rodada de direções.
- [ ] Testes: login errado mostra a mensagem e mantém o e-mail; cadastro mostra erro de convite; 401 navega para `/entrar`.
- [ ] Manifest `standalone`, nome Mandacaru; ícone com o cacto do mock em 180, 192 e 512 px. Fontes servidas pelo app, com as licenças.
- [ ] `npm run typecheck` e `npm test -- --run` passam. Commit `feat: base visual, entrada e app instalavel`.

### Tarefa 4: plantas em pixel art

**Arquivos:** criar `web/src/arte/{esqueleto,pixel,cena}.ts` e `esqueleto.test.ts`.

**Produz:** `esqueleto(forma: Forma, estado: Estado) -> Peca[]`; `desenharPlanta(ctx, forma, estado, x, y, escala)`; `desenharCena(ctx, plantas: Planta[], selecionada: number|null)`; `POSICOES` (3 na mureta, 2 no piso). `Estado = "bem" | "sede"`.

- [ ] Portar as funções do mock (`haste`, `folha`, `planta`, `pontoFolha`, `vasoPx`, `cena`), separando esqueleto de pintura. O estado encharcada entra na entrega 3.
- [ ] Desenhar as 4 formas novas: samambaia (frondes arqueadas com folíolos), haste (4 hastes com pares de folhas ovais), suculenta (roseta baixa), flor (folhas na base e haste com flores).
- [ ] Testes: as 9 formas devolvem peças nos 2 estados; com sede, a altura do desenho é menor, exceto no cacto, que afina.
- [ ] Renderizar uma folha com 9 formas × 2 estados no Chromium do Playwright, olhar e corrigir o que não for reconhecível. **Mostrar essa folha ao usuário.** Commit `feat: nove formas de planta em pixel art`.

### Tarefa 5: jardim e cadastro de planta

**Arquivos:** criar `web/src/pages/{Jardim,PlantaForm}.tsx` com testes, `web/src/especies.ts` e `especies.test.ts`; rotas `/`, `/planta/nova`, `/planta/:id` em `main.tsx`.

**Produz:** `formaDaEspecie(texto: string) -> Forma | null`, sem diferenciar acento, maiúscula ou hífen, com os nomes da spec.

- [ ] Jardim: 5 plantas por cena, setas e deslizar; um botão invisível por planta com rótulo "Jiboia, com sede"; caixa com a fala, "Reguei", "Desfazer" (se `pode_desfazer`) e "Editar". Abre na primeira planta com sede. Varanda vazia mostra "Adicionar planta".
- [ ] Formulário: nome (opcional) que sugere a forma; grade das 9 formas; "Não sei o nome"; apelido (se vazio, usa o nome ou a forma); dias da semana; última rega (hoje, ontem, outra data, não lembro). Apagar pede confirmação.
- [ ] Testes: tocar em "Reguei" troca a fala e o rótulo para "bem"; "Desfazer" volta; "Zamioculca" escolhe `haste`; salvar sem dia da semana mostra erro no campo.
- [ ] Foco 3: apelido de 40 letras aparece inteiro, com quebra. Foco 4: apagar a 6ª planta volta para a 1ª cena. Foco 5: erro de rede em "Reguei" mostra "Não deu para anotar. Tente de novo." e a planta segue com sede.
- [ ] Passar os testes, conferir em 390 × 844 e no computador, rodar o detector da impeccable. Commit `feat: jardim com rega e cadastro de plantas`.

### Tarefa 6: imagem, CI e PR

**Arquivos:** criar `Dockerfile`, `compose.yml`, `.dockerignore`, `.releaserc.json`, `.github/workflows/ci.yml`, `docs/adr/0001-monolito-sqlite-e-login-proprio.md`; completar `README.md`.

- [ ] Adaptar do Hachibu (sem Pango), imagem `ghcr.io/dpontejs/mandacaru`.
- [ ] Rodar com `docker compose up --build` e percorrer no navegador: cadastro, planta que vence hoje, "Reguei", desfazer, recarregar e reiniciar o contêiner sem perder dados.
- [ ] Criar o repositório público `dpontejs/mandacaru`, abrir o PR, revisar em contexto limpo e corrigir. **O merge espera o ok do usuário.**

### Tarefa 7: no ar

**Arquivos (repositório `~/infra`, branch e PR próprios):** criar `stacks/mandacaru/compose.yml` e `ansible/roles/stacks/templates/mandacaru.env.j2`; modificar `stacks/caddy/conf/Caddyfile`, `ansible/group_vars/all.yml` (`stacks_enabled`, `auto_update_stacks`, `watched_containers`), `ansible/roles/stacks/{tasks,handlers}/main.yml`, `terraform/variables.tf`, `terraform/example.tfvars`, `terraform/tests/dns.tftest.hcl`, `README.md`.

- [ ] Copiar cada ponto do `hachibu`, só com `MANDACARU_SESSION_SECRET` e `MANDACARU_INVITE_CODE`. `make test` passa.
- [ ] Usuário: gravar os dois segredos em `~/.config/infra/secrets.env` e deixar o pacote do GHCR público, se a VPS não conseguir baixá-lo.
- [ ] **Com o ok do usuário:** merge, DNS (Terraform) e Ansible. Verificar `https://mandacaru.diegoponte.dev/healthz`, instalar no iPhone e regar uma planta.
