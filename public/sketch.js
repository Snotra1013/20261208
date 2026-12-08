// p5.js 負責主迴圈、滑鼠／鍵盤事件、畫面提示與換裝面板；3D 內容全部在 scene.js 由 three.js 繪製

let czPanel = null; // 換裝面板的 DOM 元素
let czOpenBtn = null; // 「換裝」按鈕的 DOM 元素
let cinemaBars = 0; // 電影黑邊動畫進度（0 到 1）

function setup() { // p5 初始化，只會執行一次
  const cnv = createCanvas(windowWidth, windowHeight); // 建立 p5 畫布，當作文字提示層
  cnv.id('hud'); // 指定 id，讓 style.css 把它疊在 3D 畫面上方
  textFont('sans-serif'); // 使用系統無襯線字型
  textSize(13); // 提示文字大小
  initScene(); // 建立 three.js 場景（定義在 scene.js）
  buildCustomizer(); // 建立換裝面板

  // 停用網頁右鍵選單，讓右鍵拖曳可以順暢平移鏡頭
  document.addEventListener('contextmenu', (e) => e.preventDefault()); // 擋掉右鍵選單
} // 結束 setup

function draw() { // p5 每個畫格都會執行
  const dt = Math.min(deltaTime / 1000, 0.05); // 與上一格的秒數，並限制上限避免跳格

  if (camMode === 'orbit') { // 自由俯瞰：WASD / 方向鍵平移視野
    const keySpeed = 14; // 平移速度
    if (keyIsDown(LEFT_ARROW) || keyIsDown(65)) panCamera(-keySpeed, 0); // A / ← 往左移動視野
    if (keyIsDown(RIGHT_ARROW) || keyIsDown(68)) panCamera(keySpeed, 0); // D / → 往右移動視野
    if (keyIsDown(UP_ARROW) || keyIsDown(87)) panCamera(0, keySpeed); // W / ↑ 往前移動視野
    if (keyIsDown(DOWN_ARROW) || keyIsDown(83)) panCamera(0, -keySpeed); // S / ↓ 往後移動視野
    setPlayerInput(0, 0, false); // 此視角不操控角色
  } else if (camMode === 'follow') { // 跟隨視角：WASD / 方向鍵操控角色
    let ix = 0; // 左右輸入
    let iy = 0; // 前後輸入
    if (keyIsDown(LEFT_ARROW) || keyIsDown(65)) ix -= 1; // A / ← 往左
    if (keyIsDown(RIGHT_ARROW) || keyIsDown(68)) ix += 1; // D / → 往右
    if (keyIsDown(UP_ARROW) || keyIsDown(87)) iy += 1; // W / ↑ 往前（畫面上方）
    if (keyIsDown(DOWN_ARROW) || keyIsDown(83)) iy -= 1; // S / ↓ 往後（畫面下方）
    setPlayerInput(ix, iy, keyIsDown(SHIFT)); // 把輸入交給角色（按住 Shift 衝刺）
    if (keyIsDown(81)) rotateCamera(-4); // Q 鏡頭向左轉
    if (keyIsDown(69)) rotateCamera(4); // E 鏡頭向右轉
  } else { // 電影巡遊：不接受角色操控
    setPlayerInput(0, 0, false); // 清空輸入
  } // 結束模式判斷

  updateScene(dt); // 更新場景
  renderScene(); // 繪製 3D 畫面

  clear(); // 清除提示層，保持透明
  drawHud(); // 繪製左上角提示
  drawCinemaOverlay(dt); // 電影巡遊的黑邊與鏡頭名稱
} // 結束 draw

// ---------- 畫面提示 ----------
function drawHud() { // 左上角操作說明（依視角模式顯示不同內容）
  if (camMode === 'cinema') return; // 電影巡遊時畫面保持乾淨
  const st = getPlayerStatus(); // 角色狀態
  let lines = []; // 要顯示的文字行
  if (camMode === 'follow') { // 跟隨視角
    const chairHint = st.sitting
      ? '｜F / 移動：起身'
      : st.nearSeat
        ? '｜F：坐下（' + st.nearSeat.name + '）'
        : '';
    lines = [
      customizerOpen ? '換裝中：右側面板選擇服裝與配飾，按 Enter 或「完成」開始行動' : 'WASD / 方向鍵：移動｜Shift：衝刺｜空白鍵：跳躍',
      'B：' + (st.riding ? '下單車' : '騎單車') + '｜C：換裝｜R：回到起點' + chairHint,
      '左鍵拖曳 / Q E：轉動鏡頭｜上下移動滑鼠：俯仰｜滾輪：遠近',
      'V：切換視角（跟隨 → 自由俯瞰 → 電影巡遊）'
    ]; // 跟隨視角說明
  } else { // 自由俯瞰
    lines = [
      '滾輪：縮放視野（可拉近特寫）',
      '左鍵拖曳：旋轉視角｜上下移動：俯仰角',
      '右鍵拖曳 / WASD / 方向鍵：平移移動視野',
      '按鍵 1 樹屋｜2 農場｜3 涼亭｜4 海上屋｜0 全景',
      'V：切換視角（跟隨角色 / 電影巡遊）｜C：換裝'
    ]; // 自由俯瞰說明
  } // 結束說明判斷
  noStroke(); // 不畫邊框
  fill(255, 255, 255, 205); // 半透明白底
  rect(12, 12, 430, 20 + lines.length * 20, 8); // 提示框
  fill(40, 60, 80); // 深藍灰文字
  for (let i = 0; i < lines.length; i++) text(lines[i], 24, 33 + i * 20); // 逐行輸出

  // 靠近椅子或坐著時，在畫面下方再顯示一顆顯眼的互動鍵提示膠囊
  if (camMode === 'follow' && !customizerOpen && (st.sitting || st.nearSeat)) {
    const label = st.sitting ? '按 [ F ] 或方向鍵起身' : '按 [ F ] 坐上' + st.nearSeat.name;
    textSize(14);
    const w = textWidth(label) + 32;
    const bx = width / 2 - w / 2;
    const by = height - 64;
    fill(47, 65, 87, 225);
    rect(bx, by, w, 36, 999);
    fill(255);
    textAlign(CENTER, CENTER);
    text(label, width / 2, by + 18);
    textAlign(LEFT, BASELINE);
    textSize(13);
  }
} // 結束 drawHud

function drawCinemaOverlay(dt) { // 電影巡遊：上下黑邊與鏡頭名稱
  const want = camMode === 'cinema' ? 1 : 0; // 目標：電影模式才顯示黑邊
  cinemaBars += (want - cinemaBars) * Math.min(1, dt * 4); // 黑邊平滑滑入／滑出
  if (cinemaBars < 0.01) return; // 幾乎看不到就不畫
  const barH = height * 0.11 * cinemaBars; // 黑邊高度
  noStroke(); // 不畫邊框
  fill(0); // 黑色
  rect(0, 0, width, barH); // 上黑邊
  rect(0, height - barH, width, barH); // 下黑邊
  if (camMode !== 'cinema') return; // 離開電影模式時只做黑邊滑出
  const info = getCinemaInfo(); // 鏡頭資訊
  const fadeIn = Math.min(1, info.t / 1.0); // 前 1 秒淡入
  const fadeOut = Math.min(1, (info.dur - info.t) / 1.0); // 最後 1 秒淡出
  const alpha = 255 * Math.max(0, Math.min(fadeIn, fadeOut)); // 字幕透明度
  fill(255, 255, 255, alpha); // 白色字幕
  textAlign(LEFT, CENTER); // 靠左置中
  textSize(18); // 字幕大小
  text('0' + (info.index + 1) + ' / 0' + info.total + ' ' + info.name, 36, height - barH / 2); // 下黑邊左側顯示鏡頭名稱
  textSize(12); // 小字
  fill(255, 255, 255, 150); // 半透明白
  textAlign(RIGHT, CENTER); // 靠右置中
  text('按 V 離開電影巡遊', width - 36, height - barH / 2); // 下黑邊右側提示
  textAlign(LEFT, BASELINE); // 還原對齊方式
  textSize(13); // 還原字體大小
} // 結束 drawCinemaOverlay

// ---------- 滑鼠與鍵盤 ----------
function mouseMoved() { // 滑鼠移動
  setPitchFromMouse(mouseY); // 依滑鼠高度調整俯仰角
} // 結束 mouseMoved

function mouseDragged() { // 滑鼠按住拖曳
  if (camMode === 'orbit' && (mouseButton === RIGHT || keyIsDown(SHIFT))) { // 自由俯瞰：右鍵或 Shift 拖曳平移
    panCamera(movedX, movedY); // 平移鏡頭
  } else if (mouseButton === LEFT || mouseButton === RIGHT) { // 左鍵（跟隨時右鍵也可）拖曳旋轉
    setPitchFromMouse(mouseY); // 依滑鼠高度調整俯仰角
    rotateCamera(movedX); // 依水平位移旋轉鏡頭
  } // 結束按鍵判斷
  return false; // 阻止瀏覽器預設的拖曳行為
} // 結束 mouseDragged

function keyPressed() { // 按下鍵盤
  if (key === '0') focusZone(0); // 全景
  else if (key === '1') focusZone(1); // 櫻花樹屋
  else if (key === '2') focusZone(2); // 風車農場
  else if (key === '3') focusZone(3); // 玻璃涼亭
  else if (key === '4') focusZone(4); // 海上小屋
  else if (key === 'v' || key === 'V') cycleCamMode(); // 切換視角
  else if (key === 'c' || key === 'C') toggleCustomizer(); // 開關換裝
  else if (key === 'b' || key === 'B') togglePlayerBike(); // 上下單車
  else if (key === 'f' || key === 'F') interactWithChair(); // 坐下 / 起身
  else if (key === 'r' || key === 'R') respawnPlayer(); // 回到起點
  else if (keyCode === ENTER && customizerOpen) closeCustomizer(); // Enter 完成換裝
  else if (key === ' ') { playerJump(); return false; } // 空白鍵跳躍（回傳 false 避免網頁捲動）
} // 結束 keyPressed

function mouseWheel(event) { // 滑鼠滾輪
  zoomView(event.delta); // 縮放視野或拉近拉遠鏡頭
  return false; // 阻止網頁跟著捲動
} // 結束 mouseWheel

function windowResized() { // 視窗大小改變
  resizeCanvas(windowWidth, windowHeight); // 調整 p5 提示層
  resizeScene(); // 調整 three.js 畫面與攝影機比例
} // 結束 windowResized

// ---------- 換裝面板（用 DOM 建立，樣式在 style.css） ----------
function hexStr(n) { return '#' + n.toString(16).padStart(6, '0'); } // 把 0xRRGGBB 數字轉成 CSS 色碼

function buildCustomizer() { // 依 scene.js 的 PLAYER_OPTIONS 產生換裝面板
  czOpenBtn = document.createElement('button'); // 右上角的「換裝」按鈕
  czOpenBtn.id = 'cz-open'; // 指定 id
  czOpenBtn.textContent = '換裝（C）'; // 按鈕文字
  czOpenBtn.addEventListener('click', () => { czOpenBtn.blur(); toggleCustomizer(); }); // 點擊開關面板
  document.body.appendChild(czOpenBtn); // 加入網頁

  czPanel = document.createElement('div'); // 面板本體
  czPanel.id = 'customizer'; // 指定 id
  czPanel.className = 'hidden'; // 預設隱藏
  // 在面板上操作時，不讓滑鼠事件傳到 p5（避免拖曳面板時鏡頭跟著轉、滾輪縮放）
  for (const ev of ['mousedown', 'mouseup', 'mousemove', 'wheel', 'touchstart', 'touchmove', 'touchend']) { // 要擋的事件
    czPanel.addEventListener(ev, (e) => e.stopPropagation()); // 在面板就地攔截
  } // 結束事件迴圈
  czOpenBtn.addEventListener('mousedown', (e) => e.stopPropagation()); // 按鈕上的按下也不要傳給 p5

  const head = document.createElement('div'); // 面板標題列
  head.className = 'cz-head'; // 樣式
  const title = document.createElement('span'); // 標題文字
  title.textContent = '角色換裝'; // 標題
  const done = document.createElement('button'); // 完成按鈕
  done.className = 'cz-done'; // 樣式
  done.textContent = '完成（Enter）'; // 按鈕文字
  done.addEventListener('click', () => { done.blur(); closeCustomizer(); }); // 點擊關閉面板
  head.appendChild(title); // 加入標題
  head.appendChild(done); // 加入完成按鈕
  czPanel.appendChild(head); // 加入面板

  const body = document.createElement('div'); // 面板內容（可捲動）
  body.className = 'cz-body'; // 樣式
  for (const opt of PLAYER_OPTIONS) { // 逐一產生每個選項列
    const row = document.createElement('div'); // 一列
    row.className = 'cz-row'; // 樣式
    const label = document.createElement('div'); // 列標籤
    label.className = 'cz-label'; // 樣式
    label.textContent = opt.label; // 標籤文字
    row.appendChild(label); // 加入列
    const wrap = document.createElement('div'); // 按鈕容器
    wrap.className = 'cz-chips'; // 樣式
    for (const v of opt.values) { // 逐一產生選項按鈕
      const btn = document.createElement('button'); // 選項按鈕
      btn.type = 'button'; // 避免被當成表單送出
      if (opt.type === 'color') { // 顏色：圓形色票
        btn.className = 'cz-swatch'; // 樣式
        btn.style.background = hexStr(v); // 色票顏色
        btn.title = hexStr(v); // 滑過時顯示色碼
        btn.dataset.key = opt.key; // 記錄選項名稱
        btn.dataset.value = String(v); // 記錄色票數值
        btn.addEventListener('click', () => { btn.blur(); setPlayerOption(opt.key, v); refreshCustomizer(); }); // 點擊套用顏色
      } else if (opt.type === 'multi') { // 複選：開關型按鈕
        btn.className = 'cz-chip'; // 樣式
        btn.textContent = v[1]; // 按鈕文字
        btn.dataset.key = v[0]; // 記錄配飾名稱
        btn.addEventListener('click', () => { btn.blur(); setPlayerOption(v[0], !getPlayerConfig()[v[0]]); refreshCustomizer(); }); // 點擊切換開關
      } else { // 單選：文字按鈕
        btn.className = 'cz-chip'; // 樣式
        btn.textContent = v[1]; // 按鈕文字
        btn.dataset.key = opt.key; // 記錄選項名稱
        btn.dataset.value = v[0]; // 記錄選項代號
        btn.addEventListener('click', () => { btn.blur(); setPlayerOption(opt.key, v[0]); refreshCustomizer(); }); // 點擊套用選項
      } // 結束類型判斷
      wrap.appendChild(btn); // 加入容器
    } // 結束選項按鈕迴圈
    row.appendChild(wrap); // 加入列
    body.appendChild(row); // 加入內容
  } // 結束選項列迴圈
  czPanel.appendChild(body); // 加入面板

  const foot = document.createElement('div'); // 面板底部按鈕列
  foot.className = 'cz-foot'; // 樣式
  const rnd = document.createElement('button'); // 隨機搭配
  rnd.className = 'cz-chip'; // 樣式
  rnd.textContent = '隨機搭配'; // 文字
  rnd.addEventListener('click', () => { rnd.blur(); randomizePlayerConfig(); refreshCustomizer(); }); // 點擊隨機
  const rst = document.createElement('button'); // 還原預設
  rst.className = 'cz-chip'; // 樣式
  rst.textContent = '還原預設'; // 文字
  rst.addEventListener('click', () => { rst.blur(); resetPlayerConfig(); refreshCustomizer(); }); // 點擊還原
  foot.appendChild(rnd); // 加入隨機按鈕
  foot.appendChild(rst); // 加入還原按鈕
  czPanel.appendChild(foot); // 加入面板

  document.body.appendChild(czPanel); // 加入網頁
  refreshCustomizer(); // 依目前外觀標示已選項目
  syncCustomizerPanel(); // 依狀態顯示或隱藏面板
} // 結束 buildCustomizer

function refreshCustomizer() { // 依目前外觀標示哪些選項已被選取
  const cfg = getPlayerConfig(); // 目前外觀
  for (const btn of czPanel.querySelectorAll('button[data-key]')) { // 逐一檢查選項按鈕
    const key = btn.dataset.key; // 選項名稱
    let on = false; // 是否被選取
    if (btn.dataset.value === undefined) on = !!cfg[key]; // 複選：看開關
    else if (btn.classList.contains('cz-swatch')) on = String(cfg[key]) === btn.dataset.value; // 顏色：比對數值
    else on = String(cfg[key]) === btn.dataset.value; // 單選：比對代號
    btn.classList.toggle('active', on); // 套用選取樣式
  } // 結束按鈕迴圈
} // 結束 refreshCustomizer

function syncCustomizerPanel() { // 依 customizerOpen 顯示或隱藏面板（scene.js 會呼叫）
  if (!czPanel) return; // 面板還沒建立就略過
  czPanel.classList.toggle('hidden', !customizerOpen); // 開啟時顯示面板
  czOpenBtn.classList.toggle('hidden', customizerOpen); // 開啟時隱藏「換裝」按鈕
} // 結束 syncCustomizerPanel