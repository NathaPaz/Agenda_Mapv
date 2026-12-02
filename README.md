# Agenda MAPV — Ministério Apostólico Palavra de Vida

Site para os pastores saberem quando a igreja está ocupada e verem os eventos da semana, do mês e do ano.

- **Início:** o botão de marcar nova agenda, o próximo evento em destaque e os 4 seguintes.
- **Mês e Ano:** o calendário do mês (dias com evento em destaque dourado) e o ano com cada dia colorido pela ocupação.
- **Espaços:** Templo, Salão social, Sala das crianças e Gabinete pastoral já vêm cadastrados. Renomeie, inclua ou retire em **Ajustes**. Eventos fora da igreja (célula, batismo na chácara) aparecem na agenda sem ocupar espaço.
- **Choque de horário:** ao marcar, o site avisa na hora se o espaço já está ocupado, inclusive nas próximas repetições.
- **Repetição:** toda semana, a cada 15 dias, todo mês ou todo ano, com data de término opcional. É possível apagar só um dia da série.
- **Eventos de vários dias:** use “Termina em outro dia?” (conferências, retiros).
- **Quem marcou e quem alterou** aparecem em cada evento. Cada pessoa escolhe o próprio nome na lista de líderes (Apóstolos e Pastores), que pode ser editada em Ajustes.

## Como publicar (igual à Agenda Pastoral)

1. Crie um repositório no GitHub e envie estes arquivos.
2. No Cloudflare: **Workers & Pages › Create › Import a repository**, escolha o repositório. Cada envio ao `main` publica sozinho.
3. Na primeira publicação, o Cloudflare cria o banco `agenda-mapv-igreja`. As tabelas são criadas no primeiro acesso.

**Código de acesso:** quem abrir o site primeiro cria o código. Todos usam o mesmo código e escolhem o próprio nome na lista de líderes. Para trocar o código, apague a linha no painel do D1 (Storage & Databases › D1 › agenda-mapv-igreja › Console):

```sql
DELETE FROM settings WHERE key = 'codigo';
```

O próximo acesso pede um código novo. Se preferir, defina a variável `CODIGO_ACESSO` no Worker; ela tem prioridade.

**Domínio próprio:** Workers › agenda-mapv-igreja › Settings › Domains (por exemplo `agenda.mapv.com.br`).

## Notificações

**Obrigatório:** depois de escolher o nome, a agenda só libera o uso quando o aparelho estiver recebendo os avisos. No iPhone, a tela explica como instalar na Tela de Início antes.

- **Mudanças:** todos recebem quando um evento é marcado, alterado, cancelado num dia ou apagado, com o nome de quem fez (quem fez não recebe o próprio aviso).
- **Lembretes:** na véspera, às 18h, o resumo do dia seguinte; e 1 hora antes de cada evento. O Cloudflare roda isso sozinho a cada 15 minutos (já configurado no `wrangler.toml`).
- **iPhone:** só funciona com o site na Tela de Início (iOS 16.4 ou mais novo). Abra no Safari › Compartilhar › Adicionar à Tela de Início, abra pelo ícone e toque em Ativar.
- **Android:** funciona direto no Chrome.

As chaves das notificações são criadas sozinhas no primeiro uso e ficam guardadas no banco; não há nada para configurar.

## Instalar no iPhone

Abra o endereço no Safari › **Compartilhar** › **Adicionar à Tela de Início**.

## Para quem for mexer no código

- `public/` — o site (HTML, CSS, JavaScript e os ícones desenhados para a MAPV em `icones.js`)
- `src/worker.js` — a API e o banco de dados
- `npm run dev` — roda localmente; `npm run previa` — gera `dist/previa.html`, uma versão de demonstração num arquivo só

Cores: preto 60%, branco 30%, dourado 10%. Fonte: a do sistema do iPhone (SF Pro); em Android e Windows, a fonte padrão de cada aparelho.
