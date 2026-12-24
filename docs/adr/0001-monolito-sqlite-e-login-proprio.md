# 0001: monólito com SQLite e login próprio

- **Data:** 2026-12-24
- **Status:** aceita

## Contexto
Um app pequeno, de poucas pessoas, numa VPS que já hospeda outros. No futuro, um sensor de umidade manda leituras.

## Decisão
Um processo FastAPI serve a API e o build do React, com SQLite num volume. O login é próprio (e-mail, senha com argon2, sessão em cookie assinado) e o cadastro pede convite.

## Alternativas
- **Postgres compartilhado da VPS:** útil com vários processos escrevendo; aqui só soma uma dependência.
- **Login por terceiros (Google, Cloudflare Access):** sem senha para guardar, mas prende o acesso a um fornecedor.
- **Módulo dentro do `today`:** um deploy a menos, em troca de misturar dois domínios.

## Consequências
- Backup é copiar um arquivo, e o deploy é um contêiner só.
- Fica limitado a um processo: o limite de tentativas de login vive em memória. Para escalar em réplicas, trocar os dois juntos.
- Não há recuperação de senha enquanto o app não mandar e-mail.
- O sensor vai precisar de uma credencial própria, porque o login é de pessoa.
