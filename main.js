/**
 * シムちくわシティ 〜ネットワーク遅延＆待ち行列の街づくりラボ〜 (main.js)
 * シムシティ（左ツールパレット＋右RCI3本メーター） × アクトレイザー（上空設計⇄地上降臨） × クロノ・トリガー（シームレス戦）
 */

const PASSCODE = '上空で街を設計し地上で渋滞とバグを直したちくわ市長';
const sound = new LegoSoundEngine();
let toraModal = null;
let examModal = null;
let simWorldMap = null;
let simPartner = null;
let groundActive = false;

const TOOL_SPRITES = {
    router: 'tower',
    server: 'server',
    shop: 'shop',
    fw: 'castle'
};

const FIXED_SPRITES = {
    0: 'house',
    5: 'school',
    18: 'office',
    23: 'shop'
};

const SIM_MAP_GRID = [
    '~~............~~',
    '~.-++++++++++-.~',
    '~.|..........|.~',
    '~.|..........|.~',
    '~-+----------+-~',
    '~.|..........|.~',
    '~.|..........|.~',
    '~.|..........|.~',
    '~.-++++++++++-.~',
    '~~............~~'
];

const SIM_DECOS = [
    { col: 0, row: 1, sprite: 'palm' },
    { col: 15, row: 1, sprite: 'palm' },
    { col: 0, row: 8, sprite: 'kyomuhill' },
    { col: 15, row: 8, sprite: 'flower' }
];

const TOOLS = {
    router: { ico: '📡', label: 'ルータ', cost: 100, r: 28, c: 0, i: 6 },
    server: { ico: '🖥️', label: 'サーバー', cost: 150, r: 18, c: 24, i: 12 },
    shop:   { ico: '🏪', label: 'レジ窓口', cost: 120, r: 0, c: 32, i: 8 },
    fw:     { ico: '🛡️', label: 'FW防壁', cost: 100, r: 6, c: 0, i: 35 },
    erase:  { ico: '🚧', label: '撤去', cost: 0, r: 0, c: 0, i: 0 }
};

// 6×4 グリッド（24マス、固定ランドマーク4マス＋建築可能20マス）
const FIXED_TILES = {
    0: { ico: '🏠', label: '住宅街' },
    5: { ico: '🏫', label: '高校' },
    18: { ico: '🏢', label: 'データ局' },
    23: { ico: '🏪', label: '駅前店' }
};

let selectedTool = 'router';
let budget = 500;
let grid = Array(24).fill(null);
let skyCleared = false;
let groundStep = 0;

const GROUND_BATTLES = [
    {
        title: '緊急バグ①：コンビニ駅前店のレジ大行列（待ち行列モデル）',
        prompt: '駅前コンビニに<strong>1分あたり6人</strong>の客が到着する。レジ1窓口の処理能力が<strong>1分あたり4人</strong>のとき、行列が際限なく伸び続けるのを防ぐために最低必要なレジ窓口数は？',
        visual: '<table style="width:100%; max-width:360px; margin:0 auto; border-collapse:collapse; font-size:0.8rem; text-align:center;"><tr style="background:#17344D; color:#FACC15;"><th style="border:1px solid #335D80; padding:4px;">到着率 λ</th><th style="border:1px solid #335D80;">1窓口の処理率 μ</th><th style="border:1px solid #335D80;">行列安定の条件</th></tr><tr><td style="border:1px solid #335D80; padding:4px;">6人 / 分</td><td style="border:1px solid #335D80;">4人 / 分</td><td style="border:1px solid #335D80; color:#86EFAC;">総処理率 ＞ 到着率</td></tr></table>',
        opts: ['2窓口（総処理 8人/分 > 6人/分）', '1窓口（4人/分でも時間が経てば解消）', '3窓口（1窓口で2人しか処理できないため）', '0窓口（自動販売機だけにする）'],
        ans: 0,
        exp: '1窓口だと 4人/分 < 6人/分 で毎分2人ずつ行列が爆発！2窓口に増やせば総処理率 8人/分 > 6人/分 となり待ち行列が安定するちく！'
    },
    {
        title: '緊急バグ②：基幹ルータ障害とパケット交換の強み',
        prompt: 'ちくわシティ中央のルータが1台故障した！それでも通信を止めずに別ルートへ自動で迂回できる通信方式と、その理由の正しい組は？',
        visual: '<svg viewBox="0 0 280 82" style="max-width:280px; width:100%; height:auto; background:#08121B; border:1px solid #335D80; border-radius:8px;"><circle cx="40" cy="41" r="14" fill="#17344D" stroke="#22D3EE"/><text x="40" y="45" text-anchor="middle" fill="#FFF" font-size="10">送信</text><circle cx="140" cy="22" r="12" fill="#4C1D2A" stroke="#FB7185"/><text x="140" y="26" text-anchor="middle" fill="#FECDD3" font-size="9">故障</text><circle cx="140" cy="62" r="12" fill="#10B981" stroke="#A7F3D0"/><text x="140" y="66" text-anchor="middle" fill="#06141F" font-size="9" font-weight="bold">迂回</text><circle cx="240" cy="41" r="14" fill="#17344D" stroke="#22D3EE"/><text x="240" y="45" text-anchor="middle" fill="#FFF" font-size="10">受信</text><line x1="54" y1="36" x2="128" y2="24" stroke="#FB7185" stroke-dasharray="3 2"/><line x1="54" y1="46" x2="128" y2="60" stroke="#10B981" stroke-width="2.5"/><line x1="152" y1="60" x2="226" y2="46" stroke="#10B981" stroke-width="2.5"/></svg>',
        opts: [
            'パケット交換方式：小包のヘッダに宛先が書かれておりルータが空き経路へ迂回できる',
            '回線交換方式：1本の専用線を占有するため障害が起きても自動で別回線に飛ぶ',
            'パケット交換方式：データを分割せず1塊のまま送るため必ず最速で届く',
            '回線交換方式：すべてのデータをヘッダなしで送信するため安全である'
        ],
        ans: 0,
        exp: 'パケット交換はデータをヘッダ付き小包に分割し、各ルータが宛先IPを見て障害経路を自動で迂回できるため、インターネットの耐障害性を支えている！'
    },
    {
        title: '緊急バグ③：市民アンケート集計の外れ値バグ！',
        prompt: 'ちくわシティの通信速度調査（5地点：<code>45, 50, 52, 53, 950</code> Mbps）で、1地点だけ計測機器の異常値（950）が混入した。このとき<strong>異常値の影響を受けにくい代表値（中央値）</strong>は？',
        visual: '<table style="width:100%; max-width:340px; margin:0 auto; border-collapse:collapse; font-size:0.8rem; text-align:center;"><tr style="background:#17344D; color:#FACC15;"><th style="border:1px solid #335D80; padding:4px;">地点1</th><th style="border:1px solid #335D80;">地点2</th><th style="border:1px solid #335D80;">地点3</th><th style="border:1px solid #335D80;">地点4</th><th style="border:1px solid #335D80; color:#FB7185;">地点5(外れ値)</th></tr><tr class="mono"><td style="border:1px solid #335D80; padding:4px;">45</td><td style="border:1px solid #335D80;">50</td><td style="border:1px solid #335D80; color:#86EFAC; font-weight:900;">52</td><td style="border:1px solid #335D80;">53</td><td style="border:1px solid #335D80; color:#FB7185;">950</td></tr></table>',
        opts: ['52 Mbps（中央値：平均値230より実態に近い！）', '230 Mbps（平均値：外れ値に強く引っ張られる）', '905 Mbps（最大値−最小値の範囲）', '950 Mbps（最頻値）'],
        ans: 0,
        exp: '平均値は (45+50+52+53+950)÷5 = 230 と大暴走するが、小さい順に並べたど真ん中（中央値）は <strong>52 Mbps</strong> で外れ値の影響をほとんど受けない！'
    }
];

function focusSimPhase(mode) {
    sound.playClick();
    const skyTab = document.getElementById('tab-sim-sky');
    const grTab = document.getElementById('tab-sim-ground');
    if (skyTab) skyTab.classList.toggle('active', mode === 'sky');
    if (grTab) grTab.classList.toggle('active', mode === 'ground');
    if (mode === 'ground' && skyCleared && !groundActive) {
        startGroundBattle();
    }
}

function showScreen(id) {
    document.querySelectorAll('.screen').forEach(el => el.classList.remove('active'));
    const el = document.getElementById(id);
    if (el) el.classList.add('active');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (simWorldMap) simWorldMap.render();
}

function initSimWorld() {
    if (!window.LegoPixelWorld) return;
    if (!simWorldMap) {
        simWorldMap = LegoPixelWorld.createWorldCanvas('sim-world-canvas', {
            biome: 'island',
            cols: 16,
            rows: 10,
            tile: 40,
            frame: 14,
            grid: SIM_MAP_GRID,
            decorations: SIM_DECOS,
            bannerText: 'W1: ちくわアイランド (空きマスをタップで建設)',
            onCellClick: (cell) => {
                if (typeof cell.idx === 'number') clickTile(cell.idx);
            }
        });
    }
    if (!simPartner) {
        simPartner = LegoPixelWorld.bindInlinePartner({
            canvasId: 'sim-partner-cv',
            petBtnId: 'sim-partner-pet',
            msgElId: 'advisor-msg',
            subElId: 'sim-partner-sub',
            charKey: 'chikuwa',
            storageKey: 'sim_chikuwa_hearts_v1',
            quotes: [
                'ちくわの穴のようにパケットもスイスイ通すちく〜！',
                'なでなで感謝ちく！予算500GでRCI全部80%目指すちく！',
                'ルータ(R)・コンビニ(C)・FW(I)のバランスが命だぞちく！'
            ],
            soundGetter: () => sound
        });
    }
}

function syncSimWorldCanvas(r, c, i, builtCnt) {
    if (!simWorldMap) return;
    const cells = [];
    for (let idx = 0; idx < 24; idx++) {
        const gx = idx % 6;
        const gy = Math.floor(idx / 6);
        const col = 2 + gx * 2;
        const row = 1 + gy * 2;
        const fixed = FIXED_TILES[idx];
        const builtKey = grid[idx];

        let sprite = null;
        let label = '';
        let badge = '';
        let badgeColor = '#7DD3FC';
        let borderColor = 'rgba(255, 255, 255, 0.28)';
        let bgTint = 'rgba(15, 23, 42, 0.16)';
        let labelColor = '#F8FAFC';

        if (fixed) {
            sprite = FIXED_SPRITES[idx] || 'house';
            label = fixed.label;
            badge = '固定';
            badgeColor = '#FEF08A';
            borderColor = 'rgba(250, 204, 21, 0.65)';
            bgTint = 'rgba(250, 204, 21, 0.1)';
        } else if (builtKey) {
            sprite = TOOL_SPRITES[builtKey] || 'tower';
            label = TOOLS[builtKey].label;
            badge = TOOLS[builtKey].cost + 'G';
            badgeColor = '#86EFAC';
            borderColor = '#22D3EE';
            bgTint = 'rgba(34, 211, 238, 0.16)';
        } else {
            label = '空き地';
            labelColor = 'rgba(226, 232, 240, 0.65)';
        }

        cells.push({
            idx,
            col,
            row,
            colSpan: 2,
            rowSpan: 2,
            scale: 4,
            sprite,
            label,
            labelColor,
            badge,
            badgeColor,
            borderColor,
            bgTint,
            bob: Boolean(builtKey)
        });
    }

    const actors = [
        { id: 'mayor', sprite: 'chikuwa', col: 1, row: 4, targetCol: 1, targetRow: 4, scale: 2, bubble: groundActive ? '緊急戦!' : '市長' },
        { id: 'engineer', sprite: 'banana', col: 14, row: 4, targetCol: 14, targetRow: 4, scale: 2 }
    ];
    if (r >= 60) {
        actors.push({ id: 'pkt1', sprite: 'packet', col: 3 + (builtCnt % 8), row: 4, targetCol: 12, targetRow: 4, scale: 2 });
    }
    if (c >= 60) {
        actors.push({ id: 'car1', sprite: 'truck', col: 5, row: 8, targetCol: 11, targetRow: 8, scale: 2 });
    }
    if (groundActive) {
        actors.push({ id: 'boss', sprite: 'bug_king', col: 7, row: 3, targetCol: 7, targetRow: 3, scale: 3, bubble: 'ﾊﾞｸﾞ!' });
    }

    const streams = [];
    if (r >= 60) {
        streams.push({ fromCol: 2, fromRow: 1, toCol: 13, toRow: 1, color: '#22D3EE' });
        streams.push({ fromCol: 2, fromRow: 7, toCol: 13, toRow: 7, color: '#FACC15' });
    }

    simWorldMap.setConfig({
        biome: groundActive ? 'network' : 'island',
        cells,
        actors,
        streams,
        preserveActors: true,
        bannerText: groundActive
            ? `W2: 地上バグ迎撃戦 (${groundStep + 1}/${GROUND_BATTLES.length})`
            : `W1: ちくわアイランド (R:${r}% C:${c}% I:${i}%)`
    });
}

function startCity() {
    sound.playSuccess();
    resetCityGrid();
    showScreen('screen-play');
}

function restartAll() {
    sound.playClick();
    resetCityGrid();
    showScreen('screen-title');
}

function selectTool(toolKey) {
    sound.playClick();
    selectedTool = toolKey;
    document.querySelectorAll('.pal-btn').forEach(b => {
        b.classList.toggle('active', b.dataset.tool === toolKey);
    });
}

function resetCityGrid() {
    budget = 500;
    grid = Array(24).fill(null);
    skyCleared = false;
    groundActive = false;
    groundStep = 0;
    const gb = document.getElementById('ground-battle-box');
    const db = document.getElementById('descend-bar');
    if (gb) gb.style.display = 'none';
    if (db) db.style.display = 'none';
    const ph = document.getElementById('sim-phase-pill');
    if (ph) ph.textContent = 'SIM-CHIKUWA W1 // SKY DESIGN';
    const skyTab = document.getElementById('tab-sim-sky');
    const grTab = document.getElementById('tab-sim-ground');
    if (skyTab) skyTab.classList.add('active');
    if (grTab) grTab.classList.remove('active');
    renderCity();
}

function clickTile(idx) {
    if (FIXED_TILES[idx]) return;
    const cur = grid[idx];
    const msg = document.getElementById('advisor-msg');

    if (selectedTool === 'erase') {
        if (!cur) return;
        budget += TOOLS[cur].cost;
        grid[idx] = null;
        sound.playClick();
        if (msg) msg.textContent = `🚧 ${TOOLS[cur].label}を撤去して ${TOOLS[cur].cost}G を予算へ戻したバナ！`;
    } else {
        const spec = TOOLS[selectedTool];
        if (cur) {
            sound.playHarisen();
            if (msg) msg.textContent = '⚠️ すでに施設が建ってるバナ！撤去ツールで消すか別の空き地をタップして！';
            return;
        }
        if (budget < spec.cost) {
            sound.playHarisen();
            if (msg) msg.textContent = `⚠️ 予算不足（あと ${spec.cost - budget}G 足りない）バナ！不要な施設を撤去してやりくりしよう！`;
            return;
        }
        budget -= spec.cost;
        grid[idx] = selectedTool;
        sound.playLightOn();
        if (msg) msg.textContent = `✨ ${spec.ico} ${spec.label}を建設！右のRCIメーターがリアルタイム上昇したぞ！`;
    }
    renderCity();
}

function renderCity() {
    let r = 30, c = 25, i = 20;
    let builtCnt = 0;
    grid.forEach(k => {
        if (!k) return;
        builtCnt++;
        r += TOOLS[k].r;
        c += TOOLS[k].c;
        i += TOOLS[k].i;
    });
    r = Math.min(100, r);
    c = Math.min(100, c);
    i = Math.min(100, i);

    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setTxt('sim-budget', String(budget));
    setTxt('sim-pop', (1200 + builtCnt * 650 + (r + c + i) * 12).toLocaleString());
    setTxt('rci-r-val', `${r}%`);
    setTxt('rci-c-val', `${c}%`);
    setTxt('rci-i-val', `${i}%`);
    setTxt('hud-slot-r-v', `${r}%`);
    setTxt('hud-slot-c-v', `${c}%`);
    setTxt('hud-slot-i-v', `${i}%`);
    setTxt('hud-built-cnt', `建設 ${builtCnt} / 20`);

    const avg = Math.round((r + c + i) / 3);
    const filledDiamonds = Math.min(5, Math.floor(avg / 20));
    setTxt('hud-rci-diamonds', '◆'.repeat(filledDiamonds) + '◇'.repeat(5 - filledDiamonds) + (r >= 80 && c >= 80 && i >= 80 ? ' READY!' : ' NEED 80%'));
    setTxt('hud-rci-avg', `AVG ${avg}%`);
    setTxt('tab-rci-badge', `${avg}%`);

    const toggleLit = (id, ok) => { const el = document.getElementById(id); if (el) el.classList.toggle('lit', ok); };
    toggleLit('hud-slot-r', r >= 80);
    toggleLit('hud-slot-c', c >= 80);
    toggleLit('hud-slot-i', i >= 80);

    syncSimWorldCanvas(r, c, i, builtCnt);

    const setH = (id, v) => { const el = document.getElementById(id); if (el) el.style.height = `${v}%`; };
    setH('rci-r-fill', r);
    setH('rci-c-fill', c);
    setH('rci-i-fill', i);

    const det = document.getElementById('rci-detail');
    if (det) {
        det.innerHTML = `
            <div>通信遅延：<strong>${Math.max(4, 110 - r)} ms</strong></div>
            <div>平均待ち：<strong>${Math.max(0.5, ((100 - c) / 14)).toFixed(1)} 分</strong></div>
            <div>防壁強度：<strong>${i >= 80 ? '鉄壁 🟢' : '警戒 🟡'}</strong></div>
        `;
    }

    const wrap = document.getElementById('city-grid');
    if (wrap) {
        wrap.innerHTML = '';
        for (let idx = 0; idx < 24; idx++) {
            const btn = document.createElement('button');
            btn.type = 'button';
            if (FIXED_TILES[idx]) {
                btn.className = 'city-tile fixed-road';
                btn.innerHTML = `<span class="tile-ico">${FIXED_TILES[idx].ico}</span><span class="tile-lbl">${FIXED_TILES[idx].label}</span>`;
            } else if (grid[idx]) {
                const sp = TOOLS[grid[idx]];
                btn.className = 'city-tile built';
                btn.innerHTML = `<span class="tile-ico">${sp.ico}</span><span class="tile-lbl">${sp.label}</span>`;
                btn.addEventListener('click', () => clickTile(idx));
            } else {
                btn.className = 'city-tile';
                btn.innerHTML = '<span class="tile-ico" style="opacity:0.25;">＋</span><span class="tile-lbl" style="color:#64748B;">空き地</span>';
                btn.addEventListener('click', () => clickTile(idx));
            }
            wrap.appendChild(btn);
        }
    }

    if (r >= 80 && c >= 80 && i >= 80 && !skyCleared) {
        skyCleared = true;
        sound.playSuccess();
        const db = document.getElementById('descend-bar');
        if (db) db.style.display = 'flex';
        const msg = document.getElementById('advisor-msg');
        if (msg) msg.innerHTML = '🎉 <strong>RCI全指標80%突破！</strong>下の「⚔️ 地上へ降臨する」ボタンで街のバグをシームレス撃破しよう！';
    }
}

function startGroundBattle() {
    sound.playAlert();
    groundActive = true;
    groundStep = 0;
    const db = document.getElementById('descend-bar');
    const gb = document.getElementById('ground-battle-box');
    const ph = document.getElementById('sim-phase-pill');
    const skyTab = document.getElementById('tab-sim-sky');
    const grTab = document.getElementById('tab-sim-ground');
    if (db) db.style.display = 'none';
    if (gb) gb.style.display = 'block';
    if (ph) ph.textContent = 'SIM-CHIKUWA W2 // GROUND BATTLE';
    if (skyTab) skyTab.classList.remove('active');
    if (grTab) grTab.classList.add('active');
    renderGroundBattle();
    renderCity();
}

function renderGroundBattle() {
    const q = GROUND_BATTLES[groundStep];
    if (!q) {
        showClearScreen();
        return;
    }
    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setTxt('gb-stage-badge', `⚔️ 地上緊急対応 ${groundStep + 1} / ${GROUND_BATTLES.length}`);
    setTxt('tab-ground-badge', `${groundStep}/${GROUND_BATTLES.length}`);
    setTxt('gb-title', q.title);
    const pr = document.getElementById('gb-prompt');
    const vis = document.getElementById('gb-visual');
    const opts = document.getElementById('gb-opts');
    const fb = document.getElementById('gb-fb');
    if (pr) pr.innerHTML = q.prompt;
    if (vis) vis.innerHTML = q.visual;
    if (fb) fb.textContent = '';

    if (opts) {
        opts.innerHTML = '';
        q.opts.forEach((txt, idx) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'gb-opt-btn';
            b.textContent = `${idx + 1}. ${txt}`;
            b.addEventListener('click', () => {
                if (idx === q.ans) {
                    sound.playSuccess();
                    b.classList.add('ok');
                    opts.querySelectorAll('button').forEach(x => { x.disabled = true; });
                    if (fb) fb.innerHTML = `<span style="color:#10B981;">✅ バグ撃破！${q.exp}</span><div style="margin-top:8px;"><button type="button" class="btn-descend lego-pulse-guide" onclick="nextGroundBattle()">${groundStep + 1 >= GROUND_BATTLES.length ? '👑 メガシティ認定へ！' : '▶ 次のバグ迎撃へ！'}</button></div>`;
                } else {
                    sound.playHarisen();
                    b.classList.add('ng');
                    if (fb) fb.innerHTML = '<span style="color:#FB7185;">❌ 違う対策だ！表や図の数値をもう一度見直してね（電卓も使ってOK！）。</span>';
                }
            });
            opts.appendChild(b);
        });
    }
}

function nextGroundBattle() {
    sound.playClick();
    groundStep += 1;
    renderGroundBattle();
}

function showClearScreen() {
    sound.playFanfare();
    showScreen('screen-clear');
    LegoUI.mountPasscodeBox('passcode-slot', PASSCODE, sound, {
        badges: ['★'],
        badgeDefs: [{ icon: '★', label: '上空設計＆地上3連撃破', earned: true }]
    });
}

function openCramPoster() {
    LegoUI.openCramCardModal({
        unitTitle: 'シムちくわシティ 直前カンペ',
        subtitle: '第5章NW × 第6章待ち行列・統計',
        mascotSrc: './hero_sim.jpg',
        mascotQuote: '待ち行列は処理率＞到着率！パケットは迂回！外れ値は中央値ちく！',
        passcode: PASSCODE,
        rank: 'SSS',
        soundEngine: sound,
        formulas: [
            { head: '① 待ち行列の安定条件', body: '窓口の総処理能力（窓口数 × μ）が到着率 λ を上回らないと行列が際限なく伸びる！' },
            { head: '② パケット交換と迂回制御', body: 'ヘッダ付き小包に分割して送信。ルータが障害箇所を避けて空きルートへ自動迂回！' },
            { head: '③ ネットワーク保護（FW）', body: 'ファイアウォールはIP・ポート番号等で不正通信を遮断。WAFはWebアプリ層を防御！' },
            { head: '④ 外れ値と代表値の選択', body: '極端な異常値が混ざると平均値は壊れるが、中央値と四分位範囲は影響を受けにくい！' }
        ]
    });
}

function toggleAudio() {
    const btn = document.getElementById('btn-audio');
    sound.toggleMute(btn, 'main');
}

const EXAM_QUESTIONS = [
    {
        title: '問1：待ち行列の窓口増設と待ち時間（表読取）',
        text: `下表の来店スケジュールで、レジ処理に<strong>1人あたり4分</strong>かかる店を考える。レジが<strong>1台</strong>のとき、3人目の客（到着時刻 5分）の<strong>待ち時間</strong>は何分か？
               <table style="width:100%; border-collapse:collapse; margin:6px 0; font-size:0.78rem; text-align:center;">
                 <tr style="background:#17344D; color:#FACC15;"><th style="border:1px solid #335D80; padding:4px;">客</th><th style="border:1px solid #335D80;">1人目</th><th style="border:1px solid #335D80;">2人目</th><th style="border:1px solid #335D80;">3人目</th></tr>
                 <tr><td style="border:1px solid #335D80; padding:4px;">到着時刻</td><td style="border:1px solid #335D80;">0分</td><td style="border:1px solid #335D80;">2分</td><td style="border:1px solid #335D80;">5分</td></tr>
               </table>`,
        opts: ['3分（処理開始8分 − 到着5分）', '0分（すぐ処理開始）', '5分', '7分'],
        ans: 0,
        exp: '1人目：0〜4分。2人目：到着2分だが前が4分まで使用中なので4〜8分。3人目：到着5分、開始8分なので待ち時間 ＝ 8 − 5 ＝ 3分！'
    },
    {
        title: '問2：帯域幅とファイル転送時間（電卓OK）',
        text: `実効速度 <strong>40 Mbps</strong> の回線で、サイズ <strong>25 MB</strong> の街の地図データをダウンロードするのにかかる時間は何秒か？（1B ＝ 8bit）`,
        opts: ['5秒', '0.625秒', '1.6秒', '20秒'],
        ans: 0,
        exp: '25 MB ＝ 25 × 8 ＝ 200 Mbit。200 Mbit ÷ 40 Mbps ＝ 5秒！B→bit の ×8 を忘れるな！'
    },
    {
        title: '問3：パケット交換と回線交換の比較',
        text: `多数の端末が同時にインターネットを利用する都市ネットワークで、<strong>パケット交換方式</strong>が採用される最大の利点はどれか？`,
        opts: [
            '1本の回線を複数人で効率よく共有でき、途中のルータ故障時も別経路へ迂回できる',
            '通信開始から終了まで1本の専用回線を独占できるため、他人の通信と一切混ざらない',
            'ヘッダ情報を付ける必要がないため、データ量が必ず元のサイズより小さくなる',
            '送信順序が必ず保証されるため、受信側での並べ替え処理が一切不要である'
        ],
        ans: 0,
        exp: 'パケット交換は回線の共有効率と耐障害性（迂回）が最大の強み！受信側ではヘッダの順番番号を見て再構築する。'
    },
    {
        title: '問4：ファイアウォールとサーバー負荷分散',
        text: `都市のWebサービスへ大量の不正アクセスが集中している。通信の送信元IPやポート番号をもとに不正パケットを遮断する仕組みは？`,
        opts: ['ファイアウォール（パケットフィルタリング）', 'DNS（名前解決）', 'DHCP（IP自動割り当て）', 'NTP（時刻同期）'],
        ans: 0,
        exp: 'IPアドレスやポート番号のルールに基づき通過・遮断を制御するのがファイアウォール！'
    },
    {
        title: '問5：トレードオフと最適化（RCIバランス）',
        text: `限られた予算500Gで「通信遅延の低減」と「レジ行列の短縮」を両立させるときのように、一方を重視すると他方が不足する関係（あちらを立てればこちらが立たず）を何と呼ぶか？`,
        opts: ['トレードオフ', 'エコーチェンバー', 'デジタルデバイド', 'プロトコル'],
        ans: 0,
        exp: '予算や資源の制約のもとで複数指標が相反する関係を「トレードオフ」と呼び、シミュレーションで最適解を探る！'
    },
    {
        title: '問6：外れ値を含むデータと代表値（表読取）',
        text: `ある5日間の街のアクセス数（単位：千件）が <code>10, 12, 13, 15, 200</code> であった。このとき「平均値」と「中央値」の差はいくつか？`,
        opts: ['37（平均50 − 中央値13）', '0（平均も中央値も同じ）', '13（平均26 − 中央値13）', '187（最大200 − 中央値13）'],
        ans: 0,
        exp: '平均値 ＝ (10+12+13+15+200) ÷ 5 ＝ 250 ÷ 5 ＝ 50。中央値 ＝ 13。差は 50 − 13 ＝ 37！'
    }
];

document.addEventListener('DOMContentLoaded', () => {
    toraModal = LegoUI.createToraModal({
        modalId: 'tora-modal',
        title: '📘 シムちくわシティ 虎の巻（NW×待ち行列×統計）',
        soundEngine: sound,
        tabs: [
            {
                label: '📡 ネットワーク＆FW',
                html: `<ul style="line-height:1.8; padding-left:18px;">
                    <li><strong>パケット交換</strong>：小包分割＋ヘッダ宛先により回線共有＆障害時自動迂回！</li>
                    <li><strong>転送時間(秒)</strong>：<code>ファイル(MB) × 8 ÷ 回線速度(Mbps)</code></li>
                    <li><strong>ファイアウォール</strong>：IP・ポート番号で不正通信を遮断！</li>
                </ul>`
            },
            {
                label: '🏪 待ち行列＆統計',
                html: `<ul style="line-height:1.8; padding-left:18px;">
                    <li><strong>待ち行列安定条件</strong>：総処理能力（窓口数×処理率μ）＞ 到着率λ</li>
                    <li><strong>待ち時間</strong>：処理開始時刻 − 到着時刻</li>
                    <li><strong>外れ値対策</strong>：平均値は暴走するが、<strong>中央値・四分位範囲</strong>は頑健！</li>
                </ul>`
            }
        ]
    });
    examModal = LegoUI.createMiniExamModal({
        modalId: 'exam-modal',
        title: '📝 シムちくわシティ 共通テスト実戦演習（図表付き6問）',
        questions: EXAM_QUESTIONS,
        soundEngine: sound
    });
    initSimWorld();
    renderCity();
});
