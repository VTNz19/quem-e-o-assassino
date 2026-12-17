# Jogo de papéis secretos — Quem é o Assassino? — Design

Data: 2026-12-17. Status: aprovado pelo usuário.

## Intenção
Jogo de papéis secretos e dedução para jogar com várias pessoas no mesmo lugar, cada uma no seu celular. O app faz o papel de narrador, então ninguém fica de fora para narrar. A discussão acontece pessoalmente.

## Objetivos
- Partida completa jogável de 5 a 12+ jogadores.
- Entrar por código de sala de 4 letras, sem instalar nada.
- Papéis secretos que nunca vazam para outros celulares.

## Fora do escopo (v1)
Contas/login, papéis extras (Caçador, Cupido, Bruxa), chat no app, bots.

## Anti-objetivos
Trapacear lendo o código/tráfego da página; jogo travar se alguém fechar o navegador.

## Abordagens consideradas
- A) Servidor no PC, rede local: grátis, mas depende da rede e do PC ligado.
- B) Web app hospedado com código de sala: escolhida. Funciona em qualquer celular, local ou remoto; exige hospedagem gratuita.
- C) WebRTC peer-to-peer: frágil, descartada.

## Regras
- Mínimo 5 jogadores. A anfitriã (quem criou a sala) inicia o jogo.
- Papéis: 5–7 jogadores = 1 assassino; 8–11 = 2; 12+ = 3. Sempre 1 Investigador e 1 Anjo; o resto são Civis.
- Noite: assassinos escolhem juntos uma vítima; Investigador investiga uma pessoa (vê se é assassino); Anjo protege uma pessoa; pode se proteger, mas não pode proteger a mesma pessoa (nem ele mesmo) em duas noites seguidas. Celulares sem ação ficam escuros.
- Dia: o app anuncia quem morreu (ou que ninguém morreu). Discussão presencial. Votação no celular; mais votado é eliminado; empate = ninguém sai.
- Vitória: civis vencem quando todos os assassinos morrem; assassinos vencem quando seu número iguala o dos civis. No fim, todos os papéis são revelados.

## Decisões técnicas (escolhas do Claude, não negociadas)
- Servidor Node + WebSocket, estado da sala em memória, servidor como única fonte de verdade; cada cliente recebe só o que pode ver.
- Cliente: página web responsiva simples, sem build pesado.
- Reconexão: o jogador volta à mesma vaga com o mesmo apelido.
- Hospedagem gratuita (Render ou Fly), escolhida na publicação.
- Teste de integração: simula uma partida completa com vários clientes WebSocket contra o servidor real.

## Fica a cargo de quem constrói
Visual das telas, textos, estrutura de arquivos, detalhes do protocolo de mensagens, tempo de votação.
