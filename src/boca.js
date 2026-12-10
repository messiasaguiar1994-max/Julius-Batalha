// Boca do Julius: o modelo não tem osso de queixo nem formas de boca, então a boca é aberta "na marra":
// os vértices do queixo e do lábio de baixo giram em volta de um ponto perto da orelha (como uma mandíbula),
// e o quanto abre acompanha o volume da voz.
import * as THREE from 'three';

export function montaBoca(malha, ossos) {
  const geo = malha.geometry, pos = geo.attributes.position, sk = malha.skeleton;
  const idx = (re) => sk.bones.findIndex(b => re.test(b.name));
  const bindPos = (i) => new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[i].clone().invert());
  const iHead = idx(/Head$/), iNeck = idx(/Neck$/), iLs = idx(/LeftShoulder$/), iRs = idx(/RightShoulder$/), iLf = idx(/LeftFoot$/), iLt = idx(/LeftToeBase$/);
  if ([iHead, iNeck, iLs, iRs].some(i => i < 0)) return null;
  // eixos do rosto no espaço da malha (pose de repouso)
  const H = bindPos(iHead), N = bindPos(iNeck);
  const up = new THREE.Vector3(0, 1, 0); // na pose de repouso o corpo está em pé: usa o vertical de verdade (o pescoço é inclinado)
  const lat = bindPos(iLs).sub(bindPos(iRs)); lat.addScaledVector(up, -lat.dot(up)).normalize();
  let fr = new THREE.Vector3().crossVectors(lat, up).normalize();
  if (iLf >= 0 && iLt >= 0 && bindPos(iLt).sub(bindPos(iLf)).dot(fr) < 0) fr.negate(); // a frente é pra onde os dedos do pé apontam
  // medidas em "A" = distância do osso da cabeça até a ponta do topo (perfil medido no modelo:
  // queixo ~0, linha dos lábios ~0.15A, ponta do nariz ~0.38A, papada/pescoço abaixo de -0.03A)
  const iT = idx(/HeadTop_End$/);
  const A = iT >= 0 ? bindPos(iT).distanceTo(H) : 1.4 * H.distanceTo(N);
  const v = new THREE.Vector3();
  const w = new Float32Array(pos.count), g = new Float32Array(pos.count);
  // perfil medido: queixo de baixo ~0.02A, lábio de baixo ~0.10–0.14A, lábio de cima ~0.16–0.27A, nariz ~0.35–0.44A
  const yLab = .2225 * A;
  const suave = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).sub(H);
    const u = v.dot(up) / A, f = v.dot(fr) / A, l = Math.abs(v.dot(lat)) / A;
    if (f < .05 || u > .245 || u < -.3) continue;
    // tudo que fica abaixo da linha da boca vai junto (queixo, papada, lados da mandíbula),
    // sumindo devagar pro pescoço e pras orelhas: assim a malha estica em vez de rasgar
    const kU = suave((.2224 - u) / .0018) * suave((u + .28) / .18);
    const kL = 1 - suave((l - .12) / .25);
    const kF = suave((f - .05) / .2);
    w[i] = kU * kL * kF;
  }
  geo.setAttribute('jawW', new THREE.BufferAttribute(w, 1));
  geo.setAttribute('gapW', new THREE.BufferAttribute(g, 1));
  const pivo = H.clone().addScaledVector(up, .2 * A).addScaledVector(fr, -.05 * A);
  const uni = { uAbre: { value: 0 }, uPivo: { value: pivo }, uEixo: { value: lat.clone() }, uSinal: { value: 1 }, uH: { value: H.clone() }, uUp: { value: up.clone() }, uLat: { value: lat.clone() }, uFr: { value: fr.clone() }, uA: { value: A }, uYL: { value: yLab } };
  const prep = (mat) => {
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uni);
      sh.vertexShader = 'attribute float jawW;\nattribute float gapW;\nvarying float vGap;\nvarying vec3 vBind;\nvarying float vW;\nuniform float uAbre;\nuniform float uSinal;\nuniform vec3 uPivo;\nuniform vec3 uEixo;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vGap = gapW * uAbre; vBind = position; vW = jawW;
        { float a = uAbre * jawW * uSinal; vec3 r = transformed - uPivo; float c = cos(a), s = sin(a);
          transformed = uPivo + r * c + cross(uEixo, r) * s + uEixo * dot(uEixo, r) * (1.0 - c); }`);
      sh.fragmentShader = 'float bocaM = 0.0;\nfloat bocaD = 0.0;\nvarying float vGap;\nvarying vec3 vBind;\nvarying float vW;\nuniform float uAbre;\nuniform vec3 uH;\nuniform vec3 uUp;\nuniform vec3 uLat;\nuniform vec3 uFr;\nuniform float uA;\nuniform float uYL;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        { vec3 d = vBind - uH; float u = dot(d, uUp) / uA, l = dot(d, uLat) / uA, f = dot(d, uFr) / uA;
          float ab = clamp(uAbre / .03, 0.0, 1.0);
          // o que foi esticado entre o lábio de cima (peso 0) e o de baixo (peso 1) vira o "buraco" da boca
          float tt = .12 + .3 * ab; float est = smoothstep(.0, .015, vW) * (1.0 - smoothstep(tt * .6, tt, vW));
          float zona = (1.0 - smoothstep(.12, .16, abs(l))) * smoothstep(.17, .2, u) * (1.0 - smoothstep(.27, .3, u)) * smoothstep(.42, .48, f);
          float e = pow(l / .085, 2.0) + pow((u - .2225) / (.003 + .005 * ab), 2.0);
          float elip = (1.0 - smoothstep(.6, 1.0, e)) * smoothstep(.42, .48, f);
          float m = max(smoothstep(.0, .45, est * zona), elip) * smoothstep(.0, .12, ab);
          bocaM = m; bocaD = 0.0; }`).replace('#include <opaque_fragment>', `outgoingLight = mix(outgoingLight, mix(vec3(.06, .02, .015), vec3(.62, .57, .5), bocaD), bocaM * .88);
#include <opaque_fragment>`);
    };
    mat.customProgramCacheKey = () => 'boca-julius';
    mat.needsUpdate = true;
  };
  prep(malha.material);
  return { uni, prep, n: w.filter(x => x > 0).length, ng: g.filter(x => x > 0).length };
}
