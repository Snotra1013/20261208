// 引入 Node.js 內建的 http 模組，用來將 Express 應用程式包裝成 HTTP 伺服器（Socket.io 需要）
const http = require('http');
// 引入 Node.js 內建的 path 模組，用來安全處理跨平台的檔案路徑
const path = require('path');
// 引入 Express 框架，用來建立網頁伺服器與提供靜態檔案
const express = require('express');
// 引入 Socket.io 的 Server 類別，用來處理即時雙向 WebSocket 連線
const { Server } = require('socket.io');

// 建立 Express 應用程式實例
const app = express();
// 用 Express 建立 HTTP 伺服器實例
const server = http.createServer(app);

// 從環境變數讀取監聽埠號，若未設定則預設使用 3000
const PORT = Number(process.env.PORT) || 3000;
// 總題數常數設定為 6 題
const TOTAL_QUESTIONS = 6;
// 座標範圍上限常數，用來檢查玩家送來的 x、z 位置是否合理
const MAX_COORD = 500;

// 從環境變數 ALLOW_ORIGIN 讀取允許的跨網域來源（例如 GitHub Pages 網址），支援多個網址以逗號分隔
const allowedOrigins = (process.env.ALLOW_ORIGIN || '')
  // 依逗號將字串拆分成陣列
  .split(',')
  // 去除每個網址前後多餘的空白字元
  .map((origin) => origin.trim())
  // 過濾掉空字串
  .filter(Boolean);

// 定義判斷來源網址是否允許連線的函式
function isOriginAllowed(origin) {
  // 若未設定 ALLOW_ORIGIN（或為同源請求沒有 origin），預設允許
  if (!origin || allowedOrigins.length === 0) return true;
  // 若有設定 ALLOW_ORIGIN，檢查來源是否在允許清單內
  return allowedOrigins.includes(origin);
}

// 設定 Express 的 CORS 跨網域標頭中介軟體
app.use((req, res, next) => {
  // 取得請求標頭中的 Origin
  const origin = req.headers.origin;
  // 如果該來源被允許
  if (origin && isOriginAllowed(origin)) {
    // 設定允許的來源網址
    res.setHeader('Access-Control-Allow-Origin', origin);
    // 設定允許的 HTTP 方法
    res.setHeader('Access-Control-Allow-Methods', 'GET,HEAD,PUT,PATCH,POST,DELETE');
    // 設定允許的自訂請求標頭
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  }
  // 若是瀏覽器預檢請求 OPTIONS，直接回傳 204 結束
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  // 交由下一個中介軟體或路由處理
  next();
});

// 使用 Express 靜態中介軟體，提供專案根目錄下 public 資料夾的網頁與前端資源
app.use(express.static(path.join(__dirname, 'public')));

// 建立 Socket.io 伺服器實例，並設定 CORS 規則
const io = new Server(server, {
  // 設定跨網域連線選項
  cors: {
    // 動態驗證連線來源是否符合 ALLOW_ORIGIN
    origin(origin, callback) {
      // 若允許則通過驗證
      if (isOriginAllowed(origin)) return callback(null, true);
      // 若不允許則回傳錯誤拒絕連線
      return callback(new Error(`Origin not allowed by CORS: ${origin}`));
    },
    // 允許攜帶憑證或跨網域請求的方法
    methods: ['GET', 'POST']
  }
});

// 只存在記憶體中的玩家資料表（key 為 socket.id，value 為玩家狀態物件）
const players = new Map();
// 只存在記憶體中的完成順序計數器（紀錄第幾位完成六題全對）
let finishCounter = 0;

// 數值夾制輔助函式：將 val 限制在 [min, max] 之間，若非有效數字則回傳 fallback
function clampNumber(val, min, max, fallback) {
  // 將輸入轉為數值
  const num = Number(val);
  // 若不是有限數字（例如 NaN、Infinity、字串、undefined），使用預設值 fallback
  if (!Number.isFinite(num)) return fallback;
  // 將數值限制在 min 與 max 之間
  return Math.min(max, Math.max(min, num));
}

// 整數夾制輔助函式：將 val 轉為整數並限制在 [min, max] 之間
function clampInt(val, min, max, fallback) {
  // 先以浮點數方式驗證是否為有限數字
  const num = Number(val);
  // 若無效則回傳預設值 fallback
  if (!Number.isFinite(num)) return fallback;
  // 四捨五入為整數後限制在 [min, max] 範圍內
  return Math.min(max, Math.max(min, Math.round(num)));
}

// 暱稱清理與長度檢查函式：最多 12 個字
function sanitizeNickname(rawName) {
  // 若不是字串，回傳預設暱稱「旅人」
  if (typeof rawName !== 'string') return '旅人';
  // 去除前後空白，並將連續空白壓縮為單一空白
  const cleaned = rawName.trim().replace(/\s+/g, ' ');
  // 若去除空白後為空字串，回傳預設暱稱「旅人」
  if (!cleaned) return '旅人';
  // 使用 Array.from 依字元計算長度，最多保留 12 個字（避免中文字或 emoji 被截斷）
  return Array.from(cleaned).slice(0, 12).join('');
}

// 建構並回傳目前記憶體中排行榜陣列的函式
function buildLeaderboard() {
  // 將所有玩家轉為陣列並整理成排行榜所需欄位
  return Array.from(players.values())
    .map((p) => ({
      // 玩家 socket ID
      id: p.id,
      // 玩家暱稱
      nickname: p.nickname,
      // 角色編號
      characterId: p.characterId,
      // 目前答對題數
      correctCount: p.correctCount,
      // 第一次就答對題數
      firstTryCorrectCount: p.firstTryCorrectCount,
      // 是否已完成六題全對
      completedAll: p.completedAll,
      // 完成六題全對的名次順序（未完成則為 null）
      finishOrder: p.finishOrder,
      // 從加入（或開始作答）到完成六題全對的伺服器耗時（毫秒，未完成則為 null）
      elapsedMs: p.elapsedMs
    }))
    // 排序規則：先比是否完成六題全對 -> 再比完成順序 -> 再比答對題數 -> 再比第一次就答對題數
    .sort((a, b) => {
      // 已完成者排在未完成者前面
      if (a.completedAll !== b.completedAll) return a.completedAll ? -1 : 1;
      // 若兩人都已完成，依完成順序（finishOrder）由小到大排
      if (a.completedAll && b.completedAll) {
        return (a.finishOrder || Number.MAX_SAFE_INTEGER) - (b.finishOrder || Number.MAX_SAFE_INTEGER);
      }
      // 若都未完成，答對題數多的排前面
      if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
      // 答對題數相同時，第一次就答對題數多的排前面
      return b.firstTryCorrectCount - a.firstTryCorrectCount;
    });
}

// 廣播最新排行榜給所有已連線客戶端的函式
function broadcastRank() {
  // 產生最新排行榜資料
  const leaderboard = buildLeaderboard();
  // 發送 'rank' 事件給所有連線中的玩家
  io.emit('rank', leaderboard);
}

// 監聽新的 Socket.io 客戶端連線事件
io.on('connection', (socket) => {
  // 取得連線建立當下的伺服器毫秒時間戳
  const connectedAt = Date.now();

  // 初始化該連線玩家在記憶體中的預設資料
  players.set(socket.id, {
    // 玩家唯一識別碼
    id: socket.id,
    // 預設暱稱
    nickname: '旅人',
    // 預設角色編號
    characterId: 0,
    // 預設位置 X
    x: 0,
    // 預設位置 Z
    z: 0,
    // 預設面向角度（弧度或角度，限制在 -360 到 360 之間）
    facing: 0,
    // 答對題數（0 ~ 6）
    correctCount: 0,
    // 第一次就答對題數（0 ~ 6）
    firstTryCorrectCount: 0,
    // 伺服器紀錄的加入/開始時間戳（毫秒）
    joinedAt: connectedAt,
    // 是否已達成六題全對
    completedAll: false,
    // 六題全對的完成順序（1, 2, 3...）
    finishOrder: null,
    // 六題全對時的伺服器耗時（毫秒）
    elapsedMs: null,
    // 六題全對時的伺服器時間戳
    completedAt: null
  });

  // 立即把目前的排行榜傳給剛連上的這位玩家
  socket.emit('rank', buildLeaderboard());

  // 監聽玩家送來的 'join' 事件（包含暱稱、角色編號）
  socket.on('join', (payload = {}) => {
    // 取得目前玩家的記憶體紀錄
    const player = players.get(socket.id);
    // 若找不到玩家紀錄則直接返回
    if (!player) return;

    // 處理防呆：若 payload 不是物件則視作空物件
    const data = payload && typeof payload === 'object' ? payload : {};
    // 檢查並清理暱稱（最多 12 個字）
    player.nickname = sanitizeNickname(data.nickname);
    // 檢查角色編號範圍（假設角色編號為 0 ~ 99 的整數）
    player.characterId = clampInt(data.characterId, 0, 99, 0);
    // 記錄伺服器收到 join 的時間作為計時起點
    player.joinedAt = Date.now();

    // 通知其他玩家有新玩家加入或更新資料
    socket.broadcast.emit('playerJoined', {
      id: player.id,
      nickname: player.nickname,
      characterId: player.characterId,
      x: player.x,
      z: player.z,
      facing: player.facing
    });

    // 玩家加入使排行榜有變化，廣播最新排行榜
    broadcastRank();
  });

  // 監聽玩家送來的 'move' 事件（包含 x、z、面向）
  socket.on('move', (payload = {}) => {
    // 取得目前玩家的記憶體紀錄
    const player = players.get(socket.id);
    // 若找不到玩家紀錄則直接返回
    if (!player) return;

    // 處理防呆：若 payload 不是物件則視作空物件
    const data = payload && typeof payload === 'object' ? payload : {};
    // 檢查 x 座標是否在合理範圍 [-MAX_COORD, MAX_COORD] 內
    player.x = clampNumber(data.x, -MAX_COORD, MAX_COORD, player.x);
    // 檢查 z 座標是否在合理範圍 [-MAX_COORD, MAX_COORD] 內
    player.z = clampNumber(data.z, -MAX_COORD, MAX_COORD, player.z);
    // 檢查面向角度是否在 [-360, 360] 範圍內（相容角度或弧度數值）
    player.facing = clampNumber(data.facing, -360, 360, player.facing);
  });

  // 監聽玩家送來的 'progress' 事件（包含答對題數、第一次就答對題數）
  socket.on('progress', (payload = {}) => {
    // 取得目前玩家的記憶體紀錄
    const player = players.get(socket.id);
    // 若找不到玩家紀錄則直接返回
    if (!player) return;

    // 處理防呆：若 payload 不是物件則視作空物件
    const data = payload && typeof payload === 'object' ? payload : {};
    // 檢查答對題數範圍（0 ~ 6 整數）
    const correctCount = clampInt(data.correctCount, 0, TOTAL_QUESTIONS, player.correctCount);
    // 檢查第一次就答對題數範圍（0 ~ 6 整數，且不能超過答對題數）
    const firstTryCorrectCount = clampInt(
      data.firstTryCorrectCount,
      0,
      correctCount,
      Math.min(player.firstTryCorrectCount, correctCount)
    );

    // 更新玩家的答題進度資料
    player.correctCount = correctCount;
    player.firstTryCorrectCount = firstTryCorrectCount;

    // 取得當下伺服器的時間（毫秒）
    const nowServerTime = Date.now();

    // 若達成六題全對，且尚未紀錄過完成順序與用時
    if (player.correctCount >= TOTAL_QUESTIONS && !player.completedAll) {
      // 標記為已完成六題全對
      player.completedAll = true;
      // 遞增完成順序計數器並指派名次
      finishCounter += 1;
      player.finishOrder = finishCounter;
      // 紀錄完成時的伺服器時間戳
      player.completedAt = nowServerTime;
      // 用伺服器時間計算總用時（至少為 0 毫秒）
      player.elapsedMs = Math.max(0, nowServerTime - player.joinedAt);
    }

    // 答題進度有變化（或有人六題全對），廣播最新排行榜
    broadcastRank();
  });

  // 監聽玩家斷線事件
  socket.on('disconnect', () => {
    // 從記憶體中的 players 地圖移除該玩家
    players.delete(socket.id);
    // 通知其他玩家該玩家已離開
    socket.broadcast.emit('playerLeft', { id: socket.id });
    // 玩家離開使排行榜有變化，廣播最新排行榜
    broadcastRank();
  });
});

// 每 0.1 秒（100 毫秒）定時將所有玩家的位置廣播給大家
setInterval(() => {
  // 若目前沒有任何線上玩家，則不需發送空資料
  if (players.size === 0) return;

  // 整理所有玩家的位置與基本資訊陣列
  const positions = Array.from(players.values()).map((p) => ({
    id: p.id,
    nickname: p.nickname,
    characterId: p.characterId,
    x: p.x,
    z: p.z,
    facing: p.facing
  }));

  // 廣播 'positions' 事件給所有連線中的玩家
  io.emit('positions', positions);
}, 100);

// 啟動伺服器並監聽指定的 PORT
server.listen(PORT, () => {
  // 在伺服器終端機印出啟動成功訊息
  console.log(`多人遊戲伺服器已啟動，監聽埠號：${PORT}`);
  // 若有設定 ALLOW_ORIGIN，一併印出允許的跨網域來源清單
  if (allowedOrigins.length > 0) {
    console.log(`允許的跨網域來源（ALLOW_ORIGIN）：${allowedOrigins.join(', ')}`);
  }
});