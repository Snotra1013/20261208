// ===================== 全域變數 =====================
let threeScene; // Three.js 場景物件
let threeCamera; // 透視攝影機（刻意避開 p5 內建的 camera 名稱）
let threeRenderer; // WebGL 渲染器
let sunLight; // 太陽方向光
let waterMesh; // 水面網格
let sceneTime = 0; // 場景累計時間（秒）

// 攝影機視野與焦點（支援縮放、旋轉與平移特寫）
let viewSize = 125; // 目標視野距離
let viewSizeSmooth = 125; // 平滑後的實際視野距離
const VIEW_MIN = 14; // 最近可拉近到 14（看清人物與設施細節）
const VIEW_MAX = 290; // 最遠視野距離
const DEFAULT_CENTER = new THREE.Vector3(0, 0, 0); // 2x2 群島正中心
let camTarget = DEFAULT_CENTER.clone(); // 目標注視點
let camTargetSmooth = DEFAULT_CENTER.clone(); // 平滑後的實際注視點

const ELEV_MIN = (12 * Math.PI) / 180; // 俯視角度最小值：12 度
const ELEV_MAX = (55 * Math.PI) / 180; // 俯視角度最大值：55 度
let elevationTarget = (34 * Math.PI) / 180; // 目標俯視角度
let elevationSmooth = elevationTarget; // 平滑後的實際俯視角度
let camAzimuth = Math.PI / 4; // 攝影機水平旋轉角（目標值）
let camAzSmooth = camAzimuth; // 平滑後的實際水平旋轉角（讓切換視角時鏡頭轉得順）

// 視角模式：'follow' 跟隨角色（第三人稱）、'orbit' 自由俯瞰（原本的視角）、'cinema' 電影巡遊（自動運鏡）
let camMode = 'follow'; // 目前的視角模式
let camBlendT = 0; // 切換視角後的緩動剩餘秒數（期間鏡頭移動得比較慢，像運鏡）
let fovSmooth = 50; // 平滑後的實際視角（度）
const FOV_BY_MODE = { orbit: 35, follow: 50, cinema: 38 }; // 各視角模式的鏡頭視角（度）
let followDist = 11; // 跟隨視角的鏡頭距離（滾輪可調）
let orbitSaved = { viewSize: 125, elev: (34 * Math.PI) / 180, center: new THREE.Vector3(0, 0, 0) }; // 離開自由俯瞰時記住的鏡頭狀態
const FOLLOW_DIST_MIN = 4.5; // 跟隨視角最近距離
const FOLLOW_DIST_MAX = 42; // 跟隨視角最遠距離
let customizerOpen = false; // 換裝面板是否開啟（開啟時鏡頭會對準角色正面、角色暫停移動）
let cinemaShot = 0; // 電影巡遊目前的鏡頭編號
let cinemaT = 0; // 目前鏡頭已播放秒數

// 場景人數（想要更熱鬧或更清靜，改這兩個數字就好）
const NPC_WALKERS = 3; // 走路的路人數量（其中第一位會牽狗）
const NPC_CYCLISTS = 2; // 騎單車的路人數量

const PLATFORM_SIZE = 20; // 方形平台邊長
const PLATFORM_H = 2.4; // 平台厚度
const DECK_Y = 1.0; // 平台與橋面的頂面高度
const GROUND_Y = DECK_Y + 0.05; // 人物腳底高度
const WATER_Y = -0.3; // 水面高度
const BRIDGE_W = 3.6; // 歐式石橋寬度
const S_PEOPLE = 1.3; // 人物與狗的整體縮放

// 三塊陸地平台（左前、右前、右後）
const PLATFORMS = [
  { x: -15, z: 15 }, // 平台 0（左前）：櫻花樹屋
  { x: 15, z: 15 },  // 平台 1（右前）：風車農場
  { x: 15, z: -15 }  // 平台 2（右後）：玻璃涼亭水池與鞦韆
];
// 第四塊海上高腳小屋區塊（左後），組成完整 2x2
const SEA_HOUSE_POS = { x: -15, z: -15 };

// 四座石橋的起訖點（建橋與「角色可走範圍」共用同一份資料）
const BRIDGE_LIST = [
  { x1: -5, z1: 15, x2: 5, z2: 15 },    // 橋 A：櫻花樹屋 <-> 風車農場
  { x1: 15, z1: 5, x2: 15, z2: -5 },    // 橋 B：風車農場 <-> 玻璃涼亭
  { x1: 5, z1: -15, x2: -5, z2: -15 },  // 橋 C：玻璃涼亭 <-> 海上小屋
  { x1: -15, z1: -5, x2: -15, z2: 5 }   // 橋 D：海上小屋 <-> 櫻花樹屋
];

let pathNodes = []; // 路徑節點清單
let movers = []; // 路人與單車騎士
let companions = []; // 跟隨的小狗
let fishers = []; // 釣魚者
let obstacles = []; // 障礙物清單（草花會自動避開）
let seats = []; // 可互動坐下的椅子清單
let grassItems = []; // 草叢實例資料
let flowerItems = []; // 花朵實例資料
let windmills = []; // 風車轉軸清單
let swings = []; // 鞦韆座椅轉軸清單
let farmAnimals = []; // 農場動物（點頭動畫）
let seaBoat = null; // 繞行 2x2 小島的貨船群組
let windsock = null; // 海上小屋屋頂隨風飄動的風向袋
let petalSystem = null; // 春日飄落櫻花瓣粒子系統
let petalData = []; // 每片花瓣的運動參數
const layoutRng = makeRng(18); // 固定種子亂數

// ===================== 固定種子亂數 =====================
function makeRng(seed) {
  let a = seed;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ===================== 材質與零件小工具 =====================
function lowPolyMat(color, emissive = 0x000000, emissiveIntensity = 0) {
  return new THREE.MeshStandardMaterial({
    color: color,
    emissive: emissive,
    emissiveIntensity: emissiveIntensity,
    flatShading: true,
    roughness: 0.88,
    metalness: 0
  });
}

function glassMat(color, opacity = 0.65) {
  return new THREE.MeshStandardMaterial({
    color: color,
    transparent: true,
    opacity: opacity,
    roughness: 0.2,
    metalness: 0.05,
    flatShading: true
  });
}

function addPart(parent, geo, color, x, y, z, emissive = 0x000000, emissiveIntensity = 0) {
  const m = new THREE.Mesh(geo, lowPolyMat(color, emissive, emissiveIntensity));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function addGlassPart(parent, geo, color, opacity, x, y, z) {
  const m = new THREE.Mesh(geo, glassMat(color, opacity));
  m.position.set(x, y, z);
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function addBoxObstacle(cx, cz, w, d, rotY = 0, margin = 0.35) {
  const c = Math.abs(Math.cos(rotY));
  const s = Math.abs(Math.sin(rotY));
  const halfX = (w * c + d * s) / 2 + margin;
  const halfZ = (w * s + d * c) / 2 + margin;
  obstacles.push({ type: 'box', x: cx, z: cz, hx: halfX, hz: halfZ, rot: rotY, w: w, d: d, margin: margin });
}

// 註冊一張可坐下的椅子（opts 可帶 swingPivot、swingPivotWorld、swingScale、swingArmLen、swingRotY 讓角色隨鞦韆擺動）
function addSeat(x, z, seatY, rotY, name = '長椅', opts = null) {
  seats.push(Object.assign({ x: x, z: z, seatY: seatY, rot: rotY, name: name }, opts || {}));
}

// ===================== 平台側面貼圖：春日微縮園林石砌牆 =====================
function makeStoneWallTexture(repeatX) {
  const S = 128;
  const cv = document.createElement('canvas');
  cv.width = S;
  cv.height = S;
  const g = cv.getContext('2d');

  g.fillStyle = '#c89d7c';
  g.fillRect(0, 0, S, S);
  g.fillStyle = '#8ac926';
  g.fillRect(0, 0, S, 16);
  g.fillStyle = '#f4ead2';
  g.fillRect(0, 16, S, 10);

  const rows = 4;
  const rowH = (S - 26) / rows;
  const stoneColors = ['#d8b496', '#bfa084', '#e3c7ad', '#b38d6d'];
  for (let r = 0; r < rows; r++) {
    const y = 26 + r * rowH;
    const cols = 3;
    const colW = S / cols;
    const offset = (r % 2) * (colW / 2);
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset;
      g.fillStyle = stoneColors[(r * 3 + c + 4) % stoneColors.length];
      g.fillRect(x + 3, y + 3, colW - 6, rowH - 6);
    }
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(repeatX, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// ===================== 陸地平台（春日嫩綠草地＋十字石板步道） =====================
function buildPlatform(cx, cz) {
  const sideMat = new THREE.MeshStandardMaterial({
    map: makeStoneWallTexture(Math.round(PLATFORM_SIZE / 3)),
    roughness: 0.9
  });
  const topMat = lowPolyMat(0x95d56b);
  const bottomMat = lowPolyMat(0x6f5846);
  const mats = [sideMat, sideMat, topMat, bottomMat, sideMat, sideMat];
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(PLATFORM_SIZE, PLATFORM_H, PLATFORM_SIZE), mats);
  mesh.position.set(cx, DECK_Y - PLATFORM_H / 2, cz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  threeScene.add(mesh);

  const pathMat = lowPolyMat(0xf4ead2);
  const stripA = new THREE.Mesh(new THREE.BoxGeometry(PLATFORM_SIZE, 0.03, 2.4), pathMat);
  stripA.position.set(cx, DECK_Y + 0.015, cz);
  stripA.receiveShadow = true;
  threeScene.add(stripA);

  const stripB = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.03, PLATFORM_SIZE), pathMat);
  stripB.position.set(cx, DECK_Y + 0.018, cz);
  stripB.receiveShadow = true;
  threeScene.add(stripB);
  return mesh;
}

// ===================== 歐式多孔石拱橋 =====================
function buildEuropeanBridge(x1, z1, x2, z2) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  const g = new THREE.Group();
  g.position.set((x1 + x2) / 2, DECK_Y, (z1 + z2) / 2);
  g.rotation.y = Math.atan2(-dz, dx);

  const stoneMain = 0xe6dcc8;
  const stoneTrim = 0xd3c4a8;
  const stoneCap = 0xf5efe2;
  const archCount = 3;
  const span = len / archCount;
  const pierBottomY = WATER_Y - DECK_Y - 0.2;

  for (let i = 0; i <= archCount; i++) {
    const px = -len / 2 + i * span;
    const pierW = i === 0 || i === archCount ? 0.85 : 0.72;
    const pierH = -pierBottomY - 0.1;
    addPart(g, new THREE.BoxGeometry(pierW, pierH, BRIDGE_W + 0.2), stoneMain, px, pierBottomY + pierH / 2, 0);
    addPart(g, new THREE.BoxGeometry(pierW + 0.24, 0.35, BRIDGE_W + 0.44), stoneTrim, px, pierBottomY + 0.25, 0);
  }

  for (let i = 0; i < archCount; i++) {
    const cx = -len / 2 + (i + 0.5) * span;
    const archR = span * 0.38;
    const archCenterY = -0.78;
    const segs = 9;
    for (let s = 0; s < segs; s++) {
      const ang = (Math.PI * (s + 0.5)) / segs;
      const ax = cx - Math.cos(ang) * archR;
      const ay = archCenterY + Math.sin(ang) * archR;
      const block = addPart(g, new THREE.BoxGeometry(0.46, 0.34, BRIDGE_W + 0.08), stoneTrim, ax, ay, 0);
      block.rotation.z = ang - Math.PI / 2;
      const topFillH = Math.max(0.12, -0.05 - ay);
      addPart(g, new THREE.BoxGeometry(0.48, topFillH, BRIDGE_W), stoneMain, ax, ay + topFillH / 2, 0);
    }
  }

  addPart(g, new THREE.BoxGeometry(len + 0.5, 0.24, BRIDGE_W - 0.2), 0xede4d3, 0, -0.08, 0);

  for (const side of [-1, 1]) {
    const zz = side * (BRIDGE_W / 2 - 0.12);
    addPart(g, new THREE.BoxGeometry(len + 0.4, 0.62, 0.24), stoneMain, 0, 0.31, zz);
    addPart(g, new THREE.BoxGeometry(len + 0.5, 0.14, 0.34), stoneCap, 0, 0.66, zz);
    for (let i = 0; i <= archCount; i++) {
      const px = -len / 2 + i * span;
      addPart(g, new THREE.BoxGeometry(0.42, 0.88, 0.42), stoneTrim, px, 0.44, zz);
      addPart(g, new THREE.SphereGeometry(0.2, 8, 6), stoneCap, px, 0.98, zz);
    }
    for (const vx of [-len * 0.28, 0.15, len * 0.3]) {
      addPart(g, new THREE.IcosahedronGeometry(0.22, 0), 0x74c69d, vx, 0.25, zz + side * 0.12);
      addPart(g, new THREE.IcosahedronGeometry(0.14, 0), 0xff8fab, vx + 0.12, 0.32, zz + side * 0.15);
    }
  }

  threeScene.add(g);
  return g;
}

// ===================== 設施四（左後 -15, -15）：海上高腳小屋＋浮桶碼頭＋繞島貨船 =====================
function buildSeaHouseZone(cx, cz) {
  const g = new THREE.Group();
  g.position.set(cx, 0, cz);

  const deckColor = 0xf4dfb6;
  const railColor = 0xf6d365;
  const blueWall = 0x56cfe1;
  const pinkRoof = 0xffafcc;

  addPart(g, new THREE.BoxGeometry(17.5, 0.26, 17.5), deckColor, 0, DECK_Y - 0.13, 0);
  addPart(g, new THREE.BoxGeometry(2.6, 0.26, 3.6), deckColor, 9.2, DECK_Y - 0.13, 0);
  addPart(g, new THREE.BoxGeometry(3.6, 0.26, 2.6), deckColor, 0, DECK_Y - 0.13, 9.2);

  for (let i = -8; i <= 8; i += 1.6) {
    addPart(g, new THREE.BoxGeometry(17.3, 0.03, 0.08), 0xd4a373, 0, DECK_Y + 0.01, i);
  }

  const pileH = DECK_Y - WATER_Y + 0.6;
  const pileY = WATER_Y - 0.4 + pileH / 2;
  for (const px of [-8.2, -2.5, 2.5, 8.2]) {
    for (const pz of [-8.2, -2.5, 2.5, 8.2]) {
      addPart(g, new THREE.CylinderGeometry(0.18, 0.2, pileH, 8), 0x8d6346, px, pileY, pz);
    }
  }

  function addRailing(x1, z1, x2, z2) {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const rg = new THREE.Group();
    rg.position.set((x1 + x2) / 2, DECK_Y, (z1 + z2) / 2);
    rg.rotation.y = Math.atan2(-dz, dx);
    addPart(rg, new THREE.BoxGeometry(len, 0.1, 0.12), railColor, 0, 0.85, 0);
    addPart(rg, new THREE.BoxGeometry(len, 0.07, 0.09), railColor, 0, 0.45, 0);
    const steps = Math.max(2, Math.round(len / 1.4));
    for (let i = 0; i <= steps; i++) {
      const px = -len / 2 + (i * len) / steps;
      addPart(rg, new THREE.BoxGeometry(0.12, 0.9, 0.12), railColor, px, 0.45, 0);
    }
    g.add(rg);
  }
  addRailing(-8.5, -8.5, 8.5, -8.5);
  addRailing(-8.5, -8.5, -8.5, 8.5);
  addRailing(-8.5, 8.5, -2.2, 8.5);
  addRailing(2.2, 8.5, 8.5, 8.5);
  addRailing(8.5, -8.5, 8.5, -2.2);
  addRailing(8.5, 6.2, 8.5, 8.5);

  const dockY = WATER_Y + 0.28;
  addPart(g, new THREE.BoxGeometry(3.2, 0.18, 10.5), 0xe6ccb2, 7.6, dockY, 1.5);
  for (let fz = -3.2; fz <= 6.2; fz += 1.55) {
    const barrelCol = Math.round(fz * 2) % 2 === 0 ? 0xff758f : 0x74c69d;
    const barrel = addPart(g, new THREE.CylinderGeometry(0.24, 0.24, 3.4, 8), barrelCol, 7.6, WATER_Y + 0.06, fz);
    barrel.rotation.z = Math.PI / 2;
  }
  for (const tz of [-1.2, 0.4, 2.0]) {
    const tire = addPart(g, new THREE.TorusGeometry(0.32, 0.12, 6, 12), 0x2b2d42, 6.0, dockY + 0.12, tz);
    tire.rotation.y = Math.PI / 2;
  }
  const stairGroup = new THREE.Group();
  stairGroup.position.set(8.2, dockY, 4.4);
  for (let s = 0; s < 6; s++) {
    addPart(stairGroup, new THREE.BoxGeometry(1.4, 0.1, 0.35), 0xd4a373, 0, s * 0.18 + 0.1, -s * 0.28);
  }
  for (const sx of [-0.65, 0.65]) {
    const rail = addPart(stairGroup, new THREE.BoxGeometry(0.1, 0.12, 2.1), 0x9c6644, sx, 0.65, -0.75);
    rail.rotation.x = 0.55;
  }
  g.add(stairGroup);

  addPart(g, new THREE.BoxGeometry(3.8, 0.18, 2.6), 0xe6ccb2, -6.2, dockY, 6.8);
  for (const fx of [-7.4, -6.2, -5.0]) {
    const b = addPart(g, new THREE.CylinderGeometry(0.22, 0.22, 2.8, 8), 0x74c69d, fx, WATER_Y + 0.06, 6.8);
    b.rotation.x = Math.PI / 2;
  }

  const hx = -2.2;
  const hz = -2.6;
  const houseGroup = new THREE.Group();
  houseGroup.position.set(hx, DECK_Y, hz);
  houseGroup.rotation.y = Math.PI / 6;

  addPart(houseGroup, new THREE.BoxGeometry(5.6, 3.1, 4.4), blueWall, 0, 1.55, 0);
  for (let wx = -2.6; wx <= 2.6; wx += 0.4) {
    addPart(houseGroup, new THREE.BoxGeometry(0.08, 3.1, 4.46), 0x48bfe3, wx, 1.55, 0);
  }

  const roofLeft = addPart(houseGroup, new THREE.BoxGeometry(3.5, 0.18, 5.0), pinkRoof, -1.45, 3.55, 0);
  roofLeft.rotation.z = 0.42;
  const roofRight = addPart(houseGroup, new THREE.BoxGeometry(3.5, 0.18, 5.0), pinkRoof, 1.45, 3.55, 0);
  roofRight.rotation.z = -0.42;
  const gable = addPart(houseGroup, new THREE.CylinderGeometry(0.1, 2.95, 1.35, 4), blueWall, 0, 3.45, 0);
  gable.rotation.y = Math.PI / 4;
  gable.scale.set(1.35, 1, 1.05);

  addPart(houseGroup, new THREE.BoxGeometry(1.9, 1.25, 1.8), blueWall, 1.1, 3.65, 0.55);
  addPart(houseGroup, new THREE.BoxGeometry(2.15, 0.16, 2.1), 0xffccd5, 1.1, 4.3, 0.55);
  addPart(houseGroup, new THREE.BoxGeometry(1.1, 0.75, 0.12), 0xfff3b0, 1.1, 3.75, 1.46, 0xffd166, 0.8);

  addPart(houseGroup, new THREE.BoxGeometry(1.05, 1.85, 0.14), 0xffd166, 0.15, 0.92, 2.22);
  addPart(houseGroup, new THREE.BoxGeometry(1.15, 0.14, 0.2), 0xffffff, 0.15, 1.88, 2.22);
  for (const winX of [-1.85, -1.0]) {
    addPart(houseGroup, new THREE.BoxGeometry(0.75, 0.85, 0.14), 0xffffff, winX, 1.8, 2.22);
    addPart(houseGroup, new THREE.BoxGeometry(0.6, 0.7, 0.16), 0xfff3b0, winX, 1.8, 2.23, 0xffd166, 0.6);
  }
  addPart(houseGroup, new THREE.BoxGeometry(1.4, 0.9, 0.14), 0xffffff, 1.75, 1.75, 2.22);
  addPart(houseGroup, new THREE.BoxGeometry(1.25, 0.75, 0.16), 0x90e0ef, 1.75, 1.75, 2.23);
  addPart(houseGroup, new THREE.BoxGeometry(0.75, 0.55, 0.42), 0xf8f9fa, 2.95, 1.95, 1.1);
  addPart(houseGroup, new THREE.CylinderGeometry(0.18, 0.18, 0.45, 10), 0x495057, 2.95, 1.95, 1.25).rotation.x = Math.PI / 2;

  addPart(houseGroup, new THREE.CylinderGeometry(0.04, 0.05, 1.9, 6), 0xf6d365, 0, 5.1, -0.6);
  for (let ay = 4.6; ay <= 5.8; ay += 0.3) {
    addPart(houseGroup, new THREE.BoxGeometry(1.1, 0.04, 0.04), 0xf6d365, 0, ay, -0.6);
  }
  addPart(houseGroup, new THREE.CylinderGeometry(0.04, 0.05, 2.4, 6), 0xf6d365, -3.4, 1.2, 2.4);
  windsock = new THREE.Group();
  windsock.position.set(-3.4, 2.35, 2.4);
  for (let s = 0; s < 4; s++) {
    const col = s % 2 === 0 ? 0xff595e : 0xffffff;
    const cone = addPart(windsock, new THREE.CylinderGeometry(0.14 - s * 0.02, 0.12 - s * 0.02, 0.32, 8), col, 0.2 + s * 0.3, 0, 0);
    cone.rotation.z = Math.PI / 2;
  }
  houseGroup.add(windsock);

  addPart(houseGroup, new THREE.BoxGeometry(1.85, 0.45, 0.85), 0xffca3a, -2.5, 0.22, 3.2);
  addPart(houseGroup, new THREE.BoxGeometry(1.85, 0.75, 0.22), 0xf4a261, -2.5, 0.55, 2.88);
  const sofaRot = Math.PI / 6;
  const sofaLx = -2.5;
  const sofaLz = 3.32;
  addSeat(
    cx + hx + sofaLx * Math.cos(sofaRot) + sofaLz * Math.sin(sofaRot),
    cz + hz - sofaLx * Math.sin(sofaRot) + sofaLz * Math.cos(sofaRot),
    DECK_Y + 0.45,
    sofaRot,
    '雙人沙發'
  );

  addPart(houseGroup, new THREE.CylinderGeometry(0.04, 0.04, 1.9, 6), 0xffffff, -0.7, 0.95, 3.4);
  const umbrella = addPart(houseGroup, new THREE.ConeGeometry(1.15, 0.45, 8), 0xff8fab, -0.7, 1.9, 3.4);
  umbrella.rotation.z = 0.15;
  const lounger = addPart(houseGroup, new THREE.BoxGeometry(0.75, 0.14, 1.55), 0xffffff, 0.35, 0.22, 3.7);
  lounger.rotation.y = -0.35;

  addPart(houseGroup, new THREE.BoxGeometry(0.75, 0.75, 0.75), 0xd4a373, 1.45, 0.38, 2.85);
  addPart(houseGroup, new THREE.BoxGeometry(0.65, 0.65, 0.65), 0xe6ccb2, 1.45, 1.08, 2.85);
  const surfboard = addPart(houseGroup, new THREE.CylinderGeometry(0.28, 0.22, 1.85, 8), 0x80ed99, 2.95, 1.05, 0.2);
  surfboard.rotation.z = Math.PI / 2;
  surfboard.scale.z = 0.25;

  const lifebuoy = addPart(g, new THREE.TorusGeometry(0.45, 0.14, 8, 12), 0xff595e, 7.6, dockY + 0.55, -2.6);
  lifebuoy.rotation.y = Math.PI / 2;

  g.add(houseGroup);
  threeScene.add(g);

  addBoxObstacle(cx - 2.2 + 0.95 * Math.sin(Math.PI / 6), cz - 2.6 + 0.95 * Math.cos(Math.PI / 6), 6.6, 6.6, Math.PI / 6, 0.3);

  buildCargoBoat();

  return g;
}

function buildCargoBoat() {
  const boat = new THREE.Group();

  addPart(boat, new THREE.BoxGeometry(2.4, 0.95, 4.6), 0xa2d2ff, 0, 0.35, 0);
  const bow = addPart(boat, new THREE.CylinderGeometry(0.1, 1.65, 1.4, 4), 0xa2d2ff, 0, 0.35, 2.95);
  bow.rotation.x = Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.scale.set(1.03, 1, 0.58);
  addPart(boat, new THREE.BoxGeometry(2.55, 0.16, 4.7), 0xffffff, 0, 0.85, 0);
  addPart(boat, new THREE.BoxGeometry(2.1, 0.12, 4.3), 0xe6ccb2, 0, 0.8, 0);

  addPart(boat, new THREE.BoxGeometry(1.35, 1.15, 1.25), 0xffffff, 0, 1.38, -1.25);
  addPart(boat, new THREE.BoxGeometry(1.48, 0.16, 1.4), 0x56cfe1, 0, 2.0, -1.25);
  addPart(boat, new THREE.BoxGeometry(1.1, 0.42, 1.3), 0x3d5a80, 0, 1.55, -1.25);
  addPart(boat, new THREE.CylinderGeometry(0.16, 0.2, 0.75, 8), 0x56cfe1, 0.35, 2.35, -1.45);
  addPart(boat, new THREE.CylinderGeometry(0.17, 0.17, 0.18, 8), 0xffffff, 0.35, 2.55, -1.45);

  const crates = [
    { x: -0.35, y: 1.18, z: 0.65, s: 0.65, c: 0xf6d365 },
    { x: 0.38, y: 1.18, z: 0.75, s: 0.62, c: 0xd4a373 },
    { x: -0.25, y: 1.18, z: 1.4, s: 0.58, c: 0xe6ccb2 },
    { x: 0.32, y: 1.18, z: 1.45, s: 0.55, c: 0xf4a261 },
    { x: 0.0, y: 1.78, z: 0.75, s: 0.56, c: 0xffcad4 },
    { x: 0.05, y: 1.72, z: 1.38, s: 0.5, c: 0xf6d365 }
  ];
  for (const cr of crates) {
    addPart(boat, new THREE.BoxGeometry(cr.s, cr.s, cr.s), cr.c, cr.x, cr.y, cr.z);
  }

  threeScene.add(boat);
  seaBoat = boat;
}

// ===================== 設施一（平台 0）：春日櫻花樹屋與野餐區 =====================
function buildSakuraHouse(cx, cz, rotY = 0) {
  const g = new THREE.Group();
  g.position.set(cx, DECK_Y, cz);
  g.rotation.y = rotY;

  addPart(g, new THREE.CylinderGeometry(2.4, 2.55, 0.22, 12), 0xf6c5cf, 0, 0.11, 0);
  addPart(g, new THREE.BoxGeometry(1.1, 0.14, 0.5), 0xd4a373, 0, 0.07, 2.55);
  addPart(g, new THREE.CylinderGeometry(1.85, 2.05, 2.4, 12), 0xfff3e2, 0, 1.35, 0);

  addPart(g, new THREE.BoxGeometry(0.95, 1.45, 0.25), 0x9ed2be, 0, 0.9, 1.9);
  addPart(g, new THREE.BoxGeometry(0.72, 1.32, 0.28), 0xd8a47f, 0, 0.85, 1.92);
  addPart(g, new THREE.SphereGeometry(0.07, 6, 4), 0xffd166, 0.22, 0.85, 2.08);

  for (const sx of [-1.45, 1.45]) {
    const winFrame = addPart(g, new THREE.CylinderGeometry(0.45, 0.45, 0.22, 8), 0xffa6b8, sx, 1.55, 1.25);
    winFrame.rotation.x = Math.PI / 2;
    winFrame.rotation.z = sx > 0 ? -0.6 : 0.6;
    const winGlass = addPart(
      g,
      new THREE.CylinderGeometry(0.34, 0.34, 0.25, 8),
      0xfff0a5,
      sx,
      1.55,
      1.26,
      0xffd97d,
      0.85
    );
    winGlass.rotation.x = Math.PI / 2;
    winGlass.rotation.z = sx > 0 ? -0.6 : 0.6;
  }

  const hook = addPart(g, new THREE.BoxGeometry(0.8, 0.08, 0.08), 0x9c6644, -1.25, 2.15, 1.6);
  hook.rotation.y = 0.4;
  addPart(g, new THREE.CylinderGeometry(0.16, 0.14, 0.28, 6), 0xffe599, -1.55, 1.9, 1.75, 0xffd166, 1.1);

  const crownBalls = [
    { x: 0, y: 3.1, z: 0, r: 2.35, c: 0xffb7c5 },
    { x: -1.35, y: 2.75, z: 0.9, r: 1.45, c: 0xffcad4 },
    { x: 1.4, y: 2.8, z: 0.85, r: 1.4, c: 0xff9ebb },
    { x: -1.25, y: 2.85, z: -1.1, r: 1.5, c: 0xff9ebb },
    { x: 1.3, y: 2.75, z: -1.15, r: 1.45, c: 0xffd6e0 },
    { x: 0, y: 4.15, z: 0.1, r: 1.65, c: 0xffd6e0 },
    { x: 0.1, y: 2.7, z: 1.65, r: 1.25, c: 0xffcad4 }
  ];
  for (const b of crownBalls) {
    addPart(g, new THREE.IcosahedronGeometry(b.r, 1), b.c, b.x, b.y, b.z);
  }

  for (const m of [
    { x: 2.35, z: 1.15, s: 1.0 },
    { x: 2.8, z: 0.7, s: 0.72 }
  ]) {
    addPart(g, new THREE.CylinderGeometry(0.14 * m.s, 0.2 * m.s, 0.65 * m.s, 7), 0xfff8f0, m.x, 0.32 * m.s, m.z);
    const cap = addPart(g, new THREE.SphereGeometry(0.45 * m.s, 8, 6), 0xff8fab, m.x, 0.68 * m.s, m.z);
    cap.scale.y = 0.65;
  }

  const px = -2.75;
  const pz = 1.35;
  addPart(g, new THREE.BoxGeometry(1.35, 0.12, 0.85), 0xd4a373, px, 0.62, pz);
  for (const lx of [-0.45, 0.45]) {
    const log = addPart(g, new THREE.CylinderGeometry(0.16, 0.16, 0.75, 7), 0xb07d4f, px + lx, 0.3, pz);
    log.rotation.x = Math.PI / 2;
  }
  addPart(g, new THREE.BoxGeometry(1.15, 0.1, 0.34), 0xe6ccb2, px, 0.36, pz + 0.72);
  addPart(g, new THREE.BoxGeometry(0.12, 0.36, 0.28), 0x9c6644, px - 0.4, 0.18, pz + 0.72);
  addPart(g, new THREE.BoxGeometry(0.12, 0.36, 0.28), 0x9c6644, px + 0.4, 0.18, pz + 0.72);

  const benchLz = pz + 0.72;
  addSeat(
    cx + px * Math.cos(rotY) + benchLz * Math.sin(rotY),
    cz - px * Math.sin(rotY) + benchLz * Math.cos(rotY),
    DECK_Y + 0.41,
    rotY + Math.PI,
    '野餐長凳'
  );

  threeScene.add(g);
  addBoxObstacle(cx, cz, 6.8, 5.6, rotY, 0.3);
  return g;
}

// ===================== 設施二（平台 1）：春日風車小農場 =====================
function buildWindmillFarm(cx, cz, rotY = 0) {
  const g = new THREE.Group();
  const scale = 0.92;
  g.position.set(cx, DECK_Y, cz);
  g.rotation.y = rotY;
  g.scale.setScalar(scale);

  addPart(g, new THREE.BoxGeometry(5.2, 0.18, 3.0), 0xd8cfc0, -0.2, 0.09, -0.55);
  addPart(g, new THREE.BoxGeometry(3.0, 2.5, 2.5), 0xfbe18d, 0.7, 1.35, -0.55);
  for (const bx of [-0.75, 2.15]) {
    addPart(g, new THREE.BoxGeometry(0.16, 2.55, 2.58), 0x7f5539, bx, 1.35, -0.55);
  }
  addPart(g, new THREE.BoxGeometry(3.08, 0.16, 2.58), 0x7f5539, 0.7, 2.55, -0.55);

  const roof = addPart(g, new THREE.ConeGeometry(2.3, 1.45, 4), 0xe07a5f, 0.7, 3.3, -0.55);
  roof.rotation.y = Math.PI / 4;
  addPart(g, new THREE.BoxGeometry(0.36, 0.7, 0.36), 0xb56576, 1.45, 3.65, -0.95);

  addPart(g, new THREE.BoxGeometry(1.5, 0.14, 0.45), 0xf4a261, 0.7, 1.65, 0.85);
  addPart(g, new THREE.BoxGeometry(1.35, 1.45, 0.14), 0x6f4e37, 0.7, 0.88, 0.72);
  addPart(g, new THREE.BoxGeometry(0.08, 1.45, 0.16), 0xf4ead2, 0.7, 0.88, 0.73);
  addPart(g, new THREE.BoxGeometry(1.35, 0.08, 0.16), 0xf4ead2, 0.7, 0.88, 0.73);
  const loftWin = addPart(g, new THREE.CylinderGeometry(0.32, 0.32, 0.16, 10), 0xfff0a5, 0.7, 2.15, 0.72, 0xffd166, 0.9);
  loftWin.rotation.x = Math.PI / 2;

  for (const wz of [-0.95, -0.15]) {
    addPart(g, new THREE.BoxGeometry(0.14, 0.65, 0.55), 0xa8dadc, 2.22, 1.55, wz, 0x90e0ef, 0.35);
    addPart(g, new THREE.BoxGeometry(0.24, 0.16, 0.65), 0x9c6644, 2.25, 1.18, wz);
    addPart(g, new THREE.IcosahedronGeometry(0.16, 0), 0xff8fab, 2.28, 1.32, wz);
  }

  addPart(g, new THREE.BoxGeometry(1.75, 3.0, 1.9), 0x9c6644, -1.65, 1.6, -0.45);
  const towerRoof = addPart(g, new THREE.ConeGeometry(1.48, 1.15, 4), 0xf2cc8f, -1.65, 3.65, -0.45);
  towerRoof.rotation.y = Math.PI / 4;
  const tWin = addPart(g, new THREE.CylinderGeometry(0.38, 0.38, 0.14, 10), 0x4a3525, -1.65, 1.85, 0.52);
  tWin.rotation.x = Math.PI / 2;
  addPart(g, new THREE.BoxGeometry(0.06, 0.72, 0.16), 0xffffff, -1.65, 1.85, 0.53);
  addPart(g, new THREE.BoxGeometry(0.72, 0.06, 0.16), 0xffffff, -1.65, 1.85, 0.53);

  const hub = new THREE.Group();
  hub.position.set(-1.65, 2.85, 0.62);
  addPart(hub, new THREE.CylinderGeometry(0.24, 0.24, 0.28, 8), 0x5c3d2e, 0, 0, 0).rotation.x = Math.PI / 2;
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Group();
    blade.rotation.z = (i * Math.PI) / 2;
    addPart(blade, new THREE.BoxGeometry(0.12, 1.95, 0.06), 0x6f4e37, 0, 0.98, 0.05);
    addPart(blade, new THREE.BoxGeometry(0.52, 1.35, 0.04), 0xfff8f0, 0.22, 1.2, 0.06);
    for (let r = 0.65; r <= 1.75; r += 0.36) {
      addPart(blade, new THREE.BoxGeometry(0.56, 0.05, 0.06), 0x8d6346, 0.22, r, 0.07);
    }
    hub.add(blade);
  }
  g.add(hub);
  windmills.push(hub);

  const hay = addPart(g, new THREE.CylinderGeometry(0.42, 0.42, 0.65, 10), 0xf6d365, 2.55, 0.42, 0.95);
  hay.rotation.z = Math.PI / 2;
  addPart(g, new THREE.BoxGeometry(0.95, 0.32, 0.45), 0x8d6346, -2.45, 0.16, 1.15);
  addPart(g, new THREE.BoxGeometry(0.82, 0.06, 0.32), 0x90e0ef, -2.45, 0.3, 1.15);

  const fenceColor = 0xffffff;
  for (const sx of [-3.35, 3.35]) {
    addPart(g, new THREE.BoxGeometry(0.08, 0.08, 4.7), 0xd4a373, sx, 0.48, 0.55);
    addPart(g, new THREE.BoxGeometry(0.08, 0.08, 4.7), 0xd4a373, sx, 0.24, 0.55);
    for (let z = -1.7; z <= 2.8; z += 0.64) {
      addPart(g, new THREE.BoxGeometry(0.12, 0.74, 0.16), fenceColor, sx, 0.37, z);
    }
  }
  for (const seg of [
    [-3.35, -0.75],
    [0.75, 3.35]
  ]) {
    const len = seg[1] - seg[0];
    const mid = (seg[0] + seg[1]) / 2;
    addPart(g, new THREE.BoxGeometry(len, 0.08, 0.08), 0xd4a373, mid, 0.48, 2.85);
    addPart(g, new THREE.BoxGeometry(len, 0.08, 0.08), 0xd4a373, mid, 0.24, 2.85);
    for (let x = seg[0]; x <= seg[1] + 0.01; x += 0.58) {
      addPart(g, new THREE.BoxGeometry(0.16, 0.74, 0.12), fenceColor, x, 0.37, 2.85);
    }
  }

  const sheep = buildFarmAnimal('sheep');
  sheep.position.set(-1.55, 0, 1.75);
  sheep.rotation.y = 0.5;
  g.add(sheep);
  farmAnimals.push({ mesh: sheep, phase: 0.4 });

  const cow = buildFarmAnimal('cow');
  cow.position.set(1.55, 0, 1.85);
  cow.rotation.y = -0.65;
  g.add(cow);
  farmAnimals.push({ mesh: cow, phase: 2.1 });

  const pig = buildFarmAnimal('pig');
  pig.position.set(0.05, 0, 1.35);
  pig.rotation.y = 0.15;
  pig.scale.setScalar(0.85);
  g.add(pig);
  farmAnimals.push({ mesh: pig, phase: 3.7 });

  threeScene.add(g);
  addBoxObstacle(cx, cz, 6.8 * scale, 5.8 * scale, rotY, 0.25);
  return g;
}

function buildFarmAnimal(kind) {
  const a = new THREE.Group();
  const bodyCol = kind === 'cow' ? 0xfffdf7 : kind === 'pig' ? 0xffb5c2 : 0xf8f9fa;
  addPart(a, new THREE.BoxGeometry(0.55, 0.48, 0.8), bodyCol, 0, 0.46, 0);
  if (kind === 'cow') {
    addPart(a, new THREE.BoxGeometry(0.58, 0.22, 0.28), 0x3d405b, 0, 0.52, -0.1);
    addPart(a, new THREE.BoxGeometry(0.25, 0.25, 0.25), 0x3d405b, 0.18, 0.45, 0.22);
  }
  const head = new THREE.Group();
  head.position.set(0, 0.62, 0.48);
  const headCol = kind === 'cow' ? 0xfffdf7 : kind === 'pig' ? 0xffcad4 : 0xf2d5b8;
  addPart(head, new THREE.BoxGeometry(0.38, 0.36, 0.38), headCol, 0, 0, 0);
  if (kind === 'pig') {
    addPart(head, new THREE.BoxGeometry(0.2, 0.14, 0.1), 0xff8fab, 0, -0.04, 0.22);
  }
  addPart(head, new THREE.BoxGeometry(0.06, 0.08, 0.04), 0x2b2d42, -0.11, 0.04, 0.19);
  addPart(head, new THREE.BoxGeometry(0.06, 0.08, 0.04), 0x2b2d42, 0.11, 0.04, 0.19);
  a.add(head);
  a.userData.head = head;

  const legCol = kind === 'cow' ? 0x3d405b : kind === 'pig' ? 0xff8fab : 0x8d6e63;
  for (const lx of [-0.18, 0.18]) {
    for (const lz of [-0.26, 0.26]) {
      addPart(a, new THREE.BoxGeometry(0.12, 0.26, 0.12), legCol, lx, 0.13, lz);
    }
  }
  return a;
}

// ===================== 設施三（平台 2）：玻璃窗花藤涼亭＋荷葉小水池＋後方綠地鞦韆 =====================
function buildGazeboAndSwing(cx, cz, rotY = 0) {
  const g = new THREE.Group();
  const scale = 1.15;
  g.position.set(cx, DECK_Y, cz);
  g.rotation.y = rotY;
  g.scale.setScalar(scale);

  // 涼亭與水池放在右前側（局部 -1.2, -1.0），把右後側綠地留給鞦韆
  const gx = -1.2;
  const gz = -1.0;

  addPart(g, new THREE.CylinderGeometry(2.15, 2.3, 0.22, 16), 0xf4ead2, gx, 0.11, gz);
  addPart(g, new THREE.CylinderGeometry(1.88, 1.98, 0.18, 16), 0xfff8eb, gx, 0.31, gz);

  const poolZ = gz + 1.55;
  addPart(g, new THREE.CylinderGeometry(2.15, 2.25, 0.26, 16, 1, false, -Math.PI * 0.42, Math.PI * 0.84), 0xf4ead2, gx, 0.13, poolZ - 0.55);
  addPart(g, new THREE.CylinderGeometry(1.92, 1.92, 0.12, 16, 1, false, -Math.PI * 0.4, Math.PI * 0.8), 0x90e0ef, gx, 0.08, poolZ - 0.55);
  addGlassPart(g, new THREE.CylinderGeometry(1.9, 1.9, 0.08, 16, 1, false, -Math.PI * 0.4, Math.PI * 0.8), 0x48cae4, 0.68, gx, 0.21, poolZ - 0.55);

  const lilyPads = [
    { x: gx - 0.65, z: poolZ + 0.55, r: 0.28 },
    { x: gx + 0.55, z: poolZ + 0.65, r: 0.32 },
    { x: gx + 0.95, z: poolZ + 0.35, r: 0.22 }
  ];
  for (const lp of lilyPads) {
    addPart(g, new THREE.CylinderGeometry(lp.r, lp.r, 0.03, 10, 1, false, 0.2, Math.PI * 1.85), 0x74c69d, lp.x, 0.26, lp.z);
  }
  addPart(g, new THREE.IcosahedronGeometry(0.14, 0), 0xff8fab, gx + 0.55, 0.33, poolZ + 0.65);

  for (const st of [
    { x: gx - 0.75, z: poolZ + 1.55, r: 0.28 },
    { x: gx + 0.05, z: poolZ + 1.68, r: 0.32 },
    { x: gx + 0.82, z: poolZ + 1.5, r: 0.25 }
  ]) {
    addPart(g, new THREE.CylinderGeometry(st.r, st.r * 1.08, 0.1, 8), 0xf4ead2, st.x, 0.05, st.z);
  }

  // 涼亭內的粉紅弧形沙發（可坐下）
  const sofa = addPart(
    g,
    new THREE.CylinderGeometry(1.42, 1.42, 0.44, 14, 1, false, Math.PI * 0.62, Math.PI * 0.76),
    0xffafcc,
    gx,
    0.62,
    gz
  );
  sofa.rotation.y = Math.PI;
  const sofaBack = addPart(
    g,
    new THREE.CylinderGeometry(1.52, 1.52, 0.78, 14, 1, false, Math.PI * 0.62, Math.PI * 0.76),
    0xff8fab,
    gx,
    0.78,
    gz
  );
  sofaBack.rotation.y = Math.PI;
  const pillowBlue = addPart(g, new THREE.BoxGeometry(0.32, 0.28, 0.16), 0x72efdd, gx - 0.45, 0.92, gz - 1.05);
  pillowBlue.rotation.y = 0.35;
  const pillowOrange = addPart(g, new THREE.BoxGeometry(0.32, 0.28, 0.16), 0xf4a261, gx + 0.45, 0.92, gz - 1.05);
  pillowOrange.rotation.y = -0.35;

  // 登記涼亭沙發可坐點（座墊中央偏前、朝向涼亭中央）
  const gSofaLx = gx;
  const gSofaLz = gz - 0.72;
  addSeat(
    cx + (gSofaLx * Math.cos(rotY) + gSofaLz * Math.sin(rotY)) * scale,
    cz + (-gSofaLx * Math.sin(rotY) + gSofaLz * Math.cos(rotY)) * scale,
    DECK_Y + 0.62 * scale,
    rotY,
    '涼亭沙發'
  );

  const angles = [Math.PI * 0.25, Math.PI * 0.75, -Math.PI * 0.25, -Math.PI * 0.75];
  for (const ang of angles) {
    const px = gx + Math.cos(ang) * 1.62;
    const pz = gz + Math.sin(ang) * 1.62;
    addPart(g, new THREE.CylinderGeometry(0.18, 0.22, 0.18, 10), 0xf4ead2, px, 0.48, pz);
    addPart(g, new THREE.CylinderGeometry(0.12, 0.14, 2.45, 10), 0xfff8eb, px, 1.72, pz);
    addPart(g, new THREE.CylinderGeometry(0.22, 0.16, 0.18, 10), 0xf4ead2, px, 2.98, pz);

    for (let h = 0.75; h <= 2.65; h += 0.38) {
      addPart(
        g,
        new THREE.IcosahedronGeometry(0.14, 0),
        0x74c69d,
        px + Math.cos(h * 4.2) * 0.14,
        h,
        pz + Math.sin(h * 4.2) * 0.14
      );
    }
    addPart(g, new THREE.IcosahedronGeometry(0.13, 0), 0xff8fab, px + 0.14, 2.15, pz);
  }

  addPart(g, new THREE.CylinderGeometry(1.98, 1.98, 0.16, 16), 0xf4a261, gx, 3.12, gz);
  addPart(g, new THREE.CylinderGeometry(1.92, 1.92, 0.14, 16), 0xfff8eb, gx, 3.24, gz);

  const glassDome = addGlassPart(
    g,
    new THREE.SphereGeometry(1.82, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    0x72efdd,
    0.58,
    gx,
    3.28,
    gz
  );
  glassDome.scale.y = 0.82;

  for (let r = 0; r < 8; r++) {
    const rib = new THREE.Group();
    rib.position.set(gx, 3.28, gz);
    rib.rotation.y = (r * Math.PI) / 4;
    const ribArch = addPart(rib, new THREE.TorusGeometry(1.83, 0.055, 6, 14, Math.PI / 2), 0xfff8eb, 0, 0, 0);
    ribArch.scale.y = 0.82;
    g.add(rib);
  }
  for (const ring of [
    { y: 3.78, rad: 1.66 },
    { y: 4.28, rad: 1.24 }
  ]) {
    const frameRing = addPart(g, new THREE.TorusGeometry(ring.rad, 0.045, 6, 18), 0xfff8eb, gx, ring.y, gz);
    frameRing.rotation.x = Math.PI / 2;
  }

  addPart(g, new THREE.CylinderGeometry(0.32, 0.42, 0.14, 10), 0xf4a261, gx, 4.78, gz);
  addPart(g, new THREE.SphereGeometry(0.24, 10, 8), 0xffd166, gx, 5.02, gz);

  for (const side of [-1, 1]) {
    const bx = gx + side * 2.15;
    const bz = gz + 0.35;
    addPart(g, new THREE.CylinderGeometry(0.36, 0.28, 0.35, 8), 0xd4a373, bx, 0.18, bz);
    addPart(g, new THREE.IcosahedronGeometry(0.45, 1), 0x80ed99, bx, 0.58, bz);
    addPart(g, new THREE.IcosahedronGeometry(0.32, 1), 0xb5e48c, bx + side * 0.15, 0.92, bz - 0.1);
  }

  // --- 鞦韆移到後方綠地（局部 sx = 2.35, sz = -2.15） ---
  const sx = 2.35;
  const sz = -2.15;
  const topY = 2.75;
  const woodColor = 0x9c6644;
  for (const side of [-1.32, 1.32]) {
    const legF = addPart(g, new THREE.CylinderGeometry(0.09, 0.11, 2.95, 7), woodColor, sx + side, topY / 2, sz + 0.7);
    legF.rotation.x = -0.25;
    const legB = addPart(g, new THREE.CylinderGeometry(0.09, 0.11, 2.95, 7), woodColor, sx + side, topY / 2, sz - 0.7);
    legB.rotation.x = 0.25;
  }
  const beam = addPart(g, new THREE.CylinderGeometry(0.1, 0.1, 2.95, 8), 0x7f5539, sx, topY, sz);
  beam.rotation.z = Math.PI / 2;

  const pivot = new THREE.Group();
  pivot.position.set(sx, topY, sz);
  for (const rx of [-0.76, 0.76]) {
    addPart(pivot, new THREE.CylinderGeometry(0.022, 0.022, 1.98, 5), 0xe9ecef, rx, -0.99, 0);
  }
  // 座墊與後方椅背（椅背放在 -z 後方，避免擋住角色前方）
  addPart(pivot, new THREE.BoxGeometry(1.75, 0.11, 0.58), 0xd4a373, 0, -1.98, 0);
  const seatBack = addPart(pivot, new THREE.BoxGeometry(1.75, 0.42, 0.08), 0xb07d4f, 0, -1.75, -0.26);
  seatBack.rotation.x = -0.12;
  g.add(pivot);
  swings.push(pivot);

  // 登記鞦韆可坐點（角色面向 +z 方向，背靠 -z 椅背，隨 pivot 擺動）
  const swingSeatWorldX = cx + (sx * Math.cos(rotY) + sz * Math.sin(rotY)) * scale;
  const swingSeatWorldZ = cz + (-sx * Math.sin(rotY) + sz * Math.cos(rotY)) * scale;
  addSeat(swingSeatWorldX, swingSeatWorldZ, DECK_Y + 0.82 * scale, rotY, '木頭鞦韆', {
    swingPivot: pivot,
    swingPivotWorld: new THREE.Vector3(swingSeatWorldX, DECK_Y + topY * scale, swingSeatWorldZ),
    swingScale: scale,
    swingArmLen: 1.98 * scale,
    swingRotY: rotY
  });

  threeScene.add(g);

  // 分開建立「涼亭＋水池」與「鞦韆」的碰撞方框，保留綠地通行空間
  const gCenterLx = gx;
  const gCenterLz = gz + 0.45;
  addBoxObstacle(
    cx + (gCenterLx * Math.cos(rotY) + gCenterLz * Math.sin(rotY)) * scale,
    cz + (-gCenterLx * Math.sin(rotY) + gCenterLz * Math.cos(rotY)) * scale,
    4.6 * scale,
    5.0 * scale,
    rotY,
    0.25
  );
  addBoxObstacle(swingSeatWorldX, swingSeatWorldZ, 3.0 * scale, 1.8 * scale, rotY, 0.25);

  return g;
}

// ===================== 春日櫻花樹與嫩綠樹 =====================
function buildTree(x, z, s, blossom, rotY) {
  const g = new THREE.Group();
  g.position.set(x, DECK_Y, z);
  g.scale.setScalar(s);
  g.rotation.y = rotY;
  addPart(g, new THREE.CylinderGeometry(0.18, 0.28, 1.6, 6), 0x8d6346, 0, 0.8, 0);
  const cols = blossom ? [0xffb7c5, 0xffcad4, 0xffe5ec] : [0x80ed99, 0x57cc99, 0xb5e48c];
  addPart(g, new THREE.IcosahedronGeometry(1.25, 1), cols[0], 0, 2.1, 0);
  addPart(g, new THREE.IcosahedronGeometry(0.9, 1), cols[1], 0.75, 3.0, 0.25);
  addPart(g, new THREE.IcosahedronGeometry(0.65, 1), cols[2], -0.45, 3.65, -0.2);
  threeScene.add(g);
  obstacles.push({ type: 'circle', x: x, z: z, r: 1.65 * s });
  return g;
}

// ===================== 低多邊形的長椅（自動加入可坐點） =====================
function buildBench(x, z, rotY) {
  const g = new THREE.Group();
  const s = 1.25;
  g.position.set(x, DECK_Y, z);
  g.rotation.y = rotY;
  g.scale.setScalar(s);
  addPart(g, new THREE.BoxGeometry(1.8, 0.12, 0.55), 0xd4a373, 0, 0.5, 0);
  const back = addPart(g, new THREE.BoxGeometry(1.8, 0.45, 0.08), 0xb07d4f, 0, 0.82, -0.25);
  back.rotation.x = -0.15;
  for (const sx of [-0.75, 0.75]) {
    for (const sz of [-0.2, 0.2]) {
      addPart(g, new THREE.BoxGeometry(0.1, 0.5, 0.1), 0x5c677d, sx, 0.25, sz);
    }
  }
  threeScene.add(g);
  addBoxObstacle(x, z, 2.3, 0.9, rotY, 0.35);
  addSeat(x + 0.1 * Math.sin(rotY), z + 0.1 * Math.cos(rotY), DECK_Y + 0.56 * s, rotY, '公園長椅');
  return g;
}

// ===================== 低多邊形的路燈 =====================
function buildLamp(x, z, rotY) {
  const g = new THREE.Group();
  g.position.set(x, DECK_Y, z);
  g.rotation.y = rotY;
  g.scale.setScalar(1.25);
  addPart(g, new THREE.BoxGeometry(0.45, 0.3, 0.45), 0x5c677d, 0, 0.15, 0);
  addPart(g, new THREE.CylinderGeometry(0.07, 0.1, 3.2, 6), 0x6c757d, 0, 1.9, 0);
  addPart(g, new THREE.BoxGeometry(0.7, 0.08, 0.08), 0x6c757d, 0.3, 3.5, 0);
  addPart(g, new THREE.ConeGeometry(0.3, 0.22, 6), 0x5c677d, 0.6, 3.55, 0);
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.15, 6, 4),
    new THREE.MeshStandardMaterial({ color: 0xfff3b0, emissive: 0xffe27a, emissiveIntensity: 1.2, flatShading: true })
  );
  bulb.position.set(0.6, 3.35, 0);
  g.add(bulb);
  threeScene.add(g);
  obstacles.push({ type: 'circle', x: x, z: z, r: 0.85 });
  return g;
}

// ===================== 釣魚的人 =====================
function buildFisher(x, z, rotY, shirt) {
  const g = new THREE.Group();
  g.position.set(x, DECK_Y, z);
  g.rotation.y = rotY;
  g.scale.setScalar(S_PEOPLE);
  addPart(g, new THREE.BoxGeometry(0.5, 0.45, 0.5), 0x8d99ae, 0, 0.225, 0);
  addPart(g, new THREE.BoxGeometry(0.5, 0.7, 0.3), shirt, 0, 0.8, -0.05);
  addPart(g, new THREE.SphereGeometry(0.24, 8, 6), 0xf2c9a0, 0, 1.4, -0.05);
  addPart(g, new THREE.CylinderGeometry(0.42, 0.42, 0.05, 8), 0xf4d35e, 0, 1.58, -0.05);
  addPart(g, new THREE.CylinderGeometry(0.22, 0.26, 0.2, 8), 0xf4d35e, 0, 1.7, -0.05);
  for (const sx of [-0.14, 0.14]) {
    addPart(g, new THREE.BoxGeometry(0.18, 0.18, 0.5), 0x32415c, sx, 0.54, 0.2);
    addPart(g, new THREE.BoxGeometry(0.16, 0.5, 0.16), 0x32415c, sx, 0.27, 0.47);
  }
  for (const sx of [-0.32, 0.32]) {
    const arm = new THREE.Group();
    arm.position.set(sx, 1.05, -0.05);
    arm.rotation.x = -1.1;
    addPart(arm, new THREE.BoxGeometry(0.12, 0.55, 0.12), shirt, 0, -0.28, 0);
    g.add(arm);
  }
  const rod = addPart(g, new THREE.CylinderGeometry(0.02, 0.035, 2.6, 5), 0x8d6346, 0, 1.5, 1.53);
  rod.rotation.x = 1.0;
  const tipY = 2.2;
  const tipZ = 2.62;
  const waterY = (WATER_Y - DECK_Y) / S_PEOPLE;
  const lineLen = tipY - waterY;
  addPart(g, new THREE.BoxGeometry(0.012, lineLen, 0.012), 0xffffff, 0, (tipY + waterY) / 2, tipZ);
  const bobber = addPart(g, new THREE.SphereGeometry(0.08, 6, 4), 0xff595e, 0, waterY + 0.02, tipZ);
  bobber.castShadow = false;
  addPart(g, new THREE.CylinderGeometry(0.22, 0.18, 0.35, 8), 0x56cfe1, 0.9, 0.175, 0.2);
  threeScene.add(g);
  fishers.push({ bobber: bobber, baseY: waterY + 0.02, phase: Math.random() * 6.28 });
  obstacles.push({ type: 'circle', x: x, z: z, r: 1.9 });
  return g;
}

// ===================== 草叢與花朵（避開步道與所有設施） =====================
function isFreeSpot(x, z, cx, cz, extra) {
  const lx = x - cx;
  const lz = z - cz;
  if (Math.abs(lx) < 1.9 + extra || Math.abs(lz) < 1.9 + extra) return false;
  for (const o of obstacles) {
    if (o.type === 'box') {
      if (Math.abs(x - o.x) < o.hx + extra && Math.abs(z - o.z) < o.hz + extra) return false;
    } else {
      if (Math.hypot(x - o.x, z - o.z) < o.r + extra) return false;
    }
  }
  return true;
}

function scatterVegetation(cx, cz) {
  const half = PLATFORM_SIZE / 2 - 0.6;
  for (let i = 0; i < 650; i++) {
    const x = cx + (layoutRng() * 2 - 1) * half;
    const z = cz + (layoutRng() * 2 - 1) * half;
    if (!isFreeSpot(x, z, cx, cz, 0.12)) continue;
    grassItems.push({
      x: x,
      z: z,
      s: 0.7 + layoutRng() * 0.9,
      ry: layoutRng() * 6.28,
      tx: (layoutRng() - 0.5) * 0.35,
      tz: (layoutRng() - 0.5) * 0.35,
      c: layoutRng()
    });
  }
  const palette = [0xff8fab, 0xffffff, 0xffe066, 0xffcad4, 0xc77dff, 0xffa69e];
  for (let p = 0; p < 8; p++) {
    let pcx = 0;
    let pcz = 0;
    let ok = false;
    for (let t = 0; t < 35 && !ok; t++) {
      pcx = cx + (layoutRng() * 2 - 1) * (half - 1);
      pcz = cz + (layoutRng() * 2 - 1) * (half - 1);
      ok = isFreeSpot(pcx, pcz, cx, cz, 1.0);
    }
    if (!ok) continue;
    const main = palette[Math.floor(layoutRng() * palette.length)];
    for (let k = 0; k < 18; k++) {
      const x = pcx + (layoutRng() - 0.5) * 3.2;
      const z = pcz + (layoutRng() - 0.5) * 3.2;
      if (!isFreeSpot(x, z, cx, cz, 0.2)) continue;
      const color = layoutRng() < 0.75 ? main : palette[Math.floor(layoutRng() * palette.length)];
      flowerItems.push({ x: x, z: z, h: 0.35 + layoutRng() * 0.3, color: color });
    }
  }
  for (let i = 0; i < 45; i++) {
    const x = cx + (layoutRng() * 2 - 1) * half;
    const z = cz + (layoutRng() * 2 - 1) * half;
    if (!isFreeSpot(x, z, cx, cz, 0.2)) continue;
    flowerItems.push({ x: x, z: z, h: 0.3 + layoutRng() * 0.3, color: palette[Math.floor(layoutRng() * palette.length)] });
  }
}

function buildVegetation() {
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  const grassGeo = new THREE.ConeGeometry(0.07, 0.48, 3);
  grassGeo.translate(0, 0.24, 0);
  const grassMesh = new THREE.InstancedMesh(
    grassGeo,
    new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 1 }),
    grassItems.length
  );
  const greens = [0x74c69d, 0x95d5b2, 0x80ed99, 0xb5e48c];
  grassItems.forEach((it, i) => {
    dummy.position.set(it.x, DECK_Y, it.z);
    dummy.rotation.set(it.tx, it.ry, it.tz);
    dummy.scale.set(1, it.s, 1);
    dummy.updateMatrix();
    grassMesh.setMatrixAt(i, dummy.matrix);
    col.setHex(greens[Math.floor(it.c * greens.length) % greens.length]);
    grassMesh.setColorAt(i, col);
  });
  grassMesh.receiveShadow = true;
  grassMesh.frustumCulled = false;
  threeScene.add(grassMesh);

  const stemGeo = new THREE.CylinderGeometry(0.025, 0.025, 1, 4);
  stemGeo.translate(0, 0.5, 0);
  const stemMesh = new THREE.InstancedMesh(stemGeo, lowPolyMat(0x52b788), flowerItems.length);
  const headGeo = new THREE.IcosahedronGeometry(0.17, 0);
  const headMesh = new THREE.InstancedMesh(
    headGeo,
    new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 0.8 }),
    flowerItems.length
  );
  flowerItems.forEach((it, i) => {
    dummy.position.set(it.x, DECK_Y, it.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, it.h, 1);
    dummy.updateMatrix();
    stemMesh.setMatrixAt(i, dummy.matrix);
    dummy.position.set(it.x, DECK_Y + it.h + 0.05, it.z);
    dummy.scale.set(1, 0.85, 1);
    dummy.updateMatrix();
    headMesh.setMatrixAt(i, dummy.matrix);
    col.setHex(it.color);
    headMesh.setColorAt(i, col);
  });
  stemMesh.receiveShadow = true;
  headMesh.receiveShadow = true;
  stemMesh.frustumCulled = false;
  headMesh.frustumCulled = false;
  threeScene.add(stemMesh);
  threeScene.add(headMesh);
}

// ===================== 春日飄落櫻花瓣粒子系統 =====================
function buildSakuraPetals() {
  const count = 160;
  const geo = new THREE.CircleGeometry(0.16, 4);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffc2d1,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.85
  });
  petalSystem = new THREE.InstancedMesh(geo, mat, count);
  petalSystem.frustumCulled = false;
  for (let i = 0; i < count; i++) {
    petalData.push({
      x: (Math.random() - 0.5) * 70,
      y: 2 + Math.random() * 18,
      z: (Math.random() - 0.5) * 70,
      speedY: 0.7 + Math.random() * 0.8,
      drift: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 3
    });
  }
  threeScene.add(petalSystem);
}

// ===================== 路徑節點與尋路 =====================
function addNode(x, z) {
  pathNodes.push({ x: x, z: z, links: [] });
  return pathNodes.length - 1;
}

function linkNodes(a, b) {
  pathNodes[a].links.push(b);
  pathNodes[b].links.push(a);
}

function findRoute(from, to) {
  const prev = new Array(pathNodes.length).fill(-1);
  const seen = new Array(pathNodes.length).fill(false);
  const queue = [from];
  seen[from] = true;
  while (queue.length > 0) {
    const cur = queue.shift();
    if (cur === to) break;
    for (const nb of pathNodes[cur].links) {
      if (!seen[nb]) {
        seen[nb] = true;
        prev[nb] = cur;
        queue.push(nb);
      }
    }
  }
  const route = [];
  for (let c = to; c !== -1; c = prev[c]) route.unshift(c);
  return route;
}

// ===================== 路人、單車騎士、狗模型 =====================
function buildPedestrianModel(shirt) {
  const g = new THREE.Group();
  addPart(g, new THREE.BoxGeometry(0.5, 0.7, 0.3), shirt, 0, 1.05, 0);
  addPart(g, new THREE.SphereGeometry(0.24, 8, 6), 0xf2c9a0, 0, 1.65, 0);
  addPart(g, new THREE.BoxGeometry(0.42, 0.14, 0.42), 0x4a3525, 0, 1.82, -0.02);
  const legs = [];
  const arms = [];
  for (const sx of [-0.14, 0.14]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx, 0.7, 0);
    addPart(pivot, new THREE.BoxGeometry(0.18, 0.7, 0.2), 0x3d5a80, 0, -0.35, 0);
    g.add(pivot);
    legs.push(pivot);
  }
  for (const sx of [-0.34, 0.34]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx, 1.35, 0);
    addPart(pivot, new THREE.BoxGeometry(0.14, 0.6, 0.16), shirt, 0, -0.3, 0);
    g.add(pivot);
    arms.push(pivot);
  }
  return { group: g, legs: legs, arms: arms, wheels: [] };
}

function buildCyclistModel(shirt, bikeColor) {
  const g = new THREE.Group();
  const wheels = [];
  for (const wz of [-0.75, 0.75]) {
    const w = new THREE.Group();
    w.position.set(0, 0.42, wz);
    const tire = addPart(w, new THREE.CylinderGeometry(0.42, 0.42, 0.1, 12), 0x2b2d42, 0, 0, 0);
    tire.rotation.z = Math.PI / 2;
    const rim = addPart(w, new THREE.CylinderGeometry(0.3, 0.3, 0.12, 12), 0xedf2f4, 0, 0, 0);
    rim.rotation.z = Math.PI / 2;
    addPart(w, new THREE.BoxGeometry(0.06, 0.8, 0.04), 0x8d99ae, 0, 0, 0);
    g.add(w);
    wheels.push(w);
  }
  addPart(g, new THREE.BoxGeometry(0.08, 0.08, 1.3), bikeColor, 0, 0.7, 0);
  addPart(g, new THREE.BoxGeometry(0.06, 0.5, 0.06), bikeColor, 0, 0.9, -0.3);
  addPart(g, new THREE.BoxGeometry(0.2, 0.06, 0.3), 0x2b2d42, 0, 1.15, -0.3);
  addPart(g, new THREE.BoxGeometry(0.06, 0.6, 0.06), bikeColor, 0, 0.95, 0.6);
  addPart(g, new THREE.BoxGeometry(0.6, 0.06, 0.06), 0x2b2d42, 0, 1.25, 0.6);
  const body = addPart(g, new THREE.BoxGeometry(0.45, 0.65, 0.3), shirt, 0, 1.6, -0.2);
  body.rotation.x = 0.3;
  addPart(g, new THREE.SphereGeometry(0.24, 8, 6), 0xf2c9a0, 0, 2.2, -0.02);
  addPart(g, new THREE.BoxGeometry(0.42, 0.14, 0.42), 0xff8fab, 0, 2.38, -0.04);
  const legs = [];
  const arms = [];
  for (const sx of [-0.12, 0.12]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx, 1.2, -0.3);
    addPart(pivot, new THREE.BoxGeometry(0.15, 0.7, 0.18), 0x3d5a80, 0, -0.35, 0);
    g.add(pivot);
    legs.push(pivot);
  }
  for (const sx of [-0.3, 0.3]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx, 1.85, -0.1);
    pivot.rotation.x = -1.15;
    addPart(pivot, new THREE.BoxGeometry(0.12, 0.7, 0.12), shirt, 0, -0.35, 0);
    g.add(pivot);
    arms.push(pivot);
  }
  return { group: g, legs: legs, arms: arms, wheels: wheels };
}

function buildDogModel(color) {
  const g = new THREE.Group();
  addPart(g, new THREE.BoxGeometry(0.32, 0.3, 0.75), color, 0, 0.55, 0);
  addPart(g, new THREE.BoxGeometry(0.26, 0.26, 0.28), color, 0, 0.72, 0.5);
  addPart(g, new THREE.BoxGeometry(0.14, 0.12, 0.16), 0x2b2118, 0, 0.66, 0.68);
  for (const sx of [-0.1, 0.1]) {
    addPart(g, new THREE.BoxGeometry(0.08, 0.16, 0.06), 0x4a3320, sx, 0.9, 0.45);
  }
  const tail = new THREE.Group();
  tail.position.set(0, 0.65, -0.38);
  tail.rotation.x = -0.7;
  addPart(tail, new THREE.BoxGeometry(0.06, 0.06, 0.3), color, 0, 0, -0.15);
  g.add(tail);
  const legs = [];
  for (const lz of [0.28, -0.28]) {
    for (const lx of [-0.13, 0.13]) {
      const pivot = new THREE.Group();
      pivot.position.set(lx, 0.42, lz);
      addPart(pivot, new THREE.BoxGeometry(0.1, 0.42, 0.1), 0x4a3320, 0, -0.21, 0);
      g.add(pivot);
      legs.push(pivot);
    }
  }
  return { group: g, legs: legs, tail: tail };
}

class Mover {
  constructor(model, speed, isBike, startNode) {
    this.model = model;
    this.speed = speed;
    this.isBike = isBike;
    this.nodeId = startNode;
    this.route = [];
    this.wait = Math.random() * 1.5;
    this.phase = Math.random() * 6.28;
    this.heading = Math.random() * 6.28;
    const p = pathNodes[startNode];
    model.group.scale.setScalar(S_PEOPLE);
    model.group.position.set(p.x, GROUND_Y, p.z);
    model.group.rotation.y = this.heading;
    threeScene.add(model.group);
  }

  chooseDestination() {
    let dest = this.nodeId;
    while (dest === this.nodeId) dest = Math.floor(Math.random() * pathNodes.length);
    this.route = findRoute(this.nodeId, dest).slice(1);
  }

  update(dt) {
    if (this.wait > 0) {
      this.wait -= dt;
      this.animate(dt, 0);
      return;
    }
    if (this.route.length === 0) {
      this.chooseDestination();
      return;
    }
    const t = pathNodes[this.route[0]];
    const pos = this.model.group.position;
    const dx = t.x - pos.x;
    const dz = t.z - pos.z;
    const d = Math.hypot(dx, dz);
    const desired = Math.atan2(dx, dz);
    let diff = desired - this.heading;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    this.heading += diff * Math.min(1, dt * 10);
    this.model.group.rotation.y = this.heading;
    if (Math.abs(diff) > 0.5) {
      this.animate(dt, 0.2);
      return;
    }
    const step = this.speed * dt;
    if (d <= step) {
      pos.x = t.x;
      pos.z = t.z;
      this.nodeId = this.route.shift();
      if (this.route.length === 0) this.wait = this.isBike ? 0.3 : 1 + Math.random() * 2;
    } else {
      pos.x += (dx / d) * step;
      pos.z += (dz / d) * step;
    }
    this.animate(dt, 1);
  }

  animate(dt, moving) {
    this.phase += dt * this.speed * (this.isBike ? 2.2 : 4.5) * moving;
    const s = Math.sin(this.phase);
    this.model.legs[0].rotation.x = s * (this.isBike ? 0.7 : 0.6);
    this.model.legs[1].rotation.x = -s * (this.isBike ? 0.7 : 0.6);
    if (!this.isBike) {
      this.model.arms[0].rotation.x = -s * 0.5;
      this.model.arms[1].rotation.x = s * 0.5;
    }
    for (const w of this.model.wheels) w.rotation.x += (dt * this.speed * moving) / 0.42;
  }
}

class DogCompanion {
  constructor(owner, color) {
    this.owner = owner;
    this.model = buildDogModel(color);
    this.heading = owner.heading;
    this.phase = 0;
    const o = owner.model.group.position;
    this.model.group.scale.setScalar(S_PEOPLE);
    this.model.group.position.set(o.x + 1.5, GROUND_Y, o.z + 1.5);
    threeScene.add(this.model.group);
    this.leash = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 1), lowPolyMat(0xe07a5f));
    threeScene.add(this.leash);
    this.tmp = new THREE.Vector3();
  }

  update(dt) {
    const o = this.owner.model.group.position;
    const h = this.owner.heading;
    const tx = o.x + Math.sin(h) * 1.8 + Math.cos(h) * 1.0;
    const tz = o.z + Math.cos(h) * 1.8 - Math.sin(h) * 1.0;
    const g = this.model.group;
    const px = g.position.x;
    const pz = g.position.z;
    const k = Math.min(1, dt * 3.5);
    g.position.x += (tx - px) * k;
    g.position.z += (tz - pz) * k;
    const vx = g.position.x - px;
    const vz = g.position.z - pz;
    const sp = Math.hypot(vx, vz) / Math.max(dt, 0.0001);
    const want = sp > 0.25 ? Math.atan2(vx, vz) : h;
    let diff = want - this.heading;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    this.heading += diff * Math.min(1, dt * 8);
    g.rotation.y = this.heading;
    this.phase += dt * sp * 3.2;
    const s = Math.sin(this.phase) * Math.min(1, sp * 0.6);
    this.model.legs[0].rotation.x = s * 0.7;
    this.model.legs[1].rotation.x = -s * 0.7;
    this.model.legs[2].rotation.x = -s * 0.7;
    this.model.legs[3].rotation.x = s * 0.7;
    this.model.tail.rotation.y = Math.sin(sceneTime * 12) * 0.5;
    const oh = this.owner.heading;
    const hx = o.x + (Math.cos(oh) * 0.34 + Math.sin(oh) * 0.25) * S_PEOPLE;
    const hz = o.z + (-Math.sin(oh) * 0.34 + Math.cos(oh) * 0.25) * S_PEOPLE;
    const hy = GROUND_Y + 0.9 * S_PEOPLE;
    const cxp = g.position.x + Math.sin(this.heading) * 0.3 * S_PEOPLE;
    const czp = g.position.z + Math.cos(this.heading) * 0.3 * S_PEOPLE;
    const cyp = GROUND_Y + 0.72 * S_PEOPLE;
    const ddx = cxp - hx;
    const ddy = cyp - hy;
    const ddz = czp - hz;
    const dist = Math.hypot(ddx, ddy, ddz);
    this.leash.position.set((hx + cxp) / 2, (hy + cyp) / 2, (hz + czp) / 2);
    this.leash.scale.z = Math.max(dist, 0.01);
    this.leash.lookAt(this.tmp.set(cxp, cyp, czp));
  }
}

// ===================== 初始化場景 =====================
function initScene() {
  threeScene = new THREE.Scene();
  threeScene.background = new THREE.Color(0xdcf2ff);
  threeScene.fog = new THREE.Fog(0xe8f5ff, 300, 680);

  threeRenderer = new THREE.WebGLRenderer({ antialias: true });
  threeRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  threeRenderer.setSize(window.innerWidth, window.innerHeight);
  threeRenderer.shadowMap.enabled = true;
  threeRenderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.body.appendChild(threeRenderer.domElement);

  threeCamera = new THREE.PerspectiveCamera(35, window.innerWidth / window.innerHeight, 0.5, 1600);
  updateCamera(0);

  const hemi = new THREE.HemisphereLight(0xfff5f7, 0xc7e9b0, 1.35);
  threeScene.add(hemi);
  sunLight = new THREE.DirectionalLight(0xfff1dc, 2.3);
  sunLight.position.set(DEFAULT_CENTER.x + 42, 72, DEFAULT_CENTER.z + 30);
  sunLight.target.position.copy(DEFAULT_CENTER);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(4096, 4096);
  sunLight.shadow.camera.left = -64;
  sunLight.shadow.camera.right = 64;
  sunLight.shadow.camera.top = 64;
  sunLight.shadow.camera.bottom = -64;
  sunLight.shadow.camera.near = 1;
  sunLight.shadow.camera.far = 250;
  sunLight.shadow.radius = 3;
  sunLight.shadow.bias = -0.0004;
  sunLight.shadow.normalBias = 0.06;
  threeScene.add(sunLight);
  threeScene.add(sunLight.target);

  const waterGeo = new THREE.PlaneGeometry(800, 800, 130, 130);
  waterGeo.rotateX(-Math.PI / 2);
  waterMesh = new THREE.Mesh(
    waterGeo,
    new THREE.MeshStandardMaterial({ color: 0x98e2f7, flatShading: true, roughness: 0.5, metalness: 0 })
  );
  waterMesh.position.y = WATER_Y;
  waterMesh.receiveShadow = true;
  threeScene.add(waterMesh);

  for (const p of PLATFORMS) buildPlatform(p.x, p.z);

  for (const b of BRIDGE_LIST) buildEuropeanBridge(b.x1, b.z1, b.x2, b.z2);

  const P0 = PLATFORMS[0];
  const P1 = PLATFORMS[1];
  const P2 = PLATFORMS[2];

  // --- 平台 0（左前）：櫻花樹屋與野餐區 ---
  buildSakuraHouse(P0.x - 4.8, P0.z - 4.8, Math.PI / 4);
  buildTree(P0.x + 6.2, P0.z - 6.2, 1.45, true, 0.4);
  buildTree(P0.x - 6.2, P0.z + 6.5, 1.35, true, 1.8);
  buildBench(P0.x + 4.5, P0.z + 4.2, -Math.PI * 0.75);
  buildLamp(P0.x + 3.2, P0.z - 3.2, 0);

  // --- 平台 1（右前）：風車小農場 ---
  buildWindmillFarm(P1.x + 5.7, P1.z - 5.7, -Math.PI / 4);
  buildTree(P1.x - 6.4, P1.z - 6.4, 1.35, false, 0.9);
  buildTree(P1.x - 6.5, P1.z + 6.5, 1.45, true, 2.3);
  buildBench(P1.x + 4.8, P1.z + 4.8, Math.PI);
  buildLamp(P1.x - 3.2, P1.z + 3.2, Math.PI / 2);

  // --- 平台 2（右後）：青藍玻璃窗涼亭＋荷葉小水池＋後方綠地鞦韆 ---
  buildGazeboAndSwing(P2.x + 3.6, P2.z + 3.6, -Math.PI * 0.75);
  buildTree(P2.x - 6.4, P2.z + 6.4, 1.35, true, 0.9);
  buildTree(P2.x + 6.2, P2.z - 6.6, 1.3, false, 1.7);
  buildBench(P2.x - 4.8, P2.z - 4.8, Math.PI / 4);
  buildLamp(P2.x - 3.2, P2.z + 3.2, Math.PI / 2);

  // --- 區塊 3（左後）：海上高腳小屋＋浮桶碼頭＋繞島貨船 ---
  buildSeaHouseZone(SEA_HOUSE_POS.x, SEA_HOUSE_POS.z);

  // 三位釣魚者
  buildFisher(P0.x - 9, P0.z + 3.8, -Math.PI / 2, 0xff8fab);
  buildFisher(P1.x + 4.5, P1.z + 9, 0, 0x52b788);
  buildFisher(P2.x + 9, P2.z - 4.5, Math.PI / 2, 0x9d4edd);

  for (const p of PLATFORMS) scatterVegetation(p.x, p.z);
  buildVegetation();
  buildSakuraPetals();

  // 建立 2x2 環狀路徑節點
  const hubs = [];
  for (const p of PLATFORMS) {
    const c = addNode(p.x, p.z);
    const e = addNode(p.x + 8, p.z);
    const w = addNode(p.x - 8, p.z);
    const n = addNode(p.x, p.z + 8);
    const s = addNode(p.x, p.z - 8);
    linkNodes(c, e);
    linkNodes(c, w);
    linkNodes(c, n);
    linkNodes(c, s);
    hubs.push({ c: c, e: e, w: w, n: n, s: s });
  }

  const seaE = addNode(SEA_HOUSE_POS.x + 8, SEA_HOUSE_POS.z);
  const seaS = addNode(SEA_HOUSE_POS.x, SEA_HOUSE_POS.z + 8);
  const seaCorner = addNode(SEA_HOUSE_POS.x + 4.5, SEA_HOUSE_POS.z + 4.5);
  linkNodes(seaE, seaCorner);
  linkNodes(seaCorner, seaS);

  linkNodes(hubs[0].e, hubs[1].w);
  linkNodes(hubs[1].s, hubs[2].n);
  linkNodes(hubs[2].w, seaE);
  linkNodes(seaS, hubs[0].n);

  const shirts = [0xff8fab, 0x52b788, 0xf4a261, 0x72efdd, 0xb8b8ff];
  for (let i = 0; i < NPC_WALKERS; i++) {
    const start = Math.floor(Math.random() * pathNodes.length);
    movers.push(new Mover(buildPedestrianModel(shirts[i % shirts.length]), 1.6 + Math.random() * 0.4, false, start));
  }
  if (movers.length > 0) companions.push(new DogCompanion(movers[0], 0xd4a373));

  const bikeColors = [0x4ea8de, 0xff758f, 0x52b788, 0xb5179e];
  for (let i = 0; i < NPC_CYCLISTS; i++) {
    const start = Math.floor(Math.random() * pathNodes.length);
    movers.push(new Mover(buildCyclistModel(shirts[(i + 2) % shirts.length], bikeColors[i % bikeColors.length]), 3.6 + Math.random() * 0.8, true, start));
  }

  createPlayer();
  setCamMode('follow', true);
}

// ===================== 攝影機控制（縮放、旋轉、自由平移、一鍵聚焦） =====================
function updateCamera(dt) {
  if (camBlendT > 0) camBlendT -= dt;
  const baseK = camMode === 'cinema' ? 2.4 : camMode === 'follow' ? 9 : 8;
  const k = dt === 0 ? 1 : Math.min(1, dt * (camBlendT > 0 ? Math.min(baseK, 3.2) : baseK));
  viewSizeSmooth += (viewSize - viewSizeSmooth) * k;
  elevationSmooth += (elevationTarget - elevationSmooth) * k;
  camTargetSmooth.lerp(camTarget, k);
  let da = camAzimuth - camAzSmooth;
  da = Math.atan2(Math.sin(da), Math.cos(da));
  camAzSmooth += da * k;
  const wantFov = (FOV_BY_MODE[camMode] || 35) + (camMode === 'follow' ? camFovBoost : 0);
  fovSmooth += (wantFov - fovSmooth) * Math.min(1, (dt === 0 ? 1 : dt * 3));
  if (Math.abs(threeCamera.fov - fovSmooth) > 0.01) {
    threeCamera.fov = fovSmooth;
    threeCamera.updateProjectionMatrix();
  }

  const horiz = viewSizeSmooth * Math.cos(elevationSmooth);
  threeCamera.position.set(
    camTargetSmooth.x + horiz * Math.cos(camAzSmooth),
    Math.max(camTargetSmooth.y + viewSizeSmooth * Math.sin(elevationSmooth), WATER_Y + 1.2),
    camTargetSmooth.z + horiz * Math.sin(camAzSmooth)
  );
  threeCamera.lookAt(camTargetSmooth);
}

function setCamMode(mode, snap = false) {
  if (camMode === 'orbit' && mode !== 'orbit') {
    orbitSaved.viewSize = viewSize;
    orbitSaved.elev = elevationTarget;
    orbitSaved.center.copy(camTarget);
  }
  if (camMode === 'follow' && mode !== 'follow') followDist = customizerOpen ? followDist : viewSize;
  if (mode !== 'follow' && customizerOpen) closeCustomizer();
  camMode = mode;
  camBlendT = snap ? 0 : 1.4;
  if (mode === 'orbit') {
    viewSize = orbitSaved.viewSize;
    elevationTarget = orbitSaved.elev;
    camTarget.copy(orbitSaved.center);
  } else if (mode === 'follow') {
    viewSize = followDist;
    elevationTarget = (22 * Math.PI) / 180;
    if (player) camTarget.set(player.x, GROUND_Y + 1.9, player.z);
    if (player) camAzimuth = behindAngle(player.heading);
  } else if (mode === 'cinema') {
    cinemaShot = 0;
    cinemaT = 0;
  }
  if (snap) {
    viewSizeSmooth = viewSize;
    elevationSmooth = elevationTarget;
    camTargetSmooth.copy(camTarget);
    camAzSmooth = camAzimuth;
    fovSmooth = FOV_BY_MODE[mode] || 35;
  }
}

function cycleCamMode() {
  const order = ['follow', 'orbit', 'cinema'];
  setCamMode(order[(order.indexOf(camMode) + 1) % order.length]);
}

function setPitchFromMouse(my) {
  if (camMode === 'cinema') return;
  const t = Math.max(0, Math.min(1, my / window.innerHeight));
  const lo = camMode === 'follow' ? (9 * Math.PI) / 180 : ELEV_MIN;
  const hi = camMode === 'follow' ? (42 * Math.PI) / 180 : ELEV_MAX;
  elevationTarget = lo + t * (hi - lo);
}

function rotateCamera(dx) {
  if (camMode === 'cinema') return;
  camAzimuth += dx * 0.006;
}

function panCamera(dx, dy) {
  if (camMode !== 'orbit') return;
  const scale = viewSizeSmooth * 0.0014;
  const rightX = -Math.sin(camAzimuth);
  const rightZ = Math.cos(camAzimuth);
  const forwardX = -Math.cos(camAzimuth);
  const forwardZ = -Math.sin(camAzimuth);

  camTarget.x += (-dx * rightX + dy * forwardX) * scale;
  camTarget.z += (-dx * rightZ + dy * forwardZ) * scale;

  camTarget.x = Math.max(-40, Math.min(40, camTarget.x));
  camTarget.z = Math.max(-40, Math.min(40, camTarget.z));
}

function focusZone(zoneId) {
  if (camMode !== 'orbit') setCamMode('orbit');
  if (zoneId === 0) {
    camTarget.copy(DEFAULT_CENTER);
    viewSize = 125;
  } else if (zoneId === 1) {
    camTarget.set(-18, 2.2, 12);
    viewSize = 26;
  } else if (zoneId === 2) {
    camTarget.set(18, 2.2, 12);
    viewSize = 28;
  } else if (zoneId === 3) {
    camTarget.set(18, 2.2, -12);
    viewSize = 28;
  } else if (zoneId === 4) {
    camTarget.set(-15, 2.5, -15);
    viewSize = 32;
  }
}

function zoomView(delta) {
  if (camMode === 'cinema') return;
  const d = Math.max(-300, Math.min(300, delta));
  viewSize *= Math.exp(d * 0.001);
  if (camMode === 'follow') viewSize = Math.max(FOLLOW_DIST_MIN, Math.min(FOLLOW_DIST_MAX, viewSize));
  else viewSize = Math.max(VIEW_MIN, Math.min(VIEW_MAX, viewSize));
}

// ===================== 每格更新與繪製 =====================
const _petalDummy = new THREE.Object3D();

function updateScene(dt) {
  sceneTime += dt;

  const pos = waterMesh.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, Math.sin(x * 0.35 + sceneTime) * 0.06 + Math.cos(z * 0.3 + sceneTime * 0.8) * 0.06);
  }
  pos.needsUpdate = true;

  for (const f of fishers) f.bobber.position.y = f.baseY + Math.sin(sceneTime * 2 + f.phase) * 0.05;
  for (const wm of windmills) wm.rotation.z -= dt * 0.9;
  for (const sw of swings) sw.rotation.x = Math.sin(sceneTime * 1.8) * 0.24;

  if (windsock) {
    windsock.rotation.y = Math.sin(sceneTime * 2.2) * 0.25;
    windsock.rotation.z = Math.sin(sceneTime * 3.5) * 0.08;
  }

  if (seaBoat) {
    const orbitR = 32.5;
    const angle = sceneTime * 0.14 + Math.PI * 1.15;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const power = 0.72;
    const bx = Math.sign(cosA) * Math.pow(Math.abs(cosA), power) * orbitR;
    const bz = Math.sign(sinA) * Math.pow(Math.abs(sinA), power) * orbitR;

    const prevX = seaBoat.position.x;
    const prevZ = seaBoat.position.z;
    seaBoat.position.set(bx, WATER_Y + Math.sin(sceneTime * 2.4) * 0.06, bz);

    const dx = bx - prevX;
    const dz = bz - prevZ;
    if (Math.hypot(dx, dz) > 0.0001) {
      seaBoat.rotation.y = Math.atan2(dx, dz);
    }
    seaBoat.rotation.z = Math.sin(sceneTime * 2.1) * 0.04;
    seaBoat.rotation.x = Math.cos(sceneTime * 1.8) * 0.03;
  }

  for (const an of farmAnimals) {
    if (an.mesh.userData.head) {
      an.mesh.userData.head.rotation.x = Math.max(0, Math.sin(sceneTime * 1.6 + an.phase)) * 0.45;
    }
  }

  if (petalSystem) {
    for (let i = 0; i < petalData.length; i++) {
      const p = petalData[i];
      p.y -= p.speedY * dt;
      p.x += Math.sin(sceneTime * 1.2 + p.drift) * 0.45 * dt;
      p.z += Math.cos(sceneTime * 1.0 + p.drift) * 0.45 * dt;
      if (p.y < WATER_Y + 0.2) {
        p.y = 16 + Math.random() * 6;
        p.x = (Math.random() - 0.5) * 70;
        p.z = (Math.random() - 0.5) * 70;
      }
      _petalDummy.position.set(p.x, p.y, p.z);
      _petalDummy.rotation.set(sceneTime * p.spin, sceneTime * p.spin * 0.8, 0);
      _petalDummy.updateMatrix();
      petalSystem.setMatrixAt(i, _petalDummy.matrix);
    }
    petalSystem.instanceMatrix.needsUpdate = true;
  }

  for (const m of movers) m.update(dt);
  for (const c of companions) c.update(dt);
  updatePlayer(dt);
  updateCameraRig(dt);
  updateCamera(dt);
}

function renderScene() {
  threeRenderer.render(threeScene, threeCamera);
}

function resizeScene() {
  threeRenderer.setSize(window.innerWidth, window.innerHeight);
  threeCamera.aspect = window.innerWidth / window.innerHeight;
  threeCamera.updateProjectionMatrix();
}

// =====================================================================
// ===================== 玩家角色：換裝、操控、碰撞 =====================
// =====================================================================

const PLAYER_OPTIONS = [
  { key: 'topStyle', label: '上衣款式', type: 'choice', values: [['tee', '短袖T恤'], ['hoodie', '連帽外套'], ['dress', '連身洋裝'], ['overalls', '吊帶褲']] },
  { key: 'topColor', label: '衣服顏色', type: 'color', values: [0xff8fab, 0xff6b6b, 0xffd166, 0x52b788, 0x4ea8de, 0xb8b8ff, 0xffffff, 0x2b2d42] },
  { key: 'bottomColor', label: '褲子顏色', type: 'color', values: [0x3d5a80, 0x2b2d42, 0xf4e9d8, 0x8d6346, 0x6c757d, 0xffadc6] },
  { key: 'skin', label: '膚色', type: 'color', values: [0xf8d9bd, 0xf2c9a0, 0xd9a577, 0xb97a52, 0x8a5a3c] },
  { key: 'hairStyle', label: '髮型', type: 'choice', values: [['short', '短髮'], ['long', '長髮'], ['ponytail', '馬尾'], ['buns', '雙丸子']] },
  { key: 'hairColor', label: '髮色', type: 'color', values: [0x4a3525, 0x1b1b1b, 0xd4a373, 0xf6d365, 0xff8fab, 0xc77dff, 0xe9ecef] },
  { key: 'hat', label: '帽子', type: 'choice', values: [['none', '無'], ['straw', '草帽'], ['cap', '棒球帽'], ['beret', '貝雷帽'], ['beanie', '毛帽']] },
  { key: 'glasses', label: '眼鏡', type: 'choice', values: [['none', '無'], ['round', '圓框眼鏡'], ['shades', '墨鏡']] },
  { key: 'extras', label: '配飾（可複選）', type: 'multi', values: [['scarf', '圍巾'], ['backpack', '背包'], ['headphones', '耳機'], ['flowers', '花環']] },
  { key: 'accentColor', label: '配飾顏色', type: 'color', values: [0xe63946, 0xffd166, 0x4ea8de, 0x52b788, 0xffadc6, 0xb8b8ff, 0xffffff, 0x2b2d42] }
];

const PLAYER_DEFAULT = {
  topStyle: 'tee', topColor: 0xffd166, bottomColor: 0x3d5a80, skin: 0xf2c9a0,
  hairStyle: 'short', hairColor: 0x4a3525, hat: 'cap', glasses: 'none',
  scarf: false, backpack: true, headphones: false, flowers: false, accentColor: 0xe63946
};
const PLAYER_STORE_KEY = 'lowpolyIslandPlayerCfg_v1';
const PLAYER_SPAWN = { x: PLATFORMS[0].x, z: PLATFORMS[0].z };

let playerCfg = Object.assign({}, PLAYER_DEFAULT);
let player = null;
let camFovBoost = 0;
const playerInput = { x: 0, y: 0, sprint: false };

// ---------- 小工具 ----------
function shadeColor(hex, f) {
  const c = new THREE.Color(hex);
  c.multiplyScalar(f);
  return c.getHex();
}

function disposeObject3D(root) {
  root.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) o.material.dispose();
  });
}

function loadPlayerConfig() {
  const cfg = Object.assign({}, PLAYER_DEFAULT);
  try {
    const raw = localStorage.getItem(PLAYER_STORE_KEY);
    if (!raw) return cfg;
    const obj = JSON.parse(raw);
    for (const k in PLAYER_DEFAULT) {
      if (k in obj && typeof obj[k] === typeof PLAYER_DEFAULT[k]) cfg[k] = obj[k];
    }
  } catch (e) { /* 讀不到就用預設值 */ }
  return cfg;
}

function savePlayerConfig() {
  try { localStorage.setItem(PLAYER_STORE_KEY, JSON.stringify(playerCfg)); } catch (e) { /* 無法儲存就算了 */ }
}

// ---------- 腳踏車 ----------
function buildPlayerBike(color) {
  const b = new THREE.Group();
  const wheels = [];
  for (const wz of [-0.72, 0.72]) {
    const w = new THREE.Group();
    w.position.set(0, 0.42, wz);
    const tire = addPart(w, new THREE.CylinderGeometry(0.42, 0.42, 0.1, 12), 0x2b2d42, 0, 0, 0);
    tire.rotation.z = Math.PI / 2;
    const rim = addPart(w, new THREE.CylinderGeometry(0.3, 0.3, 0.12, 12), 0xedf2f4, 0, 0, 0);
    rim.rotation.z = Math.PI / 2;
    addPart(w, new THREE.BoxGeometry(0.06, 0.8, 0.04), 0x8d99ae, 0, 0, 0);
    b.add(w);
    wheels.push(w);
  }
  addPart(b, new THREE.BoxGeometry(0.08, 0.08, 1.3), color, 0, 0.72, 0);
  addPart(b, new THREE.BoxGeometry(0.06, 0.5, 0.06), color, 0, 0.95, -0.3);
  addPart(b, new THREE.BoxGeometry(0.2, 0.06, 0.3), 0x2b2d42, 0, 1.2, -0.3);
  addPart(b, new THREE.BoxGeometry(0.06, 0.62, 0.06), color, 0, 0.95, 0.56);
  addPart(b, new THREE.BoxGeometry(0.6, 0.06, 0.06), 0x2b2d42, 0, 1.27, 0.52);
  addPart(b, new THREE.BoxGeometry(0.34, 0.2, 0.28), 0xd4a373, 0, 0.98, 0.95);
  return { group: b, wheels: wheels };
}

// ---------- 玩家模型 ----------
function buildPlayerModel(cfg) {
  const g = new THREE.Group();
  const rig = new THREE.Group();
  g.add(rig);
  const upper = new THREE.Group();
  upper.position.set(0, 0.7, 0);
  rig.add(upper);
  const U = (geo, color, x, y, z) => addPart(upper, geo, color, x, y - 0.7, z);
  const skin = cfg.skin;
  const top = cfg.topColor;
  const bottom = cfg.bottomColor;
  const acc = cfg.accentColor;
  const hair = cfg.hairColor;
  const style = cfg.topStyle;
  const hoodie = style === 'hoodie';
  const bw = hoodie ? 0.56 : 0.5;
  const bd = hoodie ? 0.34 : 0.3;
  const frontZ = bd / 2 + 0.015;

  U(new THREE.BoxGeometry(bw, 0.7, bd), top, 0, 1.05, 0);
  if (hoodie) {
    U(new THREE.BoxGeometry(0.38, 0.2, 0.16), top, 0, 1.46, -0.2);
    U(new THREE.BoxGeometry(0.36, 0.16, 0.04), shadeColor(top, 0.82), 0, 0.88, frontZ + 0.02);
    for (const sx of [-1, 1]) U(new THREE.BoxGeometry(0.03, 0.16, 0.02), 0xffffff, sx * 0.07, 1.3, frontZ + 0.01);
  } else if (style === 'dress') {
    addPart(rig, new THREE.CylinderGeometry(0.3, 0.46, 0.6, 8), top, 0, 0.62, 0);
    addPart(rig, new THREE.CylinderGeometry(0.465, 0.475, 0.06, 8), shadeColor(top, 0.82), 0, 0.34, 0);
    U(new THREE.BoxGeometry(bw + 0.02, 0.07, bd + 0.02), acc, 0, 0.78, 0);
  } else if (style === 'overalls') {
    U(new THREE.BoxGeometry(bw + 0.02, 0.24, bd + 0.02), bottom, 0, 0.8, 0);
    U(new THREE.BoxGeometry(0.36, 0.4, 0.05), bottom, 0, 1.0, frontZ + 0.01);
    for (const sx of [-1, 1]) {
      U(new THREE.BoxGeometry(0.07, 0.3, 0.04), bottom, sx * 0.13, 1.3, frontZ);
      U(new THREE.BoxGeometry(0.07, 0.3, 0.04), bottom, sx * 0.13, 1.3, -frontZ);
      U(new THREE.BoxGeometry(0.07, 0.04, bd + 0.04), bottom, sx * 0.13, 1.44, 0);
      U(new THREE.BoxGeometry(0.06, 0.06, 0.03), 0xffd166, sx * 0.13, 1.2, frontZ + 0.03);
    }
  }

  const arms = [];
  const sleeveLen = hoodie ? 0.5 : 0.26;
  for (const sx of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx * (bw / 2 + 0.09), 1.35 - 0.7, 0);
    upper.add(pivot);
    addPart(pivot, new THREE.BoxGeometry(0.16, sleeveLen, 0.18), top, 0, -sleeveLen / 2, 0);
    addPart(pivot, new THREE.BoxGeometry(0.12, 0.62 - sleeveLen, 0.14), skin, 0, -sleeveLen - (0.62 - sleeveLen) / 2, 0);
    arms.push(pivot);
  }

  const legs = [];
  const legColor = style === 'dress' ? skin : bottom;
  for (const sx of [-0.14, 0.14]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx, 0.7, 0);
    rig.add(pivot);
    addPart(pivot, new THREE.BoxGeometry(0.18, 0.7, 0.2), legColor, 0, -0.35, 0);
    addPart(pivot, new THREE.BoxGeometry(0.2, 0.12, 0.3), 0xf8f9fa, 0, -0.65, 0.05);
    legs.push(pivot);
  }

  U(new THREE.SphereGeometry(0.24, 8, 6), skin, 0, 1.65, 0);
  if (cfg.glasses !== 'shades') {
    for (const sx of [-1, 1]) U(new THREE.BoxGeometry(0.05, 0.08, 0.03), 0x2b2d42, sx * 0.09, 1.66, 0.225);
  }
  for (const sx of [-1, 1]) U(new THREE.BoxGeometry(0.06, 0.035, 0.02), 0xff9aa8, sx * 0.15, 1.6, 0.19);
  U(new THREE.BoxGeometry(0.07, 0.02, 0.02), 0x9c4a4a, 0, 1.57, 0.232);

  U(new THREE.BoxGeometry(0.5, 0.2, 0.5), hair, 0, 1.8, -0.02);
  U(new THREE.BoxGeometry(0.46, 0.1, 0.06), hair, 0, 1.78, 0.21);
  U(new THREE.BoxGeometry(0.5, 0.28, 0.1), hair, 0, 1.66, -0.21);
  if (cfg.hairStyle === 'long') {
    U(new THREE.BoxGeometry(0.5, 0.5, 0.1), hair, 0, 1.3, -0.21);
    for (const sx of [-1, 1]) U(new THREE.BoxGeometry(0.07, 0.55, 0.3), hair, sx * 0.25, 1.52, -0.06);
  } else if (cfg.hairStyle === 'ponytail') {
    U(new THREE.SphereGeometry(0.07, 6, 4), acc, 0, 1.74, -0.27);
    const tail = U(new THREE.BoxGeometry(0.12, 0.42, 0.12), hair, 0, 1.52, -0.34);
    tail.rotation.x = 0.35;
  } else if (cfg.hairStyle === 'buns' && cfg.hat === 'none') {
    for (const sx of [-1, 1]) U(new THREE.SphereGeometry(0.13, 6, 5), hair, sx * 0.2, 1.97, -0.02);
  }

  if (cfg.hat === 'straw') {
    U(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 10), 0xf4d35e, 0, 1.92, 0);
    U(new THREE.CylinderGeometry(0.23, 0.27, 0.2, 10), 0xf4d35e, 0, 2.03, 0);
    U(new THREE.CylinderGeometry(0.275, 0.275, 0.05, 10), acc, 0, 1.97, 0);
  } else if (cfg.hat === 'cap') {
    U(new THREE.SphereGeometry(0.29, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), acc, 0, 1.75, 0);
    const brim = U(new THREE.BoxGeometry(0.34, 0.04, 0.28), shadeColor(acc, 0.85), 0, 1.8, 0.34);
    brim.rotation.x = 0.15;
  } else if (cfg.hat === 'beret') {
    const b = U(new THREE.SphereGeometry(0.34, 10, 6), acc, 0.05, 1.93, 0);
    b.scale.set(1, 0.4, 1);
    U(new THREE.BoxGeometry(0.04, 0.07, 0.04), shadeColor(acc, 0.7), 0.05, 2.09, 0);
  } else if (cfg.hat === 'beanie') {
    U(new THREE.SphereGeometry(0.28, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), acc, 0, 1.74, 0);
    U(new THREE.CylinderGeometry(0.285, 0.285, 0.1, 10), shadeColor(acc, 0.8), 0, 1.76, 0);
    U(new THREE.SphereGeometry(0.09, 6, 5), 0xffffff, 0, 2.05, 0);
  }

  if (cfg.glasses === 'round') {
    for (const sx of [-1, 1]) {
      U(new THREE.TorusGeometry(0.07, 0.014, 5, 10), 0x2b2d42, sx * 0.095, 1.66, 0.238);
      U(new THREE.BoxGeometry(0.015, 0.015, 0.2), 0x2b2d42, sx * 0.21, 1.67, 0.13);
    }
    U(new THREE.BoxGeometry(0.06, 0.015, 0.015), 0x2b2d42, 0, 1.67, 0.245);
  } else if (cfg.glasses === 'shades') {
    for (const sx of [-1, 1]) {
      U(new THREE.BoxGeometry(0.13, 0.09, 0.03), 0x1b1b1b, sx * 0.095, 1.66, 0.238);
      U(new THREE.BoxGeometry(0.015, 0.015, 0.2), 0x1b1b1b, sx * 0.21, 1.67, 0.13);
    }
    U(new THREE.BoxGeometry(0.06, 0.02, 0.02), 0x1b1b1b, 0, 1.68, 0.245);
  }

  if (cfg.scarf) {
    U(new THREE.CylinderGeometry(0.215, 0.27, 0.16, 8), acc, 0, 1.38, 0);
    const tail = U(new THREE.BoxGeometry(0.12, 0.42, 0.04), shadeColor(acc, 0.85), 0.12, 1.15, frontZ + 0.03);
    tail.rotation.z = 0.08;
  }
  if (cfg.backpack) {
    U(new THREE.BoxGeometry(0.4, 0.5, 0.2), acc, 0, 1.1, -(bd / 2 + 0.1));
    U(new THREE.BoxGeometry(0.3, 0.18, 0.05), shadeColor(acc, 0.8), 0, 0.96, -(bd / 2 + 0.22));
    for (const sx of [-1, 1]) U(new THREE.BoxGeometry(0.06, 0.5, 0.04), shadeColor(acc, 0.7), sx * 0.15, 1.12, frontZ + 0.01);
  }
  if (cfg.headphones) {
    U(new THREE.TorusGeometry(0.265, 0.022, 5, 12, Math.PI), 0x2b2d42, 0, 1.65, 0);
    for (const sx of [-1, 1]) {
      const cup = U(new THREE.CylinderGeometry(0.09, 0.09, 0.07, 8), acc, sx * 0.27, 1.65, 0);
      cup.rotation.z = Math.PI / 2;
    }
  }
  if (cfg.flowers && cfg.hat === 'none') {
    const petals = [0xff8fab, 0xffffff, 0xffd166, 0xc77dff];
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      U(new THREE.IcosahedronGeometry(0.06, 0), petals[i % petals.length], Math.cos(a) * 0.27, 1.88, Math.sin(a) * 0.27);
      U(new THREE.IcosahedronGeometry(0.045, 0), 0x57cc99, Math.cos(a + Math.PI / 8) * 0.27, 1.87, Math.sin(a + Math.PI / 8) * 0.27);
    }
  }

  const bike = buildPlayerBike(acc);
  bike.group.visible = false;
  g.add(bike.group);

  return { group: g, rig: rig, upper: upper, legs: legs, arms: arms, bike: bike.group, wheels: bike.wheels };
}

// ---------- 玩家狀態與外觀更新 ----------
function createPlayer() {
  playerCfg = loadPlayerConfig();
  player = {
    x: PLAYER_SPAWN.x, z: PLAYER_SPAWN.z,
    vx: 0, vz: 0,
    heading: Math.PI / 2,
    phase: 0,
    riding: false,
    sitting: false,
    seat: null,
    standPos: { x: PLAYER_SPAWN.x, z: PLAYER_SPAWN.z },
    jumpY: 0, jumpV: 0,
    speed: 0,
    leanNow: 0, rigYNow: 0, rigZNow: 0,
    model: null
  };
  rebuildPlayerModel();
}

function rebuildPlayerModel() {
  if (player.model) {
    threeScene.remove(player.model.group);
    disposeObject3D(player.model.group);
  }
  player.model = buildPlayerModel(playerCfg);
  player.model.group.scale.setScalar(S_PEOPLE);
  player.model.bike.visible = player.riding;
  threeScene.add(player.model.group);
  player.model.group.position.set(player.x, GROUND_Y + player.jumpY, player.z);
  player.model.group.rotation.y = player.heading;
}

function getPlayerConfig() { return playerCfg; }

function setPlayerOption(key, value) {
  playerCfg[key] = value;
  rebuildPlayerModel();
  savePlayerConfig();
}

function randomizePlayerConfig() {
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  for (const opt of PLAYER_OPTIONS) {
    if (opt.type === 'multi') {
      for (const v of opt.values) playerCfg[v[0]] = Math.random() < 0.35;
    } else if (opt.type === 'choice') {
      playerCfg[opt.key] = pick(opt.values)[0];
    } else {
      playerCfg[opt.key] = pick(opt.values);
    }
  }
  rebuildPlayerModel();
  savePlayerConfig();
}

function resetPlayerConfig() {
  playerCfg = Object.assign({}, PLAYER_DEFAULT);
  rebuildPlayerModel();
  savePlayerConfig();
}

// ---------- 可走範圍與碰撞 ----------
function isWalkableSpot(x, z) {
  const half = PLATFORM_SIZE / 2 - 0.7;
  for (const p of PLATFORMS) {
    if (Math.abs(x - p.x) <= half && Math.abs(z - p.z) <= half) return true;
  }
  const sx = x - SEA_HOUSE_POS.x;
  const sz = z - SEA_HOUSE_POS.z;
  if (Math.abs(sx) <= 8.1 && Math.abs(sz) <= 8.1) return true;
  if (sx > 8 && sx <= 10.8 && Math.abs(sz) <= 1.4) return true;
  if (sz > 8 && sz <= 10.8 && Math.abs(sx) <= 1.4) return true;
  for (const b of BRIDGE_LIST) {
    const bx = b.x2 - b.x1;
    const bz = b.z2 - b.z1;
    const len = Math.hypot(bx, bz);
    const ux = bx / len;
    const uz = bz / len;
    const rx = x - b.x1;
    const rz = z - b.z1;
    const along = rx * ux + rz * uz;
    const side = Math.abs(-rx * uz + rz * ux);
    if (along >= -0.8 && along <= len + 0.8 && side <= BRIDGE_W / 2 - 0.8) return true;
  }
  return false;
}

function isBlockedByObstacle(x, z) {
  const pr = 0.3;
  for (const o of obstacles) {
    if (o.type === 'box') {
      const dx = x - o.x;
      const dz = z - o.z;
      const rot = o.rot || 0;
      const c = Math.cos(rot);
      const s = Math.sin(rot);
      const lx = dx * c - dz * s;
      const lz = dx * s + dz * c;
      const hw = (o.w !== undefined ? o.w / 2 : o.hx) + 0.1 + pr;
      const hd = (o.d !== undefined ? o.d / 2 : o.hz) + 0.1 + pr;
      if (Math.abs(lx) < hw && Math.abs(lz) < hd) return true;
    } else if (Math.hypot(x - o.x, z - o.z) < o.r * 0.7 + pr) {
      return true;
    }
  }
  return false;
}

function isPlayerSpotOk(x, z) {
  return isWalkableSpot(x, z) && !isBlockedByObstacle(x, z);
}

function movePlayerWithCollision(dx, dz) {
  if (isPlayerSpotOk(player.x + dx, player.z)) player.x += dx;
  else player.vx = 0;
  if (isPlayerSpotOk(player.x, player.z + dz)) player.z += dz;
  else player.vz = 0;
}

// ---------- 椅子交互（靠近按 F 坐下 / 起身） ----------
function findNearbySeat(maxDist = 2.8) {
  if (!player) return null;
  let best = null;
  let bestD = maxDist;
  for (const s of seats) {
    const d = Math.hypot(player.x - s.x, player.z - s.z);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}

function standUpPlayer() {
  if (!player || !player.sitting) return;
  player.sitting = false;
  player.seat = null;
  player.x = player.standPos.x;
  player.z = player.standPos.z;
  player.jumpY = 0;
  player.jumpV = 0;
}

function interactWithChair() {
  if (!player || camMode !== 'follow' || customizerOpen) return;
  if (player.sitting) {
    standUpPlayer();
    return;
  }
  const seat = findNearbySeat();
  if (!seat) return;
  if (player.riding) {
    player.riding = false;
    player.model.bike.visible = false;
  }
  player.standPos.x = player.x;
  player.standPos.z = player.z;
  player.sitting = true;
  player.seat = seat;
  player.x = seat.x;
  player.z = seat.z;
  player.vx = 0;
  player.vz = 0;
  player.jumpY = 0;
  player.jumpV = 0;
  player.heading = seat.rot;
}

// ---------- 操作介面（給 sketch.js 呼叫） ----------
function setPlayerInput(ix, iy, sprint) {
  playerInput.x = ix;
  playerInput.y = iy;
  playerInput.sprint = sprint;
}

function playerJump() {
  if (!player || camMode !== 'follow' || customizerOpen) return;
  if (player.sitting) {
    standUpPlayer();
    player.jumpV = 4.5;
    return;
  }
  if (player.jumpY <= 0.001) player.jumpV = 6.5;
}

function togglePlayerBike() {
  if (!player || camMode !== 'follow' || customizerOpen) return;
  if (player.sitting) standUpPlayer();
  player.riding = !player.riding;
  player.model.bike.visible = player.riding;
  player.jumpV = 3.2;
}

function respawnPlayer() {
  if (!player) return;
  if (player.sitting) {
    player.sitting = false;
    player.seat = null;
  }
  player.x = PLAYER_SPAWN.x;
  player.z = PLAYER_SPAWN.z;
  player.vx = 0;
  player.vz = 0;
  player.heading = Math.PI / 2;
  if (camMode === 'follow') camAzimuth = Math.atan2(-Math.cos(player.heading), -Math.sin(player.heading));
}

function getPlayerStatus() {
  if (!player) return { riding: false, speed: 0, sitting: false, nearSeat: null };
  return {
    riding: player.riding,
    speed: player.speed,
    sitting: player.sitting,
    nearSeat: player.sitting ? player.seat : findNearbySeat()
  };
}

// ---------- 每格更新 ----------
function updatePlayer(dt) {
  if (!player) return;
  const active = camMode === 'follow' && !customizerOpen;
  const ix = active ? playerInput.x : 0;
  const iy = active ? playerInput.y : 0;
  const sprint = active && playerInput.sprint;

  if (player.sitting) {
    if (Math.hypot(ix, iy) > 0.1) {
      standUpPlayer();
    } else {
      player.vx = 0;
      player.vz = 0;
      player.speed = 0;
      const m = player.model;
      const sm = Math.min(1, dt * 12);
      const seat = player.seat;

      let px = seat.x;
      let pz = seat.z;
      let py = GROUND_Y;
      // 臀部落在座墊頂面，rig.position.y 對應臀部離地高度
      let targetRigY = (seat.seatY - GROUND_Y) / S_PEOPLE - 0.68;
      let targetRigZ = 0.06;

      // 若坐在鞦韆上，依目前鞦韆的擺動角度計算座椅位置，並稍微往椅背靠攏
      if (seat.swingPivot) {
        const ang = seat.swingPivot.rotation.x;
        const arm = seat.swingArmLen;
        const localZ = Math.sin(ang) * arm;
        const worldSeatY = seat.swingPivotWorld.y - Math.cos(ang) * arm;
        const rot = seat.swingRotY;
        px = seat.x + localZ * Math.sin(rot);
        pz = seat.z + localZ * Math.cos(rot);
        py = GROUND_Y;
        targetRigY = (worldSeatY - GROUND_Y) / S_PEOPLE - 0.68;
        targetRigZ = -0.05;
      }

      player.x = px;
      player.z = pz;
      player.leanNow += (0 - player.leanNow) * sm;
      player.rigYNow += (targetRigY - player.rigYNow) * sm;
      player.rigZNow += (targetRigZ - player.rigZNow) * sm;
      m.upper.rotation.x = player.leanNow;
      m.rig.position.set(0, player.rigYNow, player.rigZNow);
      m.legs[0].rotation.x = -Math.PI / 2 + 0.12;
      m.legs[1].rotation.x = -Math.PI / 2 + 0.12;
      m.arms[0].rotation.x = -0.22 + Math.sin(sceneTime * 1.4) * 0.03;
      m.arms[1].rotation.x = -0.22 - Math.sin(sceneTime * 1.4) * 0.03;
      m.group.position.set(px, py, pz);
      m.group.rotation.y = player.heading;
      camFovBoost = 0;
      return;
    }
  }

  const fx = -Math.cos(camAzSmooth);
  const fz = -Math.sin(camAzSmooth);
  const rx = Math.sin(camAzSmooth);
  const rz = -Math.cos(camAzSmooth);
  let mx = fx * iy + rx * ix;
  let mz = fz * iy + rz * ix;
  const ml = Math.hypot(mx, mz);
  if (ml > 0.01) { mx /= ml; mz /= ml; }
  const topSpeed = player.riding ? (sprint ? 11 : 8) : (sprint ? 6.2 : 3.4);
  const tvx = ml > 0.01 ? mx * topSpeed : 0;
  const tvz = ml > 0.01 ? mz * topSpeed : 0;
  const acc = Math.min(1, dt * (player.riding ? 4.5 : 11));
  player.vx += (tvx - player.vx) * acc;
  player.vz += (tvz - player.vz) * acc;
  movePlayerWithCollision(player.vx * dt, player.vz * dt);
  player.speed = Math.hypot(player.vx, player.vz);

  if (player.speed > 0.35) {
    let diff = Math.atan2(player.vx, player.vz) - player.heading;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    player.heading += diff * Math.min(1, dt * (player.riding ? 6 : 12));
  }

  if (player.jumpY > 0 || player.jumpV > 0) {
    player.jumpV -= 22 * dt;
    player.jumpY += player.jumpV * dt;
    if (player.jumpY <= 0) { player.jumpY = 0; player.jumpV = 0; }
  }

  const m = player.model;
  const sw = player.speed;
  player.phase += dt * sw * (player.riding ? 1.9 : 2.6);
  const s = Math.sin(player.phase);
  const inAir = player.jumpY > 0.02;
  const wantLean = player.riding ? 0.6 : (sprint && sw > 4.5 ? 0.2 : 0);
  const wantRigY = player.riding ? 0.46 : 0;
  const wantRigZ = player.riding ? -0.3 : 0;
  const sm = Math.min(1, dt * 10);
  player.leanNow += (wantLean - player.leanNow) * sm;
  player.rigYNow += (wantRigY - player.rigYNow) * sm;
  player.rigZNow += (wantRigZ - player.rigZNow) * sm;
  m.upper.rotation.x = player.leanNow;
  m.rig.position.set(0, player.rigYNow + (player.riding || inAir ? 0 : Math.abs(s) * Math.min(0.05, sw * 0.012)), player.rigZNow);

  if (player.riding) {
    m.legs[0].rotation.x = -0.62 + 0.52 * s * (sw > 0.3 ? 1 : 0);
    m.legs[1].rotation.x = -0.62 - 0.52 * s * (sw > 0.3 ? 1 : 0);
    m.arms[0].rotation.x = -1.35;
    m.arms[1].rotation.x = -1.35;
    for (const w of m.wheels) w.rotation.x += (dt * sw) / (0.42 * S_PEOPLE);
  } else if (inAir) {
    m.legs[0].rotation.x = -0.7;
    m.legs[1].rotation.x = 0.3;
    m.arms[0].rotation.x = -2.4;
    m.arms[1].rotation.x = -2.4;
  } else {
    const amp = 0.4 + Math.min(0.55, sw * 0.09);
    const k = sw > 0.2 ? 1 : 0;
    m.legs[0].rotation.x = s * amp * k;
    m.legs[1].rotation.x = -s * amp * k;
    m.arms[0].rotation.x = -s * amp * 0.9 * k + Math.sin(sceneTime * 1.6) * 0.03 * (1 - k);
    m.arms[1].rotation.x = s * amp * 0.9 * k - Math.sin(sceneTime * 1.6) * 0.03 * (1 - k);
  }

  m.group.position.set(player.x, GROUND_Y + player.jumpY, player.z);
  m.group.rotation.y = player.heading;
  camFovBoost = Math.min(9, sw * (player.riding ? 0.8 : 1.0));
}

// =====================================================================
// ===================== 視角：跟隨角色、換裝預覽、電影巡遊 =====================
// =====================================================================

const CINEMA_SHOTS = [
  { name: '春日群島・全景', target: () => new THREE.Vector3(0, 2, 0), d0: 150, d1: 108, e0: 30, e1: 24, a0: 35, a1: 125, dur: 10 },
  { name: '櫻花樹屋', target: () => new THREE.Vector3(-18, 2.2, 12), d0: 36, d1: 24, e0: 20, e1: 13, a0: 10, a1: 80, dur: 8 },
  { name: '風車農場', target: () => new THREE.Vector3(18, 2.2, 12), d0: 38, d1: 26, e0: 18, e1: 12, a0: 100, a1: 40, dur: 8 },
  { name: '玻璃涼亭與鞦韆', target: () => new THREE.Vector3(18, 2.2, -12), d0: 36, d1: 24, e0: 20, e1: 13, a0: 220, a1: 160, dur: 8 },
  { name: '海上小屋', target: () => new THREE.Vector3(-15, 2.5, -15), d0: 40, d1: 28, e0: 16, e1: 11, a0: 330, a1: 270, dur: 8 },
  { name: '跟拍：漫步群島', target: () => new THREE.Vector3(player ? player.x : 0, GROUND_Y + 1.9, player ? player.z : 0), d0: 13, d1: 8, e0: 14, e1: 9, a0: -40, a1: 40, rel: true, dur: 8 }
];

function behindAngle(heading) { return Math.atan2(-Math.cos(heading), -Math.sin(heading)); }
function frontAngle(heading) { return Math.atan2(Math.cos(heading), Math.sin(heading)); }

function updateCameraRig(dt) {
  if (camMode === 'follow' && player) {
    camTarget.set(player.x, GROUND_Y + (customizerOpen ? 1.55 : 1.9) + player.jumpY * 0.6, player.z);
  } else if (camMode === 'cinema') {
    const shot = CINEMA_SHOTS[cinemaShot];
    cinemaT += dt;
    if (cinemaT >= shot.dur) { cinemaT = 0; cinemaShot = (cinemaShot + 1) % CINEMA_SHOTS.length; return; }
    const u = cinemaT / shot.dur;
    const e = u * u * (3 - 2 * u);
    const mix = (a, b) => a + (b - a) * e;
    camTarget.copy(shot.target());
    viewSize = mix(shot.d0, shot.d1);
    elevationTarget = (mix(shot.e0, shot.e1) * Math.PI) / 180;
    const base = shot.rel && player ? behindAngle(player.heading) : 0;
    camAzimuth = base + (mix(shot.a0, shot.a1) * Math.PI) / 180;
  }
}

function getCinemaInfo() {
  const shot = CINEMA_SHOTS[cinemaShot];
  return { index: cinemaShot, total: CINEMA_SHOTS.length, name: shot.name, t: cinemaT, dur: shot.dur };
}

function openCustomizer() {
  if (customizerOpen) return;
  if (camMode !== 'follow') setCamMode('follow');
  followDist = viewSize;
  customizerOpen = true;
  viewSize = 6;
  elevationTarget = (12 * Math.PI) / 180;
  camAzimuth = frontAngle(player.heading) + 0.35;
  camBlendT = 1.2;
  if (typeof syncCustomizerPanel === 'function') syncCustomizerPanel();
}

function closeCustomizer() {
  if (!customizerOpen) return;
  customizerOpen = false;
  viewSize = followDist;
  elevationTarget = (22 * Math.PI) / 180;
  camAzimuth = behindAngle(player.heading);
  camBlendT = 1.2;
  if (typeof syncCustomizerPanel === 'function') syncCustomizerPanel();
}

function toggleCustomizer() {
  if (customizerOpen) closeCustomizer();
  else openCustomizer();
}