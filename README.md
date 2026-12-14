# Controle de Gastos do Casamento (com Banco de Dados + Login)

Esta versão usa **Supabase** (PostgreSQL + Auth + Storage) e suporta **login**, para publicar o app e cada pessoa ter sua própria conta e seus próprios dados.

## O que inclui
- Login e cadastro (e-mail e senha)
- Dados isolados por usuário (cada conta vê apenas seus dados)
- Cadastro de fornecedores, pagamentos e comprovantes
- Gráficos, alertas de vencimento e sugestões
- Comprovantes no Supabase Storage

## Passo a passo (configuração)

### 1) Criar projeto no Supabase
1. Acesse https://supabase.com e crie uma conta/projeto.
2. Aguarde o projeto ser criado.

### 2) Criar tabelas e estrutura
No **SQL Editor**, execute (nesta ordem):
1. `supabase-schema.sql`
2. `supabase-migration-v2.sql` (datas de pagamento/alertas)
3. `supabase-migration-v3-auth.sql` (**login/multiusuário**)

### 3) Criar bucket para comprovantes
1. No painel, vá em **Storage**.
2. Clique em **New bucket**.
3. Nome: `receipts`
4. Deixe como **Private** (recomendado).
5. Salve.

### 4) Configurar Auth (login)
1. No Supabase, vá em **Authentication > Providers** e confirme que **Email** está habilitado.
2. (Opcional) Em **Authentication > Settings**, você pode desativar confirmação de e-mail para testes.

### 5) Configurar o app
1. No Supabase, vá em **Project Settings > API**.
2. Copie a **Project URL** e a chave **Publishable/anon**.
3. Cole no arquivo `config.js`.

### 6) Abrir/publicar o app
- Abra `index.html` no navegador, ou publique a pasta (Netlify/Vercel/GitHub Pages).
- Cada pessoa cria sua conta e acessa seus próprios dados.

## Migração dos dados antigos (importante)
Se você já tinha dados cadastrados antes da migração de login, eles podem ficar sem `user_id` e não aparecer no app.

Depois de criar sua conta:
1. Vá em **Authentication > Users** no Supabase e copie seu **User UID**
2. Rode no SQL Editor:

```sql
update public.suppliers
set user_id = 'SEU_USER_ID_AQUI'
where user_id is null;
```

## Observações importantes
- A chave usada no frontend é a **Publishable/anon** (pode ser pública). A segurança vem das políticas RLS + Auth.
- **Não use a Secret key** no frontend.
- Para publicar, hospede a pasta `controle-casamento-db` (Netlify/Vercel/GitHub Pages) e compartilhe o link.

## Estrutura
- `index.html` - interface do app
- `style.css` - estilos
- `app.js` - lógica do app + integração com Supabase
- `config.js` - configuração (URL/chave)
- `supabase-schema.sql` - script SQL do banco
