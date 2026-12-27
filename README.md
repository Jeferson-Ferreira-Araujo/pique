# Rua do Pique

Esconde-esconde multiplayer em primeira pessoa na Vila do Sol. Casas acessíveis, quintais, armários, caixas e muros oferecem rotas e esconderijos. O jogo usa React, TypeScript, React Three Fiber, Three.js, Node.js, Socket.IO, Rapier e PostgreSQL. A geometria e os efeitos sintetizados via Web Audio são originais.

## Executar localmente

Requisitos: Node.js 24, npm e um navegador com WebGL 2.

```sh
cp .env.example .env
npm run install:local
npm run dev
```

Para rodar a versão de produção, use `npm run build` e `npm start`. Abra `http://localhost:3000`. Em outro dispositivo na mesma rede, abra `http://IP-DA-MAQUINA:3000` e permita a porta no firewall local. O servidor HTTP, os arquivos estáticos e a comunicação Socket.IO usam a mesma porta. Deixe `PUBLIC_ORIGIN` vazio durante testes em origens locais diferentes.

Crie uma sala privada, escolha **Usar regras de teste para 2 jogadores**, anote o código e entre pelo segundo navegador. Use um perfil separado ou janela anônima para obter outro convidado. Ambos clicam em **Estou pronto** e o anfitrião inicia. No computador, clique no cenário para capturar o mouse. O procurador mantém a cabeça inteira de outro jogador na mira por um instante. Quando o nome aparece, volta à luz do pique para confirmar a captura. A luz aparece quando o procurador sai da base pela primeira vez. Os escondidos vencem ao voltar à base sem ser avistados ou, se já foram vistos, ao chegar antes do procurador. Quando o tempo acaba, vencem os jogadores que já se salvaram. Se reconhecer alguém enquanto já estiver no círculo, pode usar **E** para bater o nome. Use **E** perto de portas e esconderijos para abri-los. No celular, desloque pouco o analógico para andar ou leve-o até a borda para correr em qualquer direção. Arraste para girar a câmera e use os botões de ação. Quem se salva ou é capturado caminha automaticamente até a zona neutra. Os personagens continuam visíveis e atravessam outros jogadores durante o trajeto até a zona neutra. Dentro dela, todos os personagens têm colisão entre si. Os espectadores podem andar dentro dos limites da área e acompanham a partida em terceira pessoa. O sorteio mostra os avatares e destaca o procurador escolhido. Os vencedores comemoram em terceira pessoa por cinco segundos após a chegada dos jogadores. Quando o último escondido é capturado, a comemoração começa imediatamente. O grupo volta à sala, e a próxima rodada começa automaticamente com um sorteio visível se ainda houver o mínimo de jogadores.

**Jogar agora** entra na primeira sala pública aberta com vaga ou cria uma automaticamente, com mínimo de quatro participantes. As salas comportam de quatro a dez vagas. Configure o mínimo de dois entre as regras para uma partida de teste. O anfitrião também pode ajustar os tempos de esconder, procurar e o alcance da interação.

## Jogar pela internet

Para jogar de redes diferentes, os dois participantes precisam acessar o mesmo endereço HTTPS de uma implantação compartilhada e entrar com o código da sala. A prévia privada do Cloud é vinculada ao dono do ambiente.

## Implantar em VPS Linux

Instale Docker com o plugin Compose. Copie `.env.example` para `.env`, defina uma senha forte em `POSTGRES_PASSWORD` (use caracteres compatíveis com URL ou informe uma `DATABASE_URL` com a senha codificada) e mantenha o arquivo privado. Configure `PUBLIC_ORIGIN=https://pique.jefersonaraujo.com.br` e `TRUST_PROXY=1` quando só o proxy da VPS puder acessar a porta da aplicação. O Compose publica a porta somente em loopback. Para usar outra porta, altere `PORT` e o destino do proxy.

```sh
docker compose up -d --build
docker compose ps
curl -fsS http://127.0.0.1:3000/health
```

No painel DNS, crie um registro A chamado `pique` para o IP da VPS escolhida. Para a VPS secundária, use `143.95.184.62`. Mantenha o registro de `jefersonaraujo.com.br` para o site existente. Se o host usa Caddy, acrescente este bloco à configuração existente. Abra as portas TCP 80 e 443 para o Caddy obter e renovar o certificado TLS. Caddy encaminha o upgrade WebSocket automaticamente.

```caddyfile
pique.jefersonaraujo.com.br {
    reverse_proxy 127.0.0.1:3000 {
        header_up X-Real-IP {remote_host}
    }
}
```

A migração `migrations/001.sql` roda na inicialização usando a conta configurada em `DATABASE_URL`. O volume `postgres` guarda perfis, configurações, ranking e resultados. Faça backup do banco com `pg_dump`. Sem URL do banco, o servidor usa armazenamento em memória para desenvolvimento.

### Publicar pelo GitHub Actions

O workflow `Publicar na VPS` verifica o código em um runner do GitHub e faz deploy da branch padrão em um runner dedicado na VPS. O runner inicia a conexão com o GitHub por HTTPS. A publicação pode ser disparada pelo navegador do celular, em **Actions → Publicar na VPS → Run workflow**.

Para a configuração inicial:

1. Coloque o código em um repositório **privado** do GitHub. Mantenha a branch padrão protegida e limite quem pode aprovar e executar alterações no fluxo. Acesso de teste ao jogo é concedido pelo endereço web e código da sala. Os convidados não precisam de acesso ao repositório.
2. Na VPS, instale Docker com Compose e configure um runner self-hosted Linux dedicado ao repositório. Em **Settings → Actions → Runners → New self-hosted runner**, obtenha os comandos para a arquitetura da VPS. Use um usuário de serviço com acesso ao Docker e adicione o rótulo `rua-do-pique`. Instale o runner como serviço para que volte após reiniciar. Execute essa configuração no console do provedor ou por um acesso administrativo já funcional. A VPS precisa de saída HTTPS para o GitHub e os registries usados no build.
3. Coloque as configurações de produção em `/etc/rua-do-pique/production.env`, acessível ao usuário do runner. Use o `.env.example` como base e configure `POSTGRES_PASSWORD`, `PUBLIC_ORIGIN`, `PORT` e `TRUST_PROXY` conforme a seção anterior. Guarde esse arquivo na VPS. O nome fixo do projeto Compose é `rua-do-pique` para preservar o volume do PostgreSQL entre deploys.
4. Aponte o domínio ou subdomínio para a VPS e configure o proxy HTTPS. No GitHub, crie o ambiente `production` em **Settings → Environments** e adicione a variável `PIQUE_PUBLIC_URL` com a origem HTTPS, igual a `PUBLIC_ORIGIN` e sem barra final.
5. Dispare o workflow pela branch padrão. O deploy verifica o Compose, aguarda os serviços saudáveis e testa o HTTP público e o handshake do Socket.IO. Para confirmar WebSockets e acesso de convidados, abra o endereço em dois dispositivos, crie uma sala privada e entre com o código.

## Arquitetura

- `shared/map.mjs` descreve geometria, pontos iniciais e interações usados pelo renderizador e pelo servidor. `shared/protocol.ts` descreve os estados consumidos pela interface.
- `server/game.mjs` gerencia fases, salas, anfitrião, prontidão, papéis, ações e filtragem de snapshots. O cliente envia intenções de movimento, e Rapier resolve colisões no servidor. Cada destinatário recebe snapshots próprios a 20 Hz. A contagem online usa sessões reais.
- `server/physics.mjs` integra Rapier para movimento, chão, portas e linha de visão. O procurador fica imóvel e recebe unicamente a própria posição durante a espera. Na busca, adversários dentro de esconderijos ou bloqueados pela geometria são omitidos.
- `server/store.mjs` calcula e persiste progressão e histórico dos resultados registrados pelo servidor. A aplicação salva vitórias e experiência em uma transação quando usa PostgreSQL.
- `src/scene.tsx` contém o mapa renderizado, câmera, personagens, animações e controles. O componente `Avatar` é o ponto de troca para um futuro modelo GLB/GLTF. O cenário é carregado separadamente do lobby. A opção leve reduz resolução e desliga sombras.
- `src/main.tsx` reúne lobby, sala, resultados, HUD e configurações. O minimapa mostra estruturas e o marcador da própria posição.

## Testes

```sh
npm run build
npm test
npm start
# Em outro terminal, com o app rodando:
npm run test:browser
```

O teste Socket.IO inicia um servidor local e cobre clientes simultâneos, sala privada, código, presença, permissões, fase protegida, movimento, esconderijo, sincronização, captura, pontuação, expiração e alternância de papéis. O teste de interface usa Chromium headless em dois contextos, um desktop e um com emulação móvel. Use `CHROMIUM_PATH` para apontar para outro Chromium e `TEST_URL` para testar outro endereço. Para testar a persistência, execute `npm test` com `TEST_DATABASE_URL` apontando para um banco PostgreSQL descartável e vazio.

## Limitações

Salas e rodadas ativas ficam na memória de um processo. Use uma instância do servidor. Uma reinicialização encerra partidas em andamento. A saída do procurador encerra a rodada a favor dos escondidos ainda ativos. Se todos saírem, a sala é descartada.

O convidado mantém a identidade pelo navegador. Limpar os dados locais cria outra identidade. A emulação móvel cobre interface e controles por toque em Chromium. O desempenho em aparelhos físicos depende de GPU e navegador. A arte procedural usa cores e padrões geométricos de madeira, telhas e solo, sem modelos ou texturas externas.

## Treino solo

Escolha **Treinar com 2 bots** no lobby. O sorteio define quem procura entre você, Bia e Zeca. Os papéis se revezam entre as rodadas. Use **Voltar ao lobby** se quiser encerrar o treino. O treino tem rodadas de 12 segundos para esconder e 90 segundos para procurar. Os bots ficam na sala de treino, e as rodadas não geram XP nem entram no ranking.

### Personagem Mixamo

Todos os jogadores e bots usam o FBX com rig e material original, sem textura. O sorteio exibe os avatares em uma pose fixa. A cor escolhida em **Personalizar** identifica o perfil.

- `public/models/idle.fbx` contém a malha, o rig e o idle.
- `public/models/animation-pack.json` reúne os 22 clipes do pacote e cinco variações para o agachamento. A malha e o esqueleto são carregados uma vez. Gere os clipes novamente com `node scripts/import-animation-pack.mjs pasta-extraída`. O deslocamento horizontal dos clipes locomotores foi removido para o servidor continuar controlando a posição.

### Testar animações

Abra **Testar animações** no lobby para inspecionar o personagem em terceira pessoa na Vila do Sol. Use **WASD** para caminhar, **Shift** para correr, **Espaço** para saltar e **Ctrl** para agachar. Com Ctrl pressionado, o personagem agacha no lugar e só dá passos quando você se move. No celular, use o analógico à esquerda. Desloque pouco para andar ou leve-o até a borda para correr. A prévia de caminhada e corrida move o personagem automaticamente. Os demais clipes podem ser pré-visualizados pelo botão de cada animação. Durante uma partida, use **E** perto de uma parede para entrar ou sair da cobertura e mova-se de lado para esgueirar.

**Salvar ajustes** grava a velocidade dos clipes e as transições no navegador e aplica esses valores à exibição do personagem nas próximas partidas desse navegador. Os controles de deslocamento e altura do salto servem para o cenário de teste. O servidor continua determinando a movimentação das partidas.
