// Streamer na bolinha do canto de cima (estilo webcam): pisca, respira, mexe a cabeça,
// troca de expressão conforme o que acontece na live e mexe a cabeça junto quando "joga" com o Julius (W/A/S/D).
const EXPR = ['aberto', 'fechado', 'focado', 'focado_fechado', 'sorriso', 'bravo', 'surpreso', 'desconfiado'];
const url = (n) => `url(img/streamer_${n}.webp)`;
for (const n of EXPR) for (const suf of ['', '_luz', '_apaga']) { const im = new Image(); im.src = `img/streamer_${n}${suf}.webp`; }
// cada camada (corpo e as duas cabeças) leva por cima as luzinhas do fone daquela foto: acesa (brilho) e apagada
function poeLuzes(camada) {
  const on = document.createElement('i'), off = document.createElement('i');
  on.className = 'st-luz on'; off.className = 'st-luz off'; camada.append(on, off);
  return { on, off };
}
function trocaFoto(camada, luz, n) {
  camada.style.backgroundImage = url(n);
  luz.on.style.backgroundImage = `url(img/streamer_${n}_luz.webp)`; luz.off.style.backgroundImage = `url(img/streamer_${n}_apaga.webp)`;
}

export function criaStreamer({ ativo = true } = {}) {
  const el = document.getElementById('streamer'), nome = document.getElementById('st-nome');
  if (!el || !ativo) return { anima() {}, reage() {}, fala() {}, ativo: false };
  el.style.display = 'block'; if (nome) nome.style.display = 'flex';
  const corpo = el.querySelector('#st-corpo'), cabA = el.querySelector('#st-cabeca'), cabB = el.querySelector('#st-cabeca2');
  const luzes = new Map([[corpo, poeLuzes(corpo)], [cabA, poeLuzes(cabA)], [cabB, poeLuzes(cabB)]]);
  for (const c of [corpo, cabA, cabB]) trocaFoto(c, luzes.get(c), 'focado');
  let expr = 'focado', base = 'focado', exprAte = 0, frente = cabA, atras = cabB, piscando = false;
  const pisca = { prox: 2 + Math.random() * 3, ate: 0, dupla: false };
  const gesto = { prox: 3, tipo: null, t: 0, dur: 2, dir: 1 };
  let ult = 0, falando = false, nivel = 0, jogo = 0;
  const olhadinha = { prox: 10 + Math.random() * 8, ate: 0 };

  let corpoAtual = 'focado';
  function mostra(n, instantaneo) { // troca a foto da cabeça com um esmaecido rápido (o piscar é instantâneo)
    const c = /focado/.test(n) ? 'focado' : 'aberto'; // o corpo/fundo acompanha o grupo de fotos (jogando ou olhando pra câmera)
    if (c !== corpoAtual) { corpoAtual = c; trocaFoto(corpo, luzes.get(corpo), c); }
    if (instantaneo) { trocaFoto(frente, luzes.get(frente), n); return; }
    trocaFoto(atras, luzes.get(atras), n); atras.style.transition = 'opacity .16s'; atras.style.opacity = 1;
    frente.style.transition = 'opacity .16s'; frente.style.opacity = 0;
    [frente, atras] = [atras, frente];
  }
  // expressão por um tempo (depois volta pro normal)
  function reage(tipo, seg = 2.4) {
    if (!EXPR.includes(tipo) || /fechado|focado/.test(tipo)) return;
    const t = performance.now() / 1000;
    if (expr === tipo) { exprAte = Math.max(exprAte, t + seg); return; }
    expr = tipo; exprAte = t + seg; piscando = false; mostra(tipo);
  }
  function fala(on) { falando = !!on; }

  // dx: direção que o Julius anda (o streamer "joga" junto); nivelVoz: 0..1 quando ele fala
  function anima(t, { dx = 0, dz = 0, jogando = false, nivelVoz = 0 } = {}) {
    const dt = Math.min(.1, t - (ult || t)); ult = t;
    jogo += ((jogando ? 1 : 0) - jogo) * Math.min(1, dt * 4);
    // quase sempre olhando pra baixo, pro Julius no jogo (foto "focado"); de vez em quando dá uma olhadinha rápida pra câmera
    if (t > olhadinha.prox) { olhadinha.ate = t + 1.4 + Math.random() * 1.2; olhadinha.prox = t + 14 + Math.random() * 14; }
    const nb = (t < olhadinha.ate && jogo < .3) ? 'aberto' : 'focado';
    if (nb !== base) { const era = expr === base; base = nb; if (era) { expr = base; piscando = false; mostra(base); } }
    if (expr !== base && t > exprAte) { expr = base; mostra(base); }
    nivel += ((falando ? Math.max(.25, nivelVoz) : 0) - nivel) * Math.min(1, dt * 10);
    gesto.prox -= dt;
    if (gesto.prox <= 0 && !gesto.tipo && jogo < .3) {
      const tipos = ['olha', 'olha', 'inclina', 'acena', 'ajeita'];
      gesto.tipo = tipos[Math.floor(Math.random() * tipos.length)]; gesto.t = 0;
      gesto.dir = Math.random() < .5 ? -1 : 1; gesto.dur = 1.6 + Math.random() * 1.6; gesto.prox = 3.5 + Math.random() * 4.5;
    }
    let gx = 0, gy = 0, gr = 0, cr = 0;
    if (gesto.tipo) {
      gesto.t += dt; const k = Math.min(1, gesto.t / gesto.dur), env = Math.sin(Math.PI * k);
      if (gesto.tipo === 'olha') { gx = gesto.dir * 1.4 * env; gr = gesto.dir * 1.2 * env; }
      else if (gesto.tipo === 'inclina') gr = gesto.dir * 3 * env;
      else if (gesto.tipo === 'acena') gy = Math.max(0, Math.sin(k * Math.PI * 4)) * 1.1 * (1 - k);
      else if (gesto.tipo === 'ajeita') { cr = gesto.dir * .8 * env; gy = -.6 * env; }
      if (k >= 1) gesto.tipo = null;
    }
    // jogando: cabeça um pouco pra frente (concentrado) e acompanhando o lado que o Julius anda
    gx += dx * 1.6 * jogo; gr += dx * 2.2 * jogo; gy += (.8 + dz * .6) * jogo;
    const quieto = Math.sin(t * .45) * .8 + Math.sin(t * 1.13) * .35, fl = falando ? Math.sin(t * 2.4) * 1.1 * Math.min(1, nivel + .2) : 0;
    const resp = (Math.sin(t * 1.55) + 1) / 2, balanco = Math.sin(t * .37) * .45 + cr;
    corpo.style.transform = `rotate(${balanco.toFixed(2)}deg) scale(${(1 + resp * .01).toFixed(4)}, ${(1 + resp * .024).toFixed(4)})`;
    const tr = `translate(${(gx + Math.sin(t * .31) * .5 + balanco * .9).toFixed(2)}%, ${(-resp * 1.5 + gy).toFixed(2)}%) rotate(${(quieto + fl + gr + balanco * .6).toFixed(2)}deg)`;
    cabA.style.transform = tr; cabB.style.transform = tr;
    // pisca de vez em quando (às vezes duas vezes seguidas), só na expressão normal
    if (t > pisca.prox) { pisca.ate = t + .13; pisca.prox = pisca.dupla ? t + .28 : t + 2.2 + Math.random() * 4; pisca.dupla = !pisca.dupla && Math.random() < .2; }
    const fecha = expr === base && t < pisca.ate;
    if (fecha !== piscando) { piscando = fecha; mostra(fecha ? (base === 'focado' ? 'focado_fechado' : 'fechado') : base, true); }
    // luzinhas do fone: piscam a cada 2 segundos (1 s acesas, 1 s apagadas, com uma rampinha); falando, brilham um pouco mais
    const fase = (t % 2) / 2, rampa = .04;
    const acesa = fase < .5 ? Math.min(1, fase / rampa) : Math.max(0, 1 - (fase - .5) / rampa);
    const oOn = (acesa * (.35 + Math.min(1, nivel) * .4)).toFixed(2), oOff = (1 - acesa).toFixed(2);
    for (const l of luzes.values()) { l.on.style.opacity = oOn; l.off.style.opacity = oOff; }
  }
  return { anima, reage, fala, ativo: true };
}
