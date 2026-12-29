import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { montaQuarto } from './quarto.js';
import { criaDemo } from './demo.js';
import { montaBoca } from './boca.js';
import { criaStreamer } from './streamer.js';

// ---------------- configuração (URL > localStorage)
const qs = new URLSearchParams(location.search);
let salvo = {}; try { salvo = JSON.parse(localStorage.getItem('juliusBatalha') || '{}'); } catch { }
const CFG = { usuario: (qs.get('user') || salvo.usuario || '').replace(/^@/, ''), voz: qs.get('voz') || salvo.voz || '', auto: qs.get('auto') === '1', demo: qs.get('demo') === '1' || !!window.DEMO };

// ---------------- render (tela sempre vertical 9:16)
// &leve=1: modo leve pra PC sem placa de vídeo (sem antisserrilhado, resolução interna menor, bolinha do streamer atualizada menos vezes)
const LEVE2 = qs.get('leve') === '2', LEVE = qs.get('leve') === '1' || LEVE2; // leve=2: ultraleve (pra batalha no PC sem placa de vídeo)
const renderer = new THREE.WebGLRenderer({ antialias: !LEVE, powerPreference: 'high-performance', preserveDrawingBuffer: qs.get('print') === '1' });
const ESCALA_MAX = LEVE2 ? .7 : LEVE ? .8 : 1.5, ESCALA_MIN = LEVE2 ? .55 : .6;
let escala = Math.min(ESCALA_MAX, devicePixelRatio || 1); renderer.setPixelRatio(escala);
const palco = document.getElementById('palco');
let SW = 0, SH = 0;
function medePalco() {
  SH = innerHeight; SW = Math.round(SH * 9 / 16);
  if (SW > innerWidth) { SW = innerWidth; SH = Math.round(SW * 16 / 9); }
  palco.style.width = SW + 'px'; palco.style.height = SH + 'px'; palco.style.setProperty('--u', (SW / 100) + 'px');
}
medePalco(); renderer.setSize(SW, SH);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
document.getElementById('cena').appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x1a1010);
const camera = new THREE.PerspectiveCamera(52, 9 / 16, .05, 40);
addEventListener('resize', () => { medePalco(); renderer.setSize(SW, SH); bw = 0; });
{ const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .25; pm.dispose(); }
const luzFrente = new THREE.DirectionalLight(0xfff1e0, .9); scene.add(luzFrente); scene.add(luzFrente.target);

// ---------------- estado
let batalha = { ativa: false, oponente: '', eu: 0, eles: 0, estado: 'empate' };
const tio = { obj: null, mixer: null, acts: {}, yaw: 0, estado: 'sentado', cabeca: null, falando: false, malhas: [] };
let quarto = null, pronto = false;

// ---------------- Julius
function carregaModelo(ok, erro) {
  const L = new GLTFLoader();
  // versão de teste publicada: o modelo vem como texto (base64) e é montado aqui mesmo, sem baixar nada de fora
  if (window.MODELO_B64) {
    fetch(window.MODELO_B64).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); }).then(txt => {
      const bin = atob(txt.trim()), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      L.parse(u8.buffer, '', ok, erro);
    }).catch(erro);
  } else L.load(window.MODELO || (LEVE2 ? 'models/tio_leve.glb' : 'models/tio.glb'), ok, undefined, erro);
}
carregaModelo((g) => {
  const root = g.scene;
  root.traverse(o => { if (o.isMesh) { o.frustumCulled = false; tio.malhas.push(o); if (o.material) { o.material.metalness = 0; o.material.roughness = .72; } } if (o.isBone && /Head$/.test(o.name)) tio.cabeca = o; if (o.isBone && /(Spine|Spine1|Spine2|Neck|LeftShoulder|RightShoulder|LeftArm|LeftForeArm|LeftHand|RightArm|RightForeArm|RightHand|LeftUpLeg|LeftLeg|RightUpLeg|RightLeg)$/.test(o.name)) (tio.ossos = tio.ossos || {})[o.name.replace(/^.*(mixamorig:?|:)/, '')] = o; });
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root, true);
  const s = 1.78 / (box.max.y - box.min.y);
  const holder = new THREE.Group(); root.scale.multiplyScalar(s); root.position.y = -box.min.y * s; holder.add(root);
  scene.add(holder); tio.obj = holder;
  try { const m = tio.malhas.find(m => m.isSkinnedMesh); tio.boca = m && montaBoca(m); console.log('boca:', tio.boca ? tio.boca.n + ' vértices' : 'não deu'); } catch (e) { relata('boca: ' + e.message); }
  tio.mixer = new THREE.AnimationMixer(root);
  for (const clip of g.animations) {
    // dança no lugar: centraliza o quadril (tira a média) e limita o quanto ele anda para os lados, para não sair do meio do quarto
    if (clip.name !== 'sentar') for (const tr of clip.tracks) if (/Hips\.position$/.test(tr.name)) {
      const v = tr.values, n = v.length / 3; let mx = 0, my = 0; for (let k = 0; k < v.length; k += 3) { mx += v[k]; my += v[k + 1]; } mx /= n; my /= n;
      for (let k = 0; k < v.length; k += 3) { v[k] = Math.max(-.25, Math.min(.25, v[k] - mx)); v[k + 1] = Math.max(-.2, Math.min(.2, v[k + 1] - my)); } }
    tio.acts[clip.name] = tio.mixer.clipAction(clip);
  }
  // animações extras do Mixamo (sentado de vários jeitos, deitado), convertidas para o esqueleto do tio
  fetch(window.ANIMACOES || 'models/animacoes.json').then(r => r.json()).then(lista => {
    for (const j of lista) { const c = THREE.AnimationClip.parse(j); tio.acts[c.name] = tio.mixer.clipAction(c); }
    console.log('animações extras:', lista.map(j => j.name).join(', '));
  }).catch(e => relata('animações extras: ' + e.message));
  // orientação da cabeça e do pescoço com ele em pé olhando pra frente (referência da postura sentado)
  { const ref = tio.acts.bravo; ref.reset().play(); tio.mixer.update(0); holder.updateMatrixWorld(true);
    tio.cabRest = tio.cabeca.getWorldQuaternion(new THREE.Quaternion()); if (tio.ossos?.Neck) tio.pescRest = tio.ossos.Neck.getWorldQuaternion(new THREE.Quaternion()); ref.stop(); }
  // mede a altura do quadril sentado para fazer a cadeira do tamanho certo
  let hips = null; root.traverse(o => { if (o.isBone && /Hips$/.test(o.name)) hips = o; });
  tio.acts.sentar.reset().play(); tio.mixer.update(1.2); holder.updateMatrixWorld(true);
  const hp = holder.worldToLocal(hips.getWorldPosition(new THREE.Vector3()));
  const alt = Math.max(.3, hp.y - .1);
  quarto = montaQuarto(scene, alt);
  quarto.cadeira.position.set(hp.x, 0, hp.z - .04); tio.cadZ = quarto.cadeira.position.z; tio.cadX = hp.x;
  carregaMesa(); // sem cadeira: ele fica em pé no meio do tapete
  tio.obj.position.set(0, 0, 0);
  // sombra redonda
  const sh = new THREE.Mesh(new THREE.CircleGeometry(.5, 24), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: .35, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2; sh.position.y = .006; scene.add(sh);
  tio.acts.sentar.stop(); tio.obj.position.set(0, 0, CENTRO); sentar(.2);
  holofote(false); // a luz do holofote já nasce (apagada), senão a tela pisca quando ele veste a roupa
  try { montaRoupaDiva(); } catch (e) { relata('roupa: ' + e.message); }
  if (LEVE2) simplificaCena();
  pronto = true;
  renderer.compile(scene, camera);
  document.getElementById('carregando').style.display = 'none';
}, (e) => { document.getElementById('carregando').textContent = 'Erro ao carregar o Julius: ' + (e?.message || e); });

function trocar(nome, fade = .4) {
  const novo = tio.acts[nome]; if (!novo) return;
  tio.clipAtual = nome;
  for (const [k, a] of Object.entries(tio.acts)) { if (k === nome) continue; if (a.isRunning()) a.fadeOut(fade); else if (a.getEffectiveWeight() > 0) a.stop(); }
  novo.reset().setEffectiveWeight(1).fadeIn(fade).play();
}
// postura sentado: coluna um pouco mais reta e cabeça sempre erguida olhando pra frente (a animação original é muito curvada)
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
function alinhaOsso(osso, alvoMundo, k) { // gira o osso para chegar (em parte) na orientação "alvoMundo"
  osso.parent.updateMatrixWorld(true); osso.parent.getWorldQuaternion(_q1).invert();
  _q2.copy(_q1).multiply(alvoMundo); osso.quaternion.slerp(_q2, k);
}
const _alvo = new THREE.Quaternion();
const _dirCam = new THREE.Vector3(), _hw = new THREE.Vector3(), _qOlhar = new THREE.Quaternion(), _Z = new THREE.Vector3(0, 0, 1);
function postura(dt) { // em pé (parado ou falando): a cabeça olha pra câmera, sem ficar olhando pro alto
  const alvo = tio.estado === 'sentado' ? 1 : 0;
  tio.pw = (tio.pw || 0) + (alvo - (tio.pw || 0)) * Math.min(1, dt * 3);
  const w = tio.pw * (window.__POST ?? 1); if (w < .01 || !tio.ossos || !tio.cabRest) return;
  tio.obj.updateMatrixWorld(true);
  tio.cabeca.getWorldPosition(_hw);
  _dirCam.copy(camera.position).sub(_hw); _dirCam.y = Math.max(-.15, Math.min(.12, _dirCam.y / Math.max(.5, Math.hypot(_dirCam.x, _dirCam.z)))) * Math.hypot(_dirCam.x, _dirCam.z); _dirCam.normalize();
  _qOlhar.setFromUnitVectors(_Z, _dirCam);
  if (tio.ossos.Neck && tio.pescRest) { _alvo.copy(_qOlhar).multiply(tio.pescRest); alinhaOsso(tio.ossos.Neck, _alvo, .45 * w); }
  _alvo.copy(_qOlhar).multiply(tio.cabRest); alinhaOsso(tio.cabeca, _alvo, (tio.falando ? .8 : .7) * w); // falando: olha mais firme pra câmera
}
// a cadeira: quando ele levanta pra dançar, empurra a cadeira pra trás (senão ele atravessa ela); antes de sentar, puxa de volta
// move o tio (posição, altura e giro) suavemente
function moveTio(alvo, T = .8) {
  const p0 = tio.obj.position.clone(), y0 = tio.yaw, p1 = p0.clone(); if (alvo.x !== undefined) p1.x = alvo.x; if (alvo.y !== undefined) p1.y = alvo.y; if (alvo.z !== undefined) p1.z = alvo.z;
  const y1 = alvo.yaw ?? y0;
  return new Promise(res => { const t0 = performance.now(); anima(() => { const k = Math.min(1, (performance.now() - t0) / 1000 / T), s = suave(k);
    tio.obj.position.lerpVectors(p0, p1, s); tio.obj.position.y += Math.sin(k * Math.PI) * (alvo.pulo || 0); tio.yaw = y0 + (y1 - y0) * s; if (k >= 1) { res(); return false; } }); });
}
// ---------- a escrivaninha: sentar na beirada, sentar em cima ou deitar relaxado
let mesaInfo = null, proximaMesa = performance.now() + 50000, voltaMesaEm = 0;
const POSES_MESA = { sent_alto: { quanto: [22, 32] }, deitado1: { quanto: [25, 38] }, deitado3: { quanto: [25, 38] } };
let ultPose = '';
// segurar a cadeira: as duas mãos no alto do encosto, corpo inclinado pra frente
const pega = { w: 0, alvo: 0 };
function seguraCadeira(on, T = .45) { pega.alvo = on ? 1 : 0; return espera(T); }
function aplicaPega(dt) {
  pega.w += (pega.alvo - pega.w) * Math.min(1, dt * 7); if (pega.w < .01 || !cadeiraInfo || !tio.ossos) return;
  const w = suave(Math.min(1, pega.w));
  tio.ossos.Spine?.rotateX(.22 * w); tio.ossos.Spine1?.rotateX(.26 * w); tio.ossos.Spine2?.rotateX(.2 * w); tio.cabeca?.rotateX(-.25 * w); // inclina bem (a cadeira é baixa) e levanta o olhar
  tio.obj.updateMatrixWorld(true); quarto.cadeira.updateMatrixWorld(true);
  const pts = cadeiraInfo.pegas.map(p => quarto.cadeira.localToWorld(p.clone()));
  const oD = tio.ossos.RightArm.getWorldPosition(new THREE.Vector3()), oE = tio.ossos.LeftArm.getWorldPosition(new THREE.Vector3());
  const [pD, pE] = pts[0].distanceTo(oD) + pts[1].distanceTo(oE) < pts[1].distanceTo(oD) + pts[0].distanceTo(oE) ? pts : [pts[1], pts[0]];
  const lat = oD.clone().sub(oE).normalize(), baixo = new THREE.Vector3(0, -.35, 0);
  ikBraco('Right', pD, oD.clone().addScaledVector(lat, .45).add(baixo), w);
  ikBraco('Left', pE, oE.clone().addScaledVector(lat, -.45).add(baixo), w);
}
// gira o tio e a cadeira juntos em volta dele (ele arrasta a cadeira segurando o encosto)
function arrastaCadeira(dYaw, T = 1.1) {
  const c = quarto.cadeira, P = tio.obj.position.clone(), off0 = c.position.clone().sub(P), r0 = c.rotation.y, y0 = tio.yaw;
  trocar('andar', .3); if (tio.acts.andar) tio.acts.andar.timeScale = .6; // passinhos curtos enquanto gira
  return new Promise(res => { const t0 = performance.now(); anima(() => { const k = Math.min(1, (performance.now() - t0) / 1000 / T), a = dYaw * suave(k);
    const off = off0.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), a); c.position.set(P.x + off.x, 0, P.z + off.z); c.rotation.y = r0 + a; tio.yaw = y0 + a;
    if (k >= 1) { emPe(.3); res(); return false; } }); });
}
const PERTO = .12; // onde ele fica em pé pra pegar a cadeira
const PE = .4;     // em pé, os pés ficam onde estavam quando sentado (o quadril vai pra frente ao levantar)
function emPe(fade = .5) { // parado em pé: a animação "Idle" do Mixamo (se ainda não carregou, uma pose parada do andar)
  if (tio.acts.idle) { if (!tio.acts.idle.isRunning() || tio.acts.idle.getEffectiveWeight() < .99) trocar('idle', fade); return; }
  const a = tio.acts.andar; trocar('andar', fade); if (a) { a.time = 0; a.timeScale = 1e-4; }
}
const FALANDO = ['falando2', 'falando3', 'discutindo']; let ultFala = '';
async function levanta() { emPe(.8); await moveTio({ z: PE }, .8); }
async function sentaAgora() { tio.yaw = 0; const p = moveTio({ x: 0, z: 0 }, .9); sentar(.9); await p; }
let cadeiraLonge = false;
async function tiraCadeira() { // levanta, dá um passo, vira, pega a cadeira e coloca do lado
  await levanta();                                 // levanta
  emPe(.3); await gira(0, Math.PI, .6);            // vira de frente pra cadeira
  await anda(PERTO, .6); emPe(.3);                 // um passo até ela
  await seguraCadeira(true, .5);
  await arrastaCadeira(-Math.PI / 2, 1.2);         // gira junto com a cadeira: ela vai pro lado
  await seguraCadeira(false, .4); cadeiraLonge = true;
  tio.yaw = Math.PI / 2;
}
async function poeCadeira() { // pega a cadeira do lado, puxa pro lugar, vira de costas e senta
  emPe(.3); await gira(tio.yaw, Math.PI / 2, .5); // olha pra cadeira (do lado)
  await seguraCadeira(true, .5);
  await arrastaCadeira(Math.PI / 2, 1.2);          // puxa a cadeira de volta pro lugar (atrás dele)
  await seguraCadeira(false, .4); cadeiraLonge = false;
  quarto.cadeira.position.set(tio.cadX, 0, tio.cadZ); quarto.cadeira.rotation.y = 0;
  emPe(.3); await gira(Math.PI, Math.PI * 2, .6); tio.yaw = 0; // vira de costas pra cadeira
  await anda(PE, .6); emPe(.3); await espera(.2);  // fica na frente dela
  await sentaAgora();                              // e senta (o quadril vai pra trás, na cadeira)
}
async function vaiPraMesa(pose) {
  if (tio.estado !== 'sentado' || !mesaInfo || !tio.acts[pose]) return;
  tio.estado = 'andando'; gestoAtual = null; ultPose = pose;
  emPe(.3); await gira(0, Math.PI, .6);           // vira pra escrivaninha
  await anda(mesaInfo.frente + .3, 1.2);            // anda até ela (de frente)
  emPe(.3); await gira(Math.PI, Math.PI * 2, .7); tio.yaw = 0; // vira de costas pra escrivaninha
  trocar(pose, .8);
  const M = mesaInfo;
  if (pose === 'sent_alto') await moveTio({ z: M.frente + M.ajusteAlto }, .7);                               // senta na beirada
  else if (pose === 'deitado1') await moveTio({ x: -.3, y: M.topo, z: M.centro + .02, pulo: .12 }, .9);       // sobe e senta em cima
  else { tio.focoX = -.2; await moveTio({ x: -.25, y: M.topo, z: M.centro + .05, yaw: -Math.PI / 2, pulo: .12 }, 1.0); } // sobe e deita de lado
  tio.estado = 'mesa'; const [a, b] = POSES_MESA[pose].quanto; voltaMesaEm = performance.now() + (a + Math.random() * (b - a)) * 1000;
}
async function voltaDaMesa() {
  if (tio.estado !== 'mesa') return;
  tio.estado = 'andando';
  tio.focoX = 0; emPe(.6); await moveTio({ x: 0, y: 0, z: mesaInfo.frente + .3, yaw: 0, pulo: .1 }, .8);
  await anda(CENTRO, 1.2);                         // volta andando de frente pro meio do tapete
  sentar(.5);                                      // e fica em pé conversando
  proximaMesa = performance.now() + 60000 + Math.random() * 60000;
}
let cadeiraInfo = null;
function carregaCadeira(assento) {
  const ok = (g) => {
    const m = g.scene; m.updateMatrixWorld(true);
    // altura do assento no modelo (aro do assento) para deixar na altura certa do tio sentado
    let topoAssento = 0, b = new THREE.Box3().setFromObject(m);
    m.traverse(o => { if (o.isMesh && /sidenie|seat|assento/i.test(o.parent?.name || o.name)) topoAssento = Math.max(topoAssento, new THREE.Box3().setFromObject(o).max.y); });
    if (!topoAssento) topoAssento = (b.max.y - b.min.y) * .5;
    const s = assento / (topoAssento - b.min.y); m.scale.multiplyScalar(s); m.position.y = -b.min.y * s;
    // o encosto do modelo fica pra +z: gira pra ficar atrás do tio
    const g2 = new THREE.Group(); g2.add(m); g2.rotation.y = Math.PI; const ref = new THREE.Group(); ref.add(g2);
    m.traverse(o => { if (o.isMesh) { o.castShadow = false; if (o.material) o.material.metalness = Math.min(.3, o.material.metalness || 0); } });
    quarto.cadeira.add(ref); quarto.cadeira.updateMatrixWorld(true);
    // pontos de pegar: as duas pontas do alto do encosto
    let enc = null; m.traverse(o => { if (o.isMesh && /spinka|back/i.test(o.parent?.name || o.name)) enc = new THREE.Box3().setFromObject(o); });
    const bb = enc || new THREE.Box3().setFromObject(m);
    const inv = quarto.cadeira.matrixWorld.clone().invert();
    const y = bb.max.y - (bb.max.y - bb.min.y) * .3, z = (bb.min.z + bb.max.z) / 2;
    cadeiraInfo = { pegas: [new THREE.Vector3(bb.min.x + .03, y, z).applyMatrix4(inv), new THREE.Vector3(bb.max.x - .03, y, z).applyMatrix4(inv)] };
  };
  const erro = (e) => relata('cadeira: ' + (e?.message || e));
  const L = new GLTFLoader();
  if (window.CADEIRA_B64) fetch(window.CADEIRA_B64).then(r => r.text()).then(txt => { const bin = atob(txt.trim()), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); L.parse(u8.buffer, '', ok, erro); }).catch(erro);
  else L.load('models/cadeira.glb', ok, undefined, erro);
}
async function carregaMesa() {
  const ok = (g) => {
    const m = g.scene; m.traverse(o => { if (o.isMesh) { o.frustumCulled = true; if (o.material) o.material.metalness = Math.min(.2, o.material.metalness || 0); } });
    let b = new THREE.Box3().setFromObject(m); let sz = b.getSize(new THREE.Vector3());
    if (sz.z > sz.x) { m.rotation.y = Math.PI / 2; m.updateMatrixWorld(true); b = new THREE.Box3().setFromObject(m); sz = b.getSize(new THREE.Vector3()); }
    const s = 1.55 / sz.x; m.scale.multiplyScalar(s); m.updateMatrixWorld(true); b = new THREE.Box3().setFromObject(m); sz = b.getSize(new THREE.Vector3());
    const g2 = new THREE.Group(); g2.add(m); scene.add(g2);
    if (window.__MESA_GIRO) g2.rotation.y = window.__MESA_GIRO;
    const c = b.getCenter(new THREE.Vector3()); m.position.sub(new THREE.Vector3(c.x, b.min.y, c.z));
    const FUNDO = -1.45; g2.position.set(0, 0, FUNDO + sz.z / 2 + .03);
    mesaInfo = { topo: sz.y, frente: g2.position.z + sz.z / 2, tras: g2.position.z - sz.z / 2, centro: g2.position.z, ajusteAlto: .18 };
    quarto.tampo.position.set(0, mesaInfo.topo, mesaInfo.centro); quarto.tampo.updateMatrixWorld(true);
    quarto.luzAb.position.copy(quarto.abajur.localToWorld(quarto.abajur.userData.ponto.clone()));
    console.log('escrivaninha', sz.toArray().map(v => v.toFixed(2)), mesaInfo);
  };
  const erro = (e) => relata('escrivaninha: ' + (e?.message || e));
  const L = new GLTFLoader();
  if (window.MESA_B64) fetch(window.MESA_B64).then(r => r.text()).then(txt => { const bin = atob(txt.trim()), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); L.parse(u8.buffer, '', ok, erro); }).catch(erro);
  else L.load(LEVE2 ? 'models/escrivaninha_leve.glb' : 'models/escrivaninha.glb', ok, undefined, erro);
}
// anda até o meio do tapete (longe da mesa e da cadeira) e depois volta de costas
const FRENTE = 1.0;
function anda(z1, T = 1.1, x1) {
  const z0 = tio.obj.position.z, x0 = tio.obj.position.x, a = tio.acts.andar; if (x1 === undefined) x1 = x0;
  trocar('andar', .3);
  // anda pra frente quando o passo vai pro lado em que ele está olhando; senão, de costas (só nos passinhos curtos)
  const frente = (z1 - z0) * Math.cos(tio.yaw) + (x1 - x0) * Math.sin(tio.yaw) >= 0;
  if (a && !frente) { a.timeScale = -1; a.time = a.getClip().duration; } else if (a) a.timeScale = 1;
  return new Promise(res => { const t0 = performance.now(); anima(() => { const k = Math.min(1, (performance.now() - t0) / 1000 / T); tio.obj.position.z = z0 + (z1 - z0) * k; tio.obj.position.x = x0 + (x1 - x0) * k; if (k >= 1) { if (a) a.timeScale = 1; res(); return false; } }); });
}
async function voltaSentar() { await moveTio({ x: 0, z: CENTRO, yaw: 0 }, .5); sentar(.6); } // termina de dançar e fica em pé de novo
// ---------- braços por IK (dois ossos): leva a mão até um ponto, com o cotovelo apontando pro lado certo
const _S = new THREE.Vector3(), _E = new THREE.Vector3(), _H = new THREE.Vector3(), _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _qa = new THREE.Quaternion(), _qp = new THREE.Quaternion(), _qi = new THREE.Quaternion();
function giraParaMundo(osso, de, para, k) {
  if (de.lengthSq() < 1e-10 || para.lengthSq() < 1e-10) return; // gira o osso (em coordenadas do mundo) levando a direção "de" até "para"
  _qa.setFromUnitVectors(de.clone().normalize(), para.clone().normalize()); if (k < 1) _qa.slerp(_qi.identity(), 1 - k);
  osso.parent.getWorldQuaternion(_qp); const pw = _qp.clone(), wq = osso.getWorldQuaternion(new THREE.Quaternion());
  osso.quaternion.copy(pw.invert().multiply(_qa.multiply(wq)));
  osso.updateMatrixWorld(true);
}
function ikBraco(lado, alvo, polo, k) {
  const O = tio.ossos, up = O[lado + 'Arm'], fo = O[lado + 'ForeArm'], ha = O[lado + 'Hand']; if (!up || !fo || !ha || k <= 0) return;
  up.parent.updateMatrixWorld(true); up.updateMatrixWorld(true);
  up.getWorldPosition(_S); fo.getWorldPosition(_E); ha.getWorldPosition(_H);
  const L1 = _S.distanceTo(_E), L2 = _E.distanceTo(_H);
  const dir = _v1.copy(alvo).sub(_S); let d = Math.min(dir.length(), (L1 + L2) * .995); dir.normalize();
  const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  const perp = _v2.copy(polo).sub(_S); perp.addScaledVector(dir, -perp.dot(dir)); if (perp.lengthSq() < 1e-8 || !isFinite(a) || !isFinite(h)) return; perp.normalize();
  const cot = _S.clone().addScaledVector(dir, a).addScaledVector(perp, h);
  giraParaMundo(up, _E.clone().sub(_S), cot.clone().sub(_S), k);
  fo.getWorldPosition(_E); ha.getWorldPosition(_H);
  const fim = _S.clone().addScaledVector(dir, d);
  giraParaMundo(fo, _H.clone().sub(_E), fim.sub(_E), k);
}
// a mão encostada na coxa não pode entrar nela: se entrar, sobe até a superfície
const _C = new THREE.Vector3(), _A = new THREE.Vector3(), _B = new THREE.Vector3();
function maoNaCoxa(lado) {
  const O = tio.ossos, ha = O[lado + 'Hand']; if (!ha) return;
  let melhor = null;
  for (const perna of ['Left', 'Right']) {
    O[perna + 'UpLeg'].getWorldPosition(_A); O[perna + 'Leg'].getWorldPosition(_B); ha.getWorldPosition(_H);
    const ab = _B.clone().sub(_A), tt = Math.max(0, Math.min(1, _H.clone().sub(_A).dot(ab) / ab.lengthSq()));
    _C.copy(_A).addScaledVector(ab, tt); const dist = _H.distanceTo(_C);
    if (!melhor || dist < melhor.d) melhor = { d: dist, c: _C.clone() };
  }
  const R = .15; // grossura da coxa (do eixo do osso até a pele, com folga pra mão)
  if (melhor.d >= R) return;
  const n = _H.clone().sub(melhor.c); n.y = Math.max(n.y, 0) + .06; n.normalize();
  const alvo = melhor.c.clone().addScaledVector(n, R);
  const polo = alvo.clone().add(new THREE.Vector3(lado === 'Right' ? -1 : 1, 0, 0).applyQuaternion(tio.obj.quaternion).multiplyScalar(.4)); // cotovelo pra fora
  ikBraco(lado, alvo, polo, 1);
}
// ---------- gestos naturais sentado (coçar a cabeça, espreguiçar, esticar os braços, dedo no nariz, tossir)
let gestoAtual = null, proximoGesto = performance.now() + 6000, ultGesto = '';
const GESTOS = {
  coca: { T: 3.2 }, espreguica: { T: 3.6 }, estica: { T: 3 }, nariz: { T: 2.4 }, tosse: { T: 3 },
};
function comecaGesto(nome, T) { if (tio.estado !== 'sentado' || !GESTOS[nome]) return false; gestoAtual = { nome, t0: performance.now(), T: T || GESTOS[nome].T }; ultGesto = nome; return true; }
const _hd = new THREE.Vector3(), _ch = new THREE.Vector3(), _ombD = new THREE.Vector3(), _ombE = new THREE.Vector3();
function aplicaGesto(now) {
  if (!gestoAtual) return;
  if (tio.estado !== 'sentado') { gestoAtual = null; return; }
  const s = (now - gestoAtual.t0) / 1000, T = gestoAtual.T;
  if (s > T) { gestoAtual = null; proximoGesto = now + 7000 + Math.random() * 8000; return; }
  const k = Math.min(1, s / .55, (T - s) / .55); const w = suave(Math.max(0, k));
  const O = tio.ossos; tio.obj.updateMatrixWorld(true);
  const f = new THREE.Vector3(0, 0, 1).applyQuaternion(tio.obj.quaternion), up = new THREE.Vector3(0, 1, 0);
  O.RightArm.getWorldPosition(_ombD); O.LeftArm.getWorldPosition(_ombE);
  const lat = _ombD.clone().sub(_ombE).normalize(); // aponta para o lado direito dele
  tio.cabeca.getWorldPosition(_hd); O.Spine2.getWorldPosition(_ch);
  const fora = (lado, baixo = .35) => (lado === 'Right' ? _ombD : _ombE).clone().addScaledVector(lat, lado === 'Right' ? .45 : -.45).addScaledVector(up, -baixo);
  switch (gestoAtual.nome) {
    case 'coca': { const a = _hd.clone().addScaledVector(up, .17).addScaledVector(lat, .07).addScaledVector(f, -.02 + Math.sin(s * 17) * .03); ikBraco('Right', a, fora('Right', -.1), w); tio.cabeca.rotateZ(-.12 * w); break; }
    case 'nariz': { const a = _hd.clone().addScaledVector(up, .02).addScaledVector(f, .14 + Math.sin(s * 9) * .008).addScaledVector(lat, .01); ikBraco('Right', a, fora('Right', .5), w); tio.cabeca.rotateX(.08 * w); break; }
    case 'tosse': { const a = _hd.clone().addScaledVector(up, -.03).addScaledVector(f, .15); ikBraco('Right', a, fora('Right', .5), w); const sac = s > .7 && s < 1.9 ? Math.abs(Math.sin(s * 11)) : 0; tio.cabeca.rotateX((.12 + .12 * sac) * w); O.Spine2.rotateX(.08 * sac * w); break; }
    case 'espreguica': { for (const L of ['Right', 'Left']) { const sg = L === 'Right' ? 1 : -1; ikBraco(L, (L === 'Right' ? _ombD : _ombE).clone().addScaledVector(up, .62).addScaledVector(lat, sg * .12).addScaledVector(f, -.05), (L === 'Right' ? _ombD : _ombE).clone().addScaledVector(lat, sg * .6), w); } O.Spine1.rotateX(-.1 * w); tio.cabeca.rotateX(-.15 * w); break; }
    case 'estica': { for (const L of ['Right', 'Left']) { const sg = L === 'Right' ? 1 : -1; ikBraco(L, _ch.clone().addScaledVector(f, .68).addScaledVector(up, .1).addScaledVector(lat, sg * .14), (L === 'Right' ? _ombD : _ombE).clone().addScaledVector(lat, sg * .5).addScaledVector(up, -.3), w); } break; }
  }
}
const CENTRO = .15; // onde ele fica em pé (meio do tapete)
const SENTADOS = ['emPe'];
let proximaTrocaSentado = 0;
function clipeSentado_antigo() { const op = SENTADOS.filter(n => tio.acts[n] && n !== tio.clipSentado); return op.length ? op[Math.floor(Math.random() * op.length)] : 'sentar'; }
function respira(t) {
  const O = tio.ossos; if (!O) return;
  const fala = tio.falando ? 1 : 0;
  O.Spine2?.rotateX(Math.sin(t * 1.7) * .025);                       // respiração
  O.Spine?.rotateZ(Math.sin(t * .45) * .035);                        // troca o peso de uma perna pra outra
  O.Spine1?.rotateY(Math.sin(t * .3) * .06 + fala * Math.sin(t * 1.1) * .05);
  tio.cabeca?.rotateY(Math.sin(t * .23) * .18 * (1 - fala * .6));   // olha em volta
  tio.cabeca?.rotateX(Math.sin(t * .37) * .05);
  if (fala) { O.RightArm?.rotateZ(Math.sin(t * 2.3) * .12); O.RightForeArm?.rotateZ(Math.sin(t * 2.9) * .18); O.LeftForeArm?.rotateZ(Math.sin(t * 2.1 + 1) * .12); } // gesticula falando
}
function sentar(fade = .8) { tio.estado = 'sentado'; tio.yaw = 0; tio.clipSentado = 'emPe'; emPe(fade); proximaTrocaSentado = Infinity; } // fica em pé parado (com respiração e balanço por código)
const espera = (s) => new Promise(r => setTimeout(r, s * 1000));
const suave = (k) => k * k * (3 - 2 * k);
const animadores = [];
function anima(fn) { animadores.push(fn); }
function gira(de, ate, T) { return new Promise(res => { const t0 = performance.now(); anima(() => { const k = Math.min(1, (performance.now() - t0) / 1000 / T); tio.yaw = de + (ate - de) * suave(k); if (k >= 1) { res(); return false; } }); }); }

// danças de pé (sorteadas sem repetir seguido)
const DANCAS = ['danca1', 'danca2', 'robo', 'salsa2', 'rap'];
let ultDanca = '';
async function levantaEDanca(segundos = 9, clipe) {
  if (tio.estado !== 'sentado') return;
  tio.estado = 'dancando'; gestoAtual = null;
  const c = clipe || (() => { const op = DANCAS.filter(d => d !== ultDanca && tio.acts[d]); return ultDanca = op[Math.floor(Math.random() * op.length)]; })();
  trocar(c, .7);
  await espera(segundos);
  if (tio.estado !== 'dancando') return; // o streamer pegou o controle no meio da dança
  await voltaSentar();
}
// peruca loira + vestido rosa (quando está perdendo, virando, ou pagando a prenda)
let divaAtiva = false;
async function dancaDiva(segundos = 14) {
  if (tio.estado !== 'sentado' || !montaRoupaDiva()) { relata('diva: não deu (' + tio.estado + ')'); return; }
  tio.estado = 'diva'; divaAtiva = true; gestoAtual = null;
  trocar('bravo', .4); await espera(.4);
  await gira(0, Math.PI, .55);            // vira de costas...
  trocaPeruca(); vesteDiva(true);         // ...e se troca
  holofote(true);
  await gira(Math.PI, Math.PI * 2, .55); tio.yaw = 0;
  const pool = ['cancan', 'silly', 'salsa', 'maraschino', 'salsa2'].filter(n => tio.acts[n]).sort(() => Math.random() - .5);
  let i = 0; trocar(pool[i++ % pool.length], .35);
  const fim = performance.now() + segundos * 1000;
  while (performance.now() < fim) { await espera(3.6); if (performance.now() < fim - 1000) trocar(pool[i++ % pool.length], .35); }
  trocar('bravo', .4); await espera(.3);
  await gira(0, Math.PI, .5); vesteDiva(false); holofote(false);
  await gira(Math.PI, Math.PI * 2, .5); tio.yaw = 0;
  divaAtiva = false; await voltaSentar();
}
async function fazAcao(a) {
  if (!pronto || !a) { relata('acao ignorada: ' + a + ' pronto=' + pronto); return; }
  // se ainda está terminando outro movimento, espera ele sentar (no máximo 25 s)
  if (tio.estado === 'mesa') await voltaDaMesa();
  const t0 = performance.now(); while (tio.estado !== 'sentado' && performance.now() - t0 < 25000) await espera(.2);
  if (tio.estado !== 'sentado') return;
  if (a === 'tosse') { comecaGesto('tosse'); return espera(1.9); }
  if (a === 'diva') return dancaDiva(14);
  if (a === 'danca') return levantaEDanca(9);
  if (a === 'levanta') return levantaEDanca(6.5, tio.acts.idle1 ? 'idle1' : 'capoeira'); // começo da batalha: guarda de boxe!
  if (a === 'boxe') return levantaEDanca(8, tio.acts.idle1 ? 'idle1' : 'capoeira');     // "vamos lá gente, tep tep!" lutando boxe
  return Promise.resolve();
}

// ultraleve: o quarto e os objetos passam pra um material bem mais barato (Lambert, sem reflexo),
// e o Julius continua com o material bonito (é ele que o público olha)
function simplificaCena() {
  const troca = new Map();
  scene.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh) return;
    const mats = [].concat(o.material);
    const novos = mats.map((m) => {
      if (!m || !(m.isMeshStandardMaterial || m.isMeshPhysicalMaterial)) return m;
      if (troca.has(m)) return troca.get(m);
      const n = new THREE.MeshLambertMaterial({ color: m.color, map: m.map, emissive: m.emissive, emissiveMap: m.emissiveMap, emissiveIntensity: m.emissiveIntensity, transparent: m.transparent, opacity: m.opacity, side: m.side, alphaTest: m.alphaTest, depthWrite: m.depthWrite, vertexColors: m.vertexColors });
      troca.set(m, n); return n;
    });
    o.material = Array.isArray(o.material) ? novos : novos[0];
  });
  console.log('ultraleve: ' + troca.size + ' materiais simplificados');
}

// ---------------- controle pelo teclado (o streamer "joga" com o Julius):
// W/A/S/D (ou setas) anda pelo quarto, Espaço pula, Shift dança (aperta de novo pra trocar de dança)
const teclas = new Set(); let ultimoControle = -1e9, pulando = false, dancaManualAte = 0, ultDancaManual = '';
const TECLAS_ANDAR = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const ehCampo = (e) => e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
addEventListener('keydown', (e) => {
  if (ehCampo(e)) return;
  if (TECLAS_ANDAR[e.code]) { teclas.add(e.code); e.preventDefault(); ultimoControle = performance.now(); }
  else if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) pula(); }
  else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { if (!e.repeat) dancaTeclado(); }
  else if (e.code === 'KeyP' && !e.repeat) { piloto.ativo = !piloto.ativo; piloto.alvo = null; setStatus(piloto.ativo ? 'Piloto automático LIGADO (P desliga)' : 'Piloto automático desligado (P liga)', true); }
});
// piloto automático (&piloto=1 ou tecla P): parece que o Diego está jogando sozinho — o tio dá umas voltinhas
// pelo carpete, às vezes pula ou dança, e sempre para de frente pra câmera pra falar com o chat
const piloto = { ativo: qs.get('piloto') === '1', prox: performance.now() + 6000, alvo: null, ultDanca: 0 };
function pilotoDir(now) {
  if (!piloto.ativo || teclas.size) { piloto.alvo = null; return null; }
  const p = tio.obj.position;
  if (piloto.alvo) {
    const dx = piloto.alvo.x - p.x, dz = piloto.alvo.z - p.z, d = Math.hypot(dx, dz);
    if (d < .08 || now > piloto.alvo.ate || !['controle', 'sentado'].includes(tio.estado)) {
      piloto.alvo = null; piloto.prox = now + 7000 + Math.random() * 9000;
      const r = Math.random();
      if (r < .22) setTimeout(pula, 250);
      else if (r < .34 && now - piloto.ultDanca > 90000 && !tio.falando) { piloto.ultDanca = now; setTimeout(dancaTeclado, 400); }
      return null;
    }
    return [dx / d, dz / d];
  }
  if (now < piloto.prox || tio.estado !== 'sentado' || tio.falando || tocando || fila.length) return null;
  const fundo = mesaInfo ? mesaInfo.frente + .4 : -.45;
  let x, z, k = 0; do { x = (Math.random() * 2 - 1) * 1.05; z = fundo + Math.random() * (1.0 - fundo); k++; } while (Math.hypot(x - p.x, z - p.z) < .5 && k < 8);
  piloto.alvo = { x, z, ate: now + 3500 };
  return null;
}
addEventListener('keyup', (e) => teclas.delete(e.code));
addEventListener('blur', () => teclas.clear());
const livreParaControle = () => ['sentado', 'controle', 'dancando'].includes(tio.estado);
function pula() {
  if (!pronto || pulando || !livreParaControle()) return;
  ultimoControle = performance.now();
  if (tio.estado === 'dancando') { tio.estado = 'controle'; emPe(.2); }
  if (tio.estado === 'sentado') { tio.estado = 'controle'; gestoAtual = null; }
  pulando = true; const t0 = performance.now(), T = .62, H = .34;
  anima(() => { const k = Math.min(1, (performance.now() - t0) / 1000 / T); tio.obj.position.y = Math.sin(k * Math.PI) * H; if (k >= 1) { tio.obj.position.y = 0; pulando = false; return false; } });
}
function dancaTeclado() {
  if (!pronto || !livreParaControle()) return;
  ultimoControle = performance.now();
  const op = [...DANCAS, 'salsa', 'silly', 'cancan', 'maraschino'].filter(d => tio.acts[d] && d !== ultDancaManual && d !== ultDanca);
  if (!op.length) return;
  ultDancaManual = op[Math.floor(Math.random() * op.length)];
  tio.estado = 'dancando'; gestoAtual = null; dancaManualAte = performance.now() + 20000;
  tio.yaw = 0; trocar(ultDancaManual, .45);
}
const VEL = 1.25, _dir = new THREE.Vector2();
function controleTeclado(dt, now) {
  if (!pronto) return;
  _dir.set(0, 0); for (const k of teclas) { const d = TECLAS_ANDAR[k]; if (d) { _dir.x += d[0]; _dir.y += d[1]; } }
  const pd = pilotoDir(now); if (pd) { _dir.set(pd[0], pd[1]); }
  const andando = _dir.lengthSq() > 0;
  // dança manual acaba sozinha depois de um tempo (fica parado onde está, de frente)
  if (tio.estado === 'dancando' && dancaManualAte && now > dancaManualAte && !andando) { dancaManualAte = 0; tio.estado = 'controle'; emPe(.5); }
  if (andando) {
    if (teclas.size) ultimoControle = now; else piloto.andou = now;
    if (tio.estado === 'mesa') { voltaDaMesa(); return; } // desce da escrivaninha primeiro
    if (!livreParaControle()) return; // vestindo a roupa de diva ou andando sozinho: espera
    if (tio.estado !== 'controle') { tio.estado = 'controle'; gestoAtual = null; dancaManualAte = 0; }
    const a = tio.acts.andar; if (a) { if (tio.clipAtual !== 'andar' || !a.isRunning()) trocar('andar', .25); a.timeScale = 1; } // só começa a caminhada uma vez (antes reiniciava todo quadro e ele deslizava)
    _dir.normalize();
    const p = tio.obj.position, fundo = mesaInfo ? mesaInfo.frente + .28 : -.55;
    p.x = Math.max(-1.25, Math.min(1.25, p.x + _dir.x * VEL * dt));
    p.z = Math.max(fundo, Math.min(1.2, p.z + _dir.y * VEL * dt));
    const want = Math.atan2(_dir.x, _dir.y); let dy = Math.atan2(Math.sin(want - tio.yaw), Math.cos(want - tio.yaw));
    tio.yaw += Math.sign(dy) * Math.min(Math.abs(dy), 9 * dt);
    tio.parouEm = 0;
  } else if (tio.estado === 'controle') {
    // soltou as teclas: para e vira de frente pra câmera; logo depois volta a conversar normal (estado "sentado" = em pé parado)
    if (!tio.parouEm) { tio.parouEm = now; if (!pulando) emPe(.3); }
    let dy = Math.atan2(Math.sin(-tio.yaw), Math.cos(-tio.yaw)); tio.yaw += Math.sign(dy) * Math.min(Math.abs(dy), 7 * dt);
    if (Math.abs(dy) < .02 && !pulando && now - tio.parouEm > 350) { tio.yaw = 0; tio.parouEm = 0; tio.estado = 'sentado'; tio.clipSentado = 'emPe'; }
  }
}

// ---------------- streamer da bolinha: reage ao que acontece (sem falar por enquanto)
const streamer = criaStreamer({ ativo: qs.get('streamer') !== '0', leve: LEVE, ultra: LEVE2 }); window.__streamer = streamer;
function reacaoStreamer(f) {
  if (!streamer.ativo || !f) return;
  const r = Math.random(), sub = f.sub || '';
  if (f.acao === 'diva' || (f.tipo === 'presente' && (f.qtd || 1) >= 10)) return streamer.reage('surpreso', 3);
  if (f.tipo === 'presente' || f.tipo === 'chegada') return streamer.reage('sorriso', 2.6);
  if (f.tipo === 'batalha') {
    if (/perdendo|perdeu/.test(sub)) return streamer.reage(r < .7 ? 'bravo' : 'desconfiado', 3);
    if (/ganh/.test(sub)) return streamer.reage('sorriso', 3);
    if (sub === 'inicio' || sub === 'final') return streamer.reage('surpreso', 2.2);
    if (sub === 'provoca' && r < .6) return streamer.reage('sorriso', 2.4);
    return;
  }
  // conversa normal: às vezes ele olha de lado, desconfiado das pão-durices do Julius, ou ri por baixo da máscara
  if (r < .22) setTimeout(() => streamer.reage('desconfiado', 2.2), 900 + Math.random() * 1500);
  else if (r < .4) setTimeout(() => streamer.reage('sorriso', 2), 1200 + Math.random() * 1800);
}

// ---------------- roupa de "diva": macacão vira vestido rosa + peruca loira + saia rodada
let roupaDiva = null;
function fazPeruca(hp, topo) {
  tio.obj.updateMatrixWorld(true);
  const fw = new THREE.Vector3(0, 0, 1).transformDirection(tio.obj.matrixWorld); fw.y = 0; fw.normalize();
  const lado = new THREE.Vector3(-fw.z, 0, fw.x);
  const H = topo - hp.y, Rh = Math.max(.1, H * .5);
  const loiro = new THREE.MeshStandardMaterial({ color: 0xf5d26b, roughness: .65 });
  const peruca = [];
  const bola = (r, pos, esc) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), loiro); m.position.copy(pos); if (esc) m.scale.copy(esc); m.lookAt(pos.clone().add(fw)); scene.add(m); peruca.push(m); return m; };
  bola(Rh * 1.04, new THREE.Vector3(hp.x, topo - Rh * .42, hp.z).addScaledVector(fw, -Rh * .55), new THREE.Vector3(1.2, .9, 1.1));
  bola(Rh * 1.0, new THREE.Vector3(hp.x, hp.y - Rh * .3, hp.z).addScaledVector(fw, -Rh * 1.25), new THREE.Vector3(1.25, 1.8, .6));
  for (const sg of [-1, 1]) bola(Rh * .42, new THREE.Vector3(hp.x, hp.y - Rh * .05, hp.z).addScaledVector(lado, sg * Rh * 1.2).addScaledVector(fw, -Rh * .6), new THREE.Vector3(1, 2, 1));
  bola(Rh * .42, new THREE.Vector3(hp.x, topo + Rh * .02, hp.z).addScaledVector(fw, Rh * .1), new THREE.Vector3(1.7, .45, .6));
  for (const m of peruca) tio.cabeca.attach(m);
  return peruca;
}
function trocaPeruca() {
  if (!roupaDiva) return;
  for (const p of roupaDiva.pecas.filter(p => p.userData.peruca)) { p.parent && p.parent.remove(p); p.geometry.dispose(); }
  tio.obj.rotation.set(0, tio.yaw, 0); tio.obj.updateMatrixWorld(true);
  // monta com a cabeça reta, olhando pra frente do corpo (senão a peruca fica torta quando a cabeça estava virada)
  const q0 = tio.cabeca.quaternion.clone();
  if (tio.cabRest) { const alvo = tio.obj.quaternion.clone().multiply(tio.cabRest); alinhaOsso(tio.cabeca, alvo, 1); tio.cabeca.updateMatrixWorld(true); }
  const hp = tio.cabeca.getWorldPosition(new THREE.Vector3());
  const nova = fazPeruca(hp, hp.y + roupaDiva.alturaCabeca);
  tio.cabeca.quaternion.copy(q0); tio.cabeca.updateMatrixWorld(true);
  for (const p of nova) { p.userData.peruca = true; p.visible = false; }
  roupaDiva.pecas = roupaDiva.pecas.filter(p => !p.userData.peruca).concat(nova);
}
function montaRoupaDiva() {
  if (roupaDiva) return roupaDiva;
  const m0 = tio.malhas[0]; if (!m0 || !m0.material.map) return null;
  const img = m0.material.map.image, cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
  const g = cv.getContext('2d'); g.drawImage(img, 0, 0); const d = g.getImageData(0, 0, cv.width, cv.height), px = d.data;
  for (let i = 0; i < px.length; i += 4) { const R = px[i], G = px[i + 1], B = px[i + 2];
    if (B > R + 18 && B >= G + 6) { const L = Math.min(1.25, Math.max(.35, (R + G + B) / 3 / 70)); px[i] = Math.min(255, 245 * L); px[i + 1] = Math.min(255, 75 * L); px[i + 2] = Math.min(255, 165 * L); } }
  g.putImageData(d, 0, 0);
  const rosa = new THREE.CanvasTexture(cv); rosa.colorSpace = m0.material.map.colorSpace; rosa.flipY = m0.material.map.flipY; rosa.needsUpdate = true;
  // mede cabeça e quadril de pé
  const sent = tio.acts.sentar, ref = tio.acts.bravo;
  ref.reset().play(); ref.setEffectiveWeight(1); if (sent) sent.stop(); tio.mixer.update(.05); tio.obj.updateMatrixWorld(true);
  let hip = null; tio.obj.traverse(o => { if (!hip && o.isBone && /Hips$/.test(o.name)) hip = o; });
  const hp = tio.cabeca.getWorldPosition(new THREE.Vector3()), qp = hip.getWorldPosition(new THREE.Vector3()), v = new THREE.Vector3();
  for (const m of tio.malhas) if (m.skeleton) m.skeleton.update(); // matrizes do esqueleto atualizadas antes de medir a cabeça e o quadril
  let topo = hp.y + .2, cint = .17; const cints = [];
  for (const m of tio.malhas) { const pa = m.geometry.attributes.position; for (let k = 0; k < pa.count; k += 3) { v.fromBufferAttribute(pa, k); m.applyBoneTransform(k, v); v.applyMatrix4(m.matrixWorld);
    const dh = Math.hypot(v.x - hp.x, v.z - hp.z); if (dh < .13 && v.y > hp.y) topo = Math.max(topo, v.y);
    const dq = Math.hypot(v.x - qp.x, v.z - qp.z); if (Math.abs(v.y - (qp.y + .02)) < .05 && dq < .28) cints.push(dq); } }
  cints.sort((a, b) => a - b); cint = Math.max(.14, Math.min(.2, cints[Math.floor(cints.length * .8)] || .17)); // largura do quadril (sem pegar as mãos)
  const peruca = fazPeruca(hp, topo);
  const SR = { rt: cint * 1.08, rb: cint * 1.9, h: .58, rad: 28, seg: 6 };
  const saia = new THREE.Mesh(new THREE.CylinderGeometry(SR.rt, SR.rb, SR.h, SR.rad, SR.seg, true), new THREE.MeshStandardMaterial({ color: 0xff4fa3, roughness: .45, metalness: .15, side: THREE.DoubleSide }));
  saia.position.copy(qp); saia.position.y -= .22; scene.add(saia); hip.attach(saia);
  saia.userData.sr = SR;
  const osso = (re) => { let b = null; tio.obj.traverse(o => { if (!b && o.isBone && re.test(o.name)) b = o; }); return b; };
  saia.userData.pernas = [osso(/LeftLeg$/), osso(/LeftFoot$/), osso(/RightLeg$/), osso(/RightFoot$/)].filter(Boolean);
  anima(() => { if (saia.visible) dobraSaia(saia); });
  for (const p of peruca) p.userData.peruca = true;
  roupaDiva = { rosa, azul: m0.material.map, pecas: [...peruca, saia], alturaCabeca: topo - hp.y };
  for (const p of roupaDiva.pecas) p.visible = false;
  ref.stop(); if (sent) sent.stop(); if (tio.estado === 'sentado') { const a = tio.acts.andar; a.reset().setEffectiveWeight(1).play(); a.time = 0; a.timeScale = 1e-4; tio.clipAtual = null; }
  return roupaDiva;
}
const _sk = new THREE.Vector3();
function dobraSaia(saia) {
  const { rt, rb, h, rad, seg } = saia.userData.sr, pa = saia.geometry.attributes.position;
  saia.updateMatrixWorld(true);
  const ks = saia.userData.pernas.map(b => saia.worldToLocal(b.getWorldPosition(_sk.clone())));
  const L = Math.hypot(h, rb - rt), a0 = Math.atan2(rb - rt, h);
  for (let x = 0; x <= rad; x++) {
    const th = x / rad * Math.PI * 2, ux = Math.sin(th), uz = Math.cos(th);
    let a = a0;
    for (const K of ks) {
      const kh = Math.hypot(K.x, K.z); if (kh < 1e-4) continue;
      const w = Math.min(1, Math.max(0, ((K.x * ux + K.z * uz) / kh - .55) / .35)); if (w <= 0) continue;
      const dx = kh - rt, dy = h / 2 - K.y; if (dy < -.05) continue;
      if (Math.hypot(dx, dy) > L * 1.35) continue;
      const aK = Math.atan2(dx, Math.max(dy, .01)) + .22;
      if (aK > a0) a = Math.max(a, a0 + (Math.min(aK, 2.2) - a0) * w);
    }
    for (let y = 0; y <= seg; y++) { const sF = y / seg, i = y * (rad + 1) + x, rr = rt + Math.sin(a) * L * sF; pa.setXYZ(i, rr * ux, h / 2 - Math.cos(a) * L * sF, rr * uz); }
  }
  pa.needsUpdate = true; saia.geometry.computeVertexNormals();
}
function vesteDiva(on) {
  const r = montaRoupaDiva(); if (!r) return;
  for (const m of tio.malhas) { m.material.map = on ? r.rosa : r.azul; m.material.needsUpdate = true; }
  for (const p of r.pecas) p.visible = on;
}
// holofote de estrela + bolinhas de luz de discoteca na parede
let holo = null;
function holofote(on) {
  if (!holo) {
    const g = new THREE.Group();
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(.18, 1.0, 3.2, 32, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd6f0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    cone.position.y = 1.6; g.add(cone);
    const chao = new THREE.Mesh(new THREE.CircleGeometry(1.0, 32), new THREE.MeshBasicMaterial({ color: 0xffd6f0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    chao.rotation.x = -Math.PI / 2; chao.position.y = .01; g.add(chao);
    const luz = new THREE.SpotLight(0xffd0ec, 0, 6, .45, .5, 1); luz.position.set(0, 3, .6); g.add(luz); luz.target.position.set(0, 1, 0); g.add(luz.target);
    const bolinhas = [];
    for (let i = 0; i < 26; i++) { const b = new THREE.Mesh(new THREE.CircleGeometry(.035, 10), new THREE.MeshBasicMaterial({ color: [0xff5fa2, 0x7dd3fc, 0xffd34d, 0xa78bfa][i % 4], transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); b.position.set((Math.random() - .5) * 3.6, .6 + Math.random() * 2.2, -1.42); scene.add(b); bolinhas.push(b); }
    scene.add(g); holo = { g, cone, chao, luz, bolinhas, k: 0, alvo: 0, t: 0 };
    anima((dt) => { const h = holo; h.t += dt; h.k += (h.alvo - h.k) * Math.min(1, dt * 5);
      h.cone.material.opacity = .22 * h.k; h.chao.material.opacity = .3 * h.k; h.luz.intensity = 25 * h.k; h.g.visible = h.k > .01; if (tio.obj) h.g.position.set(tio.obj.position.x, 0, tio.obj.position.z);
      renderer.toneMappingExposure = 1.05 - .35 * h.k;
      for (let i = 0; i < h.bolinhas.length; i++) { const b = h.bolinhas[i]; b.material.opacity = .8 * h.k; b.position.x += dt * .35; if (b.position.x > 1.9) b.position.x = -1.9; b.visible = h.k > .01; } });
  }
  holo.alvo = on ? 1 : 0;
}

// ---------------- câmera: sempre em movimento leve (nada de imagem parada) e enquadrando o tio no meio
const camPos = new THREE.Vector3(0, 1.3, 2.8), camLook = new THREE.Vector3(0, .95, 0);
const _cp = new THREE.Vector3(), _cl = new THREE.Vector3();
function alvoCamera(t) {
  const emPe = true;
  // na batalha a tela do TikTok corta em cima e embaixo: aproxima um pouco e centraliza o tio
  const dist = (tio.estado === 'mesa' ? 3.6 : emPe ? 3.35 : 2.85) - (batalha.ativa ? .15 : 0) - (tio.falando && tio.estado === 'sentado' ? .25 : 0);
  const x = Math.sin(t * .11) * .42 + Math.sin(t * .037) * .2;
  const z = tio.obj ? tio.obj.position.z : 0, oy = tio.obj ? tio.obj.position.y : 0, ox = tio.obj ? tio.obj.position.x * .6 + (tio.focoX || 0) : 0;
  _cp.set(x + ox, (emPe ? 1.32 : 1.25) + oy * .5 + Math.sin(t * .09) * .06, dist + z);
  _cl.set(x * .25 + ox, (emPe ? 1.0 : .92) + oy * .55, z);
  return [_cp, _cl];
}

// ---------------- balão de fala
const balao = document.getElementById('balao');
const bFoto = document.getElementById('b-foto'), bNome = document.getElementById('b-nome'), bPerg = document.getElementById('b-perg'), bResp = document.getElementById('b-resp');
const tmpV = new THREE.Vector3(); let bw = 0, bh = 0, bx = -1, by = -1;
function posicionaBalao() { // fixo lá em cima, centralizado (na batalha um pouco mais abaixo, onde o TikTok não corta)
  if (balao.style.display === 'none') return;
  if (!bw) { bw = balao.offsetWidth; bh = balao.offsetHeight; }
  const x = Math.round((SW - bw) / 2), y = Math.round(batalha.ativa ? SH * .145 : SH * .035);
  if (x !== bx || y !== by) { bx = x; by = y; balao.style.transform = `translate(${x}px, ${y}px)`; }
}

// ---------------- voz e fila de falas
const fila = []; let tocando = false;
const audioEl = new Audio(); let actx = null; audioEl.crossOrigin = 'anonymous';
const GANHO = Math.max(.2, Math.min(5, parseFloat(qs.get('volume') || '2.8')));
let mestre = null;
function saida() { if (mestre && mestre.context === actx) return mestre; const lim = actx.createDynamicsCompressor(); lim.threshold.value = -3; lim.knee.value = 2; lim.ratio.value = 20; lim.attack.value = .001; lim.release.value = .12; lim.connect(actx.destination); return (mestre = lim); }
let amplificado = false, volume = null; const _buf = new Uint8Array(512);
async function amplifica() {
  if (amplificado) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state !== 'running') { try { await Promise.race([actx.resume(), new Promise(r => setTimeout(r, 300))]); } catch { } }
    if (actx.state !== 'running') return;
    amplificado = true;
    const src = actx.createMediaElementSource(audioEl), g = actx.createGain(); g.gain.value = GANHO;
    volume = actx.createAnalyser(); volume.fftSize = 512; src.connect(volume); // pra boca acompanhar a voz
    const comp = actx.createDynamicsCompressor(); comp.threshold.value = -16; comp.knee.value = 6; comp.ratio.value = 5; comp.attack.value = .003; comp.release.value = .2;
    src.connect(g); g.connect(comp); comp.connect(saida());
  } catch (e) { relata('amplificador falhou: ' + e.message); }
}
let temVoz = true, somDaFala = true;
function relata(t) { console.warn(t); try { window.__sock && window.__sock.emit('log', t); } catch { } }
let diegoFalando = false;
async function falarAudio(texto, audioUrl, ehDiego) {
  let dur = Math.max(2.5, texto.length / 14), fim, tocou = false;
  const done = new Promise(res => fim = res);
  const mudo = !somDaFala; if (mudo) audioUrl = null;
  if (audioUrl) {
    try {
      audioEl.src = audioUrl; audioEl.volume = 1; await amplifica(); await audioEl.play(); tocou = true;
      audioEl.onended = () => fim(); audioEl.onerror = () => fim();
      await new Promise(r => { if (isFinite(audioEl.duration)) r(); else audioEl.onloadedmetadata = r; setTimeout(r, 800); });
      if (isFinite(audioEl.duration)) dur = audioEl.duration;
    } catch (e) { relata('áudio 1 falhou: ' + (e && (e.name + ' ' + e.message))); }
    if (!tocou) {
      try {
        actx = actx || new (window.AudioContext || window.webkitAudioContext)();
        if (actx.state !== 'running') { try { await Promise.race([actx.resume(), new Promise(r => setTimeout(r, 400))]); } catch { } }
        if (actx.state !== 'running') throw new Error('som bloqueado: clique na tela');
        const ab = await actx.decodeAudioData(await (await fetch(audioUrl)).arrayBuffer());
        const src = actx.createBufferSource(); src.buffer = ab; const g2 = actx.createGain(); g2.gain.value = GANHO; src.connect(g2); g2.connect(saida());
        src.onended = () => fim(); src.start(); tocou = true; dur = ab.duration;
      } catch (e) { relata('áudio 2 falhou: ' + (e && (e.name + ' ' + e.message))); }
    }
  }
  if (!tocou && !audioUrl && !mudo && 'speechSynthesis' in window) {
    const u = new SpeechSynthesisUtterance(texto); u.lang = 'pt-BR'; u.rate = ehDiego ? 1.08 : batalha.ativa ? 1.3 : 1.02; u.pitch = ehDiego ? 1.15 : .8; // na batalha: mais rápido
    const vs = speechSynthesis.getVoices().filter(v => /pt[-_]BR/i.test(v.lang));
    const v = vs.find(v => /antonio|daniel|ricardo|male|masculin/i.test(v.name) && !/female|feminin|maria|francisca|luciana/i.test(v.name)) || vs[0];
    if (v) u.voice = v;
    u.onend = () => fim(); u.onerror = () => fim(); speechSynthesis.cancel(); speechSynthesis.speak(u); tocou = true;
  }
  const t0 = performance.now(); let ultimo = -1;
  const tick = () => { if (ehDiego) return; const k = Math.min(1, (performance.now() - t0) / (dur * 1000 * .92)); const nn = Math.ceil(texto.length * k); if (nn !== ultimo) { ultimo = nn; bResp.textContent = texto.slice(0, nn); bw = 0; } if (k < 1 && tio.falando) requestAnimationFrame(tick); };
  tick();
  const limite = new Promise(r => setTimeout(r, (dur + 6) * 1000));
  if (!tocou) setTimeout(() => fim(), dur * 1000);
  const minimo = new Promise(r => setTimeout(r, Math.max(2500, texto.length / 15 * 1000)));
  await Promise.race([Promise.all([done, minimo]), limite]);
  bResp.textContent = texto;
}
const falasVistas = new Set();
function receberFala(f) {
  if (f.id) { if (falasVistas.has(f.id)) return; falasVistas.add(f.id); if (falasVistas.size > 300) falasVistas.clear(); }
  if (f.batalha) atualizaBatalha(f.batalha);
  if (f.tipo === 'batalha') { const i = fila.findIndex(x => x.tipo !== 'batalha'); if (i >= 0) { fila.splice(i, 0, f); tocarProxima(); return; } }
  fila.push(f); tocarProxima();
}
let tocandoDesde = 0;
setInterval(() => { if (tocando && performance.now() - tocandoDesde > 120000) { relata('fala travada: destravando'); tocando = false; tio.falando = false; tocarProxima(); } }, 5000);
const FOTO_VAZIA = (n) => 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="#f59e0b"/><text x="20" y="27" font-size="20" text-anchor="middle" fill="#fff" font-family="Arial">' + ((n || '?')[0] || '?').toUpperCase() + '</text></svg>');
async function tocarProxima() {
  if (tocando || !fila.length) return;
  tocando = true; tocandoDesde = performance.now();
  const f = fila.shift();
  if (f.tipo === 'streamer') { // fala do Diego: só a voz dele (sem legenda nem balão), e a bolinha mexe com a voz
    somDaFala = temVoz; diegoFalando = true; streamer.fala(true);
    await falarAudio(f.resposta, f.audio, true);
    diegoFalando = false; streamer.fala(false);
    await espera(.5); if (f.onDone) f.onDone(); tocando = false; setTimeout(tocarProxima, 300); return;
  }
  reacaoStreamer(f);
  // balão: só nos comentários, agrados e chegadas (falando sozinho ou na batalha é só a voz, com a legenda embaixo)
  // comentário: sem balão (a tela fica limpa na batalha); ele responde chamando a pessoa pelo nome e a resposta sai na legenda
  const comBalao = f.tipo === 'presente' || f.tipo === 'chegada';
  if (comBalao) {
    bFoto.src = f.foto || FOTO_VAZIA(f.nome); bNome.textContent = f.nome ? '@' + f.nome : '';
    bPerg.textContent = '';
    if (f.presenteImg) { const im = document.createElement('img'); im.className = 'presente-img'; im.src = f.presenteImg; im.alt = ''; im.onerror = () => { im.src = 'img/coracao.png'; }; bPerg.appendChild(im); if ((f.qtd || 1) > 1) { const q = document.createElement('span'); q.className = 'presente-qtd'; q.textContent = f.qtd + 'x'; bPerg.appendChild(q); } }
    else bPerg.textContent = f.pergunta || (f.tipo === 'chegada' ? 'chegou na live 👋' : '');
    bPerg.style.display = bPerg.childNodes.length ? 'flex' : 'none';
    balao.classList.toggle('vip', !!f.vip);
    balao.style.display = 'flex'; bw = 0; balao.classList.remove('sai'); void balao.offsetWidth; balao.classList.add('entra');
  }
  legenda(f.tipo === 'batalha' || f.tipo === 'monologo' || f.tipo === 'comentario' ? f.resposta : '');
  bResp.textContent = '';
  somDaFala = temVoz;
  // movimento: na peruca, ele fala depois de vestido; nos outros, fala já levantando
  let mov = Promise.resolve();
  if (f.acao === 'diva') { mov = fazAcao('diva'); await espera(2.4); }
  else if (f.acao === 'tosse') { await fazAcao('tosse'); }
  else if (f.acao) mov = fazAcao(f.acao);
  let gesticulou = false;
  if (tio.estado === 'sentado' && !f.acao && tio.acts.falando2) { const op = FALANDO.filter(n => n !== ultFala && tio.acts[n]); ultFala = op[Math.floor(Math.random() * op.length)]; trocar(ultFala, .5); gesticulou = true; }
  tio.falando = true;
  await falarAudio(f.resposta, f.audio);
  tio.falando = false;
  if (gesticulou && tio.estado === 'sentado') emPe(.7);
  await Promise.race([mov, espera(f.acao === 'diva' ? 30 : 15)]);
  await espera(.9);
  if (comBalao) { balao.classList.remove('entra'); balao.classList.add('sai'); await espera(.35); balao.style.display = 'none'; }
  legenda('');
  if (f.onDone) f.onDone();
  tocando = false;
  setTimeout(tocarProxima, 400);
}
const legEl = document.getElementById('legenda');
function legenda(t) { if (!t) { legEl.classList.remove('mostra'); return; } legEl.textContent = t; legEl.classList.remove('mostra'); void legEl.offsetWidth; legEl.classList.add('mostra'); }

// ---------------- batalha (o que a tela mostra)
const faixa = document.getElementById('faixa-batalha');
function atualizaBatalha(b) {
  const comecou = b.ativa && !batalha.ativa;
  batalha = b;
  palco.classList.toggle('em-batalha', !!b.ativa);
  if (comecou) { faixa.querySelector('span').textContent = 'VS ' + (b.oponente || 'oponente'); faixa.classList.remove('mostra'); void faixa.offsetWidth; faixa.classList.add('mostra'); }
}

// ---------------- loop
const clock = new THREE.Clock(); const perf = { n: 0, t: 0 };
// &fps=30: desenha no máximo 30 quadros por segundo (o PC sem placa de vídeo aguenta a imagem nítida sem travar)
const FPS_MAX = Math.max(15, Math.min(60, parseInt(qs.get('fps') || '60', 10) || 60)); let ultQuadro = 0;
function loop() {
  requestAnimationFrame(loop);
  if (FPS_MAX < 60) { const agora = performance.now(); if (agora - ultQuadro < 1000 / FPS_MAX - 3) return; ultQuadro = agora; }
  const dt = Math.min(clock.getDelta(), window.__DTMAX || .05), now = performance.now(), t = now / 1000;
  if (pronto) {
    tio.obj.rotation.set(0, tio.yaw, 0);
    // os ossos que o código mexe (postura, braços, cabeça) voltam ao que a animação mandou no quadro anterior:
    // o three.js só reescreve um osso quando a animação muda o valor, então sem isso as correções iam se acumulando
    if (tio.ossosMexidos) for (const [o, q] of tio.ossosMexidos) o.quaternion.copy(q);
    tio.mixer.update(dt);
    if (!tio.ossosMexidos && tio.ossos) tio.ossosMexidos = [...new Set([...Object.values(tio.ossos), tio.cabeca])].filter(Boolean).map(o => [o, new THREE.Quaternion()]);
    if (tio.ossosMexidos) for (const [o, q] of tio.ossosMexidos) q.copy(o.quaternion);
    postura(dt);
    if (tio.boca) {
      let alvoB = 0;
      if (tio.falando) {
        if (volume && !audioEl.paused) { volume.getByteTimeDomainData(_buf); let s = 0; for (let i = 0; i < _buf.length; i++) { const d = (_buf[i] - 128) / 128; s += d * d; } alvoB = Math.min(1, Math.sqrt(s / _buf.length) * 5.5); }
        else alvoB = Math.max(0, Math.sin(now / 95) * .5 + Math.sin(now / 57) * .35 + .25); // sem medir o som: abre e fecha no ritmo de fala
      }
      tio.bocaK = (tio.bocaK || 0) + (alvoB - (tio.bocaK || 0)) * Math.min(1, dt * (alvoB > (tio.bocaK || 0) ? 28 : 16));
      tio.boca.uni.uAbre.value = window.__BOCAFIX ?? tio.bocaK * .033 * (window.__BOCA ?? 1);
    }
    aplicaPega(dt);
    if (tio.estado === 'sentado' && !tio.falando && !gestoAtual && now > proximaTrocaSentado) { tio.clipSentado = 'emPe'; proximaTrocaSentado = now + 12000 + Math.random() * 10000; }
    if (tio.estado === 'sentado' && mesaInfo && !batalha.ativa && !tocando && !fila.length && now > proximaMesa && now - ultimoControle > 90000) { const op = Object.keys(POSES_MESA).filter(p => p !== ultPose); vaiPraMesa(op[Math.floor(Math.random() * op.length)]); }
    if (tio.estado === 'mesa' && ((now > voltaMesaEm && !tocando) || batalha.ativa)) voltaDaMesa();
    if (tio.estado === 'sentado' && tio.ossos) { aplicaGesto(now); if (!tio.acts.idle) respira(now / 1000); }
    // cabeça acompanha a fala (balanço pequeno)
    if (tio.cabeca) { (tio.cabBase = tio.cabBase || new THREE.Quaternion()).copy(tio.cabeca.quaternion);
      if (tio.falando) { tio.cabeca.rotateX(Math.sin(now / 160) * .05); tio.cabeca.rotateY(Math.sin(now / 410) * .06); } }
    controleTeclado(dt, now);
    let nivelDiego = 0;
    if (diegoFalando && volume && !audioEl.paused) { volume.getByteTimeDomainData(_buf); let s = 0; for (let i = 0; i < _buf.length; i++) { const d = (_buf[i] - 128) / 128; s += d * d; } nivelDiego = Math.min(1, Math.sqrt(s / _buf.length) * 5.5); }
    streamer.anima(t, { nivelVoz: nivelDiego, dx: _dir.x, dz: _dir.y, jogando: teclas.size > 0 || pulando || (tio.estado === 'dancando' && dancaManualAte > 0) || now - ultimoControle < 2500 || now - (piloto.andou || 0) < 2500 });
    for (let k = animadores.length - 1; k >= 0; k--) if (animadores[k](dt) === false) animadores.splice(k, 1);
    quarto.atualiza(dt, t, batalha);
    const [cp, cl] = alvoCamera(t), k = 1 - Math.exp(-dt * 1.6);
    camPos.lerp(cp, k); camLook.lerp(cl, 1 - Math.exp(-dt * 3));
    camera.position.copy(camPos); camera.lookAt(camLook); if (window.__CAMF) window.__CAMF(camera);
    luzFrente.position.copy(camPos); luzFrente.position.y += 1.5; luzFrente.target.position.set(0, 1, 0);
  }
  renderer.render(scene, camera);
  posicionaBalao();
  perf.n++; perf.t += dt;
  if (perf.t > 2) { const fps = perf.n / perf.t; perf.n = 0; perf.t = 0; const alvo = fps < FPS_MAX * .75 ? Math.max(LEVE ? ESCALA_MIN : FPS_MAX < 60 ? .85 : .6, escala - .1) : fps > FPS_MAX * .96 && escala < Math.min(ESCALA_MAX, devicePixelRatio || 1) ? escala + .05 : escala; if (alvo !== escala) { escala = alvo; renderer.setPixelRatio(escala); } }
}
loop();

// ---------------- novo seguidor: faixa curta no topo
const segEl = document.getElementById('seguiu'); const segFila = []; let segAtivo = false;
function novoSeguidor(s) { if (segFila.length >= 6) segFila.pop(); segFila.push(s); if (!segAtivo) proximoSeguidor(); }
function proximoSeguidor() {
  const s = segFila.shift(); if (!s) { segAtivo = false; return; }
  segAtivo = true;
  segEl.querySelector('img').src = s.foto || FOTO_VAZIA(s.nome);
  segEl.querySelector('span').textContent = '@' + (s.nome || '').slice(0, 22);
  segEl.classList.remove('mostra'); void segEl.offsetWidth; segEl.classList.add('mostra');
  setTimeout(() => { segEl.classList.remove('mostra'); setTimeout(proximoSeguidor, 300); }, 3800);
}

// ---------------- conexão com o servidor
const status = document.getElementById('status');
function setStatus(t, ok) { status.textContent = t; status.className = ok ? 'ok' : ''; status.style.opacity = 1; clearTimeout(setStatus.t); setStatus.t = setTimeout(() => status.style.opacity = 0, ok ? 6000 : 12000); }
function botoesTeste(sock) {
  if (document.getElementById('testes')) return;
  const box = document.createElement('div'); box.id = 'testes';
  const bt = (txt, cmd, cls) => { const b = document.createElement('button'); b.textContent = txt; if (cls) b.className = cls; b.onclick = () => cmd === 'mesa' ? (tio.estado === 'mesa' ? voltaDaMesa() : vaiPraMesa(Object.keys(POSES_MESA).filter(p => p !== ultPose)[Math.floor(Math.random() * 2)])) : sock.emit('teste', cmd); box.appendChild(b); };
  bt('💬 Comentário', 'comentario'); bt('🌹 Agrado', 'presente'); bt('💃 Pedir dança', 'danca'); bt('🪑 Dança sozinho', 'sozinho'); bt('🤧 Tosse', 'tosse'); bt('🥊 Boxe + tep tep', 'boxe'); bt('🪵 Escrivaninha', 'mesa'); bt('🎧 Diego fala', 'diego_chat');
  bt('⚔️ Começar batalha', 'b_inicio', 'b'); bt('😬 Perdendo', 'b_perdendo', 'b'); bt('😎 Virou', 'b_ganhando', 'b'); bt('🗯️ Provocar', 'b_provoca', 'b');
  bt('🌹x4 Pequenos', 'ag_pequenos'); bt('🍩 Médio', 'ag_medio'); bt('🦁 Grande', 'ag_grande'); bt('👑 Lendário', 'ag_lendario'); bt('🌌 Absurdo', 'ag_absurdo');
  bt('⏱️ Últimos seg.', 'b_final', 'b'); bt('🏆 Ganhou', 'b_ganhou', 'b'); bt('💄 Perdeu (prenda)', 'b_perdeu', 'b');
  const esconde = document.createElement('button'); esconde.textContent = '🙈'; esconde.title = 'esconder botões'; esconde.onclick = () => box.classList.toggle('mini'); box.appendChild(esconde);
  palco.appendChild(box);
}
export function iniciar(cfg) {
  Object.assign(CFG, cfg);
  try { localStorage.setItem('juliusBatalha', JSON.stringify({ usuario: CFG.usuario, voz: CFG.voz })); } catch { }
  document.getElementById('inicio').style.display = 'none';
  amplifica();
  if (CFG.demo || typeof io === 'undefined') { // demonstração: tudo no navegador, sem servidor
    try { speechSynthesis.getVoices(); } catch { }
    botoesTeste(criaDemo({ receberFala, atualizaBatalha, setStatus }));
    setStatus('Demonstração: toque nos botões (voz do navegador)', true); return;
  }
  const sock = io();
  if (CFG.modoTeste) botoesTeste(sock);
  sock.on('connect', () => sock.emit('iniciar', { usuario: CFG.usuario, voz: CFG.voz, teste: !!CFG.modoTeste }));
  sock.on('status', (s) => setStatus(s.texto, s.ok));
  sock.on('fala', (f) => { f.onDone = () => sock.emit('tocou', f.id); receberFala(f); });
  sock.on('batalha', atualizaBatalha);
  sock.on('seguiu', novoSeguidor);
  sock.on('papel', (p) => { temVoz = !!p.voz; if (!temVoz) setStatus('Esta tela está sem voz (a voz sai só em uma tela, sem eco)', true); });
  sock.on('disconnect', () => setStatus('Servidor desconectado, tentando de novo…'));
  window.__sock = sock;
}
document.getElementById('in-user').value = CFG.usuario;
document.getElementById('in-voz').value = CFG.voz;
document.getElementById('btn-live').onclick = () => { const u = document.getElementById('in-user').value.replace(/^@/, '').trim(); if (!u) return alert('Digite o @ da live'); iniciar({ usuario: u, voz: document.getElementById('in-voz').value.trim() }); };
document.getElementById('btn-teste').onclick = () => iniciar({ usuario: '', voz: document.getElementById('in-voz').value.trim(), modoTeste: true });
if (CFG.auto && CFG.usuario) iniciar({});
if (qs.get('teste') === '1') iniciar({ modoTeste: true });
document.addEventListener('pointerdown', () => { amplifica(); try { actx && actx.resume(); } catch { } });
window.__tio = tio; window.__acao = fazAcao; window.__gesto = comecaGesto; window.__bocaDbg = () => { const m = tio.malhas.find(m => m.isSkinnedMesh), w = m.geometry.attributes.jawW, c = new Float32Array(w.count * 3); for (let i = 0; i < w.count; i++) { const k = w.getX(i); c[i * 3] = 1; c[i * 3 + 1] = 1 - k; c[i * 3 + 2] = 1 - k; } m.geometry.setAttribute('color', new THREE.BufferAttribute(c, 3)); m.material.vertexColors = true; m.material.map = null; m.material.needsUpdate = true; }; window.__wig = () => roupaDiva ? [roupaDiva.alturaCabeca.toFixed(3), tio.cabeca.getWorldPosition(new THREE.Vector3()).toArray().map(v => v.toFixed(2)).join(','), ...roupaDiva.pecas.filter(p => p.userData.peruca).map(p => p.getWorldPosition(new THREE.Vector3()).toArray().map(v => v.toFixed(2)).join(',') + (p.visible ? '' : '(oculta)') + ' s' + p.getWorldScale(new THREE.Vector3()).toArray().map(v => v.toFixed(2)).join('/'))] : null; window.__pose = (n, tt) => { tio.estado = 'teste'; trocar(n, .01); const a = tio.acts[n]; a.time = tt < 0 ? a.getClip().duration + tt : tt; a.timeScale = 0; }; window.__tira = tiraCadeira; window.__poe = poeCadeira; window.__pega = (v) => { pega.alvo = v; }; window.__sp = () => [tio.ossos.Spine1.quaternion.toArray().map(x => x.toFixed(2)).join(','), pega.w.toFixed(2), Object.entries(tio.acts).filter(([k, a]) => a.isRunning() && a.getEffectiveWeight() > .01).map(([k, a]) => k + ':' + a.getEffectiveWeight().toFixed(2) + ':' + a.timeScale).join(' ')]; window.__mesa = vaiPraMesa; window.__volta = voltaDaMesa; window.__mi = () => mesaInfo; window.__pesos = () => Object.entries(tio.acts).filter(([k, a]) => a.getEffectiveWeight() > .01).map(([k, a]) => k + ':' + a.getEffectiveWeight().toFixed(2) + (a.isRunning() ? '' : '(parado)')); window.__clipe = (n) => { tio.estado = 'teste'; gestoAtual = null; trocar(n, .2); }; window.__acaoClip = (c) => levantaEDanca(9, c); window.__dbg = () => { const v = new THREE.Vector3(), h = new THREE.Vector3(); tio.ossos.RightHand.getWorldPosition(v); tio.cabeca.getWorldPosition(h); return [v.toArray().map(x => x.toFixed(2)), h.toArray().map(x => x.toFixed(2)), gestoAtual && gestoAtual.nome]; }; window.__roupa = () => { try { return !!montaRoupaDiva(); } catch (e) { return 'erro: ' + e.message; } }; window.__bat = atualizaBatalha; window.__fala = receberFala;

// ---------------- música de fundo (parte 2 da trilha), em loop e bem baixinha: ~30% do volume da voz
// (a voz sai com ganho e compressor; a música já vem alta, então 0.3 no elemento fica perto de 30% da fala)
const MUSICA_VOL = Math.max(0, Math.min(1, parseFloat(qs.get('musica') ?? '0.3')));
const musica = { el: null, v: 0, tocando: false };
setInterval(() => {
  if (MUSICA_VOL <= 0 || window.DEMO) return; // no teste fica sem música
  const deve = pronto && temVoz;
  if (deve && !musica.tocando) {
    if (!musica.el) { musica.el = new Audio('sons/musica.mp3'); musica.el.loop = true; musica.el.preload = 'auto'; musica.el.volume = 0; }
    musica.tocando = true; musica.el.play().catch(() => { musica.tocando = false; });
  }
  if (!musica.el) return;
  musica.v += ((deve ? MUSICA_VOL : 0) - musica.v) * .2; // entra e sai suave
  musica.el.volume = Math.max(0, Math.min(1, musica.v));
}, 250);
