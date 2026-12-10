# Contrato da API — Edge Function `pintale`

Endpoint único: `POST https://isegbtdpxsuuwtsyeaaw.supabase.co/functions/v1/pintale`

- Corpo JSON: `{ "action": "<ação>", ...campos }` (máx. 500 KB).
- Cabeçalhos: `apikey: <chave pública do Supabase>` e, nas ações autenticadas, `Authorization: Bearer <access_token>`.
- A origem (header `Origin`) precisa ser a do front-end oficial — definida em `siteOrigin` no `index.ts`.
- Erros voltam como `{ "error": "mensagem em português" }` com o status HTTP correspondente.

## Ações públicas

| Ação | Campos | Retorno |
|---|---|---|
| `config` | — | `{ configured, aiAvailable, offer, kiwifyOffers[] }` |
| `signup` | `email`, `password` (8–128) | `{ session \| null }` (null = confirmar e-mail) |
| `login` | `email`, `password` | `{ session }` |
| `refresh_session` | `refresh_token` | `{ access_token, refresh_token }` |

`session = { access_token, refresh_token, user: { id, email } }`

## Ações autenticadas

| Ação | Campos | Custo | Retorno |
|---|---|---|---|
| `me` | — | — | `{ user, admin, credits }` (cria a conta de créditos se faltar) |
| `generate` | `prompt` (≤4000), `kind`, `format`, `count` (4–20), `guided?` | 1 | `{ book }` — roteiro completo com elenco |
| `create` | idem | 0 | `{ book }` — livro vazio (capa + páginas em branco) |
| `cast` | `id` | 1 se precisar regerar | `{ cast }` — elenco de personagens |
| `illustrate` | `id`, `index`, `onlyMissing?` | 5 | `{ page }` com `imageUrl` assinada |
| `visual_review` | `id`, `index` | 0 se já revisada | `{ visual: { verdict, issues } }` |
| `visual_approve` | `id`, `index` | 0 | aprova manualmente a página |
| `revise` | `id`, `index`, `instruction` (≤2000) | 1 | `{ page }` revisada |
| `colorize` | `id`, `index` (≥1, só `colorir`) | — | `{ page }` com `colorUrl` (versão colorida) |
| `assist_prompt` | `brief` (3–3200), `scope` (`book`/`cover`/`page`), `id?`, `index?`, `kind?` | 1 | sugestão de descrição |
| `list` | `summary?` | — | `{ books }` (com `summary:true`, vem `pageCount`) |
| `get_book` | `id` | — | `{ book }` |
| `save` | `book` (objeto completo) | — | `{ ok }` |
| `delete` | `id` | — | `{ ok }` |
| `kiwify_checkout` | `offer` (`livro-a4` ou `editor-kdp`) | — | `{ url }` do checkout (exige e-mail confirmado; admin não compra) |
| `subscription` | — | — | assinaturas e último pagamento |
| `cancel_subscription` | `id` | — | cancela assinatura (Mercado Pago) |

`book = { id, title, kind, format, prompt, pages: [{ title, text, prompt, imagePath?, imageUrl?, colorPath?, colorUrl?, visual?, cast? }] }`
A página 0 é a capa. Tipos: `colorir`, `ler-colorir`, `história`, `educativo`, `bíblico`. Formatos: `A4`, `A5`, `KDP 8,5 × 11`.

## Webhooks (chamados pelos serviços, não pelo front)

- `POST .../pintale?webhook=kiwify` — vendas da Kiwify (assinatura HMAC validada no `kiwify.mjs`); credita a conta pelo e-mail da compra.
- `POST .../pintale?webhook=mp` — Mercado Pago (assinaturas; desligado em produção, usado no QA/sandbox).

## Administração

Ações `admin` / `admin_update_user` / `grant` existem no `core.mjs` e só respondem ao usuário cujo id está em `ADMIN_USER_ID`.
