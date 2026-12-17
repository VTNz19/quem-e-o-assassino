# Quem é o Assassino?

Jogo de papéis secretos para jogar com amigos no mesmo lugar, cada um no seu celular. O app é o narrador.

## Rodar localmente

```bash
npm install
npm start        # http://localhost:3000 (porta via variável PORT)
npm test         # testes unitários e de integração
```

Para jogar em rede local, abra `http://<IP-do-seu-PC>:3000` nos celulares (mesma Wi-Fi). Em rede local a conexão não é criptografada: use uma Wi-Fi em que você confia e prefira a versão publicada em https para jogar com estranhos.

## Como jogar

1. Uma pessoa cria a sala e passa o código de 4 letras; os outros entram com o código (mínimo 5 jogadores).
2. A anfitriã inicia. Cada celular mostra o papel secreto.
3. **Noite:** todos fecham os olhos. Assassinos escolhem a vítima, o Investigador investiga alguém, o Anjo protege alguém (pode se proteger, mas não a mesma pessoa duas noites seguidas).
4. **Dia:** o app anuncia quem morreu. Discutam pessoalmente e votem no celular; o mais votado sai (empate = ninguém).
5. Civis vencem eliminando todos os assassinos; assassinos vencem ao igualar os civis.

Assassinos: 1 (5–7 jogadores), 2 (8–11), 3 (12+). Sempre 1 Investigador e 1 Anjo.

**Kamikaze (opcional):** a anfitriã liga no lobby. Ele troca um Civil e só ganha se for eliminado pelos civis na votação; nesse caso o jogo acaba na hora e só ele vence. Se os assassinos o matarem à noite, ele perde. Para os assassinos, ele conta como civil.

## Publicar (hospedagem gratuita, ex.: Render)

Crie um Web Service apontando para este repositório: build `npm install`, start `npm start`. A porta vem de `PORT`. O estado das salas fica em memória: reiniciar o serviço apaga as partidas em andamento, e planos gratuitos dormem após inatividade.
