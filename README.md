# 🔪 Quem é o Assassino?

Jogo de dedução e papéis secretos, no estilo **Lobisomem / Máfia / Werewolf**, para jogar com amigos **no mesmo lugar, cada um no seu celular**. O app é o narrador: distribui os papéis em segredo, conduz a noite e o dia, conta os votos e diz quem venceu. Ninguém precisa ficar de fora para narrar.

### 👉 Jogue agora: **https://quem-e-o-assassino.onrender.com/**

> Não precisa instalar nada nem criar conta. Abra o link no navegador do celular.
> O servidor é gratuito e "dorme" quando fica sem uso: o primeiro acesso pode levar de 30 a 60 segundos. Abra o link uns minutos antes de começar a partida.

<p align="center">
  <img src="docs/screenshots/inicio.png" width="19%" alt="Tela inicial">
  <img src="docs/screenshots/lobby.png" width="19%" alt="Lobby com código da sala">
  <img src="docs/screenshots/noite-carta.png" width="19%" alt="Noite: carta de papel secreto">
  <img src="docs/screenshots/dia-votacao.png" width="19%" alt="Dia: notícia e votação">
  <img src="docs/screenshots/fim.png" width="19%" alt="Fim de jogo com papéis revelados">
</p>

## Como jogar

**Você precisa de:** de 5 a 20 pessoas no mesmo lugar, cada uma com um celular com internet.

1. **Uma pessoa cria a sala.** Digite seu apelido e toque em **Criar sala**. Aparece um código de 4 letras (e botões para copiar ou compartilhar o link).
2. **Os outros entram.** Abram o site, digitem o apelido, o código da sala e toquem em **Entrar**.
3. **A anfitriã (quem criou a sala) inicia o jogo.** É preciso ter pelo menos 5 jogadores. Antes de iniciar, ela pode ligar o **Kamikaze** (opcional).
4. **Cada um descobre seu papel em segredo.** Segure a carta para ver; ao soltar, ela se esconde de novo, e o vizinho não espia.
5. **Noite:** todos **fecham os olhos**. Os celulares ficam escuros. Quem tem ação (assassinos, Investigador e Anjo) escolhe um alvo no próprio celular.
6. **Dia:** o app anuncia quem morreu (ou que ninguém morreu). **Conversem em voz alta**, acusem, defendam-se. Depois cada um vota no celular. O mais votado é eliminado. Em caso de empate, ninguém sai.
7. O ciclo noite → dia se repete até alguém vencer. No fim, todos os papéis são revelados.

> **Dica:** o jogo funciona melhor com todo mundo na mesma sala, conversando pessoalmente. Não há chat no app de propósito.

## Os papéis

| Papel | Time | O que faz |
|---|---|---|
| **Civil** | Civis | Não tem ação à noite. Discute e vota de dia para descobrir os assassinos. |
| **Assassino** | Assassinos | À noite, escolhe uma vítima junto com os outros assassinos (e vê o que os parceiros escolheram). De dia, finge ser inocente. |
| **Investigador** | Civis | Toda noite investiga uma pessoa e descobre se ela é assassino. |
| **Anjo** | Civis | Toda noite protege uma pessoa: se ela for a vítima, não morre. Pode proteger a si mesmo, mas **não a mesma pessoa duas noites seguidas**. |
| **Kamikaze** *(opcional)* | Sozinho | Quer ser eliminado **pela votação dos civis**. Se conseguir, o jogo acaba na hora e só ele vence. Se os assassinos o matarem à noite, ele perde. |

### Quantos de cada

- **Assassinos:** 1 (de 5 a 7 jogadores), 2 (de 8 a 11), 3 (12 ou mais).
- Sempre **1 Investigador** e **1 Anjo**.
- Com a opção ligada, **1 Kamikaze** troca de lugar com um Civil.
- Todo o resto são **Civis**.

### Quem vence

- **Civis** (incluindo Investigador e Anjo): quando **todos os assassinos** forem eliminados.
- **Assassinos:** quando seu número **iguala** o dos jogadores vivos que não são assassinos. O Kamikaze vivo conta como civil.
- **Kamikaze:** quando é eliminado na votação.

## Detalhes que ajudam

- **Reconexão:** fechou o navegador ou acabou a bateria? Abra o link de novo no mesmo aparelho e você volta para o mesmo lugar. Se trocou de aparelho, entre com o **mesmo apelido**, desde que a sua vaga esteja desconectada.
- **Link direto:** `https://quem-e-o-assassino.onrender.com/?sala=ABCD` já abre com o código preenchido.
- **Apelidos:** de 1 a 16 caracteres visíveis, sem repetir na sala.
- **Privacidade:** o servidor só envia a cada celular o que aquela pessoa pode ver. Os papéis dos outros jogadores nunca chegam ao seu aparelho antes do fim do jogo.

## Rodar no seu computador

Precisa do [Node.js](https://nodejs.org) 20 ou mais novo.

```bash
git clone https://github.com/VTNz19/quem-e-o-assassino.git
cd quem-e-o-assassino
npm install
npm start          # abre em http://localhost:3000 (porta pela variável PORT)
npm test           # roda os testes automatizados
```

Para jogar em rede local, abra `http://<IP-do-seu-computador>:3000` nos celulares (mesma rede Wi-Fi). Em rede local a conexão não é criptografada: use uma Wi-Fi em que você confia e prefira a versão publicada (https) para jogar com estranhos.

## Como é feito

- **Servidor:** Node.js + [`ws`](https://github.com/websockets/ws) (WebSocket). O estado de cada sala fica **em memória**, e o servidor é a única fonte de verdade.
- **Cliente:** HTML, CSS e JavaScript puros (módulos ES), sem build e sem framework, otimizado para celular.
- **Testes:** `node:test`, com testes das regras, das visões por jogador, das salas e de uma partida completa com vários clientes conectados a um servidor real.

```
src/
  roles.js     distribuição de papéis
  game.js      regras da partida (estado imutável: cada ação devolve um novo estado)
  view.js      o que cada jogador pode ver (filtra os segredos)
  rooms.js     salas, códigos, reconexão, limites
  server.js    HTTP estático + WebSocket + proteções
  random.js    sorteio criptográfico
public/        interface (telas, ícones SVG, estilos)
test/          testes automatizados
docs/          desenho e plano de implementação
```

### Proteções do servidor

Limite de salas e de jogadores por sala, uma vaga por conexão, limite de mensagens por segundo, verificação de origem no WebSocket, cabeçalhos de segurança (CSP), sorteios com `crypto`, validação de apelidos, e a interface nunca insere texto de jogador como HTML.

## Publicar a sua própria cópia

O repositório já traz um [`render.yaml`](render.yaml). No [Render](https://render.com): **New + → Blueprint**, escolha este repositório e confirme. A porta vem da variável `PORT`, e a cada `git push` no `main` o Render publica de novo.

Atenção: as salas ficam só na memória do servidor. Reiniciar ou republicar o serviço apaga as partidas em andamento.

## Ideias para o futuro

Esta é a versão 1. Depois de coletar feedback de quem jogar, algumas ideias: revanche sem sair da sala, expulsar jogador e tempo limite por fase, mais papéis, detecção de conexões mortas e limite por IP. Sugestões são bem-vindas: abra uma *issue*.
