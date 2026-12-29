// Streamer Diego na bolinha do canto de cima (estilo webcam), com só duas fotos: olho aberto e piscando.
// Respira devagar, mexe a cabeça como gente (igual ao Chico do Luga), pisca, as luzinhas do fone piscam,
// e quando fala a parte de baixo da máscara (queixo/boca) mexe devagarzinho com a voz.
const FOTOS = ['aberto', 'fechado'];
const url = (n, suf = '') => `url(img/diego_${n}${suf}.webp)`;
for (const n of FOTOS) for (const suf of ['', '_luz', '_apaga']) { const im = new Image(); im.src = `img/diego_${n}${suf}.webp`; }
function poeLuzes(camada) {
  const on = document.createElement('i'), off = document.createElement('i');
  on.className = 'st-luz on'; off.className = 'st-luz off'; camada.append(on, off);
  return { on, off };
}
function trocaFoto(camada, luz, n) {
  camada.style.backgroundImage = url(n);
  luz.on.style.backgroundImage = url(n, '_luz'); luz.off.style.backgroundImage = url(n, '_apaga');
}

export function criaStreamer({ ativo = true, leve = false, ultra = false } = {}) {
  const el = document.getElementById('streamer'), nome = document.getElementById('st-nome');
  if (!el || !ativo) return { anima() {}, reage() {}, fala() {}, ativo: false };
  el.style.display = 'block'; if (nome) nome.style.display = 'flex';
  const corpo = el.querySelector('#st-corpo'), cab = el.querySelector('#st-cabeca'), boca = el.querySelector('#st-boca');
  const camadas = [corpo, cab, boca], luzes = new Map(camadas.map(c => [c, poeLuzes(c)]));
  for (const c of camadas) trocaFoto(c, luzes.get(c), 'aberto');
  const pisca = { prox: 2 + Math.random() * 3, ate: 0, dupla: false, fechado: false };
  const gesto = { prox: 3, tipo: null, t: 0, dur: 2, dir: 1 };
  let ult = 0, falando = false, nivel = 0, queixo = 0, jogo = 0;

  function fala(on) { falando = !!on; }
  function reage() {} // (as caretas saíram: agora ele só tem o olho aberto e o piscar)

  let ultCss = 0;
  if (leve) el.classList.add('leve');
  function anima(t, { dx = 0, dz = 0, jogando = false, nivelVoz = 0 } = {}) {
    if (leve && t - ultCss < 1 / (ultra ? 10 : 15)) return; // modo leve: a bolinha mexe 15 vezes por segundo (gasta bem menos)
    ultCss = t;
    const dt = Math.min(.1, t - (ult || t)); ult = t;
    jogo += ((jogando ? 1 : 0) - jogo) * Math.min(1, dt * 3);
    // voz: sobe e desce devagar (boca humana, nada de boneco de ventríloquo)
    const alvo = falando ? (nivelVoz > 0 ? Math.min(1, Math.max(.15, nivelVoz)) : .55) : 0;
    nivel += (alvo - nivel) * Math.min(1, dt * 6);
    const silaba = falando ? (Math.sin(t * 7.3) * .5 + .5) * (Math.sin(t * 2.9) * .3 + .7) : 0; // ritmo de fala por baixo da máscara
    queixo += ((falando ? nivel * (.45 + .55 * silaba) : 0) - queixo) * Math.min(1, dt * 7);

    // gestos de gente parada na frente da câmera (os mesmos do Chico)
    gesto.prox -= dt;
    if (gesto.prox <= 0 && !gesto.tipo) {
      const tipos = ['olha', 'olha', 'inclina', 'acena', 'ajeita'];
      gesto.tipo = tipos[Math.floor(Math.random() * tipos.length)]; gesto.t = 0;
      gesto.dir = Math.random() < .5 ? -1 : 1; gesto.dur = 1.8 + Math.random() * 1.8; gesto.prox = 4 + Math.random() * 5;
    }
    let gx = 0, gy = 0, gr = 0, cr = 0;
    if (gesto.tipo) {
      gesto.t += dt; const k = Math.min(1, gesto.t / gesto.dur), env = Math.sin(Math.PI * k);
      if (gesto.tipo === 'olha') { gx = gesto.dir * 1.2 * env; gr = gesto.dir * 1.0 * env; }
      else if (gesto.tipo === 'inclina') gr = gesto.dir * 2.4 * env;
      else if (gesto.tipo === 'acena') gy = Math.max(0, Math.sin(k * Math.PI * 4)) * .9 * (1 - k);
      else if (gesto.tipo === 'ajeita') { cr = gesto.dir * .7 * env; gy = -.5 * env; }
      if (k >= 1) gesto.tipo = null;
    }
    // jogando com o Julius (W/A/S/D): a cabeça acompanha de leve o lado que ele anda
    gx += dx * 1.2 * jogo; gr += dx * 1.6 * jogo; gy += (.5 + dz * .4) * jogo;
    const quieto = Math.sin(t * .4) * .6 + Math.sin(t * 1.05) * .25;
    const fl = falando ? Math.sin(t * 2.2) * .8 * Math.min(1, nivel + .2) : 0, acenoFala = falando ? Math.sin(t * 2.9) * .35 * nivel : 0;
    // respiração lenta (~5 s por respiração) + leve balanço do corpo na cadeira
    const resp = (Math.sin(t * 1.25) + 1) / 2, balanco = Math.sin(t * .33) * .4 + cr;
    corpo.style.transform = `rotate(${balanco.toFixed(2)}deg) scale(${(1 + resp * .008).toFixed(4)}, ${(1 + resp * .02).toFixed(4)})`;
    cab.style.transform = `translate(${(gx + Math.sin(t * .29) * .45 + balanco * .9).toFixed(2)}%, ${(-resp * 1.2 + gy + acenoFala).toFixed(2)}%) rotate(${(quieto + fl + gr + balanco * .6).toFixed(2)}deg)`;
    // boca: o queixo desce um tiquinho e a máscara estica junto (dentro da cabeça, então acompanha ela)
    boca.style.transform = `translateY(${(queixo * 2.3).toFixed(2)}%) scaleY(${(1 + queixo * .04).toFixed(4)})`;
    // piscar (às vezes duas vezes seguidas)
    if (t > pisca.prox) { pisca.ate = t + .14; pisca.prox = pisca.dupla ? t + .3 : t + 2.5 + Math.random() * 4; pisca.dupla = !pisca.dupla && Math.random() < .2; }
    const fecha = t < pisca.ate;
    if (fecha !== pisca.fechado) { pisca.fechado = fecha; trocaFoto(cab, luzes.get(cab), fecha ? 'fechado' : 'aberto'); }
    // luzinhas do fone: piscam a cada 2 segundos (1 s acesas, 1 s apagadas); falando, brilham um pouco mais
    const fase = (t % 2) / 2, rampa = .04;
    const acesa = fase < .5 ? Math.min(1, fase / rampa) : Math.max(0, 1 - (fase - .5) / rampa);
    const oOn = (acesa * (.35 + Math.min(1, nivel) * .35)).toFixed(2), oOff = (1 - acesa).toFixed(2);
    for (const l of luzes.values()) { l.on.style.opacity = oOn; l.off.style.opacity = oOff; }
  }
  return { anima, reage, fala, ativo: true };
}
