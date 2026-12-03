# Colocar a barbearia no ar (passo a passo)

Resultado: um endereço seu, com HTTPS, onde os agendamentos são salvos no banco.
Tempo estimado: 30 a 40 minutos. Você vai criar 3 contas gratuitas: Supabase (banco), GitHub (guarda o código) e Render (servidor).

## 1. Banco de dados (Supabase)

1. Entre em supabase.com e crie uma conta e um projeto (guarde a senha do banco).
2. No menu, abra **SQL Editor > New query**, cole todo o conteúdo do arquivo `supabase.sql` e clique em **Run**.
3. Vá em **Project Settings > API** e copie dois valores:
   - **Project URL** (vira `SUPABASE_URL`)
   - **service_role key** (vira `SUPABASE_SERVICE_KEY`). Esta chave é secreta. Não coloque em site, e-mail ou GitHub.

## 2. Código no GitHub

1. Crie uma conta em github.com e um repositório **privado** chamado `barbearia`.
2. Envie todos os arquivos desta pasta para o repositório (botão **Add file > Upload files**).
3. Não envie nenhum arquivo `.env`. O `.gitignore` já impede isso se você usar o Git no computador.

## 3. Servidor (Render)

1. Entre em render.com com sua conta do GitHub.
2. Clique em **New > Blueprint**, escolha o repositório `barbearia` e confirme. O arquivo `render.yaml` já traz as configurações.
3. Quando pedir, preencha as variáveis:
   - `SUPABASE_URL`: o Project URL do passo 1
   - `SUPABASE_SERVICE_KEY`: a service_role key do passo 1
   - `SITE_URL`: o endereço que o Render mostrar para o serviço, com https (ex.: `https://barbearia-ab12.onrender.com`). Se ainda não souber, coloque um valor provisório e corrija depois em **Environment**.
4. Aguarde o deploy terminar. O endereço do Render é o link do site. Ele não tem nenhuma menção ao Claude.

## 4. Teste

1. Abra o link, faça um agendamento de teste e confirme a mensagem de sucesso.
2. No Supabase, abra **Table Editor > agendamentos**. O registro deve aparecer ali. É assim que você vê os horários marcados.
3. Tente `http://` no lugar de `https://`: deve redirecionar sozinho.

## 5. Domínio próprio (opcional)

1. Compre um domínio (em registro.br, um `.com.br` custa em torno de R$ 40 por ano).
2. No Render, abra o serviço, vá em **Settings > Custom Domains**, adicione o domínio e copie os registros DNS que ele mostrar.
3. No painel onde comprou o domínio, crie esses registros DNS. Pode levar de minutos a algumas horas.
4. Troque `SITE_URL` no Render para o novo endereço (`https://seudominio.com.br`). O certificado HTTPS é emitido automaticamente.

## Pontos de atenção

- No plano gratuito do Render, o serviço pode "dormir" quando fica sem visitas, e o primeiro acesso demora alguns segundos. Um plano pago remove isso.
- Projetos gratuitos do Supabase podem ser pausados após um período sem uso. Confira as regras atuais no site deles.
- Faça backup dos agendamentos de vez em quando (Table Editor > Export).
- Antes de divulgar, preencha os campos entre [colchetes] em `index.html`, `privacidade.html` e `termos.html`, e peça a revisão de um advogado.
