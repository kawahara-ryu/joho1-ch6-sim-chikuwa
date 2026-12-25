/**
 * シムちくわシティ 〜ネットワーク遅延＆待ち行列の街づくりラボ〜 (main.js) v2.0
 *  - 迷いゼロSOSガイド＆金枠おすすめマス誘導
 *  - 隣接シナジー＆冗長化判定（どこに置くかで効果と光ファイバー網が激変）
 *  - ▶️ 1日稼働テスト（朝🌅通信 → 夕🌇コンビニ行列 → 夜🌙サイバー防御）
 *  - あなたの街の実測データ連動トラブル迎撃戦（教科書「図6」2段グラフSVG搭載）
 *  - 残予算＆快適度マイ都市SSS〜S認定カルテ
 */

const PASSCODE = '上空で街を設計し地上で渋滞とバグを直したちくわ市長';
const INITIAL_BUDGET = 600;
const sound = new LegoSoundEngine();
let toraModal = null;
let examModal = null;
let simWorldMap = null;
let simPartner = null;
let groundActive = false;
let daySimTimers = [];
let activeDayPhase = null; // null | 'morning' | 'evening' | 'night'
let lastCityEval = null;
let dynamicGroundBattles = [];
let failedRouterIdx = -1;

const TOOLS = {
    router: { ico: '📡', label: 'ルータ', cost: 100, r: 18, c: 0, i: 4 },
    server: { ico: '🖥️', label: 'サーバー', cost: 150, r: 14, c: 18, i: 8 },
    shop:   { ico: '🏪', label: 'レジ窓口', cost: 120, r: 0, c: 22, i: 4 },
    fw:     { ico: '🛡️', label: 'FW防壁', cost: 100, r: 4, c: 0, i: 18 },
    erase:  { ico: '🚧', label: '撤去', cost: 0, r: 0, c: 0, i: 0 }
};

// 6×4 グリッド（24マス、固定ランドマーク4マス＋建築可能20マス）
const FIXED_TILES = {
    0:  { ico: '🏠', label: '住宅街', sprite: 'house' },
    5:  { ico: '🏫', label: '高校', sprite: 'school' },
    18: { ico: '🏢', label: 'データ局', sprite: 'office' },
    23: { ico: '🏪', label: '駅前店', sprite: 'shop' }
};

const TOOL_SPRITES = {
    router: 'tower',
    server: 'server',
    shop: 'shop',
    fw: 'castle'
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

let selectedTool = 'router';
let budget = INITIAL_BUDGET;
let grid = Array(24).fill(null);
let skyCleared = false;
let groundStep = 0;

function idxToXY(idx) {
    return { x: idx % 6, y: Math.floor(idx / 6) };
}

function manhattan(a, b) {
    const pa = idxToXY(a);
    const pb = idxToXY(b);
    return Math.abs(pa.x - pb.x) + Math.abs(pa.y - pb.y);
}

function cellCenterColRow(idx) {
    const p = idxToXY(idx);
    return { col: 2 + p.x * 2 + 0.5, row: 1 + p.y * 2 + 0.5 };
}

/**
 * 現在の都市配置をリアルタイム解析（隣接シナジー・冗長化・光回線・SOSガイド）
 */
function evaluateCity() {
    let r = 30, c = 25, i = 20;
    let builtCnt = 0;
    let synergyCount = 0;
    const cellNotes = {};
    const routerIdxs = [];
    const shopIdxs = [];
    const fwIdxs = [];
    const serverIdxs = [];

    grid.forEach((k, idx) => {
        if (!k) return;
        builtCnt++;
        if (k === 'router') routerIdxs.push(idx);
        else if (k === 'shop') shopIdxs.push(idx);
        else if (k === 'fw') fwIdxs.push(idx);
        else if (k === 'server') serverIdxs.push(idx);
    });

    grid.forEach((k, idx) => {
        if (!k) return;
        const { x, y } = idxToXY(idx);
        let dr = TOOLS[k].r, dc = TOOLS[k].c, di = TOOLS[k].i;
        let note = null;

        if (k === 'router') {
            const onTrunk = (y <= 1) || (x <= 3 && y <= 2);
            if (onTrunk) {
                dr += 12;
                synergyCount++;
                note = { text: '✨幹線+30', bg: '#0284C7', shield: false };
            } else {
                note = { text: '📡設置+18', bg: '#334155', shield: false };
            }
        } else if (k === 'shop') {
            const nearDemand = manhattan(idx, 23) <= 2 || manhattan(idx, 5) <= 2 || manhattan(idx, 0) <= 2;
            if (nearDemand) {
                dc += 16;
                synergyCount++;
                note = { text: '✨分散+38', bg: '#059669', shield: false };
            } else {
                note = { text: '🏪設置+22', bg: '#334155', shield: false };
            }
        } else if (k === 'fw') {
            const protectTargets = [18, ...serverIdxs];
            const nearCore = protectTargets.some(t => manhattan(idx, t) === 1);
            if (nearCore) {
                di += 28;
                synergyCount++;
                note = { text: '🛡️鉄壁+46', bg: '#0891B2', shield: true };
            } else {
                note = { text: '⚠️局から遠い', bg: '#B45309', shield: false };
            }
        } else if (k === 'server') {
            const nearData = manhattan(idx, 18) === 1;
            const nearRouter = routerIdxs.some(ri => manhattan(idx, ri) === 1);
            if (nearData) {
                dc += 12; di += 10;
                synergyCount++;
                note = { text: '⚡DB分散', bg: '#7C3AED', shield: false };
            } else if (nearRouter) {
                dr += 12; dc += 8;
                synergyCount++;
                note = { text: '⚡高速ｷｬｯｼｭ', bg: '#0284C7', shield: false };
            } else {
                note = { text: '🖥️稼働中', bg: '#334155', shield: false };
            }
        }
        r += dr; c += dc; i += di;
        cellNotes[idx] = note;
    });

    // 冗長化ボーナス：ルータ2台以上が異なる行または列に分散
    let hasRedundancy = false;
    if (routerIdxs.length >= 2) {
        const xs = new Set(routerIdxs.map(id => idxToXY(id).x));
        const ys = new Set(routerIdxs.map(id => idxToXY(id).y));
        if (xs.size >= 2 && ys.size >= 2) {
            hasRedundancy = true;
            r += 12;
            i += 8;
            synergyCount++;
        } else if (routerIdxs.length >= 2) {
            r += 6;
        }
    }

    r = Math.min(100, r);
    c = Math.min(100, c);
    i = Math.min(100, i);

    // FW保護対象判定
    const dataProtected = fwIdxs.some(fi => manhattan(fi, 18) === 1);
    const protectedServers = new Set(serverIdxs.filter(si => fwIdxs.some(fi => manhattan(fi, si) === 1)));

    // 開通光ファイバー線
    const streams = [];
    const cHome = cellCenterColRow(0);
    const cSchool = cellCenterColRow(5);
    const cData = cellCenterColRow(18);
    routerIdxs.forEach((ri) => {
        const cr = cellCenterColRow(ri);
        streams.push({ fromCol: cHome.col, fromRow: cHome.row, toCol: cr.col, toRow: cr.row, color: '#22D3EE' });
        streams.push({ fromCol: cr.col, fromRow: cr.row, toCol: cSchool.col, toRow: cSchool.row, color: '#FACC15' });
        if (hasRedundancy) {
            streams.push({ fromCol: cr.col, fromRow: cr.row, toCol: cData.col, toRow: cData.row, color: '#38BDF8' });
        }
    });
    serverIdxs.forEach((si) => {
        const cs = cellCenterColRow(si);
        if (manhattan(si, 18) <= 2) {
            streams.push({ fromCol: cData.col, fromRow: cData.row, toCol: cs.col, toRow: cs.row, color: '#C084FC' });
        }
    });

    // STEPガイド＆点滅候補マス
    let stepGuide = '';
    let guideCandidates = [];
    if (r < 80) {
        guideCandidates = [2, 3, 7, 12].filter(id => !grid[id]);
        stepGuide = '🎯 <strong>STEP 1（通信Rを80%へ）</strong>：上の【📡ルータ】を選び、マップで金枠点滅中の空き地（幹線）をタップして光回線を繋ごう！';
    } else if (c < 80) {
        guideCandidates = [22, 17, 16, 11].filter(id => !grid[id]);
        stepGuide = '🎯 <strong>STEP 2（行列Cを80%へ）</strong>：駅前店が大行列！上の【🏪コンビニ窓口】か【🖥️サーバー】を駅前店・高校の近く（点滅マス）に建てよう！';
    } else if (i < 80) {
        guideCandidates = [12, 19, 13, 20].filter(id => !grid[id]);
        stepGuide = '🎯 <strong>STEP 3（保安Iを80%へ）</strong>：データ局が狙われている！【🛡️FW防壁】をデータ局のすぐ隣（点滅マス）に置いて防衛バリアを張ろう！';
    } else {
        stepGuide = '🎉 <strong>全指標80%突破！</strong>下の【▶️ 1日稼働テスト】で自分の街の動きを見るか、【⚔️ マイ都市トラブル迎撃戦】へ出撃しよう！';
    }

    const latencyMs = Math.max(6, 108 - r);
    const waitMin = Number(Math.max(0.4, (100 - c) / 14).toFixed(1));
    const shopUnits = 1 + shopIdxs.length + (serverIdxs.length > 0 ? 1 : 0);

    return {
        r, c, i, builtCnt, synergyCount, hasRedundancy,
        dataProtected, protectedServers, cellNotes, streams,
        stepGuide, guideCandidates,
        routerIdxs, shopIdxs, fwIdxs, serverIdxs,
        latencyMs, waitMin, shopUnits
    };
}

/**
 * 教科書「図6」完全準拠の2段グラフSVG生成器
 * (a) 上段：待ち行列のシミュレーション（緑＝待ち時間、白＝サービス時間）
 * (b) 下段：待ち行列の長さ（人）
 */
function buildQueueSimDualSVG({ arrivals, serviceSec, maxTime = 160, titleA = '(a) 待ち行列のシミュレーション', titleB = '(b) 待ち行列の長さ', maskRange = null }) {
    const startTimes = [];
    const endTimes = [];
    const waits = [];
    let prevEnd = 0;
    arrivals.forEach((arr, idx) => {
        const st = Math.max(arr, prevEnd);
        const en = st + serviceSec;
        startTimes.push(st);
        endTimes.push(en);
        waits.push(st - arr);
        prevEnd = en;
    });

    const W = 680;
    const ox = 56;
    const plotW = 592;
    const scaleX = (t) => ox + (t / maxTime) * plotW;

    // 縦線用イベント時刻集合
    const eventSet = new Set([0]);
    arrivals.forEach((a, idx) => {
        eventSet.add(a);
        eventSet.add(startTimes[idx]);
        eventSet.add(endTimes[idx]);
    });
    const events = Array.from(eventSet).sort((a, b) => a - b);

    // 上段(a)位置
    const aTop = 34;
    const rowH = 22;
    const aH = arrivals.length * rowH;
    const aBot = aTop + aH;

    // 下段(b)位置
    const bTop = aBot + 36;
    const maxQ = 3;
    const qRowH = 22;
    const bH = maxQ * qRowH;
    const bBot = bTop + bH;
    const H = bBot + 24;

    let svg = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="待ち行列シミュレーションの2段グラフ">`;
    svg += `<rect x="0" y="0" width="${W}" height="${H}" fill="#FFFDF7" rx="6"/>`;

    // 上段タイトル＆単位
    svg += `<text x="12" y="16" font-size="12" font-weight="bold" fill="#0F172A">${titleA}</text>`;
    svg += `<text x="${W - 14}" y="16" font-size="11" font-weight="bold" fill="#0F172A" text-anchor="end">時間(秒)</text>`;
    svg += `<text x="12" y="${aTop + 16}" font-size="11" font-weight="bold" fill="#0F172A">客</text>`;

    // 上段背景＆5秒方眼
    svg += `<rect x="${ox}" y="${aTop}" width="${plotW}" height="${aH}" fill="#FDE8BA" stroke="#475569" stroke-width="1"/>`;
    for (let t = 0; t <= maxTime; t += 5) {
        const x = scaleX(t);
        const isMajor = t % 10 === 0;
        svg += `<line x1="${x.toFixed(1)}" y1="${aTop}" x2="${x.toFixed(1)}" y2="${aBot}" stroke="${isMajor ? '#B48A5A' : '#E5C68D'}" stroke-width="${isMajor ? 0.9 : 0.5}"/>`;
        if (isMajor && t < maxTime) {
            svg += `<text x="${x.toFixed(1)}" y="${aTop - 4}" font-size="10" font-weight="bold" fill="#1E293B" text-anchor="middle">${t}</text>`;
        }
    }
    for (let r = 0; r <= arrivals.length; r++) {
        const y = aTop + r * rowH;
        svg += `<line x1="${ox}" y1="${y}" x2="${ox + plotW}" y2="${y}" stroke="#B48A5A" stroke-width="0.7"/>`;
        if (r < arrivals.length) {
            svg += `<text x="${ox - 12}" y="${y + 15}" font-size="11" font-weight="bold" fill="#0F172A" text-anchor="middle">${r + 1}</text>`;
        }
    }

    // 縦の点線ガイド（行列長変化点）
    events.forEach((t) => {
        if (t <= 0 || t >= maxTime) return;
        const x = scaleX(t).toFixed(1);
        svg += `<line x1="${x}" y1="${aBot}" x2="${x}" y2="${bTop}" stroke="#1E293B" stroke-width="1.2" stroke-dasharray="3 3"/>`;
    });

    // 上段バー描画（緑＝待ち時間、白＝サービス時間）
    arrivals.forEach((arr, r) => {
        const st = startTimes[r];
        const en = endTimes[r];
        const y = aTop + r * rowH + 2;
        const h = rowH - 4;
        if (st > arr) {
            const wx = scaleX(arr);
            const ww = Math.max(2, scaleX(st) - wx);
            svg += `<rect x="${wx.toFixed(1)}" y="${y}" width="${ww.toFixed(1)}" height="${h}" fill="#2E9E56" stroke="#14532D" stroke-width="1"/>`;
        }
        const sx = scaleX(st);
        const sw = Math.max(2, scaleX(en) - sx);
        svg += `<rect x="${sx.toFixed(1)}" y="${y}" width="${sw.toFixed(1)}" height="${h}" fill="#FFFFFF" stroke="#0F172A" stroke-width="1.2"/>`;
    });

    // 下段タイトル＆背景
    svg += `<text x="12" y="${bTop - 10}" font-size="12" font-weight="bold" fill="#0F172A">${titleB}</text>`;
    svg += `<text x="16" y="${bTop + 20}" font-size="10" font-weight="bold" fill="#0F172A">行</text>`;
    svg += `<text x="16" y="${bTop + 32}" font-size="10" font-weight="bold" fill="#0F172A">列</text>`;
    svg += `<text x="16" y="${bTop + 44}" font-size="10" font-weight="bold" fill="#0F172A">(人)</text>`;

    svg += `<rect x="${ox}" y="${bTop}" width="${plotW}" height="${bH}" fill="#FDE8BA" stroke="#475569" stroke-width="1"/>`;
    for (let t = 0; t <= maxTime; t += 5) {
        const x = scaleX(t);
        const isMajor = t % 10 === 0;
        svg += `<line x1="${x.toFixed(1)}" y1="${bTop}" x2="${x.toFixed(1)}" y2="${bBot}" stroke="${isMajor ? '#B48A5A' : '#E5C68D'}" stroke-width="${isMajor ? 0.9 : 0.5}"/>`;
        if (isMajor && t > 0 && t < maxTime) {
            svg += `<text x="${x.toFixed(1)}" y="${bBot + 13}" font-size="10" font-weight="bold" fill="#1E293B" text-anchor="middle">${t}</text>`;
        }
    }
    for (let q = 0; q <= maxQ; q++) {
        const y = bBot - q * qRowH;
        svg += `<line x1="${ox}" y1="${y}" x2="${ox + plotW}" y2="${y}" stroke="#B48A5A" stroke-width="0.7"/>`;
        svg += `<text x="${ox - 10}" y="${y + 4}" font-size="10" font-weight="bold" fill="#0F172A" text-anchor="end">${q}</text>`;
    }

    // 下段：時間区間ごとの待ち人数算出＆描画
    for (let ei = 0; ei < events.length - 1; ei++) {
        const t1 = events[ei];
        const t2 = events[ei + 1];
        const mid = (t1 + t2) / 2;
        let qLen = 0;
        arrivals.forEach((arr, idx) => {
            if (arr <= mid && mid < startTimes[idx]) qLen++;
        });
        if (qLen > 0) {
            const x1 = scaleX(t1);
            const w = scaleX(t2) - x1;
            const h = Math.min(maxQ, qLen) * qRowH;
            const y = bBot - h;
            svg += `<rect x="${x1.toFixed(1)}" y="${y}" width="${w.toFixed(1)}" height="${h}" fill="#2E9E56" stroke="#14532D" stroke-width="0.8"/>`;
        }
    }

    // 問題用マスク（【 ？ 】）
    if (maskRange && maskRange.length === 2) {
        const mx1 = scaleX(maskRange[0]);
        const mx2 = scaleX(maskRange[1]);
        const mw = mx2 - mx1;
        svg += `<rect x="${mx1.toFixed(1)}" y="${bTop}" width="${mw.toFixed(1)}" height="${bH}" fill="#FEF3C7" stroke="#EF4444" stroke-width="2" stroke-dasharray="4 2"/>`;
        svg += `<text x="${(mx1 + mw / 2).toFixed(1)}" y="${bTop + bH / 2 + 5}" font-size="14" font-weight="bold" fill="#DC2626" text-anchor="middle">？</text>`;
    }

    svg += `</svg>`;
    return `<div class="lego-exam-svg-wrap">${svg}</div>`;
}

/**
 * プレイヤーの作った街の実測データに連動する地上トラブル3問を生成
 */
function buildDynamicGroundBattles(ev) {
    // プレイヤーが建てたルータ区画番号（なければ中継区画#2）
    failedRouterIdx = ev.routerIdxs.length > 0 ? ev.routerIdxs[0] : 2;
    const altRouterIdx = ev.routerIdxs.length > 1 ? ev.routerIdxs[1] : 7;
    const hasBackup = ev.routerIdxs.length >= 2;
    const routerMsg = hasBackup
        ? `あなたが配置した<strong>区画#${failedRouterIdx}のルータ</strong>に落雷！しかし<strong>区画#${altRouterIdx}の別ルート</strong>が生きている！`
        : `あなたが作った街の中継点（<strong>区画#${failedRouterIdx}</strong>）で回線障害が発生！`;

    // 問3：プレイヤーの街の実測遅延ベースの外れ値データ
    const b = ev.latencyMs;
    const d1 = b;
    const d2 = b + 2;
    const d3 = b + 4;
    const d4 = b + 8;
    const outlier = 940;
    const sum = d1 + d2 + d3 + d4 + outlier;
    const avg = (sum / 5).toFixed(1);

    // 教科書「図6」グラフSVG（到着 [0,5,20,45,60], サービス30s）
    const groundQueueSvg = buildQueueSimDualSVG({
        arrivals: [0, 5, 20, 45, 60],
        serviceSec: 30,
        maxTime: 160,
        titleA: '(a) 駅前店の待ち行列シミュレーション（1窓口・実測）',
        titleB: '(b) 待ち行列の長さ（人）',
        maskRange: [60, 90]
    });

    return [
        {
            title: `事件①：マイ都市 区画#${failedRouterIdx} ルータ落雷＆自動迂回`,
            prompt: `${routerMsg} インターネットの<strong>パケット交換方式</strong>で、壊れたルータを避けて別経路へ自動で届けられる理由はどれか？`,
            visual: `<svg viewBox="0 0 300 84" style="max-width:300px; width:100%; height:auto; background:#08121B; border:1px solid #335D80; border-radius:8px;"><circle cx="42" cy="42" r="15" fill="#17344D" stroke="#22D3EE"/><text x="42" y="46" text-anchor="middle" fill="#FFF" font-size="10">住宅#0</text><rect x="115" y="6" width="70" height="24" rx="5" fill="#4C1D2A" stroke="#FB7185"/><text x="150" y="22" text-anchor="middle" fill="#FECDD3" font-size="9">⚡故障 #${failedRouterIdx}</text><rect x="115" y="52" width="70" height="24" rx="5" fill="#065F46" stroke="#34D399"/><text x="150" y="68" text-anchor="middle" fill="#ECFDF5" font-size="9">迂回 #${altRouterIdx}</text><circle cx="258" cy="42" r="15" fill="#17344D" stroke="#22D3EE"/><text x="258" y="46" text-anchor="middle" fill="#FFF" font-size="10">高校#5</text><line x1="57" y1="36" x2="115" y2="20" stroke="#FB7185" stroke-dasharray="3 2"/><line x1="57" y1="48" x2="115" y2="62" stroke="#10B981" stroke-width="2.5"/><line x1="185" y1="62" x2="243" y2="48" stroke="#10B981" stroke-width="2.5"/></svg>`,
            opts: [
                '小包（パケット）のヘッダに宛先IPがあり、各ルータが空き経路へ動的に迂回転送できるため',
                '回線交換方式として1本の専用線を固定予約しているため、故障すると自動で別の線へ飛ぶ',
                'データを分割せず1つの大きな塊のまま送るため、故障したルータを物理的に飛び越える',
                '送信元も宛先もヘッダに一切書かずに送るため、どこを通っても同じ結果になる'
            ],
            ans: 0,
            exp: `パケットのヘッダに書かれた宛先アドレスを見て各ルータが最適経路を判定するため、区画#${failedRouterIdx}が落ちても区画#${altRouterIdx}等へ自動迂回できるちく！`
        },
        {
            title: `事件②：マイ都市 駅前店の待ち行列グラフ分析（現在 ${ev.shopUnits}窓口）`,
            prompt: '下の駅前店実測グラフで、<strong>時刻 60秒〜90秒の間（赤枠 ？ 部分）の待ち行列の長さ</strong>と、5人の<strong>平均待ち時間</strong>の正しい組は？（※白い棒＝サービス中の客は待ち人数に入れない）',
            visual: groundQueueSvg,
            opts: [
                '待ち行列の長さ：2人 ／ 平均待ち時間：34秒',
                '待ち行列の長さ：3人 ／ 平均待ち時間：34秒',
                '待ち行列の長さ：2人 ／ 平均待ち時間：45秒',
                '待ち行列の長さ：1人 ／ 平均待ち時間：30秒'
            ],
            ans: 0,
            exp: '時刻60〜90秒では客3がサービス中（白棒）、待っている（緑棒が塗られている）のは客4と客5の「2人」！待ち時間は 0+25+40+45+60 = 170秒 ➔ 平均 170÷5 = 34秒 だバナ！'
        },
        {
            title: `事件③：マイ都市5区画の通信遅延ログ（落雷外れ値 ${outlier}ms 混入！）`,
            prompt: `あなたの街の実測遅延（正常時約 ${b}ms）に落雷区画#${failedRouterIdx}の異常値が入った：<code>${d1}, ${d2}, ${d3}, ${d4}, ${outlier}</code> ms。<strong>異常値の影響を受けにくい代表値（中央値）</strong>と<strong>平均値</strong>の正しい組は？`,
            visual: `<table style="width:100%; max-width:360px; margin:0 auto; border-collapse:collapse; font-size:0.78rem; text-align:center;"><tr style="background:#17344D; color:#FACC15;"><th style="border:1px solid #335D80; padding:4px;">住宅#0</th><th style="border:1px solid #335D80;">学校#5</th><th style="border:1px solid #335D80;">駅前#23</th><th style="border:1px solid #335D80;">局#18</th><th style="border:1px solid #335D80; color:#FB7185;">落雷#${failedRouterIdx}</th></tr><tr class="mono"><td style="border:1px solid #335D80; padding:4px;">${d1}</td><td style="border:1px solid #335D80;">${d2}</td><td style="border:1px solid #335D80; color:#86EFAC; font-weight:900;">${d3}</td><td style="border:1px solid #335D80;">${d4}</td><td style="border:1px solid #335D80; color:#FB7185;">${outlier}</td></tr></table>`,
            opts: [
                `中央値：${d3} ms ／ 平均値：${avg} ms（外れ値に引っ張られる）`,
                `中央値：${avg} ms ／ 平均値：${d3} ms`,
                `中央値：${outlier} ms ／ 平均値：${d3} ms`,
                `中央値：${d4 - d1} ms ／ 平均値：${d2} ms`
            ],
            ans: 0,
            exp: `小さい順に並べた3番目の真ん中（中央値）は ${d3} ms と正常な実態を示すが、平均値は (${sum}÷5 = ${avg} ms) と外れ値 ${outlier} に大きく引っ張られてしまうぞ！`
        }
    ];
}

function stopDaySimulation(keepLog = false) {
    daySimTimers.forEach(t => clearTimeout(t));
    daySimTimers = [];
    activeDayPhase = null;
    if (!keepLog) {
        const logEl = document.getElementById('sim-day-log');
        if (logEl) logEl.style.display = 'none';
    }
}

/**
 * ▶️ 作った街を朝→夕→夜で1日ライブ稼働テスト
 */
function runDaySimulation() {
    sound.playClick();
    stopDaySimulation(true);
    const ev = evaluateCity();
    const logEl = document.getElementById('sim-day-log');
    if (logEl) {
        logEl.style.display = 'block';
        logEl.innerHTML = '<div class="sim-day-row">🌅 <strong>朝 08:00 通信ラッシュ計測中…</strong></div>';
    }
    const msg = document.getElementById('advisor-msg');
    if (msg) msg.textContent = '🌅 朝テスト：住宅街からあなたのルータ網へ一斉通信テストを開始したバナ！';

    activeDayPhase = 'morning';
    renderCity();

    daySimTimers.push(setTimeout(() => {
        activeDayPhase = 'evening';
        sound.playLightOn();
        const rStatus = ev.r >= 80 ? '✅ 爆速開通' : '⚠️ 回線混雑(要ルータ幹線)';
        if (logEl) {
            logEl.innerHTML = `
                <div class="sim-day-row">🌅 <strong>朝(通信)</strong>：遅延 <strong>${ev.latencyMs}ms</strong> ${rStatus}</div>
                <div class="sim-day-row">🌇 <strong>夕方(行列)</strong>：窓口 <strong>${ev.shopUnits}台</strong>で客分散テスト中…</div>
            `;
        }
        if (msg) msg.textContent = '🌇 夕方テスト：夕焼けラッシュ！あなたの置いたコンビニへ市民が分散しているぞ！';
        renderCity();
    }, 1600));

    daySimTimers.push(setTimeout(() => {
        activeDayPhase = 'night';
        sound.playAlert();
        const cStatus = ev.c >= 80 ? '✅ 行列解消' : '⚠️ 駅前店混雑(要レジ窓口)';
        if (logEl) {
            logEl.innerHTML = `
                <div class="sim-day-row">🌅 <strong>朝(通信)</strong>：遅延 <strong>${ev.latencyMs}ms</strong> (${ev.r >= 80 ? '快適' : '遅延'})</div>
                <div class="sim-day-row">🌇 <strong>夕方(行列)</strong>：平均待ち <strong>${ev.waitMin}分</strong> ${cStatus}</div>
                <div class="sim-day-row">🌙 <strong>夜(防衛)</strong>：外部から不正パケット飛来！FW迎撃中…</div>
            `;
        }
        if (msg) msg.textContent = '🌙 深夜テスト：海側から攻撃パケットが飛来！データ局のFW防壁が弾き返せるか検証中！';
        renderCity();
    }, 3200));

    daySimTimers.push(setTimeout(() => {
        activeDayPhase = null;
        const iStatus = ev.dataProtected && ev.i >= 80 ? '🛡️ 完全防御!' : (ev.i >= 80 ? '✅ 防御OK(局隣FW推奨)' : '🚨 被弾!(データ局隣にFWを)');
        if (ev.r >= 80 && ev.c >= 80 && ev.i >= 80) {
            sound.playSuccess();
        } else {
            sound.playHarisen();
        }
        if (logEl) {
            logEl.innerHTML = `
                <div class="sim-day-row">🌅 <strong>朝(通信)</strong>：遅延 <strong>${ev.latencyMs}ms</strong> / 冗長化:${ev.hasRedundancy ? '○ 迂回OK' : '△ 単一路線'}</div>
                <div class="sim-day-row">🌇 <strong>夕方(行列)</strong>：${ev.shopUnits}窓口 / 平均待ち <strong>${ev.waitMin}分</strong></div>
                <div class="sim-day-row">🌙 <strong>夜(保安)</strong>：${iStatus}（シナジー ${ev.synergyCount}個）</div>
            `;
        }
        if (msg) {
            msg.textContent = (ev.r >= 80 && ev.c >= 80 && ev.i >= 80)
                ? '🎉 1日稼働テスト大合格！下の【⚔️ マイ都市トラブル迎撃戦へ！】で実戦クリアしよう！'
                : '📋 稼働ログを確認して、弱い場所へ施設を置き直そう！（撤去で全額返金OKバナ）';
        }
        renderCity();
    }, 4800));
}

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
    stopDaySimulation(false);
    budget = INITIAL_BUDGET;
    grid = Array(24).fill(null);
    skyCleared = false;
    groundActive = false;
    groundStep = 0;
    failedRouterIdx = -1;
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
    if (FIXED_TILES[idx]) {
        sound.playClick();
        const msg = document.getElementById('advisor-msg');
        if (msg) msg.textContent = `📌 ${FIXED_TILES[idx].label}は固定ランドマークだぞ！この周りの光っている空き地を活用しよう！`;
        return;
    }
    const cur = grid[idx];
    const msg = document.getElementById('advisor-msg');

    if (selectedTool === 'erase') {
        if (!cur) return;
        budget += TOOLS[cur].cost;
        grid[idx] = null;
        sound.playClick();
        if (msg) msg.textContent = `🚧 区画#${idx}の${TOOLS[cur].label}を撤去して ${TOOLS[cur].cost}G を全額返金したバナ！`;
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
        const pos = cellCenterColRow(idx);
        if (simWorldMap) simWorldMap.triggerEffect(pos.col, pos.row, '#FACC15', '✨建設!');
    }

    renderCity();

    // 建築後のシナジー即時コメント
    if (selectedTool !== 'erase' && lastCityEval && lastCityEval.cellNotes[idx]) {
        const noteText = lastCityEval.cellNotes[idx].text;
        if (msg) {
            if (noteText.includes('⚠️')) {
                msg.textContent = `💡 FW防壁を建てたけどデータ局から離れてるバナ！データ局のすぐ隣に置き直すと効果2.5倍だバナ！`;
            } else {
                msg.textContent = `✨ 区画#${idx}に建設完了【${noteText}】！R:${lastCityEval.r}% C:${lastCityEval.c}% I:${lastCityEval.i}% に上昇したぞ！`;
            }
        }
    }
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
            bannerText: 'W1: ちくわアイランド (点滅空き地をタップ!)',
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
                '点滅してる空き地に置くだけでシナジー爆発するちく〜！',
                'なでなで感謝ちく！FW防壁はデータ局のすぐ隣が鉄則ちく！',
                '街ができたら「1日稼働テスト」で朝・夕・夜の動きを見るちく！'
            ],
            soundGetter: () => sound
        });
    }
}

function syncSimWorldCanvas(ev) {
    if (!simWorldMap) return;
    const { r, c, i } = ev;
    const queueCount = c >= 80 ? 1 : (c >= 50 ? 3 : 6);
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
        let borderColor = 'rgba(255, 255, 255, 0.25)';
        let bgTint = 'rgba(15, 23, 42, 0.14)';
        let labelColor = '#F8FAFC';
        let alertText = '';
        let alertBg = '#EF4444';
        let shieldAura = false;
        let pulseGuide = false;
        let queueDots = 0;

        if (fixed) {
            sprite = fixed.sprite;
            label = fixed.label;
            badge = `#${idx}`;
            badgeColor = '#FEF08A';
            borderColor = 'rgba(250, 204, 21, 0.72)';
            bgTint = 'rgba(250, 204, 21, 0.1)';

            if (idx === 0 || idx === 5) {
                alertText = r >= 80 ? '✨光開通!' : '📶電波弱!';
                alertBg = r >= 80 ? '#059669' : '#DC2626';
            } else if (idx === 23) {
                queueDots = queueCount;
                alertText = c >= 80 ? '😊行列解消!' : `😡${queueCount * 2 + 4}人待!`;
                alertBg = c >= 80 ? '#059669' : '#E11D48';
            } else if (idx === 18) {
                shieldAura = ev.dataProtected || i >= 80;
                alertText = shieldAura ? '🛡️防護中!' : '💀攻撃中!';
                alertBg = shieldAura ? '#0284C7' : '#DC2626';
            }
        } else if (builtKey) {
            sprite = TOOL_SPRITES[builtKey] || 'tower';
            label = TOOLS[builtKey].label;
            badge = `#${idx}`;
            badgeColor = '#86EFAC';
            borderColor = '#22D3EE';
            bgTint = 'rgba(34, 211, 238, 0.16)';
            const note = ev.cellNotes[idx];
            if (note) {
                alertText = note.text;
                alertBg = note.bg;
                shieldAura = Boolean(note.shield) || ev.protectedServers.has(idx);
            }
            if (groundActive && idx === failedRouterIdx) {
                alertText = '⚡落雷故障!';
                alertBg = '#EF4444';
                borderColor = '#EF4444';
            }
        } else {
            label = `#${idx}`;
            labelColor = 'rgba(226, 232, 240, 0.65)';
            if (ev.guideCandidates.includes(idx) && !groundActive) {
                pulseGuide = true;
                borderColor = '#FACC15';
                label = '★推奨';
                labelColor = '#FEF08A';
            }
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
            alertText,
            alertBg,
            shieldAura,
            pulseGuide,
            queueDots,
            bob: Boolean(builtKey)
        });
    }

    const actors = [
        { id: 'mayor', sprite: 'chikuwa', col: 1, row: 4, targetCol: 1, targetRow: 4, scale: 2, bubble: groundActive ? '緊急戦!' : '市長' },
        { id: 'engineer', sprite: 'banana', col: 14, row: 4, targetCol: 14, targetRow: 4, scale: 2 }
    ];

    if (activeDayPhase === 'morning' || r >= 55) {
        const rx = ev.routerIdxs.length ? cellCenterColRow(ev.routerIdxs[0]) : { col: 7, row: 1 };
        actors.push({ id: 'pkt1', sprite: 'packet', col: 3, row: 1, targetCol: Math.round(rx.col), targetRow: Math.round(rx.row), scale: 2, bubble: activeDayPhase === 'morning' ? '速い!' : '' });
    }
    if (activeDayPhase === 'evening' || c >= 55) {
        const sx = ev.shopIdxs.length ? cellCenterColRow(ev.shopIdxs[0]) : { col: 12, row: 7 };
        actors.push({ id: 'car1', sprite: 'truck', col: 5, row: 7, targetCol: Math.round(sx.col), targetRow: Math.round(sx.row), scale: 2 });
        actors.push({ id: 'penCitizen', sprite: 'penguin', col: 12, row: 8, targetCol: Math.round(sx.col), targetRow: Math.round(sx.row), scale: 2 });
    }
    if (activeDayPhase === 'night' || groundActive) {
        actors.push({ id: 'boss', sprite: 'bug_king', col: 1, row: 7, targetCol: 3, targetRow: 7, scale: 3, bubble: ev.dataProtected ? '弾かれた!' : '攻撃!' });
    }

    let timeMode = activeDayPhase || 'morning';
    let topBanner = `W1: ちくわアイランド (R:${r}% C:${c}% I:${i}% | ｼﾅｼﾞｰ:${ev.synergyCount})`;
    if (activeDayPhase === 'morning') topBanner = `🌅 朝08:00 通信ラッシュ稼働中 (遅延 ${ev.latencyMs}ms)`;
    else if (activeDayPhase === 'evening') topBanner = `🌇 夕17:00 コンビニ行列稼働中 (窓口 ${ev.shopUnits}台)`;
    else if (activeDayPhase === 'night') topBanner = `🌙 夜23:00 サイバー迎撃テスト (${ev.dataProtected ? '鉄壁防御!' : '防衛警告'})`;
    else if (groundActive) topBanner = `W2: マイ都市トラブル迎撃戦 (${groundStep + 1}/3)`;

    simWorldMap.setConfig({
        biome: groundActive ? 'network' : 'island',
        timeOfDay: timeMode,
        cells,
        actors,
        streams: ev.streams,
        preserveActors: true,
        bannerText: topBanner
    });
}

function renderCity() {
    const ev = evaluateCity();
    lastCityEval = ev;
    const { r, c, i, builtCnt } = ev;

    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setTxt('sim-budget', String(budget));
    setTxt('sim-pop', (1200 + builtCnt * 650 + (r + c + i) * 12 + ev.synergyCount * 220).toLocaleString());
    setTxt('rci-r-val', `${r}%`);
    setTxt('rci-c-val', `${c}%`);
    setTxt('rci-i-val', `${i}%`);
    setTxt('hud-slot-r-v', `${r}%`);
    setTxt('hud-slot-c-v', `${c}%`);
    setTxt('hud-slot-i-v', `${i}%`);
    setTxt('hud-built-cnt', `建設 ${builtCnt} / 20`);
    setTxt('sim-synergy-pill', `⚡ シナジー ${ev.synergyCount}個`);

    const guideEl = document.getElementById('sim-step-guide');
    if (guideEl) guideEl.innerHTML = ev.stepGuide;

    const avg = Math.round((r + c + i) / 3);
    const filledDiamonds = Math.min(5, Math.floor(avg / 20));
    setTxt('hud-rci-diamonds', '◆'.repeat(filledDiamonds) + '◇'.repeat(5 - filledDiamonds) + (r >= 80 && c >= 80 && i >= 80 ? ' READY!' : ' NEED 80%'));
    setTxt('hud-rci-avg', `AVG ${avg}%`);
    setTxt('tab-rci-badge', `${avg}%`);

    const toggleLit = (id, ok) => { const el = document.getElementById(id); if (el) el.classList.toggle('lit', ok); };
    toggleLit('hud-slot-r', r >= 80);
    toggleLit('hud-slot-c', c >= 80);
    toggleLit('hud-slot-i', i >= 80);

    const setH = (id, v) => { const el = document.getElementById(id); if (el) el.style.height = `${v}%`; };
    setH('rci-r-fill', r);
    setH('rci-c-fill', c);
    setH('rci-i-fill', i);

    const det = document.getElementById('rci-detail');
    if (det) {
        det.innerHTML = `
            <div>通信遅延：<strong>${ev.latencyMs} ms</strong></div>
            <div>平均待ち：<strong>${ev.waitMin} 分</strong></div>
            <div>局防衛：<strong>${ev.dataProtected ? '鉄壁 🛡️' : (i >= 80 ? '基準達成 🟢' : '要FW 🟡')}</strong></div>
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
                btn.innerHTML = `<span class="tile-ico">${FIXED_TILES[idx].ico}</span><span class="tile-lbl">#${idx} ${FIXED_TILES[idx].label}</span>`;
                btn.addEventListener('click', () => clickTile(idx));
            } else if (grid[idx]) {
                const sp = TOOLS[grid[idx]];
                btn.className = 'city-tile built';
                btn.innerHTML = `<span class="tile-ico">${sp.ico}</span><span class="tile-lbl">#${idx} ${sp.label}</span>`;
                btn.addEventListener('click', () => clickTile(idx));
            } else {
                btn.className = 'city-tile';
                btn.innerHTML = `<span class="tile-ico" style="opacity:0.25;">＋</span><span class="tile-lbl" style="color:#94A3B8;">#${idx} 空き地</span>`;
                btn.addEventListener('click', () => clickTile(idx));
            }
            wrap.appendChild(btn);
        }
    }

    syncSimWorldCanvas(ev);

    const db = document.getElementById('descend-bar');
    const ready80 = r >= 80 && c >= 80 && i >= 80;
    if (ready80 && !groundActive) {
        if (!skyCleared) {
            skyCleared = true;
            sound.playSuccess();
            const msg = document.getElementById('advisor-msg');
            if (msg) msg.innerHTML = '🎉 <strong>RCI全指標80%突破！</strong>「▶️ 1日稼働テスト」または下の「⚔️ マイ都市トラブル迎撃戦へ！」を押そう！';
        }
        if (db) db.style.display = 'flex';
    } else if (!ready80 && db) {
        skyCleared = false;
        db.style.display = 'none';
    }
}

function startGroundBattle() {
    stopDaySimulation(true);
    sound.playAlert();
    const ev = evaluateCity();
    dynamicGroundBattles = buildDynamicGroundBattles(ev);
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
    const q = dynamicGroundBattles[groundStep];
    if (!q) {
        showClearScreen();
        return;
    }
    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setTxt('gb-stage-badge', `⚔️ マイ都市緊急対応 ${groundStep + 1} / ${dynamicGroundBattles.length}`);
    setTxt('tab-ground-badge', `${groundStep}/${dynamicGroundBattles.length}`);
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
                    if (fb) fb.innerHTML = `<span style="color:#10B981;">✅ バグ撃破！${q.exp}</span><div style="margin-top:8px;"><button type="button" class="lpw-launch-btn is-pulse" onclick="nextGroundBattle()">${groundStep + 1 >= dynamicGroundBattles.length ? '👑 マイ都市認定へ！' : '▶ 次のバグ迎撃へ！'}</button></div>`;
                } else {
                    sound.playHarisen();
                    b.classList.add('ng');
                    if (fb) fb.innerHTML = '<span style="color:#FB7185;">❌ 違う対策だ！グラフや表の数値を指差し確認してね（🧮電卓も使えるぞ！）。</span>';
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
    groundActive = false;
    sound.playFanfare();
    const ev = evaluateCity();
    showScreen('screen-clear');

    // マイ都市格付け認定カルテ
    const gradeEl = document.getElementById('city-grade-card');
    if (gradeEl) {
        const avg = Math.round((ev.r + ev.c + ev.i) / 3);
        let rank = 'S';
        let title = 'ちくわスマートシティ';
        if (budget >= 80 && ev.synergyCount >= 3 && avg >= 88) {
            rank = 'SSS';
            title = '省予算・高速冗長化 超スマート首都';
        } else if (ev.synergyCount >= 2 && avg >= 84) {
            rank = 'SS';
            title = '高効率・鉄壁防衛 ちくわ都市';
        }
        gradeEl.innerHTML = `
            <div class="city-grade-rank">${rank}</div>
            <div class="city-grade-stats">
                <strong style="color:#FEF08A; font-size:0.95rem;">🏙️ マイ都市認定：${title}</strong><br>
                残予算：<strong>${budget} G</strong> ／ シナジー達成：<strong>${ev.synergyCount} 個</strong> ／ 冗長化：<strong>${ev.hasRedundancy ? '○ 2経路' : '△ 1経路'}</strong><br>
                実測遅延：<strong>${ev.latencyMs} ms</strong> ／ 平均待ち：<strong>${ev.waitMin} 分</strong> ／ データ局防衛：<strong>${ev.dataProtected ? '鉄壁🛡️' : '標準'}</strong>
            </div>
        `;
    }

    LegoUI.mountPasscodeBox('passcode-slot', PASSCODE, sound, {
        badges: ['★'],
        badgeDefs: [{ icon: '★', label: '都市シナジー設計＆実測3事件撃破', earned: true }]
    });
}

function openCramPoster() {
    LegoUI.openCramCardModal({
        unitTitle: 'シムちくわシティ 直前カンペ',
        subtitle: '第5章NW × 第6章待ち行列・統計',
        mascotSrc: './hero_sim.jpg',
        mascotQuote: '待ち行列は緑の棒だけ数える！白棒（サービス中）は含めないちく！',
        passcode: PASSCODE,
        rank: 'SSS',
        soundEngine: sound,
        formulas: [
            { head: '① 待ち行列の長さ（図6読取）', body: '各時刻の緑の棒（到着済・未開始）の個数が待ち行列の長さ。白い棒（サービス中）は含めない！' },
            { head: '② 待ち時間と処理開始時刻', body: '開始時刻＝MAX(到着時刻, 前の終了時刻)。待ち時間＝開始時刻 − 到着時刻。' },
            { head: '③ フォーク並び vs 並列並び', body: '1列に待って空いた窓口へ進むフォーク並びは、早く空くレジにすぐ進めるため待ちムラが減る！' },
            { head: '④ パケット交換の冗長化と外れ値', body: '複数経路で故障時は自動迂回！異常値(外れ値)混入時は平均値より中央値・四分位範囲が安定！' }
        ]
    });
}

function toggleAudio() {
    const btn = document.getElementById('btn-audio');
    sound.toggleMute(btn, 'main');
}

// ==================== 共通テスト実戦演習（教科書図6＆図表完全準拠 6問） ====================
const EXAM_Q1_SVG = buildQueueSimDualSVG({
    arrivals: [0, 10, 20, 50, 55],
    serviceSec: 30,
    maxTime: 150,
    titleA: '(a) 待ち行列のシミュレーション（サービス時間30秒一定）',
    titleB: '(b) 待ち行列の長さ（人）',
    maskRange: [55, 60]
});

const EXAM_Q2_SVG = buildQueueSimDualSVG({
    arrivals: [0, 10, 20, 50, 55],
    serviceSec: 20,
    maxTime: 120,
    titleA: '(a) セルフレジ導入後（サービス時間を30秒 → 20秒へ短縮）',
    titleB: '(b) 待ち行列の長さ（人）',
    maskRange: [20, 40]
});

const EXAM_Q4_FORK_SVG = `<div class="lego-exam-svg-wrap"><svg viewBox="0 0 640 165" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="フォーク並びタイムチャート">
  <rect x="0" y="0" width="640" height="165" fill="#FFFDF7" rx="6"/>
  <text x="12" y="18" font-size="12" font-weight="bold" fill="#0F172A">レジ2台・フォーク並び（空いたレジの若い番号へ進む）時間(秒)</text>
  <rect x="74" y="30" width="540" height="90" fill="#FDE8BA" stroke="#475569"/>
  <line x1="74" y1="75" x2="614" y2="75" stroke="#94A3B8"/>
  <text x="40" y="57" font-size="12" font-weight="bold" fill="#0F172A" text-anchor="middle">レジ①</text>
  <text x="40" y="102" font-size="12" font-weight="bold" fill="#0F172A" text-anchor="middle">レジ②</text>
  <rect x="74" y="37" width="225" height="30" fill="#FFFFFF" stroke="#0F172A" stroke-width="1.5"/>
  <text x="186" y="56" font-size="11" font-weight="bold" fill="#0F172A" text-anchor="middle">客1 (0〜50s)</text>
  <rect x="299" y="37" width="157" height="30" fill="#E0F2FE" stroke="#0284C7" stroke-width="1.5"/>
  <text x="377" y="56" font-size="11" font-weight="bold" fill="#0369A1" text-anchor="middle">客4 (50〜85s)</text>
  <rect x="74" y="82" width="135" height="30" fill="#FFFFFF" stroke="#0F172A" stroke-width="1.5"/>
  <text x="141" y="101" font-size="11" font-weight="bold" fill="#0F172A" text-anchor="middle">客2 (0〜30s)</text>
  <rect x="209" y="82" width="180" height="30" fill="#E0F2FE" stroke="#0284C7" stroke-width="1.5"/>
  <text x="299" y="101" font-size="11" font-weight="bold" fill="#0369A1" text-anchor="middle">客3 (30〜70s)</text>
  <rect x="389" y="82" width="135" height="30" fill="#FEF3C7" stroke="#DC2626" stroke-width="2" stroke-dasharray="4 2"/>
  <text x="456" y="101" font-size="11" font-weight="bold" fill="#DC2626" text-anchor="middle">客5 (ア〜イ)</text>
  <text x="74" y="138" font-size="10" font-weight="bold" fill="#1E293B" text-anchor="middle">0</text>
  <text x="209" y="138" font-size="10" font-weight="bold" fill="#1E293B" text-anchor="middle">30</text>
  <text x="299" y="138" font-size="10" font-weight="bold" fill="#1E293B" text-anchor="middle">50</text>
  <text x="389" y="138" font-size="10" font-weight="bold" fill="#DC2626" text-anchor="middle">70</text>
  <text x="456" y="138" font-size="10" font-weight="bold" fill="#1E293B" text-anchor="middle">85</text>
  <text x="524" y="138" font-size="10" font-weight="bold" fill="#DC2626" text-anchor="middle">100</text>
</svg></div>`;

const EXAM_Q5_NET_SVG = `<div class="lego-exam-svg-wrap"><svg viewBox="0 0 600 135" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="都市ルータ迂回トポロジ図">
  <rect x="0" y="0" width="600" height="135" fill="#FFFDF7" rx="6"/>
  <line x1="70" y1="68" x2="290" y2="28" stroke="#EF4444" stroke-width="3" stroke-dasharray="6 4"/>
  <line x1="290" y1="28" x2="530" y2="68" stroke="#EF4444" stroke-width="3" stroke-dasharray="6 4"/>
  <line x1="70" y1="68" x2="220" y2="105" stroke="#059669" stroke-width="3.5"/>
  <line x1="220" y1="105" x2="380" y2="105" stroke="#059669" stroke-width="3.5"/>
  <line x1="380" y1="105" x2="530" y2="68" stroke="#059669" stroke-width="3.5"/>
  <circle cx="70" cy="68" r="22" fill="#0F172A" stroke="#0284C7" stroke-width="2.5"/><text x="70" y="72" font-size="11" font-weight="bold" fill="#FFF" text-anchor="middle">住宅R1</text>
  <circle cx="290" cy="28" r="20" fill="#FEE2E2" stroke="#EF4444" stroke-width="2.5"/><text x="290" y="32" font-size="11" font-weight="bold" fill="#B91C1C" text-anchor="middle">故障R2</text>
  <circle cx="220" cy="105" r="20" fill="#ECFDF5" stroke="#059669" stroke-width="2.5"/><text x="220" y="109" font-size="11" font-weight="bold" fill="#065F46" text-anchor="middle">R3</text>
  <circle cx="380" cy="105" r="20" fill="#ECFDF5" stroke="#059669" stroke-width="2.5"/><text x="380" y="109" font-size="11" font-weight="bold" fill="#065F46" text-anchor="middle">R4</text>
  <circle cx="530" cy="68" r="22" fill="#0F172A" stroke="#0284C7" stroke-width="2.5"/><text x="530" y="72" font-size="11" font-weight="bold" fill="#FFF" text-anchor="middle">局R5</text>
  <text x="175" y="36" font-size="10" font-weight="bold" fill="#DC2626" text-anchor="middle">✖ 50Mbps(不通)</text>
  <text x="300" y="96" font-size="11" font-weight="bold" fill="#065F46" text-anchor="middle">迂回ルート 実効 20 Mbps</text>
</svg></div>`;

const EXAM_Q6_BOX_SVG = `<div class="lego-exam-svg-wrap"><svg viewBox="0 0 600 155" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="3プランの通信遅延箱ひげ図">
  <rect x="0" y="0" width="600" height="155" fill="#FFFDF7" rx="6"/>
  <text x="12" y="16" font-size="12" font-weight="bold" fill="#0F172A">都市プラン別 通信遅延(ms)の箱ひげ図（＋は平均値）</text>
  <line x1="95" y1="25" x2="95" y2="128" stroke="#94A3B8"/><line x1="195" y1="25" x2="195" y2="128" stroke="#CBD5E1" stroke-dasharray="2 2"/>
  <line x1="295" y1="25" x2="295" y2="128" stroke="#CBD5E1" stroke-dasharray="2 2"/><line x1="395" y1="25" x2="395" y2="128" stroke="#CBD5E1" stroke-dasharray="2 2"/>
  <line x1="495" y1="25" x2="495" y2="128" stroke="#CBD5E1" stroke-dasharray="2 2"/><line x1="575" y1="25" x2="575" y2="128" stroke="#CBD5E1" stroke-dasharray="2 2"/>
  <text x="95" y="143" font-size="10" font-weight="bold" fill="#334155" text-anchor="middle">0</text>
  <text x="195" y="143" font-size="10" font-weight="bold" fill="#334155" text-anchor="middle">25</text>
  <text x="295" y="143" font-size="10" font-weight="bold" fill="#334155" text-anchor="middle">50</text>
  <text x="395" y="143" font-size="10" font-weight="bold" fill="#334155" text-anchor="middle">75</text>
  <text x="495" y="143" font-size="10" font-weight="bold" fill="#334155" text-anchor="middle">100</text>
  <text x="575" y="143" font-size="10" font-weight="bold" fill="#334155" text-anchor="middle">120ms</text>
  <!-- プランX -->
  <text x="46" y="47" font-size="11" font-weight="bold" fill="#0F172A" text-anchor="middle">プランX</text>
  <line x1="215" y1="43" x2="515" y2="43" stroke="#0F172A" stroke-width="1.5"/>
  <rect x="275" y="34" width="120" height="18" fill="#FEE2E2" stroke="#DC2626" stroke-width="1.5"/>
  <line x1="335" y1="34" x2="335" y2="52" stroke="#DC2626" stroke-width="2.5"/>
  <text x="365" y="47" font-size="12" font-weight="bold" fill="#DC2626" text-anchor="middle">+</text>
  <!-- プランY -->
  <text x="46" y="80" font-size="11" font-weight="bold" fill="#0F172A" text-anchor="middle">プランY</text>
  <line x1="135" y1="76" x2="395" y2="76" stroke="#0F172A" stroke-width="1.5"/>
  <rect x="175" y="67" width="80" height="18" fill="#FEF3C7" stroke="#D97706" stroke-width="1.5"/>
  <line x1="205" y1="67" x2="205" y2="85" stroke="#D97706" stroke-width="2.5"/>
  <text x="275" y="80" font-size="12" font-weight="bold" fill="#B45309" text-anchor="middle">+</text>
  <circle cx="535" cy="76" r="3.5" fill="#DC2626"/>
  <!-- プランZ (冗長化) -->
  <text x="46" y="113" font-size="11" font-weight="bold" fill="#065F46" text-anchor="middle">プランZ</text>
  <line x1="127" y1="109" x2="215" y2="109" stroke="#0F172A" stroke-width="1.5"/>
  <rect x="147" y="100" width="36" height="18" fill="#D1FAE5" stroke="#059669" stroke-width="1.5"/>
  <line x1="163" y1="100" x2="163" y2="118" stroke="#059669" stroke-width="2.5"/>
  <text x="167" y="113" font-size="12" font-weight="bold" fill="#047857" text-anchor="middle">+</text>
</svg></div>`;

const EXAM_QUESTIONS = [
    {
        title: '問1：待ち行列グラフ(a)(b)の対応読取（教科書 図6準拠）',
        conceptCard: {"img": "./card_simpson.jpg", "title": "⚾ 1コマ攻略：全体集計に騙されない「層別クロス集計」！", "caption": "全体と条件別で順位が逆転するシンプソンのパラドックスに気をつけよう！"},
        text: `到着時刻が <code>0, 10, 20, 50, 55</code> 秒、サービス時間が <code>30</code> 秒一定の5人の客を待ち行列シミュレーションした。上図(a)の緑の棒（待ち時間）から分かる<strong>下図(b)の「？区間（55〜60秒）」の待ち行列の長さ</strong>と<strong>5人の平均待ち時間</strong>の組合せとして正しいものはどれか？${EXAM_Q1_SVG}`,
        opts: [
            '？区間：3人 ／ 平均待ち時間：33秒',
            '？区間：4人 ／ 平均待ち時間：33秒',
            '？区間：3人 ／ 平均待ち時間：40秒',
            '？区間：2人 ／ 平均待ち時間：30秒'
        ],
        ans: 0,
        exp: '上図(a)の時刻55〜60秒を縦に見ると、客1終了済み・客2はサービス中（白棒）・客3,4,5の3本が緑（待ち）のため<strong>待ち行列の長さは 3人</strong>！各待ち時間は 0+20+40+40+65 = 165秒なので平均 165÷5 = 33秒！'
    },
    {
        title: '問2：サービス時間短縮（30秒→20秒）グラフ比較（教科書p.33準拠）',
        text: `同じ到着時刻（<code>0, 10, 20, 50, 55</code> 秒）のまま、セルフレジでサービス時間を <strong>20秒</strong> に短縮した。このとき<strong>下図(b)の「？区間（20〜40秒）」の待ち行列の長さ</strong>と、<strong>最も長い待ち時間の短縮幅（短縮前 − 短縮後）</strong>として正しい組合せはどれか？${EXAM_Q2_SVG}`,
        opts: [
            '？区間：1人 ／ 最大待ち時間の短縮：40秒（65秒→25秒）',
            '？区間：2人 ／ 最大待ち時間の短縮：40秒（65秒→25秒）',
            '？区間：1人 ／ 最大待ち時間の短縮：20秒（33秒→13秒）',
            '？区間：0人 ／ 最大待ち時間の短縮：50秒（150秒→100秒）'
        ],
        ans: 0,
        exp: '時刻20秒ちょうどに客2のサービスが開始（白棒へ切り替わる）し、同時刻に客3が到着して待ち（緑棒）に入るため、20〜40秒で待っているのは<strong>客3の 1人</strong>だけ！最大待ち時間は客5の 65秒 → 25秒 へ 40秒短縮された！'
    },
    {
        title: '問3：表計算ソフトによる待ち行列ワークシートの数式（教科書 図4準拠）',
        text: `下表の待ち行列ワークシートにおいて、窓口が「あき」か「待ち」かを判定する <strong>セル E14</strong> の数式と、サービス開始時刻を求める <strong>セル F14</strong> の数式の正しい組合せはどれか？（客1のサービス終了時刻は <code>H13</code>、サービス時間は絶対参照 <code>G&#36;13</code>）
        <table style="width:100%; border-collapse:collapse; margin:8px 0; font-size:0.74rem; text-align:center;">
          <tr style="background:#17344D; color:#FACC15;"><th style="border:1px solid #335D80; padding:3px;">行＼列</th><th style="border:1px solid #335D80;">D(到着時刻)</th><th style="border:1px solid #335D80;">E(窓口)</th><th style="border:1px solid #335D80;">F(開始時刻)</th><th style="border:1px solid #335D80;">G(時間)</th><th style="border:1px solid #335D80;">H(終了時刻)</th></tr>
          <tr><td style="border:1px solid #335D80; padding:3px;">13 (客1)</td><td style="border:1px solid #335D80;">0</td><td style="border:1px solid #335D80;">"あき"</td><td style="border:1px solid #335D80;">0</td><td style="border:1px solid #335D80;">30</td><td style="border:1px solid #335D80;">30</td></tr>
          <tr><td style="border:1px solid #335D80; padding:3px;">14 (客2)</td><td style="border:1px solid #335D80;">10</td><td style="border:1px solid #335D80; color:#FACC15; font-weight:900;">【 E14 】</td><td style="border:1px solid #335D80; color:#22D3EE; font-weight:900;">【 F14 】</td><td style="border:1px solid #335D80;">=G&#36;13</td><td style="border:1px solid #335D80;">=F14+G14</td></tr>
        </table>`,
        opts: [
            'E14: IF(D14 >= H13, "あき", "待ち") ／ F14: IF(E14 = "あき", D14, H13)',
            'E14: IF(D14 < H13, "あき", "待ち") ／ F14: IF(E14 = "あき", H13, D14)',
            'E14: IF(D14 >= H13, "あき", "待ち") ／ F14: IF(E14 = "あき", H13, D14)',
            'E14: IF(D14 <= F13, "あき", "待ち") ／ F14: D14 + G&#36;13'
        ],
        ans: 0,
        exp: '客2の到着時刻 D14 が前の客の終了時刻 H13 以上なら窓口は「あき」！「あき」なら到着時刻 D14 にすぐ開始、そうでなければ（待ちなら）前の終了時刻 H13 まで待って開始する！'
    },
    {
        title: '問4：レジ2台「フォーク並び」タイムチャート読取（2025プレ模試 第2問B型）',
        text: `2台のレジがあり、客は1列に並んで先に空いたレジへ進む（同時ならレジ①優先）。到着と処理時間が 客1(0s,50s), 客2(0s,30s), 客3(10s,40s), 客4(20s,35s), 客5(40s,30s) のとき、下図の <strong>客5の開始時刻【ア】と終了時刻【イ】</strong>の組はどれか？${EXAM_Q4_FORK_SVG}`,
        opts: [
            '開始【ア】：70秒 ／ 終了【イ】：100秒（空きが早いレジ②へ）',
            '開始【ア】：85秒 ／ 終了【イ】：115秒（レジ①で処理）',
            '開始【ア】：40秒 ／ 終了【イ】：70秒（到着直後に開始）',
            '開始【ア】：75秒 ／ 終了【イ】：105秒'
        ],
        ans: 0,
        exp: 'レジ①は客4が 50+35 = 85秒 まで使用、レジ②は客3が 30+40 = 70秒 に終わって空く！したがって時刻40に到着した客5は先に空いたレジ②で時刻70秒から開始し、70+30 = 100秒に終了する！'
    },
    {
        title: '問5：都市ルータ網の障害迂回とファイル転送時間（図表読取・電卓OK）',
        text: `住宅R1からデータ局R5へ <strong>15 MB</strong> のデータを送る際、通常の 50 Mbps 経路（R2経由）が故障したため、図の実効速度 <strong>20 Mbps</strong> の迂回ルート（R3・R4経由）へ自動切り替えされた。この迂回経路での転送時間と通信方式の特徴の組はどれか？（1 Byte ＝ 8 bit）${EXAM_Q5_NET_SVG}`,
        opts: [
            '6秒 ／ パケット交換：宛先ヘッダをもとにルータが障害経路を迂回する',
            '0.75秒 ／ パケット交換：15 ÷ 20 で計算できる',
            '6秒 ／ 回線交換：専用回線を占有するため自動でR3へ迂回する',
            '12秒 ／ パケット交換：データを分割しないため時間が2倍になる'
        ],
        ans: 0,
        exp: '15 MB ＝ 15 × 8 ＝ 120 Mbit。実効速度 20 Mbps なので転送時間は 120 ÷ 20 ＝ 6秒！障害時にルータが別ルートへ流せるのがパケット交換の強み！'
    },
    {
        title: '問6：3つの都市整備プランの通信遅延「箱ひげ図」比較',
        text: `通信遅延（ms）の3つの改善案を比較した下の箱ひげ図（<code>+</code> は平均値）から読み取れる記述として、<strong>最も適切なもの</strong>はどれか？${EXAM_Q6_BOX_SVG}`,
        opts: [
            'プランZは四分位範囲（箱の幅）が最も狭く、ばらつきが小さく安定して高速である',
            'プランYは平均値（+）が中央値より小さいため、小さい側に外れ値がある',
            'プランXの最大値はプランYの外れ値（赤丸）より大きい',
            '3つのプランの中で中央値が最も小さいのはプランYである'
        ],
        ans: 0,
        exp: 'プランZ（冗長化・幹線配置）は箱の幅（四分位範囲＝第3四分位 − 第1四分位）が約9msと極小で、平均も中央値も約17msと最速安定！プランYは右側の外れ値（110ms）に引っ張られて平均(+)が中央値より大きくなっている。'
    }
];

document.addEventListener('DOMContentLoaded', () => {
    toraModal = LegoUI.createToraModal({
        modalId: 'tora-modal',
        title: '📘 シムちくわシティ 虎の巻（NW×待ち行列×箱ひげ図）',
        soundEngine: sound,
        tabs: [
            {
                label: '📊 待ち行列（図6の読み方）',
                html: `<div class="lego-concept-card" style="margin-top:0;margin-bottom:8px;"><img src="./card_simpson.jpg" alt="⚾ 1コマ攻略：全体集計に騙されない「層別クロス集計」！" loading="lazy"><div class="lego-concept-meta"><h5>⚾ 1コマ攻略：全体集計に騙されない「層別クロス集計」！</h5><p>全体と条件別で順位が逆転するシンプソンのパラドックスに気をつけよう！</p></div></div><ul style="line-height:1.8; padding-left:18px;">
                    <li><strong>緑の棒 vs 白い棒</strong>：緑＝待ち時間、白＝サービス時間。各時刻の<strong>待ち行列の長さ</strong>は「緑の棒の数」だけを縦に数える！（白棒は含めない）</li>
                    <li><strong>ワークシート式</strong>：<code>E14 = IF(D14 >= H13, "あき", "待ち")</code>、<code>F14 = IF(E14 = "あき", D14, H13)</code></li>
                    <li><strong>フォーク並び</strong>：1列で待ち、最も早く空いたレジへ進む方式。</li>
                </ul>`
            },
            {
                label: '📡 都市シナジー＆NW',
                html: `<ul style="line-height:1.8; padding-left:18px;">
                    <li><strong>ルータ冗長化</strong>：異なる2経路を繋ぐと障害時に別ルートへ自動迂回！</li>
                    <li><strong>FW境界防御</strong>：守りたいデータ局やサーバーのすぐ隣（隣接）で効果最大化！</li>
                    <li><strong>転送時間(秒)</strong>：<code>ファイル(MB) × 8 ÷ 回線速度(Mbps)</code></li>
                    <li><strong>外れ値と箱ひげ図</strong>：異常値が混ざっても中央値・四分位範囲(箱の幅)はブレにくい！</li>
                </ul>`
            }
        ]
    });
    examModal = LegoUI.createMiniExamModal({
        modalId: 'exam-modal',
        title: '📝 シムちくわシティ 共通テスト実戦演習（図表・2段グラフ付き6問）',
        questions: EXAM_QUESTIONS,
        soundEngine: sound
    });
    initSimWorld();
    renderCity();
});
