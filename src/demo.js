// Versão de demonstração: roda tudo no navegador, sem servidor, com as falas prontas e a voz do próprio navegador.
// Serve só para ver o visual e as reações. Na live de verdade quem decide as falas é o servidor (com IA e voz do Fish).
import { MONOLOGOS, TOSSE, BOXE, CHAMA_DANCA, BATALHA_PRONTA, AGRADO_BATALHA, AGRADO_NORMAL } from '../falas-quarto.js';
import FRASES from '../frases.js';
import { AGRADECE_DIEGO, AGRADECE_DIEGO_VARIOS, REACOES_DIEGO, PUXA_DIEGO } from '../diego.js';

const pilhas = {};
function daPilha(k, l) { let p = pilhas[k]; if (!p || !p.length) p = pilhas[k] = l.map((_, i) => i).sort(() => Math.random() - .5); return l[p.shift()]; }
const juntaNomes = (l) => l.length <= 1 ? l.join('') : l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1];

// comentários de exemplo (o comentário não aparece na tela: ele responde chamando pelo nome)
const COMENT = [
  ['Maria', 'Oi, Maria! Tô aqui no meu quarto, sentadinho, esperando aparecer alguém pra batalha. E você, tudo certo?', 'Ufa! Oi, Maria! Tô me aventurando em batalha dessa vez! Você é do meu time, né? Tep tep na telinha!'],
  ['João', 'João, computador pra quê? A máquina de escrever não gasta luz. E tô aqui esperando o oponente da batalha chegar!', 'João, computador?! Agora não, rapaz, tô na batalha! A máquina de escrever não trava e eu não posso perder!'],
  ['Bia', 'Bia, esse telefone funciona sim! Tô até esperando ele tocar com alguém querendo batalhar.', 'Bia, o telefone funciona, mas agora só atendo depois da batalha! Ufa! Bora, time!'],
  ['Ana', 'Boa noite, Ana! Que bom te ver! Fica aí que já já começa a batalha, tô só esperando o adversário.', 'Boa noite, Ana! Chegou na hora certa: batalha rolando! Ativa o tep tep aí!'],
];
export function criaDemo({ receberFala, atualizaBatalha, setStatus }) {
  const bat = { ativa: false, oponente: '', eu: 0, eles: 0, estado: 'empate', fimEm: 0 };
  let kc = 0, ultimaDiva = 0, ultimaDanca = 0, timerFinal = null;
  const diego = (resposta, sub) => fala({ tipo: 'streamer', sub, nome: 'Diego', resposta });
  const fala = (f) => receberFala({ id: Math.random().toString(36).slice(2), audio: null, batalha: { ...bat }, ...f });
  const op = () => 'Rainha';
  const batalha = (sub, acao) => fala({ tipo: 'batalha', sub, acao, resposta: daPilha('bp_' + sub, BATALHA_PRONTA[sub])(op()) });
  const placar = (eu, eles) => {
    bat.eu = eu; bat.eles = eles; const antes = bat.estado;
    bat.estado = eu > eles ? 'ganhando' : eles > eu ? 'perdendo' : 'empate';
    atualizaBatalha({ ...bat });
    if (bat.estado === antes) return;
    const pode = Date.now() - ultimaDiva > 60e3;
    if (bat.estado === 'perdendo') { if (pode) { ultimaDiva = Date.now(); batalha('perdendo', 'diva'); } else batalha('perdendo2', 'danca'); }
    else if (bat.estado === 'ganhando') batalha('ganhando', 'danca');
  };
  const fim = (r) => { if (!bat.ativa) return; bat.ativa = false; clearTimeout(timerFinal); atualizaBatalha({ ...bat }); batalha(r, r === 'perdeu' ? 'diva' : r === 'ganhou' ? 'danca' : null); if (r === 'perdeu') ultimaDiva = Date.now(); };
  const agrado = (nivel, nomes, qtd = 1) => {
    const q = qtd > 1 ? `${qtd} de uma vez` : '';
    let resposta, acao = null;
    if (bat.ativa) resposta = nivel === 'pequeno' ? daPilha('abp', AGRADO_BATALHA.pequeno)(juntaNomes(nomes)) : daPilha('ab' + nivel, AGRADO_BATALHA[nivel])(nomes[0], q);
    else if (AGRADO_NORMAL[nivel]) resposta = daPilha('an' + nivel, AGRADO_NORMAL[nivel])(nomes[0], q);
    else resposta = `${daPilha('frases', FRASES)} Valeu, ${juntaNomes(nomes)}!`;
    if (nivel === 'lendario' || nivel === 'absurdo') { acao = 'diva'; ultimaDiva = Date.now(); } else if (nivel === 'grande') acao = 'danca';
    if (bat.ativa) { bat.eu += { pequeno: 4, medio: 30, grande: 299, lendario: 2999, absurdo: 44999 }[nivel]; placar(bat.eu, bat.eles); }
    // o balão do agrado só aparece com a foto e o nome de UMA pessoa
    fala({ tipo: 'presente', nome: nomes[0].toLowerCase() + '_live', qtd, presenteImg: EMOJI[nivel], resposta, acao });
    // o Diego agradece logo depois do tio, abençoando
    const ns = nomes.slice(0, 3);
    diego(ns.length > 1 ? daPilha('dav', AGRADECE_DIEGO_VARIOS)(juntaNomes(ns)) : daPilha('da', AGRADECE_DIEGO)(ns[0]), 'agradece');
  };
  const cmds = {
    comentario: () => { const [n, normal, emBat] = COMENT[kc++ % COMENT.length]; fala({ tipo: 'comentario', nome: n, resposta: bat.ativa ? emBat : normal }); if (kc % 3 === 0) diego(daPilha('dr', REACOES_DIEGO), 'comenta'); },
    diego_chat: () => diego(daPilha('dp', PUXA_DIEGO), 'puxa'),
    danca: () => { const ok = Date.now() - ultimaDanca > 60e3; if (ok) ultimaDanca = Date.now(); fala({ tipo: 'comentario', nome: 'Caio', acao: ok ? 'danca' : null, resposta: ok ? 'Dançar pra você, Caio? Bora! Essa é especialmente pra você!' : 'Calma, Caio! Acabei de dançar, deixa eu recuperar o fôlego e economizar a sola do chinelo.' }); },
    sozinho: () => fala({ tipo: 'monologo', acao: 'danca', resposta: daPilha('cd', CHAMA_DANCA) }),
    monologo: () => fala({ tipo: 'monologo', resposta: daPilha('mono', MONOLOGOS) }),
    tosse: () => fala({ tipo: 'monologo', acao: 'tosse', resposta: daPilha('tosse', TOSSE) }),
    boxe: () => bat.ativa ? batalha('boxe', 'boxe') : fala({ tipo: 'monologo', acao: 'boxe', resposta: daPilha('boxe', BOXE) }),
    presente: () => agrado('pequeno', ['Bia'], 3),
    ag_pequenos: () => agrado('pequeno', ['Ana', 'Bruno', 'Carla', 'Davi']),
    ag_medio: () => agrado('medio', ['Caio']),
    ag_grande: () => agrado('grande', ['Neide']),
    ag_lendario: () => agrado('lendario', ['Patrão']),
    ag_absurdo: () => agrado('absurdo', ['Milionário']),
    b_inicio: () => { Object.assign(bat, { ativa: true, oponente: 'Rainha do Pix', eu: 0, eles: 0, estado: 'empate', fimEm: Date.now() + 300e3 }); atualizaBatalha({ ...bat }); batalha('inicio', 'levanta'); },
    b_perdendo: () => bat.ativa && placar(bat.eu, Math.max(bat.eu, bat.eles) + 350),
    b_ganhando: () => bat.ativa && placar(Math.max(bat.eu, bat.eles) + 500, bat.eles),
    b_provoca: () => bat.ativa && batalha('provoca'),
    b_final: () => bat.ativa && batalha('final'),
    b_ganhou: () => fim('ganhou'),
    b_perdeu: () => fim('perdeu'),
  };
  // fala sozinho de vez em quando, como na live
  let ultima = Date.now();
  let nm = 0; setInterval(() => { if (Date.now() - ultima > 40e3 && !bat.ativa) { ultima = Date.now(); (++nm % 3 === 0 ? cmds.boxe : nm % 5 === 0 ? cmds.tosse : cmds.monologo)(); } }, 5000);
  return {
    connected: true,
    emit(ev, cmd) {
      if (ev !== 'teste') return;
      ultima = Date.now();
      if (cmd.startsWith('b_') && cmd !== 'b_inicio' && !bat.ativa) return setStatus('Comece uma batalha primeiro', false);
      cmds[cmd]?.();
    },
  };
}
// figurinha do agrado no balão (na demonstração, sem as imagens do TikTok)
const svg = (e) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><text x="32" y="48" font-size="46" text-anchor="middle">${e}</text></svg>`);
const EMOJI = { pequeno: svg('🌹'), medio: svg('🍩'), grande: svg('🦁'), lendario: svg('👑'), absurdo: svg('🌌') };
