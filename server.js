// Servidor do "Julius em Batalha": lê a live (chat, agrados e BATALHAS), gera a resposta e a voz.
// Projeto novo e separado do "Tio Julius no Bairro".
import express from 'express';
import { criarPages } from './github-pages.js';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { randomUUID } from 'crypto';
import { TikTokLiveConnection, WebcastEvent, ControlEvent } from 'tiktok-live-connector';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import FRASES_AGRADECE from './frases.js';
import { PERSONA, BORDOES, ABERTURAS_GRANDE, VERBOS_PRESENTE, FECHA_AGRADECE, CHAMA_AGRADECE, ABERTURAS_PRESENTE, RE_SALVE, RECUSA_SALVE, ANGULOS_PRESENTE } from './textos.js';
import { MONOLOGOS, TOSSE, BOXE, CHAMA_DANCA, BATALHA_PRONTA, AGRADO_BATALHA, AGRADO_NORMAL } from './falas-quarto.js';
import { DIEGO_NOME, PERSONA_DIEGO, AGRADECE_DIEGO, AGRADECE_DIEGO_VARIOS, REACOES_DIEGO, PUXA_DIEGO, FALA_COM_DIEGO } from './diego.js';

const PORT = process.env.PORT || 3000;
const OPENAI_API_KEY = process.env.OPENAI_API_KEY || '';
const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const FISH_API_KEY = process.env.FISH_API_KEY || '';
const FISH_MODEL = process.env.FISH_MODEL || 's2.1-pro-free';
const FISH_VOICE_ID = process.env.FISH_VOICE_ID || '';
const EDGE_VOICE = process.env.EDGE_VOICE || 'pt-BR-AntonioNeural';
const EULER_API_KEY = process.env.EULER_API_KEY || '';
const STREAMER_VOICE_ID = (process.env.STREAMER_VOICE_ID || '').trim(); // voz do Diego (Fish Audio)
const DIEGO_A_CADA = Math.max(1, Number(process.env.DIEGO_A_CADA || 3)); // o Diego comenta a cada N respostas do tio
const PERSONA_TIO = PERSONA + `\nO DIEGO é o streamer que aparece na bolinha lá em cima (boné, máscara preta, fone com luz roxa): é ele que controla você nas batalhas de live, rapaz educado e gente boa. SÓ fale dele se alguém perguntar ou se ele falar com você; aí trate ele como um sobrinho querido que vive te zoando por ser econômico.`;
const MONOLOGO_SEG = Number(process.env.MONOLOGO_SEG || 35); // segundos de silêncio até ele falar sozinho (0 desliga)
const DANCA_SOZINHO_SEG = Number(process.env.DANCA_SOZINHO_SEG || 150); // de quanto em quanto tempo ele levanta e dança sozinho pra animar
const PROVOCA_SEG = Number(process.env.PROVOCA_SEG || 40); // na batalha: segundos de silêncio até ele provocar o oponente

// últimas linhas do log (para ver de fora o que aconteceu na live): /estado
const LOGS = [];
for (const k of ['log', 'warn', 'error']) { const o = console[k].bind(console); console[k] = (...a) => { try { LOGS.push(new Date().toISOString().slice(11, 19) + ' ' + a.map(x => typeof x === 'string' ? x : (x && x.message) || JSON.stringify(x)).join(' ').slice(0, 300)); if (LOGS.length > 300) LOGS.shift(); } catch { } o(...a); }; }
const app = express();
app.get('/estado', (_q, res) => res.json({ live: liveUser, conectado: !!live && !conectandoUser, ultimoEvento: new Date(ultimoEvento).toISOString(), telas: io.engine.clientsCount, fila: sessao.fila.length, batalha: estadoBatalha(), ultimoErro: sessao.ultimoErro || '', logs: LOGS.slice(-150) }));
// arquivos pesados (modelos, música, imagens) saem de graça pelo GitHub Pages; se ele cair, saem daqui como antes
const pages = criarPages('public', new URL('./public', import.meta.url).pathname, 'models/tio.glb', /^models\/.*\.json$/i);
app.use((req, res, next) => { let rel = ''; try { rel = decodeURIComponent(req.path); } catch { } if ((req.method === 'GET' || req.method === 'HEAD') && pages.redirecionar(res, rel)) return; next(); });
app.use(express.static('public', { maxAge: '1h', setHeaders: (res, arq) => { if (/\.(html|js)$/.test(arq)) res.setHeader('Cache-Control', 'no-cache'); } }));
const http = createServer(app);
const io = new Server(http, { cors: { origin: '*' } });

// ---------------- áudios gerados (guardados por 10 minutos) e fotos de perfil
const audios = new Map();
const fotos = new Map();
app.get('/foto', async (req, res) => {
  const u = String(req.query.u || '');
  let host = ''; try { host = new URL(u).hostname; } catch { }
  if (!/^https:/.test(u) || !/(tiktokcdn|byteimg|ibyteimg|muscdn)/.test(host) || !/\.com$/.test(host)) return res.status(400).end();
  try {
    let f = fotos.get(u);
    if (!f) {
      const r = await fetch(u); if (!r.ok) return res.status(404).end();
      f = { tipo: r.headers.get('content-type') || 'image/jpeg', buf: Buffer.from(await r.arrayBuffer()) };
      if (f.buf.length > 2e6) return res.status(413).end();
      fotos.set(u, f); if (fotos.size > 300) fotos.delete(fotos.keys().next().value);
    }
    res.set('Content-Type', f.tipo); res.set('Cache-Control', 'public, max-age=86400'); res.send(f.buf);
  } catch { res.status(502).end(); }
});
app.get('/audio/:id', (req, res) => {
  const a = audios.get(req.params.id);
  if (!a) return res.status(404).end();
  res.set('Content-Type', 'audio/mpeg'); res.set('Cache-Control', 'no-store'); res.send(a.buf);
});
setInterval(() => { const t = Date.now() - 10 * 60e3; for (const [k, v] of audios) if (v.t < t) audios.delete(k); }, 60e3);
app.get('/saude', (_q, res) => res.json({ githubPages: pages.ativo, diego: STREAMER_VOICE_ID ? 'fish ' + STREAMER_VOICE_ID.slice(0, 6) + '…' : 'sem voz (STREAMER_VOICE_ID vazio)', ok: true, ia: OPENAI_API_KEY ? 'openai' : GEMINI_API_KEY ? 'gemini' : 'frases prontas', fish: !!FISH_API_KEY }));

// ---------------- utilidades
const sorteia = (a) => a[Math.floor(Math.random() * a.length)];
const limpaNome = (n) => (n || '').replace(/[@_.]/g, ' ').replace(/\d+/g, '').trim().split(/\s+/)[0]?.replace(/^./, c => c.toUpperCase()) || 'Amigo';
const semAcento = (t) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
const CHAVES_BORDAO = [...new Set([...BORDOES, 'Olha', 'Ah', 'Ô'].map(semAcento))].sort((a, b) => b.length - a.length);
function variaBordao(txt) {
  const n = semAcento(txt);
  const k = CHAVES_BORDAO.find(c => n === c || n.startsWith(c + ' '));
  if (k && sessao.aberturas.includes(k)) {
    let i = 0; while (i < txt.length && semAcento(txt.slice(0, i)) !== k) i++;
    const resto = txt.slice(i).replace(/^[\s.,!?…]+/, '');
    const novo = sorteia(BORDOES.filter(b => !sessao.aberturas.includes(semAcento(b)) && semAcento(b) !== 'ai'));
    return { txt: (novo + ' ' + resto).trim(), k: semAcento(novo) };
  }
  return { txt, k };
}
// tira da "pilha embaralhada": só repete depois de usar todos
function daPilha(chave, lista) {
  sessao.pilhas = sessao.pilhas || {};
  let p = sessao.pilhas[chave];
  if (!p || !p.length) { p = sessao.pilhas[chave] = lista.map((x, k) => [Math.random(), k]).sort((a, b) => a[0] - b[0]).map(x => x[1]); if (sessao.pilhas['ult_' + chave] === p[0] && p.length > 1) p.push(p.shift()); }
  const k = p.shift(); sessao.pilhas['ult_' + chave] = k; return lista[k];
}
function recusaSalve(nome) { return daPilha('salve', RECUSA_SALVE)(limpaNome(nome)); }
function montaAgradece(it) {
  let f = it.frase;
  if (it.formato === 'chama' && /[:…]$|\.\.\.$/.test(it.abertura)) f = f[0].toLowerCase() + f.slice(1);
  if (it.formato === 'fim') return `${f} ${it.fecho}`;
  return `${it.abertura} ${f}`;
}
function semNomeDePresente(t, nomePresente) {
  const nomes = ['rosas?', 'capivaras?', 'capybaras?', 'tiny din[oy]s?', 'mini din[oy]s?', 'dinossauros?', 'din[oy]s?', 'finger hearts?', 'roses?', 'leão', 'leões', 'universo', 'galáxia', 'donuts?', 'corgis?'];
  const base = String(nomePresente || '').replace(/\s*x\d+$/i, '').trim();
  if (base.length > 2) nomes.unshift(base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const pal = '(' + nomes.join('|') + ')(?![\\wÀ-ú])';
  // artigo feminino antes do nome vira masculino ("uma rosa" -> "um presentão")
  const FEM = { uma: 'um', a: 'o', essa: 'esse', dessa: 'desse', da: 'do', pela: 'pelo', nessa: 'nesse', minha: 'meu', sua: 'seu', as: 'os', essas: 'esses', umas: 'uns', das: 'dos', pelas: 'pelos' };
  t = t.replace(new RegExp('(?<![\\wÀ-ú])(uma|a|essa|dessa|da|pela|nessa|minha|sua|as|essas|umas|das|pelas)\\s+' + pal, 'gi'), (m, art, nm) => { const f = FEM[art.toLowerCase()] || art; return (/^[A-ZÀ-Ú]/.test(art) ? f[0].toUpperCase() + f.slice(1) : f) + ' ' + (/s$/i.test(nm) && !/^(universo|leão)$/i.test(nm) ? 'presentões' : 'presentão'); });
  t = t.replace(new RegExp('(?<![\\wÀ-ú])' + pal, 'gi'), (nm) => /s$/i.test(nm) ? 'presentões' : 'presentão');
  return t.replace(/\s+/g, ' ');
}
// filtro final (vale pra tudo que ele fala): sem nome de presente do TikTok e sem a palavra "presente"
function semPresente(t) {
  if (!t) return t;
  return t
    // rótulos de partes que a IA às vezes escreve ("PARTE 1:", "Parte 02 -")
    .replace(/(^|[\s"'«(])\(?\s*part[e]?\s*0?\d+\s*\)?\s*[:.\-–—)]+\s*/gi, '$1').replace(/^\s+/, '')
    // palavrão nunca (a live pode tomar restrição)
    .replace(/\b(porra|caralho|caralhos|merda|bosta|puta|putas|puto|fod[ae]r?|fodido|cacete|desgraça|desgraçad[oa]|viad[oa]|cuz[aã]o|arrombad[oa]|piroca|buceta|cu)\b/gi, (m) => m[0] === m[0].toUpperCase() ? 'Caramba' : 'caramba')
    .replace(/\b([Pp]el[ao]s?|[Dd][ao]s?|[Nn][ao]s?|[Ee]ss[ae]s?|[Ee]st[ae]s?|[Uu]ma?|[Ss]ua|[Ss]eu|[Tt]ua|[Tt]eu|[Aa]|[Oo])\s+(rosas?|[Rr]oses?|capivaras?|[Cc]apybaras?|trevos?|caracol|caracóis|dinos?)\b/g, (m, art) => { let a = art.toLowerCase(); if (/^(pel|d|n|ess|est)/.test(a)) a = a.replace(/a(s?)$/, (x, p) => (/^(ess|est)/.test(a) ? 'e' : 'o') + p); else if (a === 'uma') a = 'um'; else if (a === 'sua' || a === 'tua') a = a[0] + 'eu'; else if (a === 'a') a = 'o'; if (art[0] === art[0].toUpperCase()) a = a[0].toUpperCase() + a.slice(1); return a + ' carinho'; })
    .replace(/\b(finger heart|heart me|tiny din[oy]|mini dino|capybara|slow[ -]?motion|show motion|shamrock|roses?|galaxy|universe|tiktok gift)\b/gi, 'carinho')
    .replace(/\bpresent[ãa]o\b/gi, (m) => m[0] === 'P' ? 'Baita agrado' : 'baita agrado').replace(/\bpresentões\b/gi, 'agrados')
    .replace(/\bpresentes\b/gi, (m) => m[0] === 'P' ? 'Agrados' : 'agrados').replace(/\bpresente\b/gi, (m) => m[0] === 'P' ? 'Agrado' : 'agrado');
}

// ---------------- valor dos agrados (moedas de UMA unidade x quantidade)
// pequeno até 9 · medio 10–99 · grande 100–999 · lendario 1.000–9.999 · absurdo 10.000+
function nivelPresente(valor) { return valor >= 10000 ? 'absurdo' : valor >= 1000 ? 'lendario' : valor >= 100 ? 'grande' : valor >= 10 ? 'medio' : 'pequeno'; }
const valorDosPresentes = new Map(); // lista de todos os agrados da live (id → moedas), baixada quando conecta
const juntaNomes = (l) => l.length <= 1 ? l.join('') : l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1];

// ---------------- inteligência (OpenAI ou Gemini); sem chave, usa frases prontas
async function chamaIA(pedido, maxTok = 150, persona = PERSONA_TIO) {
  if (OPENAI_API_KEY) {
    for (const model of [...new Set([OPENAI_MODEL, 'gpt-4o-mini', 'gpt-4.1-mini'])]) {
      try {
        const body = { model, messages: [{ role: 'system', content: persona }, { role: 'user', content: pedido }], max_tokens: maxTok, temperature: .9 };
        const r = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST', headers: { Authorization: `Bearer ${OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(body), signal: AbortSignal.timeout(12000),
        });
        if (r.status === 404 || r.status === 400) { console.log('OpenAI modelo', model, r.status); continue; }
        if (!r.ok) throw new Error('OpenAI ' + r.status + ' ' + (await r.text()).slice(0, 200));
        const j = await r.json(); const t = j.choices?.[0]?.message?.content?.trim();
        if (t) return t;
      } catch (e) { console.log('Erro OpenAI:', e.message); break; }
    }
  }
  if (GEMINI_API_KEY) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(12000),
        body: JSON.stringify({ systemInstruction: { parts: [{ text: persona }] }, contents: [{ role: 'user', parts: [{ text: pedido }] }], generationConfig: { maxOutputTokens: maxTok, temperature: .9, thinkingConfig: { thinkingBudget: 0 } } }),
      });
      if (!r.ok) throw new Error('Gemini ' + r.status + ' ' + (await r.text()).slice(0, 200));
      const j = await r.json(); const t = j.candidates?.[0]?.content?.parts?.map(p => p.text).join('').trim();
      if (t) return t;
    } catch (e) { console.log('Erro Gemini:', e.message); }
  }
  return null;
}

// fim das respostas fora da batalha: ele está esperando um oponente
const ESPERANDO = ['Tô aqui esperando alguém corajoso pra batalhar comigo!', 'Daqui a pouco tem batalha, tô só esperando o adversário chegar.', 'Fica aí que já já começa a batalha, tô esperando o oponente!', 'Tô aquecendo aqui esperando a batalha começar.', 'Só tô esperando aparecer alguém pra batalha, viu?', 'Hoje tem batalha! Tô só esperando o outro lado chegar.'];
// ---------------- BATALHA
// estado da batalha que está rolando agora (ou da última)
const bat = { ativa: false, id: '', meuId: '', oponentes: [], eu: 0, eles: 0, estado: 'empate', inicio: 0, fimEm: 0, ultimaVirada: 0, ultimaProvoca: 0, avisouFinal: false, falas: [], teste: false };
const nomeFalado = (n) => limpaNome(String(n || '').replace(/[^\p{L}\p{N}@_.\s]/gu, ' '));
function oponenteNome() { return bat.oponentes.length ? bat.oponentes.map(o => nomeFalado(o.nome || o.arroba)).join(' e ') : 'o oponente'; }
function estadoBatalha() { return { ativa: bat.ativa, oponente: bat.oponentes.map(o => o.nome || o.arroba).join(' & '), arroba: bat.oponentes.map(o => o.arroba).filter(Boolean).join(' & '), eu: bat.eu, eles: bat.eles, estado: bat.estado, fimEm: bat.fimEm, agora: Date.now() }; }
function placarTexto() { return bat.estado === 'ganhando' ? 'você está GANHANDO' : bat.estado === 'perdendo' ? 'você está PERDENDO' : 'está empatado'; }
function avisaTelas() { io.emit('batalha', estadoBatalha()); }
// o TikTok manda listas às vezes como lista de {key, value} e às vezes como objeto
const entradas = (x) => !x ? [] : Array.isArray(x) ? x.map(e => [String(e.key), e.value]) : Object.entries(x);
const ehEnum = (v, num, nome) => v === num || v === nome || String(v).toUpperCase() === nome;

function iniciaBatalha({ id, oponentes, fimEm, teste }) {
  if (bat.ativa && bat.id === id) { if (oponentes?.length && !bat.oponentes.length) { bat.oponentes = oponentes; avisaTelas(); } return; }
  Object.assign(bat, { ativa: true, id: id || 'b' + Date.now(), oponentes: oponentes || [], eu: 0, eles: 0, estado: 'empate', inicio: Date.now(), fimEm: fimEm || Date.now() + 5 * 60e3, ultimaVirada: 0, ultimaProvoca: Date.now(), avisouFinal: false, falas: [], teste: !!teste });
  console.log('⚔️  BATALHA COMEÇOU contra', oponenteNome(), '| termina em', Math.round((bat.fimEm - Date.now()) / 1000), 's');
  avisaTelas();
  enfileiraBatalha('inicio');
}
function atualizaPlacar(eu, eles) {
  if (!bat.ativa) return;
  bat.eu = eu; bat.eles = eles;
  const novo = eu > eles ? 'ganhando' : eles > eu ? 'perdendo' : 'empate';
  const antes = bat.estado; bat.estado = novo;
  avisaTelas();
  if (novo === antes || novo === 'empate') return;
  // virou o placar: comenta (no máximo uma vez a cada 25 s; nos 10 primeiros segundos não, que é só o começo)
  if (Date.now() - bat.inicio < 10e3 || Date.now() - bat.ultimaVirada < 25e3) return;
  if (sessao.fila.some(i => i.tipo === 'batalha')) return;
  bat.ultimaVirada = Date.now();
  console.log('⚔️  placar virou:', novo, eu, 'x', eles);
  enfileiraBatalha(novo);
}
function terminaBatalha(resultado) {
  if (!bat.ativa) return;
  bat.ativa = false;
  const r = resultado || (bat.eu > bat.eles ? 'ganhou' : bat.eles > bat.eu ? 'perdeu' : 'empate');
  console.log('⚔️  BATALHA ACABOU:', r, bat.eu, 'x', bat.eles);
  sessao.fila = sessao.fila.filter(i => !(i.tipo === 'batalha' && i.sub !== 'inicio')); // falas velhas da batalha não fazem mais sentido
  avisaTelas();
  enfileiraBatalha(r);
}
// vigia: últimos segundos, provocação quando o chat fica quieto, e fim de segurança
setInterval(() => {
  if (!bat.ativa) return;
  const agora = Date.now();
  if (!bat.avisouFinal && bat.fimEm - agora < 25e3 && bat.fimEm - agora > 8e3) { bat.avisouFinal = true; enfileiraBatalha('final'); return; }
  if (agora > bat.fimEm + 20e3) { terminaBatalha(); return; } // o TikTok não mandou o fim: encerra pelo placar
  if (PROVOCA_SEG && !sessao.ocupado && !sessao.fila.length && !sessao.pendentes && agora - sessao.ultimaFala > PROVOCA_SEG * 1000 && agora - bat.ultimaProvoca > PROVOCA_SEG * 1000 && bat.fimEm - agora > 30e3) {
    bat.ultimaProvoca = agora; enfileiraBatalha(Math.random() < .35 ? 'boxe' : 'provoca'); // às vezes luta boxe e pede o tep tep
  }
}, 2000);
// quando ele coloca a peruca e o vestido: perdendo (no máximo 1 vez a cada 60 s) e SEMPRE na prenda de quem perdeu;
// virando o placar, às vezes. A decisão é feita na hora de entrar na fila, pra fala combinar com o movimento.
let ultimaDiva = 0;
function acaoBatalha(sub) {
  const podeDiva = Date.now() - ultimaDiva > 60e3;
  let a = null;
  if (sub === 'perdeu') a = 'diva';
  else if (sub === 'perdendo') a = podeDiva ? 'diva' : 'danca';
  else if (sub === 'ganhando') a = podeDiva && Math.random() < .4 ? 'diva' : 'danca';
  else if (sub === 'ganhou') a = 'danca';
  else if (sub === 'inicio') a = 'levanta';
  else if (sub === 'boxe') a = 'boxe';
  if (a === 'diva') ultimaDiva = Date.now();
  return a;
}
function enfileiraBatalha(sub) {
  const acao = acaoBatalha(sub);
  // perdendo de novo logo depois da peruca: fala sem prometer a peruca (ele só dança)
  enfileira({ tipo: 'batalha', sub: sub === 'perdendo' && acao !== 'diva' ? 'perdendo2' : sub === 'ganhando' && acao === 'diva' ? 'ganhando_diva' : sub, acaoBatalha: acao, nome: '', foto: '', texto: '' });
}
function pedidoBatalha(sub) {
  const op = oponenteNome();
  const recentes = bat.falas.join(' | ') || 'nenhuma';
  const nao = ` Fale ACELERADO e ofegante, como quem está no meio da disputa: frases curtinhas, exclamações, um "ufa" se couber. Não repita nem imite estas falas que você já disse nesta batalha: ${recentes}. Não peça presentes nem nada além do tep tep.`;
  switch (sub) {
    case 'inicio': return `Uma BATALHA de live do TikTok acabou de começar: a tela dividiu e do outro lado está ${op}. Cumprimente ${op} pelo nome, se apresente como o Tio Julius, solte uma provocação rápida de pão-duro (ex.: sobre a luz acesa do outro lado), diga que não pode perder e chame o tep tep na telinha. Até 35 palavras.${nao}`;
    case 'provoca': return `Você está no meio da batalha contra ${op} (${placarTexto()}). Faça UMA provocação curtinha e engraçada para ${op}, do seu jeito pão-duro e afetuoso: um "conselho de economia" absurdo pra ele, um comentário sobre o quanto ele deve gastar, ou se gabando de uma coisa velha do seu quarto (máquina de escrever, telefone com fio, tijolão, TV de tubo, fax). Até 30 palavras.${nao}`;
    case 'perdendo': return `${op} acabou de passar na sua frente na batalha. Reaja ofegante, inconformado mas engraçado, diga que não pode perder, chame o tep tep na telinha e diga que vai apelar: peruca loira e vestido rosa. Até 30 palavras.${nao}`;
    case 'perdendo2': return `${op} continua na sua frente na batalha. Reaja ofegante, sem desanimar, diga que não pode perder, chame o tep tep na telinha e diga que vai levantar e dançar. NÃO fale de peruca nem vestido. Até 25 palavras.${nao}`;
    case 'ganhando_diva': return `Você acabou de virar e passar na frente de ${op} na batalha! Comemore do seu jeito pão-duro e diga que, pra comemorar, vai colocar a peruca loira e o vestido rosa e dançar. Até 30 palavras.${nao}`;
    case 'ganhando': return `Você acabou de virar e passar na frente de ${op} na batalha! Comemore do seu jeito pão-duro (ex.: compara com achar moeda no sofá) e tire uma onda carinhosa com ${op}. Até 30 palavras.${nao}`;
    case 'final': return `Faltam só alguns segundos para acabar a batalha contra ${op} (${placarTexto()}). Fale da tensão ofegante (ex.: coração mais acelerado que taxímetro) e chame o tep tep na telinha. Até 22 palavras.${nao}`;
    case 'ganhou': return `A batalha contra ${op} ACABOU e VOCÊ GANHOU! Comemore do seu jeito pão-duro, agradeça a companhia de quem está na sua live e mande um recado carinhoso e engraçado para ${op}. Até 35 palavras.${nao}`;
    case 'perdeu': return `A batalha contra ${op} acabou e você PERDEU. Aceite com bom humor de pão-duro, dê os parabéns para ${op} e diga que agora vai pagar a prenda: colocar a peruca loira e o vestido rosa e dançar. Até 35 palavras.${nao}`;
    case 'empate': return `A batalha contra ${op} acabou EMPATADA. Comente do seu jeito pão-duro (ex.: empate é ótimo, ninguém gastou nada). Até 25 palavras.${nao}`;
  }
  return '';
}
function batalhaPronta(sub) {
  const op = oponenteNome();
  const lista = BATALHA_PRONTA[sub] || BATALHA_PRONTA.provoca;
  return daPilha('bp_' + sub, lista)(op);
}

// ---------------- o que ele responde
async function respostaIA(it) {
  const nome = limpaNome(it.nome);
  if (it.tipo === 'monologo') return it.texto; // frase pronta: não gasta crédito
  if (it.tipo === 'batalha') return (it.sub !== 'boxe' && await chamaIA(pedidoBatalha(it.sub), 120)) || batalhaPronta(it.sub);
  if (it.tipo === 'chegada') return (await chamaIA(`${nome} acabou de entrar na live. Dê boas-vindas curtinha e engraçada, numa frase só, e diga que está esperando um oponente pra batalha de live.`, 70)) || sorteia([`Chegou o ${nome}! Entra, mas fecha a porta que o ventilador é um só.`, `Bem-vindo, ${nome}! Puxa um banquinho; é de graça e já estava aqui.`, `Olha o ${nome} aí! Fica à vontade, só não encosta na máquina de escrever.`]);
  // comentário
  let pedido = `Comentário de ${nome}: "${it.texto}"\n(IMPORTANTE: o comentário NÃO aparece na tela, só a sua voz. Então COMECE chamando a pessoa pelo nome (${nome}) e responda de um jeito que quem só ouve entenda do que ela falou, retomando o assunto em poucas palavras. Ex.: comentário "oi tio julius" → "Oi, ${nome}! Tô me aventurando aqui em batalha dessa vez, você é do meu time, né?")`;
  if (it.danca) pedido += ' (Agora você VAI levantar da cadeira e dançar para essa pessoa: responda topando, numa frase só, e diga que é especialmente pra ela.)';
  else if (it.pedidoDanca) pedido += it.dancouAgora
    ? ' (Você acabou de dançar faz pouco tempo: diga que precisa recuperar o fôlego e economizar a sola do chinelo, e que daqui a pouco dança de novo. NUNCA mencione presentes.)'
    : ' (Você NÃO vai dançar agora: dê uma desculpa bem-humorada. NUNCA mencione presentes.)';
  if (!bat.ativa) pedido += `\n(Agora NÃO tem batalha rolando: você está esperando alguém aparecer pra fazer uma batalha de live. Responda normal ao que a pessoa disse e, no fim, comente rapidinho (com palavras diferentes a cada vez) que está esperando um oponente pra batalha (ex.: "...e tô aqui esperando alguém corajoso pra batalhar comigo!", "...daqui a pouco tem batalha, tô só esperando o adversário chegar"). Nunca peça presentes.)`;
  if (bat.ativa) pedido += `\n(Agora você está numa batalha de live contra ${oponenteNome()}; ${placarTexto()}. Pode tratar quem comenta como alguém do seu time na batalha (ex.: "você é do meu time, né?"). Responda RÁPIDO e ofegante, no máximo 20 palavras; às vezes chame o tep tep na telinha. Nunca peça presentes.)`;
  if (sessao.aberturas.some(k => k !== '-')) pedido += `\nNão comece com estas expressões, que você acabou de usar: ${sessao.aberturas.filter(k => k !== '-').map(k => '"' + k + '"').join(', ')}.`;
  const pronta = it.danca ? sorteia([`Bora, ${nome}! Essa dança é especialmente pra você!`, `Pra você, ${nome}, o tio levanta! Olha o passinho!`, `${nome}, segura essa! Dança de graça, só pra você!`]) : it.dancouAgora ? `Calma, ${nome}! Acabei de dançar, deixa eu recuperar o fôlego e economizar a sola do chinelo.` : null;
  return (await chamaIA(pedido, 150)) || ((pronta || frasePronta(it.nome, it.texto)) + (bat.ativa ? '' : ' ' + daPilha('esperando', ESPERANDO)));
}
function frasePronta(nome, texto) {
  const n = limpaNome(nome); const t = (texto || '').toLowerCase();
  if (/\b(oi|ola|olá|eae|e ai|e aí|salve|fala)\b/.test(t)) return sorteia([`Oi, ${n}! Chega mais; conversa boa não gasta energia.`, `Salve, ${n}! Tudo em paz por aí?`, `E aí, ${n}! Fica à vontade, só não deixa a luz acesa.`]);
  if (/(bom dia|boa tarde|boa noite)/.test(t)) return `${t.match(/(bom dia|boa tarde|boa noite)/)[1].replace(/^./, c => c.toUpperCase())}, ${n}! Que bom te ver por aqui.`;
  if (/(danç|danc)/.test(t)) return `Dançar, ${n}? Ai, minha sola do chinelo já tá por um fio... daqui a pouco eu levanto.`;
  if (/(computador|celular|tijol|telefone|m[aá]quina|tv|televis|fax|r[aá]dio)/.test(t)) return sorteia([`Computador pra quê, ${n}? A máquina de escrever não gasta luz e ainda faz barulho de gente trabalhando.`, `Esse tijolão aqui, ${n}, já caiu três vezes no chão. O chão quebrou, ele não.`, `Telefone com fio é segurança, ${n}: ninguém leva ele embora pro banheiro e esquece lá.`]);
  if (/(novela)/.test(t)) return `Novela é a única coisa que eu assisto sem pensar na conta de luz, ${n}. Quase.`;
  if (/(batalha|ganh|perd)/.test(t) && bat.ativa) return `Batalha boa é igual feira, ${n}: no fim do dia tudo melhora.`;
  if (/\?$/.test(t)) return sorteia([`Boa pergunta, ${n}! Vou pensar nisso enquanto desligo a luz do corredor.`, `Olha, ${n}, na vida a gente aprende que o importante é trabalhar e ter paciência.`]);
  return sorteia([`É isso aí, ${n}! Você tem razão.`, `Ô ${n}, gostei do seu jeito! Continua comentando aí.`, `${n}, você é dos meus!`, `Hahaha, ${n}, você é uma figura!`]);
}

// ---------------- fila de falas
const sessao = { verbos: [], totalPorPessoa: new Map(), prioridade: new Map(), seguidasPrior: 0, respondidos: new Map(), aberturas: [], presentes: [], angulos: [], ultimaAcao: 0, ultimaDanca: 0, ultimaDancaSozinho: Date.now(), voz: FISH_VOICE_ID, pendentes: 0, fila: [], ocupado: false, ultimaChegada: 0, vistos: new Map(), ultimaFala: Date.now(), monologos: 0 };
function enfileira(item) {
  sessao.fila.push(item);
  // ordem: batalha, presentes (do mais caro ao mais barato), comentários de quem mandou agrado, o resto (só os 8 mais novos)
  const batalha = sessao.fila.filter(i => i.tipo === 'batalha').slice(-2);
  const pres = sessao.fila.filter(i => i.tipo === 'presente').map((it, k) => [it, k]).sort((a, b) => ((b[0].valor || 0) - (a[0].valor || 0)) || (a[1] - b[1])).map(x => x[0]).slice(0, 6);
  const vips = sessao.fila.filter(i => i.tipo === 'comentario' && i.vip).slice(0, 5);
  const resto = sessao.fila.filter(i => i.tipo !== 'presente' && i.tipo !== 'batalha' && !i.vip).slice(-8);
  sessao.fila = [...batalha, ...pres, ...vips, ...resto];
  processa();
}
const PRIORIDADE_SEGUIDAS = 3; // 3 agradecimentos, depois 1 comentário (quando tem comentário esperando)
const AGRADECIDO = new Map();
function proximoDaFila() {
  const b = sessao.fila.findIndex(i => i.tipo === 'batalha');
  if (b >= 0) return sessao.fila.splice(b, 1)[0];
  const ehPres = (i) => i.tipo === 'presente', coment = (i) => i.tipo !== 'presente';
  const ordem = sessao.seguidasPrior >= PRIORIDADE_SEGUIDAS ? [coment, ehPres] : [ehPres, coment];
  let k = -1;
  for (const f of ordem) { k = sessao.fila.findIndex(f); if (k >= 0) break; }
  if (k < 0) k = 0;
  const it = sessao.fila.splice(k, 1)[0];
  sessao.seguidasPrior = ehPres(it) ? sessao.seguidasPrior + 1 : 0;
  if (it.tipo === 'presente') AGRADECIDO.set(it.nome, Date.now());
  return it;
}
async function processa() {
  if (sessao.ocupado || !sessao.fila.length) return;
  if (sessao.pendentes >= 2) return; // espera a tela tocar as falas anteriores
  sessao.ocupado = true;
  const it = proximoDaFila();
  try {
    const livre = (seg) => Date.now() - sessao.ultimaAcao > seg * 1000;
    // movimento: o servidor decide; a tela faz (levantar, dançar, peruca e vestido)
    if (it.tipo === 'batalha') it.acao = it.acaoBatalha;
    else if (it.danca) it.acao = 'danca';
    else if (it.tipo === 'presente' && (it.nivel === 'lendario' || it.nivel === 'absurdo')) { it.acao = 'diva'; ultimaDiva = Date.now(); } // agrado lendário: peruca e vestido na hora
    else if (it.tipo === 'presente' && it.nivel === 'grande') it.acao = 'danca';
    else if (it.tipo === 'presente' && !bat.ativa && livre(25) && Math.random() < .6) it.acao = 'danca';
    else if (it.tipo === 'monologo' && it.dancar) it.acao = 'danca';
    else if (it.tipo === 'monologo' && it.tosse) it.acao = 'tosse';
    else if (it.tipo === 'monologo' && it.boxe) it.acao = 'boxe';
    if (it.tipo === 'presente') {
      const n = limpaNome(it.nome);
      it.formato = (it.tamanho === 'grande' || it.tamanho === 'enorme') ? 'grande' : daPilha('formato', ['abre', 'abre', 'chama', 'fim', 'fim']);
      if (it.formato === 'grande') it.abertura = daPilha('abGrande', ABERTURAS_GRANDE)(n, it.qtd > 1 ? `${it.qtd} de uma vez` : 'um agrado desses');
      else if (it.formato === 'abre') it.abertura = daPilha('abPresente', ABERTURAS_PRESENTE)(n);
      else if (it.formato === 'chama') it.abertura = daPilha('chama', CHAMA_AGRADECE)(n);
      else { it.abertura = ''; it.fecho = daPilha('fecha', FECHA_AGRADECE)(n); }
      it.frase = daPilha('frases', FRASES_AGRADECE); // as 100+ frases acabam antes de alguma repetir
    }
    if (it.tipo === 'diego') { await diegoResponde(it); sessao.ocupado = false; processa(); return; }
    let resposta;
    if (it.tipo === 'presente' && bat.ativa) {
      // na batalha tudo é acelerado: agradecimento curtinho; os agrados pequenos que estão esperando vão juntos numa fala só
      const q = it.qtd > 1 ? `${it.qtd} de uma vez` : '';
      if (it.nivel === 'pequeno') {
        const juntos = [it]; for (let k = sessao.fila.length - 1; k >= 0 && juntos.length < 4; k--) { const o = sessao.fila[k]; if (o.tipo === 'presente' && o.nivel === 'pequeno' && !juntos.some(j => j.nome === o.nome)) { juntos.push(o); sessao.fila.splice(k, 1); AGRADECIDO.set(o.nome, Date.now()); } }
        resposta = daPilha('ab_pequeno', AGRADO_BATALHA.pequeno)(juntaNomes(juntos.map(j => limpaNome(j.nome))));
        if (juntos.length > 1) console.log('  agradecendo juntos:', juntos.map(j => j.nome).join(', '));
        it.juntos = juntos.map(j => j.nome);
      } else resposta = daPilha('ab_' + it.nivel, AGRADO_BATALHA[it.nivel])(limpaNome(it.nome), q);
    } else if (it.tipo === 'presente' && AGRADO_NORMAL[it.nivel]) resposta = daPilha('an_' + it.nivel, AGRADO_NORMAL[it.nivel])(limpaNome(it.nome), it.qtd > 1 ? `${it.qtd} de uma vez` : '');
    else resposta = it.pedidoSalve ? recusaSalve(it.nome) : it.tipo === 'presente' ? montaAgradece(it) : await respostaIA(it);
    resposta = resposta.replace(/\s+/g, ' ');
    if (it.tipo === 'presente') resposta = semNomeDePresente(resposta, it.texto);
    resposta = resposta.replace(/(feito|como|igual a?(um)?|que nem)\s+(um\s+)?escravos?/gi, 'pesado').replace(/escrav\w*/gi, 'trabalhador');
    resposta = resposta.replace(/\[[^\]]*\]/g, '').replace(/^["“]|["”]$/g, '').replace(/\s+/g, ' ').trim().slice(0, 360);
    resposta = resposta.replace(/[\s.,!…-]*(afinal,?\s*)?(economizar|economia|poupar)\s+(é|e)\s+(tudo|vida|o segredo|o que importa)[^.!?]*[.!?…]*\s*$/i, '.').replace(/\.\.$/, '.').trim();
    // o comentário não aparece na tela: a resposta sempre começa (ou pelo menos tem) o nome da pessoa
    if (it.tipo === 'comentario' && !it.pedidoSalve) { const n1 = limpaNome(it.nome); if (!new RegExp('\\b' + n1.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(resposta)) resposta = n1 + ', ' + resposta.replace(/^([A-ZÀ-Ú])/, c => c.toLowerCase()); }
    if (it.tipo === 'comentario') { const v = variaBordao(resposta); resposta = v.txt; sessao.aberturas.push(v.k || '-'); if (sessao.aberturas.length > 3) sessao.aberturas.shift(); }
    resposta = semPresente(resposta);
    if (it.tipo === 'batalha') { bat.falas.push(resposta.slice(0, 140)); if (bat.falas.length > 8) bat.falas.shift(); }
    if (it.acao) sessao.ultimaAcao = Date.now();
    if (it.acao === 'danca' || it.acao === 'diva') sessao.ultimaDancaSozinho = Date.now();
    const rapido = bat.ativa || it.tipo === 'batalha'; // na batalha a voz sai mais rápida e ofegante
    let qual = 'fish', buf = await vozFish(resposta, sessao.voz, rapido);
    if (!buf) { qual = 'microsoft'; buf = await vozEdge(resposta, rapido); }
    if (!buf) qual = 'navegador';
    let audio = null;
    if (buf) { const id = randomUUID(); audios.set(id, { buf, t: Date.now() }); audio = '/audio/' + id; }
    sessao.pendentes++; sessao.ultimaFala = Date.now();
    if (it.tipo === 'comentario') { sessao.respondidos.set(it.nome, Date.now()); if (sessao.respondidos.size > 300) sessao.respondidos.clear(); }
    console.log('Fala enviada:', '[' + (it.tipo === 'batalha' ? 'batalha ' + it.sub : it.tipo) + (it.acao ? ' + ' + it.acao : '') + ']', it.nome, '|', resposta.slice(0, 70), '| voz:', qual);
    io.emit('fala', { id: randomUUID(), tipo: it.tipo, sub: it.sub || null, nome: it.nome, arroba: it.arroba || '', foto: it.foto || '', vip: !!it.vip, qtd: it.qtd || 1,
      pergunta: it.tipo === 'comentario' ? (it.textoTela || it.texto) : '', presenteImg: it.tipo === 'presente' ? (it.giftImg || 'img/coracao.png') : null,
      resposta, audio, acao: it.acao || null, batalha: estadoBatalha() });
    // o Diego entra logo depois da fala do tio: agradece os agrados (abençoando) ou, de vez em quando, comenta a tirada
    if (it.tipo === 'presente') await diegoAgradece(it.juntos || [it.nome]);
    else if (it.tipo === 'comentario' || (it.tipo === 'batalha' && it.sub !== 'boxe') || it.tipo === 'monologo') await diegoContaResposta(it, resposta);
  } catch (e) { console.log('Erro na fala:', e.message); }
  sessao.ocupado = false;
  processa();
}
// fala sozinho quando o chat fica quieto (fora da batalha), e de vez em quando levanta e dança pra animar
setInterval(() => {
  if (!MONOLOGO_SEG || !io.engine.clientsCount || bat.ativa) return;
  if (![...io.sockets.sockets.values()].some(x => x.data.iniciou)) return;
  if (sessao.ocupado || sessao.fila.length || sessao.pendentes) return;
  if (Date.now() - sessao.ultimaFala < MONOLOGO_SEG * 1000) return;
  sessao.ultimaFala = Date.now();
  if (Math.random() < .25) { diegoFala(daPilha('puxaDiego', PUXA_DIEGO), 'puxa'); return; } // às vezes é o Diego que puxa conversa com o chat
  if (DANCA_SOZINHO_SEG && Date.now() - sessao.ultimaDancaSozinho > DANCA_SOZINHO_SEG * 1000) {
    enfileira({ tipo: 'monologo', nome: '', texto: daPilha('chamaDanca', CHAMA_DANCA), dancar: true });
  } else if (++sessao.monologos % 3 === 0) enfileira({ tipo: 'monologo', nome: '', texto: daPilha('boxe', BOXE), boxe: true }); // luta boxe e pede o tep tep
  else if (sessao.monologos % 5 === 0) enfileira({ tipo: 'monologo', nome: '', texto: daPilha('tosse', TOSSE), tosse: true }); // de vez em quando tosse, tampa a boca e pede desculpas
  else enfileira({ tipo: 'monologo', nome: '', texto: daPilha('monologos', MONOLOGOS) });
}, 5000);
setInterval(() => { if (sessao.pendentes > 0 && Date.now() - (sessao.ultimoTocou || 0) > 60000) { sessao.pendentes = 0; processa(); } }, 10000);

// ---------------- voz
let edge = null;
async function vozEdge(texto, rapido) {
  try {
    if (!edge) { edge = new MsEdgeTTS(); await edge.setMetadata(EDGE_VOICE, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3); }
    const safe = texto.replace(/[<>&]/g, ' ');
    const { audioStream } = edge.toStream(safe, { rate: rapido ? '+24%' : '+4%', pitch: rapido ? '-2Hz' : '-6Hz' });
    const chunks = [];
    await new Promise((res, rej) => { audioStream.on('data', c => chunks.push(c)); audioStream.on('close', res); audioStream.on('end', res); audioStream.on('error', rej); setTimeout(() => rej(new Error('timeout')), 30000); });
    const buf = Buffer.concat(chunks); if (buf.length < 500) throw new Error('áudio vazio');
    return buf;
  } catch (e) { console.log('Erro voz Microsoft:', e.message); try { edge?.close(); } catch { } edge = null; return null; }
}
const EMOCOES = ['[worried][anxious]', '[worried][stressed]', '[anxious][sighing]', '[worried][tired]', '[nervous][worried]'];
function comEmocao(texto) { let t = sorteia(EMOCOES) + ' ' + texto; if (Math.random() < .35) t = '[sighing] ' + t; return t; }
const EMOCOES_BATALHA = ['[excited][breathless]', '[excited][panting]', '[excited][in a hurry]'];
async function vozFish(texto, voz, rapido, tags) {
  if (!FISH_API_KEY || !voz) return null;
  const pede = async (comVelocidade) => {
    const corpo = { text: tags !== undefined ? (tags ? tags + ' ' : '') + texto : rapido ? sorteia(EMOCOES_BATALHA) + ' ' + texto : comEmocao(texto), reference_id: voz, format: 'mp3', mp3_bitrate: 64, latency: 'balanced', normalize: true };
    if (comVelocidade) corpo.prosody = { speed: 1.18, volume: 0 };
    return fetch('https://api.fish.audio/v1/tts', { method: 'POST', signal: AbortSignal.timeout(40000), headers: { Authorization: `Bearer ${FISH_API_KEY}`, 'Content-Type': 'application/json', model: FISH_MODEL }, body: JSON.stringify(corpo) });
  };
  try {
    let r = await pede(rapido);
    if (!r.ok && rapido && r.status >= 400 && r.status < 500) { console.log('Fish não aceitou a velocidade (' + r.status + '): tentando na velocidade normal'); r = await pede(false); }
    if (!r.ok) throw new Error('Fish ' + r.status + ' ' + (await r.text()).slice(0, 200));
    const buf = Buffer.from(await r.arrayBuffer()); if (buf.length < 500) throw new Error('áudio vazio');
    return buf;
  } catch (e) { console.log('Erro Fish:', e.message); return null; }
}


// ---------------- Diego (o streamer da bolinha)
const diego = { desde: 0, ultimas: [], ultimoChat: 0, ultimaTroca: '', ocupado: false };
const comeco2 = (t) => semAcento(String(t)).toLowerCase().replace(/[^a-z ]/g, ' ').trim().split(/\s+/).slice(0, 2).join(' ');
function paraDiego(nome, texto) { // comentário que fala com o Diego (no máximo 1 a cada 40 s, pra ele não roubar a cena do tio)
  if (!FALA_COM_DIEGO.test(texto || '') || Date.now() - diego.ultimoChat < 40000) return false;
  diego.ultimoChat = Date.now(); return true;
}
let edgeD = null;
async function vozEdgeDiego(texto) {
  try {
    if (!edgeD) { edgeD = new MsEdgeTTS(); await edgeD.setMetadata(process.env.STREAMER_EDGE_VOICE || 'pt-BR-AntonioNeural', OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3); }
    const { audioStream } = edgeD.toStream(texto.replace(/[<>&]/g, ' '), { rate: '+6%', pitch: '+10Hz' });
    const chunks = [];
    await new Promise((res, rej) => { audioStream.on('data', c => chunks.push(c)); audioStream.on('close', res); audioStream.on('end', res); audioStream.on('error', rej); setTimeout(() => rej(new Error('timeout')), 30000); });
    const buf = Buffer.concat(chunks); if (buf.length < 500) throw new Error('áudio vazio');
    return buf;
  } catch (e) { console.log('Erro voz Microsoft (Diego):', e.message); try { edgeD?.close(); } catch { } edgeD = null; return null; }
}
async function diegoFala(txt, sub, animado) {
  txt = semPresente(String(txt || '')).replace(/\b[kK]{2,}\b/g, 'hahaha').replace(/\b(rs){2,}\b/gi, 'hahaha').replace(/\[[^\]]*\]/g, '').replace(/^["“]|["”]$/g, '').replace(/^\s*diego\s*:\s*/i, '').replace(/\s+/g, ' ').trim().slice(0, 220);
  if (!txt) return;
  const ri = /\b(ha\s*){2,}/i.test(txt); // risada de gente (o Fish ri de verdade com a marcação)
  let buf = STREAMER_VOICE_ID ? await vozFish(txt, STREAMER_VOICE_ID, false, ri ? '[laughing]' : animado ? '[happy]' : '') : null, qual = 'fish';
  if (!buf) { buf = await vozEdgeDiego(txt); qual = 'microsoft'; }
  let audio = null; if (buf) { const id = randomUUID(); audios.set(id, { buf, t: Date.now() }); audio = '/audio/' + id; }
  diego.ultimas.push(txt); if (diego.ultimas.length > 6) diego.ultimas.shift();
  sessao.pendentes++; sessao.ultimaFala = Date.now();
  console.log('Fala enviada: [Diego ' + sub + '] |', txt.slice(0, 80), '| voz:', buf ? qual : 'navegador');
  io.emit('fala', { id: randomUUID(), tipo: 'streamer', sub, nome: DIEGO_NOME, resposta: txt, audio, batalha: estadoBatalha() });
}
// agradece logo depois do tio, abençoando; vários agrados juntos viram um agradecimento só
async function diegoAgradece(nomes) {
  // vários agrados em sequência: o Diego junta até 3 nomes e agradece uma vez só, depois do último tio
  diego.pend = [...new Set([...(diego.pend || []), ...nomes.map(limpaNome).filter(Boolean)])];
  if (diego.pend.length < 3 && sessao.fila.some(i => i.tipo === 'presente')) return;
  const ns = diego.pend.slice(0, 3); diego.pend = [];
  if (!ns.length) return;
  const txt = ns.length > 1 ? daPilha('dAgrVarios', AGRADECE_DIEGO_VARIOS)(juntaNomes(ns)) : daPilha('dAgr', AGRADECE_DIEGO)(ns[0]);
  await diegoFala(txt, 'agradece', true);
}
// a cada N respostas do tio, o Diego comenta (com IA; frase pronta se a IA falhar)
async function diegoContaResposta(it, resposta) {
  diego.ultimaTroca = `${it.tipo === 'comentario' ? limpaNome(it.nome) + ' comentou: "' + String(it.texto || '').slice(0, 140) + '"\n' : it.tipo === 'batalha' ? '(momento da batalha de live: ' + placarTexto() + ' contra ' + oponenteNome() + ')\n' : ''}O Tio Julius disse: "${String(resposta).slice(0, 220)}"`;
  if (++diego.desde < DIEGO_A_CADA || diego.ocupado) return;
  diego.desde = 0; diego.ocupado = true;
  try {
    let txt = await chamaIA(`${diego.ultimaTroca}\n\n${diego.ultimas.length ? 'Suas últimas falas (NÃO comece igual a nenhuma): ' + diego.ultimas.map(x => '"' + x + '"').join(' / ') + '\n' : ''}${bat.ativa ? 'Estão numa batalha de live: fale rapidinho e animado. ' : ''}Reaja agora, como o Diego, em UMA frase curta.`, 60, PERSONA_DIEGO);
    const usados = diego.ultimas.map(comeco2);
    if (!txt || txt.length > 180 || usados.includes(comeco2(txt))) { let k = 0; do { txt = daPilha('reacaoDiego', REACOES_DIEGO); } while (usados.includes(comeco2(txt)) && ++k < 6); }
    await diegoFala(txt, 'comenta');
  } catch (e) { console.log('Erro na fala do Diego:', e.message); }
  diego.ocupado = false;
}
// alguém falou com o Diego no chat: ele mesmo responde (curtinho, educado)
async function diegoResponde(it) {
  const n = limpaNome(it.nome);
  let txt = await chamaIA(`${n} falou com você no chat: "${String(it.texto || '').slice(0, 160)}"\nResponda ${n} pelo nome, em UMA frase curta (máx. 20 palavras), educado e gente boa. Se perguntarem quem você é: você é o Diego, o streamer que controla o Tio Julius nas batalhas.${bat.ativa ? ' Estão numa batalha agora: rapidinho.' : ''}`, 70, PERSONA_DIEGO);
  if (!txt) txt = sorteia([`Opa, ${n}! Eu sou o Diego, quem controla o tio aqui. Tamo junto!`, `Salve, ${n}! Obrigado por tá aqui com a gente, Deus abençoe.`, `${n}, tô aqui, mano! Só cuidando pro tio não desligar a luz da live.`]);
  if (!new RegExp(n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(txt)) txt = n + ', ' + txt.replace(/^([A-ZÀ-Ú])/, c => c.toLowerCase());
  await diegoFala(txt, 'chat');
}
// ---------------- comentários
const INTERVALO_DANCA = 60e3; // qualquer um pode pedir dança: no máximo 1 por minuto
function itemComentario(nome, fotoUrl, texto) {
  const it = { tipo: 'comentario', nome, foto: fotoUrl, texto };
  if (RE_SALVE.test(texto)) { it.pedidoSalve = true; it.textoTela = 'pediu um salve pra alguém 👋'; }
  const fichas = sessao.prioridade.get(nome) || 0;
  if (fichas > 0) { it.vip = true; if (fichas > 1) sessao.prioridade.set(nome, fichas - 1); else sessao.prioridade.delete(nome); }
  if (/dan[cç]|dance|rebola|requebra/i.test(texto)) {
    it.pedidoDanca = true;
    if (Date.now() - sessao.ultimaDanca > INTERVALO_DANCA) { it.danca = true; sessao.ultimaDanca = Date.now(); } else it.dancouAgora = true;
  }
  return it;
}
function foto(u) {
  return u?.profilePicture?.url?.[0] || u?.profilePicture?.urls?.[0] || u?.avatarThumb?.urlList?.[0] || u?.avatarThumb?.url?.[0] || u?.avatarMedium?.urlList?.[0] || u?.avatarLarge?.urlList?.[0] || u?.profilePictureUrl || '';
}
function nomeDe(d) {
  const u = d.user || {};
  return u.nickname || u.displayId || u.uniqueId || d.nickname || d.uniqueId || '';
}
function comentarioOk(nome, texto) {
  if (!texto || texto.length < 2) return false;
  if (/https?:|www\./i.test(texto)) return false;
  if (!/[a-zà-ú0-9]/i.test(texto)) return false; // só emoji
  const k = nome + '|' + texto.toLowerCase();
  const t = sessao.vistos.get(k); if (t && Date.now() - t < 120000) return false; // repetido
  sessao.vistos.set(k, Date.now()); if (sessao.vistos.size > 500) sessao.vistos.clear();
  return true;
}

// ---------------- TikTok
// o TikTok às vezes entrega a mesma mensagem duas vezes (ex.: o mesmo presente): guarda as já vistas por 2 minutos
const vistosTT = new Map();
function repetido(d, tipo) {
  const u = d.user?.userId || d.user?.uniqueId || '';
  const id = d.common?.msgId && String(d.common.msgId) !== '0' ? tipo + ':' + d.common.msgId : null;
  const chave2 = tipo === 'gift' ? 'gift:' + u + ':' + (d.giftId || '') + ':' + (d.groupId || d.logId || '') + ':' + (d.repeatCount || 1) : null;
  const agora = Date.now();
  if ((id && vistosTT.has(id)) || (chave2 && d.groupId && String(d.groupId) !== '0' && vistosTT.has(chave2))) return true;
  if (id) vistosTT.set(id, agora); if (chave2) vistosTT.set(chave2, agora);
  if (vistosTT.size > 2000) for (const [k, t] of vistosTT) if (agora - t > 120e3) vistosTT.delete(k);
  return false;
}

// ---------------- TikTok
let live = null, liveUser = '', meuRoomId = '', ultimoEvento = Date.now(), reconTimer = null;
function reconectar(motivo, espera = 15000) {
  if (reconTimer) return;
  const u = liveUser; if (!u) return;
  console.log('Reconectando na live (' + motivo + ') em', espera / 1000, 's');
  io.emit('status', { texto: 'Procurando a live de novo…' });
  reconTimer = setTimeout(() => { reconTimer = null; conexGen++; conectandoUser = ''; try { live?.disconnect(); } catch { } live = null; liveUser = ''; ultimoEvento = Date.now(); conectar(u); }, espera);
}
setInterval(() => { if (live && liveUser && !conectandoUser && !reconTimer && io.engine.clientsCount && Date.now() - ultimoEvento > 180e3) reconectar('3 min sem sinal da live', 1000); }, 30000);

// quem sou eu na batalha: o apresentador cuja sala é a da live conectada (ou cujo @ é o da live)
function souEu(id, user) {
  if (bat.meuId && String(id) === bat.meuId) return true;
  if (user && ((meuRoomId && String(user.roomId) === meuRoomId) || (user.displayId && user.displayId.toLowerCase() === liveUser.toLowerCase()))) { bat.meuId = String(id); return true; }
  return false;
}
function anfitrioes(d) {
  const lista = [];
  for (const [k, v] of entradas(d.anchorsInfo)) { const u = v?.user || {}; lista.push({ id: String(k || u.userId), nome: u.nickName || u.displayId || '', arroba: u.displayId || '', user: u }); }
  return lista;
}
// pontos de cada lado (a sua sala x a maior das outras)
function lePlacar(armies) {
  let eu = null, eles = 0;
  for (const [k, v] of entradas(armies)) {
    const id = String(v?.anchorIdStr || k), pts = Number(v?.hostscore || 0);
    if (souEu(id)) eu = pts; else eles = Math.max(eles, pts);
  }
  return eu === null ? null : { eu, eles };
}
function eventoBatalha(d) {
  const action = d.action, status = d.battleSettings?.status;
  const ids = anfitrioes(d);
  for (const a of ids) souEu(a.id, a.user);
  const oponentes = ids.filter(a => a.id !== bat.meuId).map(a => ({ nome: a.nome, arroba: a.arroba }));
  console.log('Evento de batalha: ação', action, '| status', status, '| apresentadores:', ids.map(a => a.arroba || a.nome).join(', '), '| eu:', bat.meuId || '?');
  const fim = ehEnum(action, 5, 'FINISH') || ehEnum(action, 6, 'LINK_MIC_BATTLE_BATTLE_ACTION_CUT_SHORT') || ehEnum(status, 2, 'BATTLE_FINISHED');
  const saiu = ehEnum(action, 11, 'LEAVE_LINKMIC') || ehEnum(action, 3, 'CANCEL');
  if (fim) {
    let r = null;
    for (const [k, v] of entradas(d.battleResult)) if (souEu(String(v?.userId || k))) r = ehEnum(v.result, 0, 'WIN') ? 'ganhou' : ehEnum(v.result, 1, 'LOSE') ? 'perdeu' : ehEnum(v.result, 2, 'DRAW') ? 'empate' : null;
    const p = lePlacar(d.armies); if (p) { bat.eu = p.eu; bat.eles = p.eles; }
    if (!bat.ativa && bat.id !== d.battleId) { bat.oponentes = oponentes; } // fim de uma batalha que a gente não viu começar
    if (bat.ativa) terminaBatalha(r);
    return;
  }
  if (saiu) { if (bat.ativa) { console.log('Saiu da batalha antes do fim'); bat.ativa = false; avisaTelas(); } return; }
  const comecou = ehEnum(action, 4, 'OPEN') || ehEnum(action, 7, 'ACCEPT') || ehEnum(status, 1, 'BATTLE_STARTED');
  if (comecou && oponentes.length) {
    const s = d.battleSettings || {}, ini = Number(s.startTimeMs || 0), dur = Number(s.duration || 0);
    const fimEm = Number(s.endTimeMs || 0) || (ini && dur ? ini + dur * 1000 : 0) || Date.now() + 5 * 60e3;
    iniciaBatalha({ id: d.battleId, oponentes, fimEm: fimEm > Date.now() ? fimEm : Date.now() + 5 * 60e3 });
    const p = lePlacar(d.armies); if (p) atualizaPlacar(p.eu, p.eles);
  }
}
function eventoPontos(d) {
  const p = lePlacar(d.armies);
  if (!p) return;
  if (!bat.ativa && ehEnum(d.triggerReason, 1, 'SCORE_UPDATE') && bat.id !== d.battleId) iniciaBatalha({ id: d.battleId, oponentes: [], fimEm: Number(d.battleSettings?.endTimeMs || 0) || 0 }); // pontos chegando sem o aviso de começo
  atualizaPlacar(p.eu, p.eles);
  if (ehEnum(d.triggerReason, 2, 'BATTLE_END')) terminaBatalha();
}

let conexGen = 0, retryTimer = null, conectandoUser = '';
async function conectar(usuario) {
  if (!usuario) return;
  if (live && liveUser === usuario && Date.now() - ultimoEvento < 90e3) return;
  if (conectandoUser === usuario) return;
  clearTimeout(retryTimer); retryTimer = null;
  const gen = ++conexGen;
  try { live?.disconnect(); } catch { }
  liveUser = usuario; conectandoUser = usuario;
  const opts = { processInitialData: false };
  if (EULER_API_KEY) opts.signApiKey = EULER_API_KEY;
  live = new TikTokLiveConnection(usuario, opts);
  const esta = live;
  live.on(WebcastEvent.CHAT, (d) => {
    if (live !== esta || repetido(d, 'chat')) return;
    const nome = nomeDe(d), texto = (d.content ?? d.comment ?? '').trim();
    console.log('Comentário:', nome, '→', texto);
    if (!comentarioOk(nome, texto)) return;
    if (Date.now() - (sessao.respondidos.get(nome) || 0) < 20000 || sessao.fila.some(i => i.nome === nome && i.tipo === 'comentario')) return;
    enfileira(paraDiego(nome, texto) ? { tipo: 'diego', nome, foto: foto(d.user), texto } : itemComentario(nome, foto(d.user), texto));
  });
  live.on(WebcastEvent.GIFT, (d) => {
    if (live !== esta) return;
    const tipoP = d.giftType ?? d.giftDetails?.giftType ?? d.gift?.type;
    if (tipoP === 1 && !d.repeatEnd) return; // sequência ainda em andamento
    if (repetido(d, 'gift')) return;
    const nome = nomeDe(d);
    const giftName = d.giftDetails?.giftName || d.gift?.name || d.extendedGiftInfo?.name || 'presente';
    const gImg = d.giftDetails?.giftImage?.url?.[0] || d.giftDetails?.giftImage?.urlList?.[0] || d.giftDetails?.giftImage?.url_list?.[0] || d.gift?.image?.url_list?.[0] || d.gift?.image?.urlList?.[0] || d.giftPictureUrl || '';
    console.log('Agrado:', nome, '→', giftName);
    sessao.prioridade.set(nome, Math.min(5, (sessao.prioridade.get(nome) || 0) + 1));
    const qtd = Math.max(1, Number(d.repeatCount || d.comboCount || 1));
    const moedas = Number(d.gift?.diamondCount || d.giftDetails?.diamondCount || d.extendedGiftInfo?.diamond_count || valorDosPresentes.get(String(d.giftId)) || 0);
    const valor = (moedas || 1) * qtd, nivel = nivelPresente(valor);
    console.log('  ', qtd, 'x', moedas, 'moedas =', valor, '→', nivel.toUpperCase());
    // quem foi agradecido há menos de 60 s e manda outro agradinho pequeno: não agradece de novo (na batalha chovem agrados)
    if (nivel === 'pequeno' && Date.now() - (AGRADECIDO.get(nome) || 0) < 60e3) return;
    enfileira({ tipo: 'presente', nome, arroba: d.user?.displayId || d.user?.uniqueId || '', foto: foto(d.user), texto: giftName + (qtd > 1 ? ' x' + qtd : ''), giftImg: gImg ? '/foto?u=' + encodeURIComponent(gImg) : '', valor, qtd, nivel, tamanho: nivel === 'medio' ? 'medio' : 'pequeno' });
  });
  live.on(WebcastEvent.FOLLOW, (d) => { if (live !== esta || repetido(d, 'follow')) return; const nome = nomeDe(d); if (nome) io.emit('seguiu', { nome, foto: foto(d.user) }); });
  live.on(WebcastEvent.MEMBER, (d) => {
    if (live !== esta || bat.ativa) return; // na batalha não dá boas-vindas (tem coisa demais acontecendo)
    if (Date.now() - sessao.ultimaChegada < 60000 || sessao.fila.length) return;
    const nome = nomeDe(d); if (!nome) return;
    sessao.ultimaChegada = Date.now();
    enfileira({ tipo: 'chegada', nome, foto: foto(d.user), texto: '' });
  });
  // BATALHA
  live.on(WebcastEvent.LINK_MIC_BATTLE, (d) => { if (live !== esta) return; try { eventoBatalha(d); } catch (e) { console.log('Erro lendo a batalha:', e.message); } });
  live.on(WebcastEvent.LINK_MIC_ARMIES, (d) => { if (live !== esta) return; try { eventoPontos(d); } catch (e) { console.log('Erro lendo os pontos:', e.message); } });
  const sinal = () => { ultimoEvento = Date.now(); };
  for (const ev of [WebcastEvent.CHAT, WebcastEvent.GIFT, WebcastEvent.MEMBER, WebcastEvent.LIKE, WebcastEvent.ROOM_USER, WebcastEvent.FOLLOW, WebcastEvent.SOCIAL, WebcastEvent.LINK_MIC_ARMIES]) if (ev) live.on(ev, sinal);
  live.on(WebcastEvent.STREAM_END, () => { if (live !== esta) return; console.log('A live terminou'); if (bat.ativa) { bat.ativa = false; avisaTelas(); } reconectar('a live terminou', 20000); });
  live.on(ControlEvent.DISCONNECTED, () => { if (live !== esta) return; console.log('Desconectado da live'); reconectar('conexão caiu', 20000); });
  try {
    const st = await Promise.race([live.connect(), new Promise((_, rej) => setTimeout(() => rej(new Error('demorou demais para conectar (40 s)')), 40000))]);
    conectandoUser = '';
    if (gen !== conexGen) { try { esta.disconnect(); } catch { } return; }
    meuRoomId = String(st?.roomId || esta.roomId || ''); bat.meuId = String(esta.roomInfo?.owner?.id_str || esta.roomInfo?.owner?.id || esta.roomInfo?.owner_user_id || '') || '';
    io.emit('status', { texto: `Conectado na live de @${usuario}`, ok: true });
    // lista de TODOS os agrados da live com o valor de cada um (se o TikTok não mandar o valor junto, usa esta)
    esta.fetchAvailableGifts?.().then((lista) => { const arr = Array.isArray(lista) ? lista : lista?.gifts || lista?.data?.gifts || []; for (const g of arr) if (g?.id) valorDosPresentes.set(String(g.id), Number(g.diamond_count ?? g.diamondCount ?? 0)); console.log('Lista de agrados carregada:', valorDosPresentes.size, 'tipos'); }).catch(e => console.log('Não baixei a lista de agrados:', e.message));
    ultimoEvento = Date.now();
    console.log('Conectado na live', usuario, 'sala', meuRoomId, '| meu id', bat.meuId || '(descubro na batalha)');
  } catch (e) {
    conectandoUser = '';
    try { esta.disconnect(); } catch { }
    if (gen !== conexGen) return;
    console.log('Erro ao conectar:', e.message);
    sessao.ultimoErro = new Date().toISOString().slice(11, 19) + ' ' + e.message;
    io.emit('status', { texto: `Não consegui conectar em @${usuario} (a live está aberta?). Tentando de novo em 30 s…` });
    live = null; const u = usuario; liveUser = '';
    retryTimer = setTimeout(() => { retryTimer = null; conectar(u); }, 30000);
  }
}

// ---------------- telas do jogo
// só UMA tela fala em voz alta (a da transmissão); as outras ficam mudas (sem eco)
let telaVoz = null;
function defineVoz(id) { telaVoz = id; for (const [sid, so] of io.sockets.sockets) so.emit('papel', { voz: sid === telaVoz }); }
const TESTE_COMENT = [['maria_lu', 'Oi tio Julius! Que quarto é esse?'], ['joaozinho77', 'Tio, por que você não compra um computador?'], ['bia_santos', 'Esse telefone ainda funciona?'], ['carlos.ff', 'Dança aí tio!'], ['ana_paula', 'Boa noite tio, tudo bem?'], ['rafa_gamer', 'Tio, qual sua novela favorita?']];
let kTeste = 0;
io.on('connection', (s) => {
  s.emit('batalha', estadoBatalha());
  s.on('disconnect', () => {
    if (telaVoz !== s.id) return;
    const outra = [...io.sockets.sockets.values()].find(x => x.id !== s.id && x.data.iniciou && !x.data.teste) || [...io.sockets.sockets.values()].find(x => x.id !== s.id && x.data.iniciou);
    defineVoz(outra ? outra.id : null);
  });
  s.on('iniciar', ({ usuario, voz, teste }) => {
    s.data.iniciou = true; s.data.teste = !!teste;
    const vozAtual = telaVoz && io.sockets.sockets.get(telaVoz);
    if (!teste || !vozAtual || vozAtual.data.teste) defineVoz(s.id); else s.emit('papel', { voz: false });
    if (voz) sessao.voz = String(voz).trim();
    s.emit('status', { texto: `Voz: ${sessao.voz && FISH_API_KEY ? 'Fish Audio' : 'Microsoft (grátis)'} · Respostas: ${OPENAI_API_KEY ? 'OpenAI' : GEMINI_API_KEY ? 'Gemini' : 'frases prontas'}`, ok: true });
    sessao.pendentes = 0;
    if (!teste && usuario) conectar(String(usuario).replace(/^@/, '').trim());
    if (teste) s.emit('status', { texto: 'Modo teste: use os botões', ok: true });
  });
  s.on('log', (t) => console.log('Tela do jogo:', String(t).slice(0, 200)));
  // botões do modo teste (não funcionam com a live ligada, pra nada de teste aparecer na live)
  s.on('teste', (o) => {
    if (live && liveUser && Date.now() - ultimoEvento < 90e3) return s.emit('status', { texto: 'A live está ligada: os testes ficam desligados', ok: false });
    if (Date.now() - (s.data.ultTeste || 0) < 800) return; s.data.ultTeste = Date.now();
    const q = String(o || '');
    if (q === 'comentario') { const [n, t] = TESTE_COMENT[kTeste++ % TESTE_COMENT.length]; enfileira(itemComentario(n, '', t)); }
    else if (q === 'diego_chat') { if (Math.random() < .5) diegoFala(daPilha('puxaDiego', PUXA_DIEGO), 'puxa'); else enfileira({ tipo: 'diego', nome: 'lucas_gamer', foto: '', texto: 'Diego, quem é você?' }); }
    else if (q === 'danca') { sessao.ultimaDanca = 0; enfileira(itemComentario('dancinha_' + Math.floor(Math.random() * 90 + 10), '', 'dança aí tio!')); }
    else if (q === 'presente') enfileira({ tipo: 'presente', nome: 'bia_santos', foto: '', texto: 'Rose', valor: 3, qtd: 3, nivel: 'pequeno', tamanho: 'pequeno', giftImg: 'img/coracao.png' });
    else if (q.startsWith('ag_')) { const [nivel, valor, qtd, nome] = { ag_pequenos: ['pequeno', 1, 1, ''], ag_medio: ['medio', 30, 1, 'caio_rei'], ag_grande: ['grande', 299, 1, 'dona_neide'], ag_lendario: ['lendario', 2999, 1, 'patrao_do_pix'], ag_absurdo: ['absurdo', 44999, 1, 'milionario_23'] }[q] || [];
      if (!nivel) return;
      if (nivel === 'pequeno') { for (const n of ['ana_paula', 'bruno.s', 'carla22', 'davi_lima']) enfileira({ tipo: 'presente', nome: n, foto: '', texto: 'Rose', valor: 1, qtd: 1, nivel, tamanho: 'pequeno', giftImg: 'img/coracao.png' }); }
      else enfileira({ tipo: 'presente', nome, foto: '', texto: 'presente', valor, qtd, nivel, tamanho: 'pequeno', giftImg: nivel === 'medio' ? 'img/dino.png' : 'img/capivara.png' }); }
    else if (q === 'boxe') { if (bat.ativa) enfileiraBatalha('boxe'); else enfileira({ tipo: 'monologo', nome: '', texto: daPilha('boxe', BOXE), boxe: true }); }
    else if (q === 'tosse') enfileira({ tipo: 'monologo', nome: '', texto: daPilha('tosse', TOSSE), tosse: true });
    else if (q === 'sozinho') { sessao.ultimaDancaSozinho = 0; sessao.ultimaFala = 0; }
    else if (q === 'b_inicio') { bat.ativa = false; iniciaBatalha({ id: 'teste' + Date.now(), oponentes: [{ nome: 'Rainha do Pix', arroba: 'rainhadopix' }], fimEm: Date.now() + 5 * 60e3, teste: true }); }
    else if (bat.ativa && q === 'b_perdendo') { bat.ultimaVirada = 0; bat.inicio = 0; atualizaPlacar(bat.eu, Math.max(bat.eu, bat.eles) + 350); }
    else if (bat.ativa && q === 'b_ganhando') { bat.ultimaVirada = 0; bat.inicio = 0; atualizaPlacar(Math.max(bat.eu, bat.eles) + 500, bat.eles); }
    else if (bat.ativa && q === 'b_provoca') enfileiraBatalha('provoca');
    else if (bat.ativa && q === 'b_final') { bat.fimEm = Date.now() + 22e3; bat.avisouFinal = false; avisaTelas(); }
    else if (bat.ativa && q === 'b_ganhou') { bat.eu = bat.eles + 100; terminaBatalha('ganhou'); }
    else if (bat.ativa && q === 'b_perdeu') { bat.eles = bat.eu + 100; terminaBatalha('perdeu'); }
    else if (q.startsWith('b_')) s.emit('status', { texto: 'Comece uma batalha de teste primeiro', ok: false });
  });
  s.on('tocou', () => { if (telaVoz && s.id !== telaVoz) return; sessao.pendentes = Math.max(0, sessao.pendentes - 1); sessao.ultimoTocou = Date.now(); processa(); });
});

http.listen(PORT, () => console.log('Julius em Batalha no ar na porta', PORT));
