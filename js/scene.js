/**
 * JUMPING SINGULARITY — Three.js WebGL 3D Gallery Engine
 * 純白〜プラチナホワイト空間 × 2ドローコールInstancedMesh（全333体）
 * 4モード3Dモーフィング: HELIX / ZERO-G / SPHERE / INDEX
 */

import * as THREE from '../vendor/three.module.js';

const PLATE_SIZE = 1.48;

// 決定的擬似乱数（リロードしても美しい配置を保つ）
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

const VERTEX_SHADER = /* glsl */ `
  attribute vec4 aUvRect;
  attribute vec4 aVisual; // x: hover, y: selected, z: opacity, w: pickup

  varying vec2 vUv;
  varying vec4 vUvRect;
  varying vec4 vVisual;
  varying float vFogDepth;

  void main() {
    vUv = uv;
    vUvRect = aUvRect;
    vVisual = aVisual;

    vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    vFogDepth = -mvPosition.z;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uAtlas;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;
  uniform float uSelectedHide; // hero mesh active時に元plateを控えめに

  varying vec2 vUv;
  varying vec4 vUvRect;
  varying vec4 vVisual;
  varying float vFogDepth;

  void main() {
    float hover = vVisual.x;
    float selected = vVisual.y;
    float alpha = vVisual.z;
    float pickup = vVisual.w;

    if (alpha <= 0.02) discard;

    // プレート外周の純白プラチナフレーム
    float framePad = 0.036;
    vec2 edge = abs(vUv - 0.5) * 2.0; // 0..1
    float maxEdge = max(edge.x, edge.y);

    // 画像エリア
    bool insideImage = (vUv.x >= framePad && vUv.x <= 1.0 - framePad &&
                        vUv.y >= framePad && vUv.y <= 1.0 - framePad);

    vec3 color;
    if (insideImage) {
      vec2 frameUv = (vUv - framePad) / (1.0 - framePad * 2.0);
      // ミップマップ滲み防止の微小パディング
      float pad = 0.004;
      vec2 safeUv = mix(vec2(pad), vec2(1.0 - pad), frameUv);
      // flipY=true のテクスチャに対して上端原点 atlas.v を変換
      vec2 atlasUv = vec2(
        vUvRect.x + safeUv.x * vUvRect.z,
        (1.0 - vUvRect.y - vUvRect.w) + safeUv.y * vUvRect.w
      );
      color = texture2D(uAtlas, atlasUv).rgb;

      // 厳選インジケータ（右上隅に極小シグナルオレンジドット）
      if (pickup > 0.5) {
        vec2 dotCenter = vec2(1.0 - framePad - 0.055, 1.0 - framePad - 0.055);
        float d = length(vUv - dotCenter);
        float dotMask = 1.0 - smoothstep(0.020, 0.026, d);
        float ringMask = 1.0 - smoothstep(0.029, 0.034, d);
        color = mix(color, vec3(1.0, 1.0, 1.0), ringMask * 0.9);
        color = mix(color, vec3(1.0, 0.32, 0.106), dotMask);
      }
    } else {
      // 純白プラチナ枠＋繊細なヘアラインボーダー
      vec3 frameWhite = vec3(0.985, 0.988, 0.994);
      vec3 borderCol = vec3(0.80, 0.83, 0.87);
      vec3 orange = vec3(1.0, 0.32, 0.106);
      float outerLine = smoothstep(0.968, 0.992, maxEdge);
      color = mix(frameWhite, borderCol, outerLine * 0.85);

      float accentStrength = clamp(hover * 0.85 + selected, 0.0, 1.0);
      if (accentStrength > 0.01) {
        float accentLine = smoothstep(0.935, 0.975, maxEdge);
        color = mix(color, orange, accentLine * accentStrength);
      }
    }

    // 選択中はほんのり白抜け抑止、非選択ホバーもクリアに
    float fogFactor = smoothstep(uFogNear, uFogFar, vFogDepth);
    // 選択中またはホバー時はフォグを弱めて鮮明に見せる
    fogFactor *= (1.0 - clamp(hover * 0.55 + selected * 0.9, 0.0, 0.9));

    vec3 outColor = mix(color, uFogColor, fogFactor);
    float finalAlpha = alpha;
    if (selected > 0.5 && uSelectedHide > 0.5) {
      finalAlpha *= 0.0;
    }
    gl_FragColor = vec4(outColor, finalAlpha);

    #include <colorspace_fragment>
  }
`;

export class GalleryScene {
  constructor({ canvas, metadata, onSelect, onHover, onTelemetry, onProgress, onDuelPick, onDuelHover, onDuelHoldProgress, onDuelHoldSelect }) {
    this.canvas = canvas;
    this.metadata = metadata;
    this.robots = metadata.robots;
    this.count = this.robots.length;

    this.onSelect = onSelect;
    this.onHover = onHover;
    this.onTelemetry = onTelemetry;
    this.onProgress = onProgress;
    this.onDuelPick = onDuelPick;
    this.onDuelHover = onDuelHover;
    this.onDuelHoldProgress = onDuelHoldProgress;
    this.onDuelHoldSelect = onDuelHoldSelect;

    this.duelHold = {
      active: false,
      side: -1,
      startAt: 0,
      triggered: false,
      startX: 0,
      startY: 0,
    };
    this._ignoreNextPointerUp = false;

    this.mode = 'helix';
    this.last3DMode = 'helix';
    this.selectedIndex = -1;
    this.hoveredIndex = -1;
    this.filterFlags = new Array(this.count).fill(true);
    this.favoriteIds = new Set();

    // 3D TOWER DUEL アリーナ状態
    this.duelHeroes = [];
    this.duelState = {
      active: false,
      phase: 'idle', // 'idle' | 'enter' | 'choose' | 'resolve'
      pair: [-1, -1],
      phaseStart: 0,
      startPos: [new THREE.Vector3(), new THREE.Vector3()],
      startQuat: [new THREE.Quaternion(), new THREE.Quaternion()],
      keepLeft: false,
      winnerSide: -1,
      hoveredSide: -1,
      hoverAmt: [0, 0],
      camSnapshotPos: new THREE.Vector3(),
      camSnapshotLook: new THREE.Vector3(),
    };

    // カメラ・操作状態
    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this.scrollProgress = 0.78; // 螺旋の初期高度（上層〜中層を見やすく表示）
    this.scrollTarget = 0.78;
    this.scrollVelocity = 0;
    this.zoomNorm = 0.5; // 0(遠) .. 1(近)

    this.orbitYaw = 0;
    this.orbitYawTarget = 0;
    this.orbitPitch = 0.04;
    this.orbitPitchTarget = 0.04;
    this.sphereYaw = 0;
    this.sphereYawTarget = 0;
    this.spherePitch = 0.14;
    this.spherePitchTarget = 0.14;

    this.pointer = new THREE.Vector2(-10, -10);
    this.pointerNDC = new THREE.Vector2(-10, -10);
    this.isPointerDown = false;
    this.pointerMoved = false;
    this.dragLastX = 0;
    this.dragLastY = 0;

    // ランダムジャンプ飛行アニメーション
    this.jumpAnim = null;
    this.fovCurrent = 45;
    this.fovTarget = 45;

    // 現在のカメラ位置／注視点ターゲット
    this.camPos = new THREE.Vector3(0, 1.5, 22);
    this.camLook = new THREE.Vector3(0, 1.2, 0);
    this.currentCamLook = new THREE.Vector3(0, 1.2, 0);
    this.desiredCamPos = new THREE.Vector3(0, 1.5, 22);
    this.desiredCamLook = new THREE.Vector3(0, 1.2, 0);

    // インスタンス状態バッファ
    this.curPos = new Array(this.count);
    this.curQuat = new Array(this.count);
    this.curScale = new Float32Array(this.count).fill(1);
    this.curAlpha = new Float32Array(this.count).fill(1);
    this.hoverAmt = new Float32Array(this.count).fill(0);
    this.selectAmt = new Float32Array(this.count).fill(0);

    // 4モードのベース配置
    this.layouts = {
      helix: [],
      'zero-g': [],
      sphere: [],
      index: [],
    };
    this.helixMinY = 0;
    this.helixMaxY = 0;

    // 再利用オブジェクト
    this._dummy = new THREE.Object3D();
    this._tmpVec = new THREE.Vector3();
    this._tmpVec2 = new THREE.Vector3();
    this._tmpQuat = new THREE.Quaternion();
    this._tmpLookObj = new THREE.Object3D();
    this._raycaster = new THREE.Raycaster();
    this._invMat = new THREE.Matrix4();

    // 高精細ヒーローメッシュ（選択中1体をクッキリ表示）
    this.heroGroup = null;
    this.heroImageMat = null;
    this.heroActiveIndex = -1;
    this.heroLoadedUrl = '';
    this.textureCache = new Map();

    // グループ・メッシュ
    this.meshes = [];
    this.sheetEntries = []; // sheetIdx -> [{robotIndex, localIdx}]
    this.rafId = 0;
    this.destroyed = false;
  }

  async init() {
    this._setupRenderer();
    this._setupEnvironment();
    this._computeLayouts();
    await this._loadAtlasesAndBuildMeshes();
    this._setupHeroMesh();
    this._bindEvents();

    // 初期配置を即座にスナップ
    for (let i = 0; i < this.count; i++) {
      const target = this.layouts.helix[i];
      this.curPos[i] = target.pos.clone();
      this.curQuat[i] = target.quat.clone();
      this.curScale[i] = target.scale;
    }

    this._resize();
    this._startLoop();
  }

  _setupRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(0xf6f8fb, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;

    this.scene = new THREE.Scene();
    this.scene.background = null;
    this.scene.fog = new THREE.Fog(0xf6f8fb, 34, 96);

    this.camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.2, 160);
    this.camera.position.copy(this.camPos);
  }

  _setupEnvironment() {
    // 純白のスタジオ空間をほのかに感じさせる床プレーンと精密グリッド
    const floorGeo = new THREE.CircleGeometry(70, 64);
    const floorMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -21;
    this.scene.add(floor);

    const grid = new THREE.GridHelper(120, 48, 0xd8dee7, 0xe8ecf2);
    grid.position.y = -20.95;
    grid.material.transparent = true;
    grid.material.opacity = 0.52;
    this.scene.add(grid);

    // 螺旋タワーの極細中心軸ガイドライン（光学測定器のような上品さ）
    const axisGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, -24, 0),
      new THREE.Vector3(0, 32, 0),
    ]);
    const axisMat = new THREE.LineBasicMaterial({
      color: 0xd0d7e2,
      transparent: true,
      opacity: 0.48,
    });
    this.axisLine = new THREE.Line(axisGeo, axisMat);
    this.scene.add(this.axisLine);

    // 同心円リング（床の測定ガイド）
    this.rings = new THREE.Group();
    [7.4, 11.2, 16.0].forEach((r, idx) => {
      const ringGeo = new THREE.RingGeometry(r - 0.025, r + 0.025, 96);
      const ringMat = new THREE.MeshBasicMaterial({
        color: idx === 0 ? 0xff521b : 0xcbd2dd,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: idx === 0 ? 0.2 : 0.35,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = -20.9;
      this.rings.add(ring);
    });
    this.scene.add(this.rings);
  }

  _computeLayouts() {
    const rng = mulberry32(20261227);
    const dummy = new THREE.Object3D();

    // 1. HELIX（白亜の3D螺旋タワー）
    const helixRadius = 7.45;
    const stepY = 0.142;
    const stepAngle = 0.285;
    const totalH = (this.count - 1) * stepY;
    this.helixMinY = -totalH * 0.44;
    this.helixMaxY = totalH * 0.56;

    for (let i = 0; i < this.count; i++) {
      // floor (1..333) に基づいて1F=最下段、333F=最上階に配置
      const floorIdx = (this.robots[i].floor ?? i + 1) - 1;
      const angle = floorIdx * stepAngle;
      const y = this.helixMinY + floorIdx * stepY;
      const x = Math.cos(angle) * helixRadius;
      const z = Math.sin(angle) * helixRadius;
      const pos = new THREE.Vector3(x, y, z);

      dummy.position.copy(pos);
      dummy.lookAt(x * 2.0, y, z * 2.0);
      this.layouts.helix.push({
        pos,
        quat: dummy.quaternion.clone(),
        scale: 1.0,
        angle,
        baseRadius: helixRadius,
        baseY: y,
      });
    }

    // 2. ZERO-G（無重力フィールドに333体が浮遊）
    for (let i = 0; i < this.count; i++) {
      // 中心が詰まりすぎない層状ランダム分布
      const band = (i / this.count) * 2 - 1; // -1..1
      const rX = (rng() * 2 - 1) * 16.5;
      const rY = (rng() * 2 - 1) * 9.5 + Math.sin(i * 0.7) * 1.4;
      const rZ = band * 12.0 + (rng() * 2 - 1) * 5.2 - 1.5;
      const pos = new THREE.Vector3(rX, rY, rZ);

      dummy.position.copy(pos);
      dummy.rotation.set(
        (rng() - 0.5) * 0.24,
        (rng() - 0.5) * 0.48,
        (rng() - 0.5) * 0.16
      );
      this.layouts['zero-g'].push({
        pos,
        quat: dummy.quaternion.clone(),
        scale: 0.86 + rng() * 0.34,
        phase: rng() * Math.PI * 2,
        driftSpeed: 0.45 + rng() * 0.65,
        driftAmp: 0.25 + rng() * 0.45,
      });
    }

    // 3. SPHERE（色相順に並ぶ巨大浮遊球体）
    const sortedByColor = this.robots
      .map((r, idx) => ({
        idx,
        hue: r.color?.hue ?? 0,
        light: r.color?.hsl?.[2] ?? 50,
      }))
      .sort((a, b) => a.hue - b.hue || a.light - b.light);

    const sphereRank = new Array(this.count);
    sortedByColor.forEach((item, rank) => {
      sphereRank[item.idx] = rank;
    });

    const sphereR = 10.6;
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < this.count; i++) {
      const rank = sphereRank[i];
      const yNorm = 1 - (rank / Math.max(1, this.count - 1)) * 2;
      const ringR = Math.sqrt(Math.max(0, 1 - yNorm * yNorm));
      const theta = golden * rank;
      const pos = new THREE.Vector3(
        Math.cos(theta) * ringR * sphereR,
        yNorm * sphereR,
        Math.sin(theta) * ringR * sphereR
      );
      dummy.position.copy(pos);
      dummy.lookAt(pos.x * 2, pos.y * 2, pos.z * 2);
      this.layouts.sphere.push({
        pos,
        quat: dummy.quaternion.clone(),
        scale: 0.96,
        basePos: pos.clone(),
      });
    }

    // 4. INDEX（背景に優雅に広がるリング待機配置）
    for (let i = 0; i < this.count; i++) {
      const angle = (i / this.count) * Math.PI * 2 * 3;
      const rad = 20 + (i % 5) * 2.2;
      const pos = new THREE.Vector3(
        Math.cos(angle) * rad,
        ((i % 13) - 6) * 1.9,
        Math.sin(angle) * rad - 8
      );
      dummy.position.copy(pos);
      dummy.lookAt(0, pos.y, 0);
      this.layouts.index.push({
        pos,
        quat: dummy.quaternion.clone(),
        scale: 0.72,
      });
    }
  }

  async _loadAtlasesAndBuildMeshes() {
    const sheets = this.metadata.atlas.sheets;
    const loader = new THREE.TextureLoader();
    this.textureLoader = loader;

    // シートごとに該当ロボットを振り分け
    this.sheetEntries = sheets.map(() => []);
    this.robots.forEach((robot, robotIndex) => {
      this.sheetEntries[robot.atlas.sheet].push({
        robotIndex,
        localIdx: this.sheetEntries[robot.atlas.sheet].length,
      });
    });

    const planeGeo = new THREE.PlaneGeometry(PLATE_SIZE, PLATE_SIZE);
    let loadedCount = 0;

    await Promise.all(
      sheets.map((sheetUrl, sheetIdx) =>
        loader.loadAsync(sheetUrl).then((texture) => {
          texture.colorSpace = THREE.SRGBColorSpace;
          texture.minFilter = THREE.LinearMipmapLinearFilter;
          texture.magFilter = THREE.LinearFilter;
          texture.generateMipmaps = true;
          texture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
          texture.needsUpdate = true;

          const entries = this.sheetEntries[sheetIdx];
          const geom = planeGeo.clone();

          const uvRects = new Float32Array(entries.length * 4);
          const visuals = new Float32Array(entries.length * 4);

          entries.forEach(({ robotIndex, localIdx }) => {
            const r = this.robots[robotIndex];
            uvRects[localIdx * 4 + 0] = r.atlas.u;
            uvRects[localIdx * 4 + 1] = r.atlas.v;
            uvRects[localIdx * 4 + 2] = r.atlas.w;
            uvRects[localIdx * 4 + 3] = r.atlas.h;

            visuals[localIdx * 4 + 0] = 0; // hover
            visuals[localIdx * 4 + 1] = 0; // selected
            visuals[localIdx * 4 + 2] = 1; // opacity
            visuals[localIdx * 4 + 3] = this.favoriteIds.has(r.id) ? 1 : 0;
          });

          geom.setAttribute('aUvRect', new THREE.InstancedBufferAttribute(uvRects, 4));
          geom.setAttribute('aVisual', new THREE.InstancedBufferAttribute(visuals, 4));

          const mat = new THREE.ShaderMaterial({
            uniforms: {
              uAtlas: { value: texture },
              uFogColor: { value: new THREE.Color(0xf6f8fb) },
              uFogNear: { value: 30.0 },
              uFogFar: { value: 86.0 },
              uSelectedHide: { value: 0.0 },
            },
            vertexShader: VERTEX_SHADER,
            fragmentShader: FRAGMENT_SHADER,
            transparent: true,
            side: THREE.DoubleSide,
          });

          const mesh = new THREE.InstancedMesh(geom, mat, entries.length);
          mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          mesh.frustumCulled = false;
          mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 200);
          mesh.userData = { sheetIdx, entries };
          this.scene.add(mesh);
          this.meshes[sheetIdx] = mesh;

          loadedCount++;
          this.onProgress?.(loadedCount / sheets.length);
        })
      )
    );
  }

  _setupHeroMesh() {
    this.heroGroup = new THREE.Group();
    this.heroGroup.visible = false;

    // 外枠プラチナホワイトプレート
    const backGeo = new THREE.PlaneGeometry(PLATE_SIZE, PLATE_SIZE);
    const backMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
    });
    const backMesh = new THREE.Mesh(backGeo, backMat);
    backMesh.position.z = -0.008;
    this.heroGroup.add(backMesh);

    // オレンジの精密極細フレーム（選択アクセント）
    const edgeGeo = new THREE.EdgesGeometry(new THREE.PlaneGeometry(PLATE_SIZE * 1.002, PLATE_SIZE * 1.002));
    const edgeMat = new THREE.LineBasicMaterial({ color: 0xff521b });
    const edgeLine = new THREE.LineSegments(edgeGeo, edgeMat);
    edgeLine.position.z = 0.004;
    this.heroGroup.add(edgeLine);

    // 高精細ロボット画像プレーン
    const innerSize = PLATE_SIZE * (1 - 0.036 * 2);
    const imgGeo = new THREE.PlaneGeometry(innerSize, innerSize);
    this.heroImageMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const imgMesh = new THREE.Mesh(imgGeo, this.heroImageMat);
    imgMesh.position.z = 0.002;
    this.heroGroup.add(imgMesh);

    this.scene.add(this.heroGroup);

    // 3D DUEL 左右ヒーロープレート2体
    this.duelHeroes = [this._createDuelHeroPlate(0), this._createDuelHeroPlate(1)];
  }

  _createDuelHeroPlate(side) {
    const group = new THREE.Group();
    group.visible = false;

    const backGeo = new THREE.PlaneGeometry(PLATE_SIZE, PLATE_SIZE);
    const backMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 1,
    });
    const backMesh = new THREE.Mesh(backGeo, backMat);
    backMesh.position.z = -0.01;
    backMesh.userData = { duelSide: side };
    group.add(backMesh);

    const edgeGeo = new THREE.EdgesGeometry(new THREE.PlaneGeometry(PLATE_SIZE * 1.008, PLATE_SIZE * 1.008));
    const edgeMat = new THREE.LineBasicMaterial({
      color: 0xcbd2dd,
      transparent: true,
      opacity: 0.9,
    });
    const edgeLine = new THREE.LineSegments(edgeGeo, edgeMat);
    edgeLine.position.z = 0.005;
    group.add(edgeLine);

    const innerSize = PLATE_SIZE * (1 - 0.038 * 2);
    const imgGeo = new THREE.PlaneGeometry(innerSize, innerSize);
    const imgMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      toneMapped: false,
      transparent: true,
      opacity: 1,
    });
    const imgMesh = new THREE.Mesh(imgGeo, imgMat);
    imgMesh.position.z = 0.002;
    imgMesh.userData = { duelSide: side };
    group.add(imgMesh);

    group.userData = {
      side,
      robotIndex: -1,
      backMat,
      imgMat,
      edgeMat,
      hitMesh: imgMesh,
      backMesh,
    };
    this.scene.add(group);
    return group;
  }

  _loadDuelHeroTexture(side, robotIndex) {
    const hero = this.duelHeroes[side];
    if (!hero || robotIndex < 0) return;
    const robot = this.robots[robotIndex];
    hero.userData.robotIndex = robotIndex;

    const applyTex = (tex) => {
      if (hero.userData.robotIndex !== robotIndex) return;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      hero.userData.imgMat.map = tex;
      hero.userData.imgMat.needsUpdate = true;
      hero.visible = true;
    };

    const loadCached = (url) => {
      if (this.textureCache.has(url)) {
        return Promise.resolve(this.textureCache.get(url));
      }
      return this.textureLoader.loadAsync(url).then((tex) => {
        this.textureCache.set(url, tex);
        return tex;
      });
    };

    loadCached(robot.thumb)
      .then((tex) => {
        applyTex(tex);
        return loadCached(robot.full);
      })
      .then((fullTex) => applyTex(fullTex))
      .catch(() => {});
  }

  rebuildHelixLayout() {
    const dummy = new THREE.Object3D();
    const helixRadius = 7.45;
    const stepY = 0.142;
    const stepAngle = 0.285;
    for (let i = 0; i < this.count; i++) {
      const floorIdx = (this.robots[i].floor ?? i + 1) - 1;
      const angle = floorIdx * stepAngle;
      const y = this.helixMinY + floorIdx * stepY;
      const x = Math.cos(angle) * helixRadius;
      const z = Math.sin(angle) * helixRadius;
      const pos = new THREE.Vector3(x, y, z);
      dummy.position.copy(pos);
      dummy.lookAt(x * 2.0, y, z * 2.0);
      this.layouts.helix[i] = {
        pos,
        quat: dummy.quaternion.clone(),
        scale: 1.0,
        angle,
        baseRadius: helixRadius,
        baseY: y,
      };
    }
  }

  startDuel(pair, { keepLeft = false } = {}) {
    if (this.mode === 'index') {
      this.setMode(this.last3DMode || 'helix', { preserveSelection: true });
    }
    if (this.selectedIndex >= 0) {
      this.clearSelection({ silent: true });
    }
    this.jumpAnim = null;

    const wasActive = this.duelState.active;
    if (!wasActive) {
      this.duelState.camSnapshotPos.copy(this.camera.position);
      this.duelState.camSnapshotLook.copy(this.currentCamLook);
    }

    this.duelState.active = true;
    this.duelState.phase = 'enter';
    this.duelState.phaseStart = this.elapsed;
    this.duelState.pair = [pair[0], pair[1]];
    this.duelState.keepLeft = keepLeft && wasActive;
    this.duelState.winnerSide = -1;
    this.duelState.hoveredSide = -1;

    [0, 1].forEach((side) => {
      const idx = pair[side];
      const hero = this.duelHeroes[side];
      if (side === 0 && this.duelState.keepLeft && hero.visible) {
        this.duelState.startPos[side].copy(hero.position);
        this.duelState.startQuat[side].copy(hero.quaternion);
      } else {
        const srcPos = this.curPos[idx] ? this.curPos[idx] : new THREE.Vector3(side === 0 ? -8 : 8, 2, -6);
        const srcQuat = this.curQuat[idx] ? this.curQuat[idx] : new THREE.Quaternion();
        this.duelState.startPos[side].copy(srcPos);
        this.duelState.startQuat[side].copy(srcQuat);
        hero.position.copy(srcPos);
        hero.quaternion.copy(srcQuat);
      }
      hero.userData.imgMat.opacity = 1;
      hero.userData.backMat.opacity = 1;
      hero.userData.edgeMat.color.setHex(0xcbd2dd);
      this._loadDuelHeroTexture(side, idx);
    });
  }

  resolveDuel(winnerSide) {
    if (!this.duelState.active) return;
    this.duelState.phase = 'resolve';
    this.duelState.phaseStart = this.elapsed;
    this.duelState.winnerSide = winnerSide;
    this.duelState.hoveredSide = -1;
    this.duelHeroes.forEach((h, s) => {
      h.userData.edgeMat.color.setHex(s === winnerSide ? 0xff521b : 0xcbd2dd);
    });
  }

  endDuel() {
    if (!this.duelState.active) return;
    this.duelState.active = false;
    this.duelState.phase = 'idle';
    this.duelState.pair = [-1, -1];
    this.duelState.hoveredSide = -1;
    this.duelState.winnerSide = -1;
    this.duelHold.active = false;
    this.duelHold.triggered = false;
    this.onDuelHoldProgress?.(null);
    this.duelHeroes.forEach((h) => {
      h.visible = false;
      h.userData.robotIndex = -1;
    });
    this.fovTarget = 45;
  }

  _getDuelSlotTransform(side, isCenter = false) {
    const camPos = this.camera.position;
    const look = this.currentCamLook;
    const forward = this._tmpVec.copy(look).sub(camPos).normalize();
    const right = this._tmpVec2.crossVectors(forward, this.camera.up).normalize();
    const up = new THREE.Vector3().crossVectors(right, forward).normalize();

    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const isNarrow = aspect < 1.05;
    const dist = isNarrow ? 6.2 : 5.15;
    const spread = isCenter ? 0 : isNarrow ? 1.02 : 1.62;
    const sign = side === 0 ? -1 : 1;

    const pos = camPos
      .clone()
      .addScaledVector(forward, dist + (isCenter ? -0.45 : 0))
      .addScaledVector(right, sign * spread)
      .addScaledVector(up, isNarrow ? 0.16 : 0.04);

    const lookTarget = camPos
      .clone()
      .addScaledVector(right, isCenter ? 0 : sign * spread * 0.25);

    this._tmpLookObj.position.copy(pos);
    this._tmpLookObj.lookAt(lookTarget);
    const quat = this._tmpLookObj.quaternion.clone();

    return { pos, quat, isNarrow };
  }

  _pickDuelSide() {
    if (!this.duelState.active || this.duelState.phase === 'resolve') return -1;
    this._raycaster.setFromCamera(this.pointerNDC, this.camera);
    const targets = [];
    this.duelHeroes.forEach((h) => {
      if (h.visible) {
        targets.push(h.userData.hitMesh, h.userData.backMesh);
      }
    });
    const hits = this._raycaster.intersectObjects(targets, false);
    if (hits.length === 0) return -1;
    return hits[0].object.userData.duelSide ?? -1;
  }

  _projectHeroBox(hero) {
    if (!hero || !hero.visible) return null;
    const half = PLATE_SIZE * hero.scale.x * 0.5;
    const center = hero.position;
    const quat = hero.quaternion;
    const corners = [
      new THREE.Vector3(-half, half, 0),
      new THREE.Vector3(half, half, 0),
      new THREE.Vector3(half, -half, 0),
      new THREE.Vector3(-half, -half, 0),
    ];
    const w = window.innerWidth;
    const h = window.innerHeight;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let behind = false;
    for (const c of corners) {
      c.applyQuaternion(quat).add(center).project(this.camera);
      if (c.z > 1 || c.z < -1) behind = true;
      const sx = (c.x * 0.5 + 0.5) * w;
      const sy = (-c.y * 0.5 + 0.5) * h;
      minX = Math.min(minX, sx);
      minY = Math.min(minY, sy);
      maxX = Math.max(maxX, sx);
      maxY = Math.max(maxY, sy);
    }
    if (behind) return null;
    return {
      x: minX,
      y: minY,
      width: Math.max(24, maxX - minX),
      height: Math.max(24, maxY - minY),
    };
  }

  _updateHeroTexture(robotIndex) {
    if (robotIndex < 0) {
      this.heroGroup.visible = false;
      this.heroActiveIndex = -1;
      this.meshes.forEach((m) => {
        if (m) m.material.uniforms.uSelectedHide.value = 0.0;
      });
      return;
    }

    const robot = this.robots[robotIndex];
    this.heroActiveIndex = robotIndex;

    const applyTex = (tex, expectedIdx) => {
      if (this.heroActiveIndex !== expectedIdx) return;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      this.heroImageMat.map = tex;
      this.heroImageMat.needsUpdate = true;
      this.heroGroup.visible = true;
      this.meshes.forEach((m) => {
        if (m) m.material.uniforms.uSelectedHide.value = 1.0;
      });
    };

    const loadCached = (url) => {
      if (this.textureCache.has(url)) {
        return Promise.resolve(this.textureCache.get(url));
      }
      return this.textureLoader.loadAsync(url).then((tex) => {
        this.textureCache.set(url, tex);
        return tex;
      });
    };

    // まずサムネイルで即時表示 → 高画質JPGで差し替え
    loadCached(robot.thumb)
      .then((tex) => {
        applyTex(tex, robotIndex);
        return loadCached(robot.full);
      })
      .then((fullTex) => {
        applyTex(fullTex, robotIndex);
      })
      .catch(() => {
        // 読み込み失敗時はアトラス表示のまま維持
      });
  }

  _updatePointerNDC(ev) {
    this.pointer.set(ev.clientX, ev.clientY);
    const rect = this.canvas.getBoundingClientRect();
    this.pointerNDC.set(
      ((ev.clientX - rect.left) / rect.width) * 2 - 1,
      -((ev.clientY - rect.top) / rect.height) * 2 + 1
    );
  }

  _bindEvents() {
    window.addEventListener('resize', (this._onResize = () => this._resize()));

    this.canvas.addEventListener(
      'pointerdown',
      (this._onPointerDown = (ev) => {
        this.isPointerDown = true;
        this.pointerMoved = false;
        this.dragStartX = ev.clientX;
        this.dragStartY = ev.clientY;
        this.dragLastX = ev.clientX;
        this.dragLastY = ev.clientY;
        this._updatePointerNDC(ev);

        if (this.duelState.active && this.duelState.phase !== 'resolve') {
          const side = this._pickDuelSide();
          if (side >= 0) {
            this.duelHold.active = true;
            this.duelHold.side = side;
            this.duelHold.startAt = performance.now();
            this.duelHold.triggered = false;
            this.duelHold.startX = ev.clientX;
            this.duelHold.startY = ev.clientY;
          }
        }
      })
    );

    window.addEventListener(
      'pointermove',
      (this._onPointerMove = (ev) => {
        this._updatePointerNDC(ev);

        if (this.duelHold.active && Math.hypot(ev.clientX - this.duelHold.startX, ev.clientY - this.duelHold.startY) > 14) {
          this.duelHold.active = false;
          this.onDuelHoldProgress?.(null);
        }

        if (this.isPointerDown && this.mode !== 'index') {
          const dx = ev.clientX - this.dragLastX;
          const dy = ev.clientY - this.dragLastY;
          if (Math.hypot(ev.clientX - this.dragStartX, ev.clientY - this.dragStartY) > 7) {
            this.pointerMoved = true;
          }
          this.dragLastX = ev.clientX;
          this.dragLastY = ev.clientY;

          if (!this.duelState.active && this.selectedIndex === -1 && !this.jumpAnim) {
            if (this.mode === 'sphere') {
              this.sphereYawTarget -= dx * 0.0065;
              this.spherePitchTarget = clamp(this.spherePitchTarget + dy * 0.005, -1.1, 1.1);
            } else if (this.mode === 'helix') {
              this.orbitYawTarget -= dx * 0.006;
              this.scrollTarget = clamp(this.scrollTarget - dy * 0.0011, 0, 1);
            } else if (this.mode === 'zero-g') {
              this.orbitYawTarget -= dx * 0.0045;
              this.orbitPitchTarget = clamp(this.orbitPitchTarget + dy * 0.0035, -0.55, 0.55);
            }
          }
        }
      })
    );

    window.addEventListener(
      'pointerup',
      (this._onPointerUp = (ev) => {
        const wasClick = this.isPointerDown && !this.pointerMoved;
        const wasHoldTriggered = this.duelHold.triggered || this._ignoreNextPointerUp;
        this._ignoreNextPointerUp = false;
        this.duelHold.active = false;
        this.duelHold.triggered = false;
        this.onDuelHoldProgress?.(null);
        this.isPointerDown = false;
        if (wasHoldTriggered) return;
        if (!wasClick || this.mode === 'index') return;
        // キャンバス直接クリックのみ処理
        if (ev.target !== this.canvas) return;
        this._updatePointerNDC(ev);

        if (this.duelState.active) {
          const side = this._pickDuelSide();
          if (side >= 0) {
            this.onDuelPick?.(side);
          }
          return;
        }

        const hitIdx = this._pickRobot();
        if (hitIdx >= 0) {
          this.selectRobot(hitIdx);
        } else if (this.selectedIndex >= 0) {
          this.clearSelection();
        }
      })
    );

    window.addEventListener(
      'pointercancel',
      (this._onPointerCancel = () => {
        this.isPointerDown = false;
        this.duelHold.active = false;
        this.duelHold.triggered = false;
        this.onDuelHoldProgress?.(null);
      })
    );

    this.canvas.addEventListener(
      'wheel',
      (this._onWheel = (ev) => {
        if (this.mode === 'index') return;
        ev.preventDefault();

        const delta = ev.deltaY;
        if (this.selectedIndex >= 0) {
          // 選択中にスクロールしたらズーム解除せず軽く距離を変える程度に抑える
          this.zoomNorm = clamp(this.zoomNorm - delta * 0.0005, 0, 1);
          return;
        }

        if (this.mode === 'helix') {
          this.scrollTarget = clamp(this.scrollTarget - delta * 0.00038, 0, 1);
          this.scrollVelocity = clamp(this.scrollVelocity + Math.abs(delta) * 0.004, 0, 2.2);
          this.orbitYawTarget += delta * 0.00055;
        } else {
          this.zoomNorm = clamp(this.zoomNorm - delta * 0.00065, 0, 1);
        }
      }),
      { passive: false }
    );
  }

  _resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  setMode(mode, { preserveSelection = false } = {}) {
    if (this.mode === mode) return;
    this.mode = mode;
    if (mode !== 'index') {
      this.last3DMode = mode;
    }
    if (!preserveSelection && this.selectedIndex >= 0) {
      this.clearSelection();
    }
    this.jumpAnim = null;
    this.fovTarget = 45;
  }

  setAltitude(norm) {
    this.scrollTarget = clamp(norm, 0, 1);
    this.scrollVelocity = clamp(this.scrollVelocity + 0.55, 0, 1.8);
  }

  setZoom(norm) {
    this.zoomNorm = clamp(norm, 0, 1);
  }

  setFilter(predicate) {
    for (let i = 0; i < this.count; i++) {
      this.filterFlags[i] = predicate ? Boolean(predicate(this.robots[i], i)) : true;
    }
  }

  setFavorites(favSet) {
    this.favoriteIds = favSet instanceof Set ? new Set(favSet) : new Set();
  }

  /** 対象ロボにフォーカス */
  selectRobot(index, { silent = false, cinematicJump = false } = {}) {
    if (index < 0 || index >= this.count) return;
    this.selectedIndex = index;
    this._updateHeroTexture(index);

    // Helix上では該当ロボの高さへルーラーを合わせる
    const helixEntry = this.layouts.helix[index];
    if (helixEntry) {
      this.scrollTarget = clamp(
        (helixEntry.baseY - this.helixMinY) / (this.helixMaxY - this.helixMinY),
        0,
        1
      );
    }

    if (cinematicJump) {
      const startPos = this.camera.position.clone();
      const startLook = this.currentCamLook.clone();
      const { camPos, lookAt } = this._getFocusCameraTarget(index);
      const midPos = startPos
        .clone()
        .lerp(camPos, 0.5)
        .add(new THREE.Vector3((Math.random() - 0.5) * 14, 4 + Math.random() * 5, 9));

      this.jumpAnim = {
        startTime: this.elapsed,
        duration: 1.05,
        startPos,
        midPos,
        endPos: camPos,
        startLook,
        endLook: lookAt,
      };
      this.fovTarget = 45;
    } else {
      this.jumpAnim = null;
    }

    if (!silent) {
      this.onSelect?.(this.robots[index], index);
    }
  }

  /** ランダムジャンプ（相棒召喚） */
  jumpToRandom() {
    if (this.mode === 'index') {
      this.setMode(this.last3DMode || 'helix', { preserveSelection: true });
    }
    const candidates = [];
    for (let i = 0; i < this.count; i++) {
      if (this.filterFlags[i] && i !== this.selectedIndex) {
        candidates.push(i);
      }
    }
    const pool = candidates.length > 0 ? candidates : [...Array(this.count).keys()];
    const targetIdx = pool[Math.floor(Math.random() * pool.length)];
    this.selectRobot(targetIdx, { cinematicJump: true });
    return this.robots[targetIdx];
  }

  clearSelection({ silent = false } = {}) {
    if (this.selectedIndex === -1) return;
    this.selectedIndex = -1;
    this.jumpAnim = null;
    this.fovTarget = 45;
    this._updateHeroTexture(-1);
    if (!silent) {
      this.onSelect?.(null, -1);
    }
  }

  _getFocusCameraTarget(index) {
    // レイアウト上の目標位置＆法線を基準に正面へ寄せる
    const targetLayout = this.layouts[this.mode === 'index' ? this.last3DMode : this.mode][index];
    const pos = this.curPos[index] ? this.curPos[index].clone() : targetLayout.pos.clone();
    const quat = this.curQuat[index] ? this.curQuat[index].clone() : targetLayout.quat.clone();

    const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(quat).normalize();
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(quat).normalize();

    // 右側の検査カードと重ならないよう、カメラの注視点をわずかに右にずらす（=ロボを左寄りに配置）
    const isNarrow = window.innerWidth <= 860;
    const dist = isNarrow ? 4.4 : 3.95;
    const lateralOffset = isNarrow ? 0 : 0.92;
    const verticalOffset = isNarrow ? -0.58 : 0.0;

    const up = new THREE.Vector3(0, 1, 0);
    const lookAt = pos
      .clone()
      .addScaledVector(right, lateralOffset)
      .addScaledVector(up, verticalOffset);
    const camPos = pos
      .clone()
      .addScaledVector(normal, dist)
      .addScaledVector(right, lateralOffset * 0.95)
      .addScaledVector(up, verticalOffset * 0.9);

    return { camPos, lookAt };
  }

  _pickRobot() {
    if (this.meshes.length === 0) return -1;
    this._raycaster.setFromCamera(this.pointerNDC, this.camera);

    let closestIdx = -1;
    let closestDist = Infinity;

    for (const mesh of this.meshes) {
      if (!mesh) continue;
      const hits = this._raycaster.intersectObject(mesh, false);
      for (const hit of hits) {
        if (hit.instanceId === undefined) continue;
        const entry = mesh.userData.entries[hit.instanceId];
        if (!entry) continue;
        if (!this.filterFlags[entry.robotIndex]) continue;
        if (hit.distance < closestDist) {
          closestDist = hit.distance;
          closestIdx = entry.robotIndex;
        }
      }
    }
    return closestIdx;
  }

  _projectBox(robotIndex) {
    if (robotIndex < 0 || !this.curPos[robotIndex]) return null;
    const half = PLATE_SIZE * this.curScale[robotIndex] * 0.5;
    const center = this.curPos[robotIndex];
    const quat = this.curQuat[robotIndex];

    const corners = [
      new THREE.Vector3(-half, half, 0),
      new THREE.Vector3(half, half, 0),
      new THREE.Vector3(half, -half, 0),
      new THREE.Vector3(-half, -half, 0),
    ];

    const w = window.innerWidth;
    const h = window.innerHeight;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let behind = false;

    for (const c of corners) {
      c.applyQuaternion(quat).add(center).project(this.camera);
      if (c.z > 1 || c.z < -1) behind = true;
      const sx = (c.x * 0.5 + 0.5) * w;
      const sy = (-c.y * 0.5 + 0.5) * h;
      minX = Math.min(minX, sx);
      minY = Math.min(minY, sy);
      maxX = Math.max(maxX, sx);
      maxY = Math.max(maxY, sy);
    }

    if (behind || maxX < -40 || minX > w + 40 || maxY < -40 || minY > h + 40) {
      return null;
    }

    return {
      x: minX,
      y: minY,
      width: Math.max(24, maxX - minX),
      height: Math.max(24, maxY - minY),
    };
  }

  _startLoop() {
    const tick = () => {
      if (this.destroyed) return;
      this.rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, this.clock.getDelta());
      this.elapsed += dt;
      this._update(dt);
      this.renderer.render(this.scene, this.camera);
    };
    tick();
  }

  _update(dt) {
    // 慣性＆減衰
    this.scrollProgress += (this.scrollTarget - this.scrollProgress) * Math.min(1, dt * 6.5);
    this.scrollVelocity = Math.max(0, this.scrollVelocity - dt * 2.4);
    this.orbitYaw += (this.orbitYawTarget - this.orbitYaw) * Math.min(1, dt * 5.2);
    this.orbitPitch += (this.orbitPitchTarget - this.orbitPitch) * Math.min(1, dt * 5.2);
    this.sphereYaw += (this.sphereYawTarget - this.sphereYaw) * Math.min(1, dt * 4.5);
    this.spherePitch += (this.spherePitchTarget - this.spherePitch) * Math.min(1, dt * 4.5);

    // SPHERE時はゆっくり自動自転
    if (this.mode === 'sphere' && this.selectedIndex === -1 && !this.isPointerDown) {
      this.sphereYawTarget += dt * 0.08;
    }
    // HELIX時はわずかな呼吸回転
    if (this.mode === 'helix' && this.selectedIndex === -1 && !this.isPointerDown) {
      this.orbitYawTarget += dt * 0.032;
    }

    // ガイド要素の表示強度
    if (this.axisLine) {
      this.axisLine.material.opacity = this.mode === 'helix' ? 0.45 : 0.14;
    }
    if (this.rings) {
      this.rings.visible = this.mode !== 'index';
    }

    // ホバー検出（ドラッグ中・INDEX時は無効）
    if (this.duelState.active) {
      const side = this._pickDuelSide();
      if (side !== this.duelState.hoveredSide) {
        this.duelState.hoveredSide = side;
        this.canvas.style.cursor = side >= 0 ? 'pointer' : 'default';
        this.onDuelHover?.(side);
      }
      this.hoveredIndex = -1;
    } else if (this.mode !== 'index' && !this.isPointerDown && !this.jumpAnim) {
      const hitIdx = this._pickRobot();
      if (hitIdx !== this.hoveredIndex) {
        this.hoveredIndex = hitIdx;
        this.canvas.style.cursor = hitIdx >= 0 ? 'pointer' : 'grab';
        this.onHover?.(hitIdx >= 0 ? this.robots[hitIdx] : null, hitIdx);
      }
    } else if (this.isPointerDown) {
      this.canvas.style.cursor = 'grabbing';
    }

    // 各インスタンスのターゲット位置・回転・スケールを更新
    const lerpPos = Math.min(1, dt * 4.8);
    const lerpRot = Math.min(1, dt * 5.0);
    const lerpScale = Math.min(1, dt * 6.5);
    const lerpVis = Math.min(1, dt * 7.5);

    const sphereRotQuat = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(this.spherePitch, this.sphereYaw, 0, 'YXZ')
    );

    const px = this.pointerNDC.x * 16;
    const py = this.pointerNDC.y * 9;

    for (let i = 0; i < this.count; i++) {
      const layout = this.layouts[this.mode][i];
      const isSelected = i === this.selectedIndex;
      const isHovered = i === this.hoveredIndex;
      const isMatch = this.filterFlags[i];

      this._tmpVec.copy(layout.pos);
      this._tmpQuat.copy(layout.quat);
      let targetScale = layout.scale;

      if (this.mode === 'helix') {
        // 遠心力効果（スクロールが速いほど外周へ少し広がる）
        const centrifuge = 1.0 + this.scrollVelocity * 0.12;
        this._tmpVec.x *= centrifuge;
        this._tmpVec.z *= centrifuge;
        this._tmpVec.y += Math.sin(this.elapsed * 1.1 + i * 0.35) * 0.08;
      } else if (this.mode === 'zero-g') {
        const ph = layout.phase;
        this._tmpVec.y += Math.sin(this.elapsed * layout.driftSpeed + ph) * layout.driftAmp;
        this._tmpVec.x += Math.cos(this.elapsed * layout.driftSpeed * 0.7 + ph) * (layout.driftAmp * 0.55);

        // カーソルに反応して優しく揺れる
        if (!isSelected) {
          const dx = this._tmpVec.x - px;
          const dy = this._tmpVec.y - py;
          const dist2 = dx * dx + dy * dy;
          if (dist2 < 36) {
            const push = (1 - Math.sqrt(dist2) / 6) * 0.9;
            this._tmpVec.x += (dx / (Math.sqrt(dist2) + 0.4)) * push;
            this._tmpVec.y += (dy / (Math.sqrt(dist2) + 0.4)) * push;
            this._tmpVec.z += push * 0.7;
          }
        }
      } else if (this.mode === 'sphere') {
        this._tmpVec.copy(layout.basePos).applyQuaternion(sphereRotQuat);
        this._tmpLookObj.position.copy(this._tmpVec);
        this._tmpLookObj.lookAt(this._tmpVec.x * 2, this._tmpVec.y * 2, this._tmpVec.z * 2);
        this._tmpQuat.copy(this._tmpLookObj.quaternion);
      }

      // 選択・ホバー・フィルターによる強調
      if (isSelected) {
        targetScale *= 1.18;
      } else if (isHovered && isMatch) {
        targetScale *= 1.1;
      }

      let targetAlpha = 1.0;
      if (this.mode === 'index') {
        targetAlpha = 0.22;
      } else if (this.duelState.active) {
        const inDuelPair = i === this.duelState.pair[0] || i === this.duelState.pair[1];
        targetAlpha = inDuelPair ? 0.0 : 0.22;
      } else if (!isMatch) {
        targetAlpha = 0.14;
        targetScale *= 0.76;
      }

      this.curPos[i].lerp(this._tmpVec, lerpPos);
      this.curQuat[i].slerp(this._tmpQuat, lerpRot);
      this.curScale[i] += (targetScale - this.curScale[i]) * lerpScale;
      this.curAlpha[i] += (targetAlpha - this.curAlpha[i]) * lerpVis;

      this.hoverAmt[i] += ((isHovered && isMatch ? 1 : 0) - this.hoverAmt[i]) * Math.min(1, dt * 10);
      this.selectAmt[i] += ((isSelected ? 1 : 0) - this.selectAmt[i]) * Math.min(1, dt * 10);
    }

    // 2つのInstancedMeshへ書き込み
    for (const mesh of this.meshes) {
      if (!mesh) continue;
      const entries = mesh.userData.entries;
      const visAttr = mesh.geometry.getAttribute('aVisual');

      for (let k = 0; k < entries.length; k++) {
        const idx = entries[k].robotIndex;
        this._dummy.position.copy(this.curPos[idx]);
        this._dummy.quaternion.copy(this.curQuat[idx]);
        this._dummy.scale.setScalar(this.curScale[idx]);
        this._dummy.updateMatrix();
        mesh.setMatrixAt(k, this._dummy.matrix);

        visAttr.setXYZW(
          k,
          this.hoverAmt[idx],
          this.selectAmt[idx],
          this.curAlpha[idx],
          this.favoriteIds.has(this.robots[idx].id) ? 1 : 0
        );
      }
      mesh.instanceMatrix.needsUpdate = true;
      visAttr.needsUpdate = true;
    }

    // 高精細ヒーローメッシュをターゲット位置へ同期
    if (this.heroActiveIndex >= 0 && this.heroGroup.visible) {
      this.heroGroup.position.copy(this.curPos[this.heroActiveIndex]);
      this.heroGroup.quaternion.copy(this.curQuat[this.heroActiveIndex]);
      this.heroGroup.scale.setScalar(this.curScale[this.heroActiveIndex]);
    }

    // 3D DUEL 左右ヒーロープレートのアニメーション更新
    if (this.duelState.active) {
      const ds = this.duelState;
      const age = this.elapsed - ds.phaseStart;

      if (ds.phase === 'enter') {
        const dur = 0.56;
        const t = clamp(age / dur, 0, 1);
        const e = easeOutCubic(t);

        // FOV一時ブースト（バーンと飛び出す迫力）
        this.fovCurrent = 45 + Math.sin(t * Math.PI) * 7.5;
        this.camera.fov = this.fovCurrent;
        this.camera.updateProjectionMatrix();

        [0, 1].forEach((side) => {
          const hero = this.duelHeroes[side];
          const slot = this._getDuelSlotTransform(side, false);
          const baseScale = slot.isNarrow ? 1.15 : 1.56;
          if (side === 0 && ds.keepLeft) {
            hero.position.lerp(slot.pos, Math.min(1, dt * 8));
            hero.quaternion.slerp(slot.quat, Math.min(1, dt * 8));
            hero.scale.setScalar(THREE.MathUtils.lerp(hero.scale.x, baseScale, Math.min(1, dt * 8)));
          } else {
            const startP = ds.startPos[side];
            const midP = startP.clone().lerp(slot.pos, 0.5).add(new THREE.Vector3(0, 2.2, 0.8));
            const inv = 1 - e;
            hero.position.set(
              inv * inv * startP.x + 2 * inv * e * midP.x + e * e * slot.pos.x,
              inv * inv * startP.y + 2 * inv * e * midP.y + e * e * slot.pos.y,
              inv * inv * startP.z + 2 * inv * e * midP.z + e * e * slot.pos.z
            );
            hero.quaternion.slerpQuaternions(ds.startQuat[side], slot.quat, e);
            hero.scale.setScalar(THREE.MathUtils.lerp(0.65, baseScale, e));
          }
        });

        if (t >= 1) {
          ds.phase = 'choose';
        }
      } else if (ds.phase === 'choose') {
        this.fovCurrent += (45 - this.fovCurrent) * Math.min(1, dt * 8);
        if (Math.abs(this.camera.fov - this.fovCurrent) > 0.02) {
          this.camera.fov = this.fovCurrent;
          this.camera.updateProjectionMatrix();
        }
        [0, 1].forEach((side) => {
          const hero = this.duelHeroes[side];
          const isHov = ds.hoveredSide === side;
          const holdBoost =
            this.duelHold.active && this.duelHold.side === side
              ? clamp((performance.now() - this.duelHold.startAt) / 420, 0, 1)
              : 0;
          ds.hoverAmt[side] += ((isHov ? 1 : 0) - ds.hoverAmt[side]) * Math.min(1, dt * 11);
          const slot = this._getDuelSlotTransform(side, false);
          const bobY = Math.sin(this.elapsed * 2.1 + side * Math.PI) * 0.07;
          const forwardPop = this._tmpVec.copy(this.currentCamLook).sub(this.camera.position).normalize();
          const targetP = slot.pos
            .clone()
            .addScaledVector(forwardPop, -(ds.hoverAmt[side] * 0.45 + holdBoost * 0.35));
          targetP.y += bobY;

          const baseScale = slot.isNarrow ? 1.15 : 1.56;
          hero.position.lerp(targetP, Math.min(1, dt * 9));
          hero.quaternion.slerp(slot.quat, Math.min(1, dt * 9));
          hero.scale.setScalar(
            THREE.MathUtils.lerp(
              hero.scale.x,
              baseScale * (1 + ds.hoverAmt[side] * 0.075 + holdBoost * 0.08),
              Math.min(1, dt * 10)
            )
          );
          hero.userData.edgeMat.color.setHex(isHov || holdBoost > 0.05 ? 0xff521b : 0xcbd2dd);
        });

        // 長押しチャージ進捗通知 & ロックオン完了判定
        if (this.duelHold.active && !this.duelHold.triggered) {
          const p = clamp((performance.now() - this.duelHold.startAt) / 420, 0, 1);
          if (p >= 1) {
            const side = this.duelHold.side;
            this.duelHold.triggered = true;
            this.duelHold.active = false;
            this._ignoreNextPointerUp = true;
            this.onDuelHoldProgress?.(null);
            this.onDuelHoldSelect?.(side);
          } else {
            const box = this._projectHeroBox(this.duelHeroes[this.duelHold.side]);
            if (box) {
              this.onDuelHoldProgress?.({
                side: this.duelHold.side,
                progress: p,
                x: box.x + box.width * 0.5,
                y: box.y + box.height * 0.5,
              });
            }
          }
        }
      } else if (ds.phase === 'resolve') {
        const t = clamp(age / 0.46, 0, 1);
        const e = easeOutCubic(t);
        [0, 1].forEach((side) => {
          const hero = this.duelHeroes[side];
          const isWin = side === ds.winnerSide;
          if (isWin) {
            const slot = this._getDuelSlotTransform(side, true);
            const targetScale = slot.isNarrow ? 1.38 : 1.82;
            hero.position.lerp(slot.pos, Math.min(1, dt * 10));
            hero.quaternion.slerp(slot.quat, Math.min(1, dt * 10));
            hero.scale.setScalar(THREE.MathUtils.lerp(hero.scale.x, targetScale, Math.min(1, dt * 10)));
            hero.userData.imgMat.opacity = 1;
            hero.userData.backMat.opacity = 1;
          } else {
            const fade = Math.max(0.05, 1 - e * 1.15);
            hero.userData.imgMat.opacity = fade;
            hero.userData.backMat.opacity = fade;
            hero.scale.multiplyScalar(0.95);
          }
        });
      }
    }

    // カメラ位置の更新
    if (this.jumpAnim) {
      const tRaw = (this.elapsed - this.jumpAnim.startTime) / this.jumpAnim.duration;
      const t = clamp(tRaw, 0, 1);
      const e = easeInOutCubic(t);

      // 2次ベジェ曲線で空間を大きく飛び回る
      const inv = 1 - e;
      this.camera.position.set(
        inv * inv * this.jumpAnim.startPos.x + 2 * inv * e * this.jumpAnim.midPos.x + e * e * this.jumpAnim.endPos.x,
        inv * inv * this.jumpAnim.startPos.y + 2 * inv * e * this.jumpAnim.midPos.y + e * e * this.jumpAnim.endPos.y,
        inv * inv * this.jumpAnim.startPos.z + 2 * inv * e * this.jumpAnim.midPos.z + e * e * this.jumpAnim.endPos.z
      );
      this.currentCamLook.lerpVectors(this.jumpAnim.startLook, this.jumpAnim.endLook, easeOutCubic(t));

      // FOV一時ブースト（ジャンプの浮遊感・加速感）
      this.fovCurrent = 45 + Math.sin(t * Math.PI) * 14;
      this.camera.fov = this.fovCurrent;
      this.camera.updateProjectionMatrix();

      if (t >= 1) {
        this.jumpAnim = null;
        this.fovTarget = 45;
      }
    } else if (this.duelState.active) {
      // アリーナ中はカメラをスナップショット付近にゆっくり浮遊させて背景の3D空間を活かす
      const driftX = Math.sin(this.elapsed * 0.35) * 0.35;
      const driftY = Math.cos(this.elapsed * 0.28) * 0.22;
      this.desiredCamPos.set(
        this.duelState.camSnapshotPos.x + driftX,
        this.duelState.camSnapshotPos.y + driftY,
        this.duelState.camSnapshotPos.z
      );
      this.camera.position.lerp(this.desiredCamPos, Math.min(1, dt * 3));
      this.currentCamLook.lerp(this.duelState.camSnapshotLook, Math.min(1, dt * 3));
    } else if (this.selectedIndex >= 0 && this.mode !== 'index') {
      const { camPos, lookAt } = this._getFocusCameraTarget(this.selectedIndex);
      this.camera.position.lerp(camPos, Math.min(1, dt * 6.5));
      this.currentCamLook.lerp(lookAt, Math.min(1, dt * 7.2));
      this.fovCurrent += (this.fovTarget - this.fovCurrent) * Math.min(1, dt * 6);
      if (Math.abs(this.camera.fov - this.fovCurrent) > 0.02) {
        this.camera.fov = this.fovCurrent;
        this.camera.updateProjectionMatrix();
      }
    } else {
      // モード別自由カメラ
      const zoomDistOffset = (0.5 - this.zoomNorm) * 14;

      if (this.mode === 'helix') {
        const y = THREE.MathUtils.lerp(this.helixMinY, this.helixMaxY, this.scrollProgress);
        const radius = 21.5 + zoomDistOffset + this.scrollVelocity * 1.4;
        const angle = this.orbitYaw + this.scrollProgress * Math.PI * 1.35;
        this.desiredCamPos.set(
          Math.sin(angle) * radius,
          y + 1.2 + Math.sin(this.elapsed * 0.35) * 0.25,
          Math.cos(angle) * radius
        );
        this.desiredCamLook.set(0, y + 0.6, 0);
      } else if (this.mode === 'zero-g') {
        const radius = 24.5 + zoomDistOffset;
        const pxShift = this.pointerNDC.x > -2 ? this.pointerNDC.x * 2.2 : 0;
        const pyShift = this.pointerNDC.y > -2 ? this.pointerNDC.y * 1.4 : 0;
        this.desiredCamPos.set(
          Math.sin(this.orbitYaw) * radius + pxShift,
          Math.sin(this.orbitPitch) * 11 + pyShift,
          Math.cos(this.orbitYaw) * radius
        );
        this.desiredCamLook.set(pxShift * 0.15, pyShift * 0.15, -1.5);
      } else if (this.mode === 'sphere') {
        const radius = 27.5 + zoomDistOffset;
        this.desiredCamPos.set(0, 1.2, radius);
        this.desiredCamLook.set(0, 0, 0);
      } else {
        // index background
        this.desiredCamPos.set(0, 2.0, 26);
        this.desiredCamLook.set(0, 0, -4);
      }

      this.camera.position.lerp(this.desiredCamPos, Math.min(1, dt * 4.5));
      this.currentCamLook.lerp(this.desiredCamLook, Math.min(1, dt * 5.2));
      this.fovCurrent += (45 - this.fovCurrent) * Math.min(1, dt * 6);
      if (Math.abs(this.camera.fov - this.fovCurrent) > 0.02) {
        this.camera.fov = this.fovCurrent;
        this.camera.updateProjectionMatrix();
      }
    }

    this.camera.lookAt(this.currentCamLook);

    // UIテレメトリ＆光学ブラケット座標を通知
    const selectedRect = this.selectedIndex >= 0 && this.mode !== 'index'
      ? this._projectBox(this.selectedIndex)
      : null;
    const hoveredRect =
      this.hoveredIndex >= 0 && this.hoveredIndex !== this.selectedIndex && this.mode !== 'index'
        ? this._projectBox(this.hoveredIndex)
        : null;
    const duelRects = this.duelState.active
      ? [this._projectHeroBox(this.duelHeroes[0]), this._projectHeroBox(this.duelHeroes[1])]
      : null;

    this.onTelemetry?.({
      camX: this.camera.position.x,
      camY: this.camera.position.y,
      camZ: this.camera.position.z,
      fov: this.fovCurrent,
      zoomFactor: 26 / Math.max(4, this.camera.position.length()),
      altitude: this.scrollProgress,
      selectedRect,
      hoveredRect,
      selectedIndex: this.selectedIndex,
      hoveredIndex: this.hoveredIndex,
      duelActive: this.duelState.active,
      duelRects,
      duelHoveredSide: this.duelState.hoveredSide,
      duelPair: this.duelState.pair,
    });
  }

  dispose() {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('pointercancel', this._onPointerCancel);
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    this.canvas.removeEventListener('wheel', this._onWheel);
    this.renderer?.dispose();
  }
}
