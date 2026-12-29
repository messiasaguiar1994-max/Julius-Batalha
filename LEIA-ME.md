# Julius em Batalha — live do TikTok

Projeto NOVO e separado do "Tio Julius no Bairro" (aquele continua igual).
O tio fica no quarto dele, estilo anos 80 (máquina de escrever, telefone com fio, tijolão, fax, TV de tubo,
rádio de fita, pôster de novela e fotos da família), conversa com o chat e entende as BATALHAS de live:
sabe quem é o oponente, acompanha o placar, provoca o oponente do jeito pão-duro, dança, e coloca a
peruca loira e o vestido rosa quando está perdendo, às vezes quando vira, e sempre na prenda quando perde.
Sem música de fundo.

## Como colocar no ar (GitHub + Render)
1. Crie um repositório novo no GitHub (ex.: `Julius-Batalha`) e envie TODOS os arquivos desta pasta
   (Add file → Upload files → arraste tudo, inclusive as pastas `public` e `src`).
2. No Render: New → Blueprint → escolha esse repositório → Apply.
3. Variáveis (as mesmas do Tio Julius):
   - `OPENAI_API_KEY`: sua chave da OpenAI (respostas inteligentes). Vazio = frases prontas, grátis.
   - `FISH_API_KEY` e `FISH_VOICE_ID`: voz do Fish Audio. Vazio = voz grátis da Microsoft.
4. Abra o endereço que o Render mostrar (ex.: `https://julius-batalha.onrender.com`).

## Como usar
- Tela inicial: digite o @ da conta que está ao vivo e clique em CONECTAR NA LIVE.
- MODO TESTE: botões para testar tudo sem live (comentário, agrado, dança, começar batalha, perdendo,
  virou, provocar, últimos segundos, ganhou, perdeu). Com a live ligada, os testes ficam desligados.
- Link direto para o OBS / TikTok LIVE Studio:
  `https://SEU-ENDERECO.onrender.com/?user=SEU_ARROBA&voz=ID_DA_VOZ&auto=1`
- Para ver o que aconteceu na live: `https://SEU-ENDERECO.onrender.com/estado`

## Na batalha
- Começou: aparece "BATALHA! VS fulano", a TV do quarto mostra o placar e o tio levanta numa pose de luta.
- Ele cumprimenta e provoca o oponente pelo nome (sempre do bem, nunca ofende).
- Perdendo: peruca loira + vestido rosa (no máximo 1 vez por minuto; nas outras, dança normal).
- Virou: comemora (às vezes de peruca).
- Últimos segundos: fala da tensão.
- Fim: ganhou = dança de comemoração; perdeu = prenda de peruca e vestido; empate = piada.
- Ele NUNCA pede presente, ponto, ajuda ou toque, nem na batalha (regra da agência).
- Na batalha o TikTok corta um pedaço de cima e de baixo da tela: o tio e o balão ficam no meio.

## Ajustes (variáveis opcionais no Render)
- `MONOLOGO_SEG` (padrão 35): segundos de silêncio até ele falar sozinho.
- `DANCA_SOZINHO_SEG` (padrão 150): de quanto em quanto tempo ele levanta e dança sozinho pra animar.
- `PROVOCA_SEG` (padrão 40): na batalha, segundos de silêncio até ele provocar o oponente.

## Para mexer no visual (avançado)
O código fica em `src/` (`quarto.js` = o quarto, `jogo.js` = o tio e a tela). Depois de mudar:
`npm install` e `npm run build` para gerar `public/jogo.bundle.js`.
As falas prontas ficam em `falas-quarto.js` e a personalidade em `textos.js`.

## Créditos
- Escrivaninha 3D: "Antique Office Desk" por Mkky (https://sketchfab.com/mkky), licença CC-BY 4.0
  (https://sketchfab.com/3d-models/antique-office-desk-536ee7c5cfb94775ae3eff608bd9fecf).
  A licença pede o crédito: ele já aparece na tela inicial do jogo; se quiser, coloque também na bio ou descrição da live.
- Animações sentado e deitado: Mixamo (Adobe), convertidas para o esqueleto do tio em `public/models/animacoes.json`.

## Música de fundo
Toca a parte 2 da trilha (`public/sons/musica.mp3`) em loop, bem baixinha (~30% da voz).
Para mudar o volume, acrescente `?musica=0.2` (mais baixo) ou `?musica=0.4` (mais alto) no endereço. `?musica=0` desliga.

## Diego (o streamer da bolinha)
- Voz: coloque o ID da voz do Fish Audio dele em `STREAMER_VOICE_ID` (Render → Environment). Sem isso ele fala com a voz do navegador.
- Ele agradece os agrados logo depois do tio (com o nome e uma bênção), comenta as tiradas do tio a cada 3 respostas (`DIEGO_A_CADA`), responde quem fala com ele no chat ("Diego...") e às vezes puxa conversa quando o chat está quieto.
