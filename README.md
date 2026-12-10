# Pintale — Livros de colorir com IA

O Pintale gera livros de colorir completos a partir de uma descrição: roteiro, elenco de personagens consistente, ilustrações em traço limpo e versão colorida de referência. Formatos **A4**, **A5** e **KDP 8,5 × 11** (Amazon).

> Este repositório reúne tudo do produto: a página/estúdio (front-end), o motor (Supabase Edge Functions) e a documentação. O Pintale saiu do ChatGPT Sites em 2026-12-10 — a casa dele agora é GitHub + Supabase.

## Como funciona

- **Front-end**: `index.html` (página pública + estúdio em um arquivo só), publicado pelo GitHub Pages.
- **Backend**: projeto Supabase `isegbtdpxsuuwtsyeaaw` (sa-east-1)
  - Edge Function `pintale` — o motor: autenticação, créditos, geração com IA (OpenAI), Kiwify.
  - Edge Function `pintale-sandbox` — gêmea de testes (QA, Mercado Pago de homologação).
  - Banco Postgres: `books`, `accounts`, `credit_events` (livro-caixa de créditos), `kiwify_checkouts`, `kiwify_sales`, `subscriptions`, `subscription_payments`.
  - Storage privado `pintale-images` (uma pasta por usuário/livro).
- **Pagamentos**: Kiwify (webhook credita automaticamente). Ofertas ativas:
  - `livro-a4` — Livro A4 avulso: **R$ 19,90 = 50 créditos** (pagamento único)
  - `editor-kdp` — Editor KDP: **R$ 49,90/mês = 140 créditos** (recorrente)

## Custos de geração (créditos)

| Etapa | Ação | Custo |
|---|---|---|
| Roteiro do livro | `generate` | 1 |
| Ilustração (capa ou página) | `illustrate` | 5 |
| Revisão de texto de página | `revise` | 1 |
| Ajudante de ideias | `assist_prompt` | 1 |
| Revisão visual | `visual_review` | 0 quando a ilustração já foi revisada na geração |

Tipos de livro: `colorir`, `ler-colorir`, `história`, `educativo`, `bíblico`. Páginas por livro: 4–20 (+ capa).

O contrato completo da API está em [`docs/contrato-api.md`](docs/contrato-api.md).

## Livro de teste

A capa do primeiro livro gerado de ponta a ponta nesta casa nova (2026-12-10) está em `livro-teste/`: **“Bento, o Cachorrinho Bombeiro”** — capa colorida + 4 páginas de colorir, personagem consistente, revisão visual automática aprovada. As páginas ficam no bucket `pintale-images` do Supabase, na conta de teste.

## Publicação

- **Front-end**: GitHub Pages a partir da branch `main` (raiz). Endereço: https://meusjogosonline2009-art.github.io/pintale/
- **Função**: o `index.ts` da função `pintale` aceita apenas a origem do GitHub Pages (`siteOrigin`). Ao trocar o endereço do front, atualize `siteOrigin` e faça o deploy da função no painel do Supabase (Edge Functions → pintale → Deploy).
- **Segredos** (painel do Supabase, nunca neste repo): `OPENAI_API_KEY`, tokens e IDs de produto da Kiwify (`PINTALE_KIWIFY_*`), `ADMIN_USER_ID`.

## Regras do produto

- Créditos não expiram; toda movimentação fica registrada em `credit_events`.
- Nada de personagens protegidos nos livros à venda (a Amazon derruba) — só em testes internos.
- Ao publicar no KDP: declarar o uso de IA, PDF com sangria 8,625 × 11,25", 300 DPI, mínimo de 24 páginas.
