// O quarto do Julius: estilo anos 80, tudo velho porque ele não joga nada fora.
// Quase tudo é desenhado aqui mesmo; as fotos da família e o pôster da novela vêm de public/img.
import * as THREE from 'three';

const TAU = Math.PI * 2;
function tela(w, h, desenha) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); desenha(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  t.userData.canvas = c; t.userData.g = g; return t;
}
const mat = (cor, o = {}) => new THREE.MeshStandardMaterial({ color: cor, roughness: o.r ?? .75, metalness: o.m ?? 0, ...(o.map ? { map: o.map } : {}), ...(o.emissive ? { emissive: o.emissive, emissiveIntensity: o.ei ?? 1 } : {}) });
const caixa = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
const cil = (rt, rb, h, m, seg = 20) => new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();

// ---------- texturas
function papelDeParede() {
  return tela(512, 512, (g, w, h) => {
    g.fillStyle = '#e9d3a6'; g.fillRect(0, 0, w, h);
    const faixas = ['#c98a4b', '#a0522d', '#d9a35f'];
    for (let x = 0; x < w; x += 128) {
      g.fillStyle = faixas[0]; g.fillRect(x + 10, 0, 14, h);
      g.fillStyle = faixas[1]; g.fillRect(x + 28, 0, 6, h);
      g.fillStyle = faixas[2]; g.fillRect(x + 38, 0, 10, h);
      // losangos
      for (let y = 0; y < h; y += 64) {
        g.fillStyle = 'rgba(160,82,45,.55)'; g.beginPath(); const cx = x + 92, cy = y + 32;
        g.moveTo(cx, cy - 14); g.lineTo(cx + 10, cy); g.lineTo(cx, cy + 14); g.lineTo(cx - 10, cy); g.closePath(); g.fill();
      }
    }
    // manchinhas de tempo
    for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(120,80,40,${.03 + rnd() * .05})`; g.beginPath(); g.arc(rnd() * w, rnd() * h, 4 + rnd() * 26, 0, TAU); g.fill(); }
  });
}
function assoalho() {
  return tela(512, 512, (g, w, h) => {
    const cores = ['#8a5a32', '#7a4e2b', '#93633a', '#6f4626'];
    for (let i = 0; i < 8; i++) {
      g.fillStyle = cores[i % 4]; g.fillRect(i * 64, 0, 64, h);
      for (let k = 0; k < 18; k++) { g.strokeStyle = `rgba(40,20,5,${.12 + rnd() * .15})`; g.lineWidth = 1 + rnd() * 2; g.beginPath(); const x = i * 64 + rnd() * 64; g.moveTo(x, 0); g.bezierCurveTo(x + 8, h * .3, x - 8, h * .6, x + 4, h); g.stroke(); }
      g.fillStyle = 'rgba(20,10,0,.6)'; g.fillRect(i * 64, 0, 2, h);
      const corte = rnd() * h; g.fillRect(i * 64, corte, 64, 2);
    }
  });
}
function tapete() {
  return tela(512, 512, (g, w, h) => {
    const cores = ['#c2410c', '#e8a33d', '#7c2d12', '#f3d08a', '#a3471a', '#e8a33d', '#7c2d12'];
    for (let i = 0; i < cores.length; i++) { g.fillStyle = cores[i]; g.beginPath(); g.arc(w / 2, h / 2, w / 2 - i * 34, 0, TAU); g.fill(); }
  });
}
// pôster de uma novela INVENTADA, no estilo dos anos 80
function posterNovela() {
  return tela(512, 720, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2a0f3d'); gr.addColorStop(.45, '#b02e6a'); gr.addColorStop(.75, '#f08a3c'); gr.addColorStop(1, '#f7d36b');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    // sol listrado
    g.save(); g.beginPath(); g.arc(w / 2, h * .62, 150, Math.PI, 0); g.closePath(); g.clip();
    g.fillStyle = '#ffd56b'; g.fillRect(0, 0, w, h); g.fillStyle = '#f08a3c'; for (let y = h * .62 - 150; y < h * .62; y += 22) g.fillRect(0, y + 14, w, 6 + (y - h * .47) / 22); g.restore();
    // dois rostos de perfil, frente a frente (silhuetas)
    const perfil = (x, dir) => { g.save(); g.translate(x, h * .58); g.scale(dir, 1); g.fillStyle = '#1b0820'; g.beginPath();
      g.moveTo(0, 120); g.lineTo(0, -60); g.bezierCurveTo(10, -130, 90, -150, 110, -90); g.lineTo(118, -62); g.lineTo(132, -40); g.lineTo(116, -34); g.lineTo(120, -14); g.lineTo(112, -6); g.lineTo(116, 10); g.bezierCurveTo(100, 40, 70, 40, 60, 60); g.lineTo(70, 120); g.closePath(); g.fill(); g.restore(); };
    perfil(40, 1); perfil(w - 40, -1);
    // título
    g.textAlign = 'center'; g.fillStyle = '#fff3c4'; g.strokeStyle = '#3a0d2b'; g.lineWidth = 8;
    g.font = 'italic 900 74px Georgia, serif'; g.strokeText('Paixões', w / 2, 120); g.fillText('Paixões', w / 2, 120);
    g.font = 'italic 900 58px Georgia, serif'; g.strokeText('& Segredos', w / 2, 186); g.fillText('& Segredos', w / 2, 186);
    g.font = 'bold 24px Arial'; g.fillStyle = '#ffe8a8'; g.fillText('A NOVELA QUE PAROU O PAÍS', w / 2, 232);
    g.font = 'bold 26px Arial'; g.fillStyle = '#3a0d2b'; g.fillText('SEGUNDA A SEXTA · 19H', w / 2, h - 40);
    // bordinhas gastas
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 6; g.strokeRect(10, 10, w - 20, h - 20);
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(255,240,200,${rnd() * .08})`; g.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 30, 1 + rnd() * 3); }
  });
}
// bonequinhos desenhados para as fotos da família (estilo foto de revelação, com bordinha branca)
function pessoa(g, x, y, s, o = {}) {
  const pele = o.pele || '#7a4a2a';
  g.fillStyle = o.roupa || '#2f5fa8'; g.beginPath(); g.roundRect(x - 22 * s, y, 44 * s, 60 * s, 12 * s); g.fill();
  g.fillStyle = pele; g.beginPath(); g.arc(x, y - 16 * s, 18 * s, 0, TAU); g.fill();
  if (o.cabelo) { g.fillStyle = o.cabelo; g.beginPath(); g.arc(x, y - 20 * s, 19 * s, Math.PI * 1.05, Math.PI * 1.95); g.fill(); if (o.longo) { g.fillRect(x - 19 * s, y - 22 * s, 7 * s, 26 * s); g.fillRect(x + 12 * s, y - 22 * s, 7 * s, 26 * s); } }
  g.fillStyle = '#111'; g.beginPath(); g.arc(x - 6 * s, y - 18 * s, 2.2 * s, 0, TAU); g.arc(x + 6 * s, y - 18 * s, 2.2 * s, 0, TAU); g.fill();
  g.strokeStyle = '#111'; g.lineWidth = 2 * s; g.beginPath(); g.arc(x, y - 12 * s, 7 * s, .2, Math.PI - .2); g.stroke();
}
function foto(tipo) {
  return tela(320, 260, (g, w, h) => {
    g.fillStyle = '#fbf6ea'; g.fillRect(0, 0, w, h);
    const X = 14, Y = 14, W = w - 28, H = h - 50;
    g.save(); g.beginPath(); g.rect(X, Y, W, H); g.clip();
    if (tipo === 'casamento') {
      g.fillStyle = '#d9c7a3'; g.fillRect(X, Y, W, H);
      g.fillStyle = '#f4ecd8'; g.beginPath(); g.arc(w / 2, Y + 40, 90, 0, TAU); g.fill();
      pessoa(g, w / 2 - 40, Y + 120, 1.3, { roupa: '#222', pele: '#6b3f22' });
      pessoa(g, w / 2 + 40, Y + 125, 1.2, { roupa: '#fff', pele: '#7a4a2a', cabelo: '#1a0f08', longo: true });
      g.fillStyle = '#e11d48'; g.font = 'bold 40px Arial'; g.textAlign = 'center'; g.fillText('♥', w / 2, Y + 70);
    } else if (tipo === 'filhos') {
      g.fillStyle = '#9fc6e8'; g.fillRect(X, Y, W, H); g.fillStyle = '#6fa96a'; g.fillRect(X, Y + H * .7, W, H);
      pessoa(g, w / 2 - 80, Y + 110, 1.15, { roupa: '#c2410c', pele: '#6b3f22', cabelo: '#111' });
      pessoa(g, w / 2, Y + 118, 1.05, { roupa: '#15803d', pele: '#7a4a2a', cabelo: '#111' });
      pessoa(g, w / 2 + 78, Y + 130, .9, { roupa: '#db2777', pele: '#7a4a2a', cabelo: '#1a0f08', longo: true });
    } else if (tipo === 'excursao') {
      g.fillStyle = '#bfe0f5'; g.fillRect(X, Y, W, H); g.fillStyle = '#8b8b7a'; g.fillRect(X, Y + H * .72, W, H);
      g.fillStyle = '#f2c230'; g.beginPath(); g.roundRect(X + 20, Y + 60, 230, 90, 14); g.fill();
      g.fillStyle = '#7dd3fc'; for (let i = 0; i < 5; i++) g.fillRect(X + 34 + i * 42, Y + 74, 32, 30);
      g.fillStyle = '#222'; g.beginPath(); g.arc(X + 70, Y + 152, 16, 0, TAU); g.arc(X + 205, Y + 152, 16, 0, TAU); g.fill();
      g.fillStyle = '#7a2e0e'; g.font = 'bold 15px Arial'; g.fillText('EXCURSÃO', X + 34, Y + 128);
    } else if (tipo === 'praia') {
      g.fillStyle = '#7cc3f2'; g.fillRect(X, Y, W, H * .5); g.fillStyle = '#1e88c7'; g.fillRect(X, Y + H * .5, W, H * .18); g.fillStyle = '#f2d59a'; g.fillRect(X, Y + H * .68, W, H);
      g.fillStyle = '#ffd34d'; g.beginPath(); g.arc(X + W - 50, Y + 40, 24, 0, TAU); g.fill();
      g.fillStyle = '#e11d48'; g.beginPath(); g.moveTo(X + 50, Y + 90); g.arc(X + 50, Y + 92, 50, Math.PI, 0); g.fill(); g.fillStyle = '#555'; g.fillRect(X + 48, Y + 90, 4, 70);
      pessoa(g, X + 140, Y + 118, .8, { roupa: '#2f5fa8', pele: '#6b3f22' }); pessoa(g, X + 185, Y + 122, .75, { roupa: '#db2777', pele: '#7a4a2a', cabelo: '#1a0f08', longo: true });
      pessoa(g, X + 222, Y + 132, .55, { roupa: '#c2410c', pele: '#6b3f22', cabelo: '#111' }); pessoa(g, X + 252, Y + 134, .5, { roupa: '#15803d', pele: '#7a4a2a', cabelo: '#111' }); pessoa(g, X + 278, Y + 138, .45, { roupa: '#f59e0b', pele: '#7a4a2a', cabelo: '#111', longo: true });
    } else if (tipo === 'esposa') {
      g.fillStyle = '#c9a0b4'; g.fillRect(X, Y, W, H);
      pessoa(g, w / 2, Y + 105, 2, { roupa: '#7c3aed', pele: '#7a4a2a', cabelo: '#1a0f08', longo: true });
    }
    g.restore();
    // amarelado de foto antiga
    g.fillStyle = 'rgba(200,150,60,.18)'; g.fillRect(X, Y, W, H);
    g.fillStyle = '#5b4636'; g.font = 'italic 20px "Comic Sans MS", cursive'; g.textAlign = 'center';
    g.fillText({ casamento: 'Nosso casamento ♥', filhos: 'Meus 3 tesouros', excursao: 'Casa da sogra - 1989', praia: 'Bate-volta na praia', esposa: 'Minha patroa' }[tipo] || '', w / 2, h - 14);
  });
}

// foto de verdade (arquivo em public/img), com bordinha branca de foto revelada e legenda escrita à mão
function fotoReal(url, legenda, W = 360, H = 290) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const desenha = (img) => {
    const g = c.getContext('2d'); g.fillStyle = '#fbf6ea'; g.fillRect(0, 0, W, H);
    const X = 12, Y = 12, w = W - 24, h = H - (legenda ? 50 : 24);
    if (img) { const k = Math.max(w / img.width, h / img.height), iw = img.width * k, ih = img.height * k; g.save(); g.beginPath(); g.rect(X, Y, w, h); g.clip(); g.drawImage(img, X + (w - iw) / 2, Y + (h - ih) / 2, iw, ih); g.restore(); }
    else { g.fillStyle = '#d8cbb0'; g.fillRect(X, Y, w, h); }
    g.fillStyle = 'rgba(200,150,60,.10)'; g.fillRect(X, Y, w, h); // leve amarelado de foto antiga
    if (legenda) { g.fillStyle = '#5b4636'; g.font = 'italic 20px "Comic Sans MS", cursive'; g.textAlign = 'center'; g.fillText(legenda, W / 2, H - 15); }
    tex.needsUpdate = true;
  };
  desenha(null);
  const img = new Image(); img.crossOrigin = 'anonymous'; img.onload = () => desenha(img); img.src = url;
  return tex;
}
// pôster de verdade: imagem inteira, sem borda
function posterReal(url) {
  const c = document.createElement('canvas'); c.width = 540; c.height = 962;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const g = c.getContext('2d'); g.fillStyle = '#eee'; g.fillRect(0, 0, c.width, c.height);
  const img = new Image(); img.crossOrigin = 'anonymous'; img.onload = () => { const k = Math.max(c.width / img.width, c.height / img.height), iw = img.width * k, ih = img.height * k; g.drawImage(img, (c.width - iw) / 2, (c.height - ih) / 2, iw, ih); tex.needsUpdate = true; }; img.src = url;
  return tex;
}
// tela da TV (desenhada a cada instante: novela ou a batalha)
export function criaTelaTV() {
  const t = tela(256, 192, () => { });
  t.userData.desenha = (st, tempo) => {
    const g = t.userData.g, w = 256, h = 192;
    if (st && st.ativa) {
      g.fillStyle = '#100018'; g.fillRect(0, 0, w, h);
      const pisca = Math.sin(tempo * 6) > 0;
      g.textAlign = 'center'; g.fillStyle = pisca ? '#ffd34d' : '#ff5fa2'; g.font = '900 34px Arial'; g.fillText('BATALHA!', w / 2, 46);
      g.fillStyle = '#fff'; g.font = '900 26px Arial'; g.fillText('TIO  VS', w / 2, 92);
      g.fillStyle = '#7dd3fc'; g.font = 'bold 20px Arial'; g.fillText(String(st.oponente || 'oponente').slice(0, 18), w / 2, 124);
      const tot = (st.eu + st.eles) || 1, k = st.eu / tot || .5;
      g.fillStyle = '#e11d48'; g.fillRect(16, 146, (w - 32), 22); g.fillStyle = '#2563eb'; g.fillRect(16, 146, (w - 32) * (st.eu + st.eles ? k : .5), 22);
      g.strokeStyle = '#fff'; g.lineWidth = 2; g.strokeRect(16, 146, w - 32, 22);
    } else {
      // "novela" passando: céu de fim de tarde e dois personagens conversando
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#3b1d5e'); gr.addColorStop(1, '#e07a4f'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      const fala = Math.floor(tempo / 2.5) % 2;
      const bon = (x, cor, ativo) => { g.fillStyle = cor; g.beginPath(); g.arc(x, 92 + (ativo ? Math.sin(tempo * 9) * 2 : 0), 22, 0, TAU); g.fill(); g.fillRect(x - 26, 118, 52, 80); };
      bon(80, '#2a1020', fala === 0); bon(176, '#4a1830', fala === 1);
      g.fillStyle = '#fff'; g.font = 'bold 16px Arial'; g.textAlign = 'center';
      g.fillText(fala === 0 ? '"Você mentiu pra mim!"' : '"Eu posso explicar..."', w / 2, 34);
      g.font = 'bold 12px Arial'; g.fillStyle = '#ffe8a8'; g.fillText('PAIXÕES & SEGREDOS', w / 2, h - 10);
    }
    // linhas de TV de tubo e chiado
    g.fillStyle = 'rgba(0,0,0,.18)'; for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);
    for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * .12})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 1); }
    t.needsUpdate = true;
  };
  return t;
}

// ---------- objetos
function cadeira(alturaAssento) {
  const g = new THREE.Group(), m = mat(0x6b3e1f, { r: .6 }), almofada = mat(0x9b2c2c, { r: .9 });
  const A = alturaAssento;
  const assento = caixa(.5, .05, .48, m); assento.position.y = A - .1; g.add(assento);
  const alm = caixa(.46, .06, .44, almofada); alm.position.y = A - .05; g.add(alm);
  for (const [x, z] of [[-.22, -.21], [.22, -.21], [-.22, .21], [.22, .21]]) { const p = caixa(.045, A - .1, .045, m); p.position.set(x, (A - .1) / 2, z); g.add(p); }
  for (const x of [-.22, .22]) { const p = caixa(.05, .78, .05, m); p.position.set(x, A + .32, -.22); g.add(p); }
  for (const y of [.2, .42, .62]) { const r = caixa(.44, .07, .03, m); r.position.set(0, A + y, -.22); g.add(r); }
  return g;
}
function maquinaDeEscrever() {
  const g = new THREE.Group(), corpo = mat(0x3f5d4a, { r: .45, m: .2 }), preto = mat(0x1a1a1a, { r: .5 });
  const base = caixa(.42, .1, .32, corpo); base.position.y = .05; g.add(base);
  const topo = caixa(.4, .07, .14, corpo); topo.position.set(0, .13, -.08); topo.rotation.x = -.25; g.add(topo);
  const teclaM = mat(0xeee7d6, { r: .4 });
  for (let r = 0; r < 4; r++) for (let c = 0; c < 10; c++) { const k = cil(.012, .012, .02, teclaM, 8); k.position.set(-.16 + c * .036 + r * .006, .11 + r * .012, .1 - r * .035); g.add(k); }
  const rolo = cil(.025, .025, .5, preto); rolo.rotation.z = Math.PI / 2; rolo.position.set(0, .2, -.12); g.add(rolo);
  const papel = new THREE.Mesh(new THREE.PlaneGeometry(.22, .24), new THREE.MeshStandardMaterial({ map: tela(128, 140, (q) => { q.fillStyle = '#fbf8ef'; q.fillRect(0, 0, 128, 140); q.fillStyle = '#333'; q.font = '9px Courier New'; ['LISTA DE GASTOS', '', 'pão dormido.....0,50', 'sabão (metade)..1,00', 'pilha (usada)...0,30', '', 'TOTAL: caro demais'].forEach((l, i) => q.fillText(l, 6, 16 + i * 14)); }), roughness: .9, side: THREE.DoubleSide }));
  papel.position.set(0, .32, -.13); papel.rotation.x = -.15; g.add(papel);
  const alav = cil(.008, .008, .12, mat(0xcccccc, { m: .8, r: .3 })); alav.rotation.z = 1.2; alav.position.set(-.29, .22, -.12); g.add(alav);
  return g;
}
function telefoneDeDisco() {
  const g = new THREE.Group(), verm = mat(0xb91c1c, { r: .35 });
  const corpo = new THREE.Mesh(new THREE.SphereGeometry(.11, 20, 14, 0, TAU, 0, Math.PI / 2), verm); corpo.scale.set(1.1, .8, 1); g.add(corpo);
  const disco = cil(.07, .07, .012, mat(0xf5f0e6, { r: .4 })); disco.position.set(0, .07, .06); disco.rotation.x = .9; g.add(disco);
  const furo = mat(0x222222); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU * .8 + .6, f = cil(.008, .008, .014, furo, 8); f.position.set(Math.cos(a) * .05, 0, Math.sin(a) * .05); disco.add(f); }
  const fone = new THREE.Group(); const cabo = cil(.018, .018, .22, verm); cabo.rotation.z = Math.PI / 2; fone.add(cabo);
  for (const x of [-.11, .11]) { const p = new THREE.Mesh(new THREE.SphereGeometry(.035, 14, 10), verm); p.scale.set(1, .7, 1.2); p.position.x = x; fone.add(p); }
  fone.position.set(0, .115, -.01); g.add(fone);
  // fio enroladinho
  const pts = []; for (let i = 0; i <= 160; i++) { const k = i / 160, a = k * 40; pts.push(new THREE.Vector3(-.13 - k * .05 + Math.cos(a) * .012, .03 + Math.sin(a) * .012, -.02 + k * .2)); }
  g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 300, .004, 5), verm));
  return g;
}
function tijolao() {
  const g = new THREE.Group(), cinza = mat(0x2b2b2b, { r: .5 });
  const corpo = caixa(.07, .22, .045, cinza); corpo.position.y = .11; g.add(corpo);
  const ant = cil(.007, .007, .09, mat(0x111111)); ant.position.set(.022, .26, 0); g.add(ant);
  const tecl = new THREE.Mesh(new THREE.PlaneGeometry(.06, .15), new THREE.MeshStandardMaterial({ roughness: .5, map: tela(64, 160, (q) => { q.fillStyle = '#2b2b2b'; q.fillRect(0, 0, 64, 160); q.fillStyle = '#8fb88a'; q.fillRect(8, 8, 48, 26); q.fillStyle = '#ccc'; for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) q.fillRect(9 + c * 16, 46 + r * 21, 12, 13); }) }));
  tecl.position.set(0, .12, .0231); g.add(tecl);
  return g;
}
function fax() {
  const g = new THREE.Group(), bege = mat(0xd8cfb8, { r: .6 });
  const corpo = caixa(.32, .1, .26, bege); corpo.position.y = .05; g.add(corpo);
  const rampa = caixa(.24, .012, .12, mat(0x555555)); rampa.position.set(0, .13, -.12); rampa.rotation.x = -.6; g.add(rampa);
  const folha = caixa(.2, .005, .2, mat(0xffffff, { r: .9 })); folha.position.set(0, .16, -.15); folha.rotation.x = -.6; g.add(folha);
  const visor = caixa(.08, .02, .03, mat(0x6b8f5a, { emissive: 0x2a4020, ei: .6 })); visor.position.set(.08, .105, .06); g.add(visor);
  for (let i = 0; i < 6; i++) { const b = caixa(.02, .012, .02, mat(0x333333)); b.position.set(-.1 + (i % 3) * .03, .105, .04 + Math.floor(i / 3) * .03); g.add(b); }
  return g;
}
function radioFita() {
  const g = new THREE.Group(), corpo = mat(0x1f1f1f, { r: .45, m: .3 }), metal = mat(0x9ca3af, { m: .8, r: .3 });
  const c = caixa(.5, .22, .14, corpo); c.position.y = .11; g.add(c);
  for (const x of [-.16, .16]) { const s = cil(.075, .075, .01, mat(0x3a3a3a, { r: .9 })); s.rotation.x = Math.PI / 2; s.position.set(x, .11, .071); g.add(s); const a = cil(.08, .08, .006, metal); a.rotation.x = Math.PI / 2; a.position.set(x, .11, .068); g.add(a); }
  const fita = caixa(.12, .07, .01, mat(0x8fb3d9, { emissive: 0x1a2a40, ei: .4 })); fita.position.set(0, .12, .072); g.add(fita);
  const alca = new THREE.Mesh(new THREE.TorusGeometry(.17, .012, 8, 24, Math.PI), metal); alca.position.y = .22; g.add(alca);
  return g;
}
function tv(telaTex) {
  const g = new THREE.Group(), madeira = mat(0x5a3418, { r: .55 });
  const corpo = caixa(.62, .5, .45, madeira); corpo.position.y = .25; g.add(corpo);
  const moldura = caixa(.48, .38, .02, mat(0x222222)); moldura.position.set(-.04, .26, .226); g.add(moldura);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(.42, .32), new THREE.MeshBasicMaterial({ map: telaTex, toneMapped: false }));
  scr.position.set(-.04, .26, .238); g.add(scr);
  for (const y of [.36, .22]) { const k = cil(.025, .025, .03, mat(0xbbbbbb, { m: .6 })); k.rotation.x = Math.PI / 2; k.position.set(.25, y, .23); g.add(k); }
  // antena de "bombril"
  for (const s of [-1, 1]) { const a = cil(.005, .005, .45, mat(0xcccccc, { m: .9, r: .2 })); a.position.set(s * .1, .68, 0); a.rotation.z = -s * .45; g.add(a);
    const b = new THREE.Mesh(new THREE.IcosahedronGeometry(.045, 1), mat(0xb8b8b8, { m: .9, r: .6 })); b.position.set(s * .2, .88, 0); g.add(b); }
  return g;
}
function ventilador() {
  const g = new THREE.Group(), azul = mat(0x6ea6b8, { r: .5 }), grade = mat(0xdddddd, { m: .7, r: .3 });
  const base = cil(.1, .12, .03, azul); g.add(base);
  const haste = cil(.015, .015, .25, azul); haste.position.y = .14; g.add(haste);
  const cab = new THREE.Group(); cab.position.y = .3; g.add(cab);
  const motor = cil(.05, .05, .08, azul); motor.rotation.x = Math.PI / 2; motor.position.z = -.04; cab.add(motor);
  const helice = new THREE.Group(); cab.add(helice);
  for (let i = 0; i < 3; i++) { const p = new THREE.Mesh(new THREE.CircleGeometry(.08, 12), new THREE.MeshStandardMaterial({ color: 0xbfe3ee, transparent: true, opacity: .85, side: THREE.DoubleSide })); p.scale.set(1, .5, 1); p.position.set(Math.cos(i * TAU / 3) * .07, Math.sin(i * TAU / 3) * .07, .02); p.rotation.z = i * TAU / 3; helice.add(p); }
  const aro = new THREE.Mesh(new THREE.TorusGeometry(.16, .005, 6, 40), grade); aro.position.z = .03; cab.add(aro);
  for (let i = 0; i < 8; i++) { const r = cil(.002, .002, .32, grade, 4); r.rotation.z = i * Math.PI / 8; r.position.z = .045; cab.add(r); }
  g.userData.helice = helice; g.userData.cab = cab;
  return g;
}
function abajur() {
  const g = new THREE.Group(), m = mat(0x2f3e2f, { m: .4, r: .4 });
  const base = cil(.07, .08, .025, m); g.add(base);
  const braco = cil(.01, .01, .32, m); braco.position.set(0, .16, 0); braco.rotation.z = .25; g.add(braco);
  const cupula = new THREE.Mesh(new THREE.ConeGeometry(.09, .12, 20, 1, true), new THREE.MeshStandardMaterial({ color: 0x2f3e2f, side: THREE.DoubleSide, roughness: .4 })); cupula.position.set(-.05, .33, .02); cupula.rotation.z = -.5; g.add(cupula);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(.03, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffe2a6 })); lamp.position.set(-.07, .29, .02); g.add(lamp);
  g.userData.ponto = new THREE.Vector3(-.08, .26, .03);
  return g;
}
function relogio() {
  const g = new THREE.Group();
  const face = cil(.17, .17, .03, new THREE.MeshStandardMaterial({ roughness: .5, map: tela(256, 256, (q) => { q.fillStyle = '#fff8e7'; q.beginPath(); q.arc(128, 128, 128, 0, TAU); q.fill(); q.fillStyle = '#222'; q.textAlign = 'center'; q.font = 'bold 30px Georgia'; for (let i = 1; i <= 12; i++) { const a = i / 12 * TAU; q.fillText(String(i), 128 + Math.sin(a) * 98, 140 - Math.cos(a) * 98); } }) }), 40);
  face.material = [mat(0x7a4a1f), face.material, mat(0x7a4a1f)]; face.rotation.x = Math.PI / 2; g.add(face);
  const aro = new THREE.Mesh(new THREE.TorusGeometry(.17, .015, 8, 40), mat(0x7a4a1f)); aro.position.z = .015; g.add(aro);
  const ponteiro = (L, Lw, cor) => { const p = new THREE.Group(); const b = caixa(Lw, L, .006, mat(cor)); b.position.y = L / 2 - .015; p.add(b); p.position.z = .022; g.add(p); return p; };
  g.userData.h = ponteiro(.08, .012, 0x111111); g.userData.m = ponteiro(.12, .008, 0x111111); g.userData.s = ponteiro(.13, .003, 0xc81e1e);
  return g;
}
function quadro(tex, w, h, corMoldura = 0x4a2c12) {
  const g = new THREE.Group();
  const m = caixa(w + .05, h + .05, .03, mat(corMoldura, { r: .5 })); g.add(m);
  const f = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: .6 })); f.position.z = .016; g.add(f);
  return g;
}
function janela() {
  const g = new THREE.Group();
  const ceu = new THREE.Mesh(new THREE.PlaneGeometry(.8, 1), new THREE.MeshBasicMaterial({ map: tela(256, 320, (q) => {
    const gr = q.createLinearGradient(0, 0, 0, 320); gr.addColorStop(0, '#0b1030'); gr.addColorStop(1, '#3b2a5a'); q.fillStyle = gr; q.fillRect(0, 0, 256, 320);
    for (let i = 0; i < 40; i++) { q.fillStyle = `rgba(255,255,255,${.3 + rnd() * .7})`; q.fillRect(rnd() * 256, rnd() * 150, 2, 2); }
    q.fillStyle = '#141428'; for (let i = 0; i < 6; i++) { const x = i * 46, hh = 90 + rnd() * 110; q.fillRect(x, 320 - hh, 40, hh); q.fillStyle = '#ffd77a'; for (let k = 0; k < 10; k++) if (rnd() < .45) q.fillRect(x + 4 + (k % 3) * 12, 320 - hh + 10 + Math.floor(k / 3) * 22, 7, 9); q.fillStyle = '#141428'; }
  }) }));
  g.add(ceu);
  const mold = mat(0xf2ead7, { r: .6 });
  for (const [w, h, x, y] of [[.9, .06, 0, .53], [.9, .06, 0, -.53], [.06, 1.1, -.45, 0], [.06, 1.1, .45, 0], [.04, 1, 0, 0]]) { const b = caixa(w, h, .05, mold); b.position.set(x, y, .02); g.add(b); }
  // persiana meio levantada
  const lam = mat(0xe8dcc0, { r: .7 }); for (let i = 0; i < 9; i++) { const l = caixa(.84, .035, .01, lam); l.position.set(0, .48 - i * .045, .05); l.rotation.x = .5; g.add(l); }
  return g;
}

// ---------- monta o quarto inteiro
export function montaQuarto(scene, alturaAssento) {
  const q = { animados: [] };
  const FUNDO = -1.45, LARG = 5;
  const parede = papelDeParede(); parede.wrapS = parede.wrapT = THREE.RepeatWrapping; parede.repeat.set(4, 2.4);
  const mParede = new THREE.MeshStandardMaterial({ map: parede, roughness: .95 });
  const pFundo = new THREE.Mesh(new THREE.PlaneGeometry(LARG, 3.2), mParede); pFundo.position.set(0, 1.6, FUNDO); scene.add(pFundo);
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(4, 3.2), mParede); p.rotation.y = -s * Math.PI / 2; p.position.set(s * 2.3, 1.6, .5); scene.add(p); }
  // rodapé
  const rod = caixa(LARG, .12, .03, mat(0x5a3418)); rod.position.set(0, .06, FUNDO + .015); scene.add(rod);
  const chaoT = assoalho(); chaoT.wrapS = chaoT.wrapT = THREE.RepeatWrapping; chaoT.repeat.set(3, 3);
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(LARG, 5), new THREE.MeshStandardMaterial({ map: chaoT, roughness: .7 })); chao.rotation.x = -Math.PI / 2; chao.position.z = 1; scene.add(chao);
  const tap = new THREE.Mesh(new THREE.CircleGeometry(.95, 48), new THREE.MeshStandardMaterial({ map: tapete(), roughness: 1 })); tap.rotation.x = -Math.PI / 2; tap.position.set(0, .004, .2); scene.add(tap);
  const teto = new THREE.Mesh(new THREE.PlaneGeometry(LARG, 5), mat(0xefe2c4)); teto.rotation.x = Math.PI / 2; teto.position.set(0, 3.1, 1); scene.add(teto);

  // parede do fundo: pôster da novela, fotos da família, relógio, janela
  const poster = quadro(posterReal('img/poster-novela.jpg'), .5, .89, 0x111111); poster.position.set(.62, 1.72, FUNDO + .02); poster.rotation.z = -.02; scene.add(poster);
  const fotos = [['familia-1', 'Jantar de domingo', -.55, 2.02, .03], ['familia-4', 'Na porta de casa', -.98, 1.62, -.04], ['familia-2', 'Meus tesouros', -.42, 1.55, .02], ['familia-3', 'Eu no meu trono', -.9, 1.15, .03], ['familia-5', 'Nosso bairro', .02, 2.18, -.02]];
  for (const [arq, leg, x, y, r] of fotos) { const f = quadro(fotoReal(`img/${arq}.jpg`, leg), .36, .29); f.position.set(x, y, FUNDO + .02); f.rotation.z = r; scene.add(f); }
  const rel = relogio(); rel.position.set(-.08, 2.62, FUNDO + .02); scene.add(rel); q.relogio = rel;
  const jan = janela(); jan.position.set(1.62, 1.65, FUNDO + .01); scene.add(jan);
  // cadeira do Julius (o assento fica na altura certa do quadril sentado)
  q.cadeira = new THREE.Group(); scene.add(q.cadeira); // o modelo 3D da cadeira entra aqui (jogo.js)

  // objetos que ficam em cima da escrivaninha antiga (o modelo 3D da escrivaninha é carregado no jogo.js);
  // o grupo começa na altura do tampo (y = 0) e fica todo no lado direito, pra sobrar espaço pro tio sentar e deitar
  const tampo = new THREE.Group(); q.tampo = tampo; scene.add(tampo);
  const maq = maquinaDeEscrever(); maq.position.set(.42, 0, .02); maq.rotation.y = .15; tampo.add(maq);
  const tel = telefoneDeDisco(); tel.position.set(.66, 0, .14); tel.rotation.y = .6; tampo.add(tel);
  const tij = tijolao(); tij.position.set(.18, 0, -.16); tij.rotation.y = -.3; tampo.add(tij);
  const ab = abajur(); ab.position.set(.68, 0, -.2); tampo.add(ab); q.abajur = ab;
  const caneca = cil(.035, .03, .09, mat(0xf5f0e6)); caneca.position.set(.2, .045, .16); tampo.add(caneca);
  const pilha = caixa(.18, .04, .24, mat(0xfbf8ef, { r: .9 })); pilha.position.set(.05, .02, -.12); pilha.rotation.y = .3; tampo.add(pilha);
  q.luzAbajur = new THREE.Vector3(-.7, 1.05, -1.1);

  // luzes: quarto quentinho de lâmpada amarela + luz azulada da janela
  scene.add(new THREE.HemisphereLight(0xffe2b8, 0x3a2418, 1.25));
  const teto1 = new THREE.PointLight(0xffd59a, 14, 7, 1.6); teto1.position.set(0, 2.8, .9); scene.add(teto1);
  const lAb = new THREE.PointLight(0xffc77a, 2.2, 2.2, 1.5); lAb.position.copy(q.luzAbajur); scene.add(lAb); q.luzAb = lAb;
  const lJan = new THREE.DirectionalLight(0x8aa6ff, .55); lJan.position.set(2, 2, -1); scene.add(lJan);

  q.atualiza = () => {
    // relógio na hora de verdade
    const d = new Date(), s = d.getSeconds() + d.getMilliseconds() / 1000, m = d.getMinutes() + s / 60, h = (d.getHours() % 12) + m / 60;
    q.relogio.userData.s.rotation.z = -s / 60 * TAU; q.relogio.userData.m.rotation.z = -m / 60 * TAU; q.relogio.userData.h.rotation.z = -h / 12 * TAU;
  };
  return q;
}
