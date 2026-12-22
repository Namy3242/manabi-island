'use strict';

/* ============ ユーティリティ ============ */
const $ = (sel) => document.querySelector(sel);
const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
// 正解を含む4つの選択肢を作る（重複なし）
function makeChoices(answer, distractorPool) {
  const set = new Set([answer]);
  const pool = shuffle(distractorPool.filter((v) => v !== answer));
  for (const v of pool) {
    if (set.size >= 4) break;
    set.add(v);
  }
  return shuffle([...set]);
}
// 数値問題用：正解の近くの数から選択肢を作る
function numberChoices(answer) {
  const cand = new Set();
  [answer + 1, answer - 1, answer + 2, answer - 2, answer + 10, answer - 10,
   answer + 3, answer - 3, answer + 5, answer - 5].forEach((v) => {
    if (v >= 0 && v !== answer) cand.add(v);
  });
  return makeChoices(answer, [...cand]);
}

/* ============ 保存データ ============ */
let course = localStorage.getItem('manabi-course') || 'kids'; // 'kids' | 'elem'
let totalStars = parseInt(localStorage.getItem('manabi-stars') || '0', 10);
let muted = localStorage.getItem('manabi-muted') === '1';

let prevStars = totalStars;
function saveStars() {
  localStorage.setItem('manabi-stars', String(totalStars));
  $('#total-stars').textContent = totalStars;
  $('#total-stars-top').textContent = totalStars;
  $('#game-stars').textContent = totalStars;
  if (totalStars > prevStars) {
    const gained = totalStars - prevStars;
    pulseStarCounters();
    flyStarsToCounter(gained);
    checkIslandUnlocks(prevStars, totalStars);
  }
  prevStars = totalStars;
  renderIsland();
}

/* ============ 演出・リワード基盤（全ゲーム共通） ============ */
// 正解・不正解・クリア・スター獲得・図鑑登録の共通フックから呼ばれる。
// 外部ライブラリ・画像なし。Canvasパーティクル＋CSSアニメーションのみ。
const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let comboCount = 0;
let cheerTimer = null;
let toastTimer = null;
let comboTimer = null;

const CHEERS = ['やったーーー！！🎉', 'すっごーい！！✨', 'かんぺき！！🌟', '天才か！？🎊', 'その調子ーー！！🚀', 'ピッカピカだね！！💎'];
const ENCOURAGES = ['おしい！あと少し！💪', 'だいじょうぶ、ヒントを見てみよう👀', 'いいところまで来てるよ！🌈', 'ゆっくりで大丈夫だよ🐢', 'もう一回いってみよう！🔥'];

/* --- Canvasパーティクル（紙吹雪・キラキラ・絵文字） --- */
const fxCanvas = document.getElementById('fx-canvas');
const fxCtx = fxCanvas ? fxCanvas.getContext('2d') : null;
let fxParticles = [];
let fxRaf = null;
function sizeFxCanvas() {
  if (!fxCanvas) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  fxCanvas.width = window.innerWidth * dpr;
  fxCanvas.height = window.innerHeight * dpr;
  if (fxCtx) fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
if (fxCanvas) { sizeFxCanvas(); window.addEventListener('resize', sizeFxCanvas); }
const FX_COLORS = ['#ffd93d', '#ff9f1c', '#ff6b9d', '#51cf66', '#4dabf7', '#b197fc', '#63e6be'];
const FX_EMOJIS = ['⭐', '✨', '🎉', '💖', '🌟', '🎊'];
function spawnParticles(x, y, count, opts) {
  if (!fxCtx || reducedMotion) return;
  const o = opts || {};
  const n = Math.min(count, 160);
  for (let i = 0; i < n; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = (o.speed || 7) * (0.35 + Math.random());
    fxParticles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - (o.up || 4),
      g: o.gravity != null ? o.gravity : 0.22,
      life: 1,
      decay: 0.008 + Math.random() * 0.012,
      size: 5 + Math.random() * 8,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.35,
      color: pick(FX_COLORS),
      emoji: Math.random() < 0.16 ? pick(FX_EMOJIS) : null,
      rect: Math.random() < 0.6,
    });
  }
  if (fxParticles.length > 420) fxParticles = fxParticles.slice(-420);
  if (!fxRaf) fxRaf = requestAnimationFrame(tickFx);
}
function tickFx() {
  fxRaf = null;
  if (!fxCtx) return;
  fxCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  fxParticles = fxParticles.filter((p) => p.life > 0 && p.y < window.innerHeight + 60);
  for (const p of fxParticles) {
    p.x += p.vx; p.y += p.vy; p.vy += p.g; p.vx *= 0.985;
    p.rot += p.vr; p.life -= p.decay;
    fxCtx.save();
    fxCtx.globalAlpha = Math.max(p.life, 0);
    fxCtx.translate(p.x, p.y);
    fxCtx.rotate(p.rot);
    if (p.emoji) {
      fxCtx.font = `${p.size * 2.4}px serif`;
      fxCtx.textAlign = 'center'; fxCtx.textBaseline = 'middle';
      fxCtx.fillText(p.emoji, 0, 0);
    } else if (p.rect) {
      fxCtx.fillStyle = p.color;
      fxCtx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
    } else {
      fxCtx.fillStyle = p.color;
      fxCtx.beginPath(); fxCtx.arc(0, 0, p.size / 2.4, 0, Math.PI * 2); fxCtx.fill();
    }
    fxCtx.restore();
  }
  if (fxParticles.length) fxRaf = requestAnimationFrame(tickFx);
  else fxCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
}
function burstAt(el, count, opts) {
  let x = window.innerWidth / 2, y = window.innerHeight * 0.42;
  if (el && el.getBoundingClientRect) {
    const r = el.getBoundingClientRect();
    if (r.width || r.height) { x = r.left + r.width / 2; y = r.top + r.height / 2; }
  }
  spawnParticles(x, y, count, opts);
}
function confettiRain(count) {
  if (reducedMotion) return;
  const waves = 3;
  for (let w = 0; w < waves; w++) {
    setTimeout(() => {
      for (let i = 0; i < Math.ceil(count / waves); i++) {
        spawnParticles(Math.random() * window.innerWidth, -20 - Math.random() * 80, 1,
          { speed: 1.6, up: -1, gravity: 0.09 });
      }
    }, w * 260);
  }
}

/* --- キャラクター（島の住人🦜）のリアクション --- */
function showCheer(text, mood) {
  const box = document.getElementById('cheer');
  const bubble = document.getElementById('cheer-bubble');
  const mascot = document.getElementById('cheer-mascot');
  if (!box || !bubble || !mascot) return;
  bubble.textContent = text;
  mascot.textContent = mood === 'try' ? '🦉' : pick(['🦜', '🐢', '🦀', '🐬', '🦩']);
  box.classList.remove('hidden');
  box.classList.remove('cheer-pop', 'cheer-wiggle');
  void box.offsetWidth; // アニメーション再起動
  box.classList.add(mood === 'try' ? 'cheer-wiggle' : 'cheer-pop');
  clearTimeout(cheerTimer);
  cheerTimer = setTimeout(() => box.classList.add('hidden'), mood === 'try' ? 1600 : 1500);
}
function showCombo() {
  const badge = document.getElementById('combo-badge');
  if (!badge) return;
  if (comboCount < 2) { badge.classList.add('hidden'); return; }
  const tier = comboCount >= 10 ? '👑 レジェンド' : comboCount >= 8 ? '🌈 ミラクル'
    : comboCount >= 5 ? '🚀 スーパー' : comboCount >= 3 ? '🔥 すごい' : '✨ いいぞ';
  badge.textContent = `${tier} ${comboCount}れんぞく！`;
  badge.className = 'combo-badge' + (comboCount >= 5 ? ' combo-hot' : '');
  void badge.offsetWidth;
  badge.classList.add('combo-pop');
  clearTimeout(comboTimer);
  comboTimer = setTimeout(() => badge.classList.add('hidden'), 1800);
}
function popScreen() {
  if (reducedMotion) return;
  const el = document.getElementById('screen-game');
  if (!el || el.classList.contains('hidden')) return;
  el.classList.remove('celebrate-pop');
  void el.offsetWidth;
  el.classList.add('celebrate-pop');
  setTimeout(() => el.classList.remove('celebrate-pop'), 650);
}

/* --- スター獲得演出：星が飛んでカウンターに吸い込まれる --- */
function pulseStarCounters() {
  document.querySelectorAll('.star-count').forEach((el) => {
    el.classList.remove('star-pulse');
    void el.offsetWidth;
    el.classList.add('star-pulse');
  });
}
function flyStarsToCounter(gained) {
  if (reducedMotion || !document.body.animate) return;
  const target = document.getElementById('total-stars');
  const from = document.getElementById('feedback');
  if (!target) return;
  const tr = target.getBoundingClientRect();
  let sx = window.innerWidth / 2, sy = window.innerHeight * 0.55;
  if (from) { const fr = from.getBoundingClientRect(); if (fr.width) { sx = fr.left + fr.width / 2; sy = fr.top; } }
  const n = Math.min(gained, 5);
  for (let i = 0; i < n; i++) {
    const star = document.createElement('div');
    star.className = 'flying-star';
    star.textContent = '⭐';
    star.style.left = `${sx + (Math.random() - 0.5) * 90}px`;
    star.style.top = `${sy + (Math.random() - 0.5) * 30}px`;
    document.body.appendChild(star);
    const dx = tr.left + tr.width / 2 - sx;
    const dy = tr.top + tr.height / 2 - sy;
    const anim = star.animate([
      { transform: 'translate(-50%,-50%) scale(0.4) rotate(0deg)', opacity: 0 },
      { transform: `translate(calc(-50% + ${dx * 0.35}px), calc(-50% + ${dy * 0.35 - 90}px)) scale(1.9) rotate(200deg)`, opacity: 1, offset: 0.45 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.55) rotate(540deg)`, opacity: 1 },
    ], { duration: 850, delay: i * 110, easing: 'cubic-bezier(.3,.7,.4,1)', fill: 'forwards' });
    anim.onfinish = () => { star.remove(); pulseStarCounters(); };
    setTimeout(() => star.remove(), 1600 + i * 110);
  }
}

/* --- リワードトースト（解放・新規ことば） --- */
function showRewardToast(html, ms) {
  const toast = document.getElementById('reward-toast');
  if (!toast) return;
  toast.innerHTML = html;
  toast.classList.remove('hidden', 'toast-in');
  void toast.offsetWidth;
  toast.classList.add('toast-in');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.add('hidden'), ms || 2800);
}

/* --- 島の成長・バッジ・称号（累計スターで解放） --- */
const ISLAND_UNLOCKS = [
  { stars: 0,   emoji: '🌴', name: 'やしの木', title: 'しまの たんけんか' },
  { stars: 10,  emoji: '🌸', name: 'さくらの木', title: 'はなさく たんけんか' },
  { stars: 25,  emoji: '🐢', name: 'ウミガメさん', title: 'うみの ともだち' },
  { stars: 50,  emoji: '🏠', name: 'しまのおうち', title: 'しまの じゅうにん' },
  { stars: 75,  emoji: '🌈', name: 'にじ', title: 'にじを かける人' },
  { stars: 100, emoji: '⛵', name: 'ヨット', title: 'うみの ぼうけんか' },
  { stars: 150, emoji: '🦜', name: 'オウムのなかま', title: 'ことばの つかい手' },
  { stars: 200, emoji: '🎡', name: 'かんらんしゃ', title: 'しまの にんきもの' },
  { stars: 300, emoji: '🏰', name: 'おしろ', title: 'しまの おうじ・おひめさま' },
  { stars: 500, emoji: '👑', name: 'おうかん', title: 'まなびアイランドの 王さま・女王さま' },
];
const ISLAND_SEEN_KEY = 'manabi-island-unlocks';
function unlockedItems(stars) { return ISLAND_UNLOCKS.filter((u) => stars >= u.stars); }
function currentTitle(stars) {
  const got = unlockedItems(stars);
  return got.length ? got[got.length - 1].title : ISLAND_UNLOCKS[0].title;
}
function nextUnlock(stars) { return ISLAND_UNLOCKS.find((u) => stars < u.stars) || null; }
function loadSeenUnlocks() {
  try {
    const raw = localStorage.getItem(ISLAND_SEEN_KEY);
    if (raw == null) {
      // 既存ユーザー: 今すでに解放済みの分は静かに既読にして、島に反映だけする
      const seen = unlockedItems(totalStars).map((u) => u.stars);
      localStorage.setItem(ISLAND_SEEN_KEY, JSON.stringify(seen));
      return seen;
    }
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch (e) { return []; }
}
function checkIslandUnlocks(before, after) {
  const seen = loadSeenUnlocks();
  const fresh = ISLAND_UNLOCKS.filter((u) => u.stars > before && u.stars <= after && !seen.includes(u.stars));
  if (!fresh.length) return;
  try {
    localStorage.setItem(ISLAND_SEEN_KEY, JSON.stringify(seen.concat(fresh.map((u) => u.stars))));
  } catch (e) { /* 保存できなくても演出は出す */ }
  const u = fresh[fresh.length - 1];
  setTimeout(() => {
    showRewardToast(`🎊 しまが そだったよ！<br><span class="toast-big">${u.emoji}</span><br>「${u.name}」が あらわれた！<br><small>しょうごう：${u.title}</small>`, 3600);
    confettiRain(90);
    burstAt(null, 70, { speed: 9 });
    soundUnlock();
    showCheer('しまが そだったーー！！🎊', 'good');
  }, 650);
}
function renderIsland() {
  const scene = document.getElementById('island-scene');
  if (!scene) return;
  const got = unlockedItems(totalStars);
  const next = nextUnlock(totalStars);
  scene.innerHTML =
    '<span class="island-sun">☀️</span>' +
    (totalStars >= 75 ? '<span class="island-rainbow">🌈</span>' : '') +
    '<span class="island-land">🏝️</span>' +
    got.filter((u) => u.stars !== 75).map((u, i) =>
      `<span class="island-item" style="animation-delay:${(i % 5) * 0.35}s" title="${u.name}">${u.emoji}</span>`).join('') +
    '<span class="island-sea">🌊🌊🌊</span>';
  const titleEl = document.getElementById('island-title');
  if (titleEl) titleEl.textContent = `🏅 しょうごう：${currentTitle(totalStars)}`;
  const bar = document.getElementById('island-progress-bar');
  const nextEl = document.getElementById('island-next');
  if (next) {
    const prevAt = got.length ? got[got.length - 1].stars : 0;
    const pct = Math.min(100, Math.round(((totalStars - prevAt) / (next.stars - prevAt)) * 100));
    if (bar) bar.style.width = `${pct}%`;
    if (nextEl) nextEl.textContent = `つぎは ⭐${next.stars}こで ${next.emoji}「${next.name}」！ あと ${next.stars - totalStars}こ`;
  } else {
    if (bar) bar.style.width = '100%';
    if (nextEl) nextEl.textContent = '🎉 しまは かんせい！ ぜんぶ あつめたね！';
  }
  const badges = document.getElementById('badge-row');
  if (badges) {
    badges.innerHTML = ISLAND_UNLOCKS.map((u) => totalStars >= u.stars
      ? `<span class="badge got" title="⭐${u.stars} ${u.name}">${u.emoji}</span>`
      : `<span class="badge locked" title="⭐${u.stars}で解放">🔒<small>${u.stars}</small></span>`).join('');
  }
}

/* --- 共通フック本体 --- */
function celebrateCorrect() {
  comboCount++;
  const fb = document.getElementById('feedback');
  const correctBtn = document.querySelector('.choice-btn.correct, .target-bubble.hit, .memory-card.matched');
  burstAt(correctBtn || fb, Math.min(38 + comboCount * 9, 110), { speed: 8 });
  if (comboCount >= 3) confettiRain(Math.min(24 + comboCount * 6, 70));
  showCheer(comboCount >= 5 ? `${comboCount}れんぞく！とまらない！！🔥` : pick(CHEERS), 'good');
  showCombo();
  popScreen();
}
function encourageTry() {
  comboCount = 0;
  showCombo();
  showCheer(pick(ENCOURAGES), 'try');
  // ヒント表示（この直後に各ゲームが文面を入れる）へ光るクラスを付ける
  setTimeout(() => {
    const fb = document.getElementById('feedback');
    if (fb && fb.classList.contains('try')) fb.classList.add('hint-glow');
  }, 0);
}
function celebrateFinish() {
  confettiRain(150);
  burstAt(null, 90, { speed: 10 });
  setTimeout(() => burstAt(null, 70, { speed: 9 }), 420);
  showCheer('クリアーーー！！🎊🏆', 'good');
  comboCount = 0;
  showCombo();
}
function celebrateNewWord(word, emoji) {
  showRewardToast(`📚 あたらしい ことば ゲット！<br><span class="toast-big">${emoji || '🔤'}</span><br>「${word}」を ことばずかんに とうろく！`, 2600);
  burstAt(document.getElementById('feedback'), 46, { speed: 7 });
  soundNewWord();
}

/* ============ 効果音（Web Audio API） ============ */
let audioCtx = null;
function tone(freq, start, dur, type = 'sine', vol = 0.15) {
  if (muted) return;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const t0 = audioCtx.currentTime + start;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(t0);
    osc.stop(t0 + dur);
  } catch (e) { /* 音が出なくても遊べるようにする */ }
}
function soundCorrect() {
  // 上昇アルペジオ＋キラキラ。コンボが伸びるほど音が増えて高くなる
  const base = [523, 659, 784, 1047];
  base.forEach((f, i) => tone(f, i * 0.09, 0.22, 'triangle', 0.16));
  tone(1568, 0.3, 0.25, 'sine', 0.08);
  tone(2093, 0.4, 0.3, 'sine', 0.06);
  if (comboCount >= 2) tone(1319, 0.36, 0.25, 'triangle', 0.12);
  if (comboCount >= 4) { tone(1568, 0.45, 0.3, 'triangle', 0.12); tone(2637, 0.55, 0.35, 'sine', 0.05); }
  celebrateCorrect();
}
function soundTry() {
  // 責めない、温かく励ます音（下がり切らず、次へつながる）
  tone(392, 0, 0.18, 'sine', 0.09);
  tone(494, 0.16, 0.22, 'sine', 0.09);
  encourageTry();
}
function soundFinish() {
  // ファンファーレ：和音＋上昇＋最後に大きく
  [523, 659, 784].forEach((f) => tone(f, 0, 0.35, 'triangle', 0.14));
  [587, 740, 880].forEach((f) => tone(f, 0.28, 0.35, 'triangle', 0.14));
  [659, 784, 1047, 1319].forEach((f) => tone(f, 0.56, 0.7, 'triangle', 0.16));
  tone(2093, 0.7, 0.6, 'sine', 0.07);
  tone(2637, 0.9, 0.7, 'sine', 0.05);
  celebrateFinish();
}
function soundUnlock() {
  [784, 988, 1175, 1568].forEach((f, i) => tone(f, i * 0.12, 0.35, 'triangle', 0.15));
  tone(2349, 0.55, 0.5, 'sine', 0.06);
}
function soundNewWord() {
  tone(1047, 0, 0.18, 'sine', 0.1);
  tone(1568, 0.12, 0.28, 'sine', 0.09);
}

/* ============ 画面遷移 ============ */
function showScreen(id) {
  ['screen-top', 'screen-game', 'screen-result', 'screen-zukan'].forEach((s) => {
    document.getElementById(s).classList.toggle('hidden', s !== id);
  });
}

/* ============ データ ============ */
const COUNT_EMOJIS = ['🍎', '🍊', '🍓', '🍌', '🍇', '🍉', '🍑', '🐶', '🐱', '⭐', '🌸', '🚗'];

// もじ（ようちえん）：ことば・絵・さいしょのひらがな
const MOJI_KIDS = [
  ['りんご', '🍎', 'り'], ['みかん', '🍊', 'み'], ['いちご', '🍓', 'い'],
  ['ばなな', '🍌', 'ば'], ['ぶどう', '🍇', 'ぶ'], ['すいか', '🍉', 'す'],
  ['もも', '🍑', 'も'], ['さくらんぼ', '🍒', 'さ'], ['いぬ', '🐶', 'い'],
  ['ねこ', '🐱', 'ね'], ['うま', '🐴', 'う'], ['とり', '🐦', 'と'],
  ['ぞう', '🐘', 'ぞ'], ['うさぎ', '🐰', 'う'], ['かめ', '🐢', 'か'],
  ['さかな', '🐟', 'さ'], ['くるま', '🚗', 'く'], ['でんしゃ', '🚃', 'で'],
  ['ばす', '🚌', 'ば'], ['ひこうき', '✈️', 'ひ'], ['ふね', '🚢', 'ふ'],
  ['はな', '🌸', 'は'], ['つき', '🌙', 'つ'], ['ほし', '⭐', 'ほ'],
  ['たいよう', '☀️', 'た'], ['かさ', '🌂', 'か'], ['ぼうし', '🧢', 'ぼ'],
  ['けーき', '🍰', 'け'], ['あいす', '🍦', 'あ'], ['めがね', '👓', 'め'],
];

// カタカナ → ひらがな読み
const KATAKANA_WORDS = [
  ['パン', 'ぱん'], ['ネコ', 'ねこ'], ['イヌ', 'いぬ'], ['ケーキ', 'けーき'],
  ['バス', 'ばす'], ['テレビ', 'てれび'], ['ラジオ', 'らじお'], ['ピアノ', 'ぴあの'],
  ['サッカー', 'さっかー'], ['バナナ', 'ばなな'], ['トマト', 'とまと'], ['レモン', 'れもん'],
  ['メロン', 'めろん'], ['カメラ', 'かめら'], ['ノート', 'のーと'], ['ペン', 'ぺん'],
  ['ドア', 'どあ'], ['ベッド', 'べっど'], ['コップ', 'こっぷ'], ['タクシー', 'たくしー'],
];

// 小1〜小3配当漢字の読み（語で出題）
const KANJI_WORDS = [
  ['山', 'やま'], ['川', 'かわ'], ['田', 'た'], ['雨', 'あめ'], ['雪', 'ゆき'],
  ['海', 'うみ'], ['空', 'そら'], ['森', 'もり'], ['花', 'はな'], ['鳥', 'とり'],
  ['魚', 'さかな'], ['犬', 'いぬ'], ['猫', 'ねこ'], ['馬', 'うま'], ['牛', 'うし'],
  ['春', 'はる'], ['夏', 'なつ'], ['秋', 'あき'], ['冬', 'ふゆ'], ['朝', 'あさ'],
  ['夜', 'よる'], ['電車', 'でんしゃ'], ['駅', 'えき'], ['先生', 'せんせい'],
  ['学校', 'がっこう'], ['友達', 'ともだち'], ['家族', 'かぞく'], ['明日', 'あした'],
  ['今日', 'きょう'], ['天気', 'てんき'],
];

/* ============ 問題ジェネレータ ============ */
// 戻り値: { html, choices:[], answer, hint, emojiChoices?:bool }

function qNumberKids() {
  if (Math.random() < 0.5) {
    // かずをかぞえよう
    const emoji = pick(COUNT_EMOJIS);
    const n = Math.random() < 0.3 ? rand(11, 20) : rand(1, 10);
    return {
      html: `<span class="prompt">いくつ あるかな？</span><span class="emoji-row">${emoji.repeat(n)}</span>`,
      choices: numberChoices(n).map(String),
      answer: String(n),
      hint: 'ゆっくり 1つずつ かぞえてみよう。',
    };
  }
  // かんたんな たし算（合計10まで、絵ヒント付き）
  const a = rand(1, 9);
  const b = rand(1, 10 - a);
  const emoji = pick(COUNT_EMOJIS);
  return {
    html: `<span class="prompt">あわせて いくつ？</span>` +
      `<span class="formula">${a} ＋ ${b} ＝ ？</span><br>` +
      `<span class="hint-emoji">${emoji.repeat(a)} ＋ ${emoji.repeat(b)}</span>`,
    choices: numberChoices(a + b).map(String),
    answer: String(a + b),
    hint: 'えを ぜんぶ かぞえると こたえに なるよ。',
  };
}

function qNumberElem() {
  const kind = pick(['add', 'sub', 'mul']);
  if (kind === 'add') {
    const a = rand(12, 99), b = rand(11, 99);
    return {
      html: `<span class="prompt">けいさんしよう</span><span class="formula">${a} ＋ ${b} ＝ ？</span>`,
      choices: numberChoices(a + b).map(String),
      answer: String(a + b),
      hint: '一のくらいから じゅんに たしてみよう。',
    };
  }
  if (kind === 'sub') {
    const a = rand(21, 99), b = rand(11, a - 1);
    return {
      html: `<span class="prompt">けいさんしよう</span><span class="formula">${a} － ${b} ＝ ？</span>`,
      choices: numberChoices(a - b).map(String),
      answer: String(a - b),
      hint: '一のくらいから じゅんに ひいてみよう。たりないときは 十のくらいから かりてくるよ。',
    };
  }
  const a = rand(2, 9), b = rand(2, 9);
  return {
    html: `<span class="prompt">九九の けいさん</span><span class="formula">${a} × ${b} ＝ ？</span>`,
    choices: numberChoices(a * b).map(String),
    answer: String(a * b),
    hint: `${a}の段の 九九を おもいだしてね。`,
  };
}

function qMojiKids() {
  const item = pick(MOJI_KIDS);
  const [word, emoji, kana] = item;
  if (Math.random() < 0.5) {
    // 絵 → ひらがな（さいしょの文字）
    const pool = MOJI_KIDS.map((m) => m[2]);
    return {
      html: `<span class="prompt">この えの ことばは、どの ひらがなから はじまる？</span><span class="emoji-row">${emoji}</span>`,
      choices: makeChoices(kana, pool),
      answer: kana,
      hint: `「${word}」と こえに だして いってみよう。さいしょの おとは？`,
    };
  }
  // ひらがな → 絵
  const others = shuffle(MOJI_KIDS.filter((m) => m[1] !== emoji)).slice(0, 3);
  return {
    html: `<span class="prompt">この ひらがなから はじまる えは どれ？</span><span class="big-kana">${kana}</span>`,
    choices: shuffle([emoji, ...others.map((m) => m[1])]),
    answer: emoji,
    emojiChoices: true,
    hint: `「${kana}」から はじまる ことばを かんがえてね。たとえば「${word}」。`,
  };
}

function qMojiElem() {
  if (Math.random() < 0.5) {
    const [kata, hira] = pick(KATAKANA_WORDS);
    const pool = KATAKANA_WORDS.map((w) => w[1]);
    return {
      html: `<span class="prompt">カタカナの よみかたは？</span><span class="big-word">${kata}</span>`,
      choices: makeChoices(hira, pool),
      answer: hira,
      hint: 'カタカナを 1文字ずつ ひらがなに かえて よんでみよう。',
    };
  }
  const [kanji, yomi] = pick(KANJI_WORDS);
  const pool = KANJI_WORDS.map((w) => w[1]);
  return {
    html: `<span class="prompt">かんじの よみかたは？</span><span class="big-word">${kanji}</span>`,
    choices: makeChoices(yomi, pool),
    answer: yomi,
    hint: `「${kanji}」を つかった ことばを おもいだしてみよう。`,
  };
}

/* ---- とけい ---- */
const MIN_READING = {
  0: '', 5: '5ふん', 10: '10ぷん', 15: '15ふん', 20: '20ぷん', 25: '25ふん',
  30: '30ぷん', 35: '35ふん', 40: '40ぷん', 45: '45ふん', 50: '50ぷん', 55: '55ふん',
};
const timeLabel = (h, m) => `${h}じ${MIN_READING[m]}`;

function clockSVG(h, m) {
  const cx = 110, cy = 110, r = 100;
  let ticks = '';
  for (let i = 0; i < 60; i++) {
    const ang = (i * 6 * Math.PI) / 180;
    const big = i % 5 === 0;
    const r1 = big ? r - 14 : r - 7;
    ticks += `<line x1="${cx + r1 * Math.sin(ang)}" y1="${cy - r1 * Math.cos(ang)}" x2="${cx + r * Math.sin(ang)}" y2="${cy - r * Math.cos(ang)}" stroke="#456" stroke-width="${big ? 3 : 1.5}"/>`;
  }
  let nums = '';
  for (let n = 1; n <= 12; n++) {
    const ang = (n * 30 * Math.PI) / 180;
    nums += `<text x="${cx + (r - 28) * Math.sin(ang)}" y="${cy - (r - 28) * Math.cos(ang)}" text-anchor="middle" dominant-baseline="central" font-size="20" font-weight="bold" fill="#234">${n}</text>`;
  }
  const hAng = (((h % 12) * 30 + m * 0.5) * Math.PI) / 180;
  const mAng = ((m * 6) * Math.PI) / 180;
  return `<svg viewBox="0 0 220 220" role="img" aria-label="とけい">
    <circle cx="${cx}" cy="${cy}" r="${r + 4}" fill="#fff" stroke="#ff9f1c" stroke-width="6"/>
    ${ticks}${nums}
    <line x1="${cx}" y1="${cy}" x2="${cx + 52 * Math.sin(hAng)}" y2="${cy - 52 * Math.cos(hAng)}" stroke="#234" stroke-width="8" stroke-linecap="round"/>
    <line x1="${cx}" y1="${cy}" x2="${cx + 78 * Math.sin(mAng)}" y2="${cy - 78 * Math.cos(mAng)}" stroke="#e8590c" stroke-width="5" stroke-linecap="round"/>
    <circle cx="${cx}" cy="${cy}" r="7" fill="#234"/>
  </svg>`;
}

function qClock() {
  const h = rand(1, 12);
  let m, candidates;
  if (course === 'kids') {
    m = pick([0, 30]);
    candidates = [];
    [0, 30].forEach((mm) => {
      [h, h === 12 ? 1 : h + 1, h === 1 ? 12 : h - 1].forEach((hh) => candidates.push(timeLabel(hh, mm)));
    });
  } else {
    m = pick([0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55]);
    candidates = [];
    [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55].forEach((mm) => candidates.push(timeLabel(h, mm)));
    [h === 12 ? 1 : h + 1, h === 1 ? 12 : h - 1].forEach((hh) => candidates.push(timeLabel(hh, m)));
  }
  return {
    html: `<span class="prompt">いま なんじ？</span>${clockSVG(h, m)}`,
    choices: makeChoices(timeLabel(h, m), candidates),
    answer: timeLabel(h, m),
    hint: course === 'kids'
      ? 'みじかい針（はり）が さす数字が「○じ」。ながい針が 12 なら ちょうど、6 なら 30ぷんだよ。'
      : 'ながい針は 1めもりで 5ふん。みじかい針の 数字と あわせて よんでみよう。',
  };
}

/* ---- おみせやさん ---- */
const SHOP_ITEMS_KIDS = [
  ['りんご', '🍎'], ['パン', '🍞'], ['ケーキ', '🍰'], ['アイス', '🍦'],
  ['ドーナツ', '🍩'], ['あめ', '🍬'], ['ジュース', '🧃'], ['クッキー', '🍪'],
  ['バナナ', '🍌'], ['みかん', '🍊'],
];
const SHOP_ITEMS_ELEM = [
  ...SHOP_ITEMS_KIDS,
  ['ほん', '📕'], ['えんぴつ', '✏️'], ['ノート', '📓'], ['ぼうし', '🧢'],
  ['おにぎり', '🍙'], ['プリン', '🍮'], ['サンドイッチ', '🥪'], ['はな', '💐'],
];

// 金額（10円単位）→ コインの組み合わせ文字列。例: 160 → 「100円玉×1・50円玉×1・10円玉×1」
// ときどき大きなコインを細かく崩して、組み合わせにバリエーションを出す
function coinComboText(total) {
  const counts = { 500: 0, 100: 0, 50: 0, 10: 0 };
  let rest = total;
  [500, 100, 50, 10].forEach((d) => { counts[d] = Math.floor(rest / d); rest %= d; });
  if (Math.random() < 0.35) {
    if (counts[500] >= 1) { counts[500]--; counts[100] += 5; }
    else if (counts[100] >= 1) { counts[100]--; counts[50] += 2; }
    else if (counts[50] >= 1) { counts[50]--; counts[10] += 5; }
  }
  return [500, 100, 50, 10].filter((d) => counts[d] > 0).map((d) => `${d}円玉×${counts[d]}`).join('・');
}

// ぴったり払う問題の選択肢（正解＋合計金額が違う3つ）。文字列が一意に合計を表すので重複しない
function shopExactChoices(price) {
  const answer = coinComboText(price);
  const offsets = shuffle([10, -10, 20, -20, 30, -30, 40, -40, 50, 60, 70, 80, 90, 100]);
  const totals = [];
  for (const off of offsets) {
    const t = price + off;
    if (t >= 10 && t !== price && !totals.includes(t)) totals.push(t);
    if (totals.length >= 3) break;
  }
  return { choices: shuffle([answer, ...totals.map((t) => coinComboText(t))]), answer };
}

function qShopKids() {
  const [name, emoji] = pick(SHOP_ITEMS_KIDS);
  const price = rand(2, 10) * 10; // 20〜100円
  const { choices, answer } = shopExactChoices(price);
  return {
    html: `<span class="prompt">🧑‍🍳「${name}は ${price}えん です」</span><span class="emoji-row">${emoji}</span><span class="prompt">ぴったり はらえるのは どれ？</span>`,
    choices,
    answer,
    smallChoices: true,
    hint: `${price}えんに なる コインの あわせかたを さがそう。大きなコインから かんがえると わかりやすいよ。`,
    testMeta: { kind: 'exact', price },
  };
}

function qShopElem() {
  const [name, emoji] = pick(SHOP_ITEMS_ELEM);
  if (Math.random() < 0.5) {
    // おつり（500円玉または1000円札を出す）
    const useThousand = Math.random() < 0.5;
    const price = useThousand ? rand(51, 99) * 10 : rand(11, 49) * 10;
    const paid = useThousand ? 1000 : 500;
    const change = paid - price;
    return {
      html: `<span class="prompt">🧑‍🍳「${name}は ${price}えん です」</span><span class="emoji-row">${emoji}</span><span class="prompt">${paid}えんを だしたら、おつりは いくら？</span>`,
      choices: numberChoices(change).map(String),
      answer: String(change),
      hint: `${paid} － ${price} を けいさんしてみよう。`,
      testMeta: { kind: 'change', price, paid },
    };
  }
  // ぴったり払う（120〜990円）
  const price = rand(12, 99) * 10;
  const { choices, answer } = shopExactChoices(price);
  return {
    html: `<span class="prompt">🧑‍🍳「${name}は ${price}えん です」</span><span class="emoji-row">${emoji}</span><span class="prompt">ぴったり はらえるのは どれ？</span>`,
    choices,
    answer,
    smallChoices: true,
    hint: '500円玉・100円玉・50円玉・10円玉を、大きなものから じゅんに あわせていこう。',
    testMeta: { kind: 'exact', price },
  };
}

/* ---- たるかぞえ（立体カウント） ---- */
// 高さマップ: 3×3の各マスに下から積まれた樽の段数。総数＝段数の合計（浮いた樽は構造上できない）
function taruHiddenExists(h) {
  // 同じ斜め列（c-r が同じ）で、奥のマスより手前のマスが同じか高く積まれていれば「隠れる段」がある
  for (let d = -2; d <= 2; d++) {
    const cells = [];
    for (let r = 0; r < 3; r++) {
      const c = r + d;
      if (c >= 0 && c < 3) cells.push(h[r][c]);
    }
    for (let i = 0; i < cells.length; i++) {
      for (let j = i + 1; j < cells.length; j++) {
        if (cells[i] >= 1 && cells[j] >= cells[i]) return true;
      }
    }
  }
  return false;
}

// 積み方のルール（階段ルール）: 同じ斜め列（c-r が同じ＝等角投影で同じ画面列に並ぶマス同士）では、
// 奥（r が小さい）ほど段数が多いか同じになる積み方だけを出す。
// 手前の柱が高いと奥の柱の天面が隠れて数えられないため、奥→手前に向かって段数が増えない形に限定し、
// 全ての柱の天面（上面楕円）が必ず見えるようにする。
// 並べ替えは斜め列ごとの段数の合計を変えないので、コース別の総数範囲はそのまま保たれる。
function taruApplyStairs(h) {
  for (let d = -2; d <= 2; d++) {
    const cells = [];
    for (let r = 0; r < 3; r++) {
      const c = r + d;
      if (c >= 0 && c < 3) cells.push([r, c]);
    }
    const vals = cells.map(([r, c]) => h[r][c]).sort((a, b) => b - a); // 奥→手前へ降順
    cells.forEach(([r, c], i) => { h[r][c] = vals[i]; });
  }
  return h;
}

function taruStairsOk(h) {
  for (let d = -2; d <= 2; d++) {
    let prev = Infinity;
    for (let r = 0; r < 3; r++) {
      const c = r + d;
      if (c < 0 || c > 2) continue;
      if (h[r][c] > prev) return false;
      prev = h[r][c];
    }
  }
  return true;
}

function genTaruHeights() {
  const empty = () => [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  if (course === 'kids') {
    for (let tries = 0; tries < 500; tries++) {
      const h = empty();
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) h[r][c] = Math.random() < 0.45 ? rand(1, 2) : 0;
      taruApplyStairs(h);
      const total = h.flat().reduce((a, b) => a + b, 0);
      if (total >= 4 && total <= 10 && h.flat().some((v) => v === 2) && taruStairsOk(h)) return h;
    }
    return [[1, 2, 0], [0, 1, 2], [1, 0, 1]]; // 合計8・階段ルール適合
  }
  for (let tries = 0; tries < 1000; tries++) {
    const h = empty();
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const x = Math.random();
        h[r][c] = x < 0.25 ? 0 : x < 0.55 ? 1 : x < 0.8 ? 2 : x < 0.93 ? 3 : 4;
      }
    }
    taruApplyStairs(h);
    const total = h.flat().reduce((a, b) => a + b, 0);
    if (total >= 12 && total <= 20 && Math.max(...h.flat()) >= 3 && taruHiddenExists(h) && taruStairsOk(h)) return h;
  }
  return [[3, 3, 1], [2, 3, 2], [1, 2, 2]]; // 合計19・隠れる段あり・階段ルール適合
}

// 高さマップを等角投影（アイソメトリック）SVGで描く。
// 地面はひし形タイル（2:1）、樽は上面楕円＋側面を持つ円柱として描く。
// 胴には帯（たが）などの横線を入れない（1個の樽が2つに割れて見えるため）。
// 段の境目は、上の段の底面の輪郭線と、その樽が下の樽に落とす柔らかい影で示す。
// 描画順は「奥のマス（r+c が小さい）→手前」「下の段→上の段」を守り、隠れる部分が自然に隠れる。
// 樽の幅(54)よりマスの横間隔(76)が広く、高さ1段(30)より手前マスとの縦ずれ(19×2段分=38)が効くため、
// 奥の柱は上面か側面上部が必ず少し見え、「柱がある」ことが読める寸法にしてある。
const TARU_GEO = { hw: 38, hh: 19, rx: 27, ry: 13, bh: 30, ox: 160, oy: 148 };

function taruBarrel(x, baseY, lv, hasAbove) {
  const { rx, ry, bh } = TARU_GEO;
  const botY = baseY - lv * bh; // この段の底面楕円の中心
  const topY = botY - bh; // この段の上面楕円の中心
  const odd = lv % 2 === 1; // 段ごとに色味を変えて境目を読みやすくする
  let s = '';
  // 側面（左が明るく右が濃いグラデーションで丸みを出す）
  s += `<path d="M ${x - rx} ${topY} L ${x - rx} ${botY} A ${rx} ${ry} 0 0 0 ${x + rx} ${botY} L ${x + rx} ${topY} Z" fill="url(#taruWood)" stroke="#7a4a21" stroke-width="2" stroke-linejoin="round"/>`;
  if (odd) {
    s += `<path d="M ${x - rx} ${topY} L ${x - rx} ${botY} A ${rx} ${ry} 0 0 0 ${x + rx} ${botY} L ${x + rx} ${topY} Z" fill="#5a3413" opacity="0.10"/>`;
  }
  // 上の段の樽が落とす影：接触部のすぐ下に、輪郭線ではなく放射グラデーションで
  // ふちが透明に消える柔らかい影として描く（胴の途中に横線は入れない）
  if (hasAbove) {
    s += `<ellipse cx="${x}" cy="${topY + ry + 2}" rx="${rx - 1}" ry="10" fill="url(#taruShade)"/>`;
  }
  // 樽板（縦の板）の線
  for (const off of [-12, 0, 12]) {
    s += `<line x1="${x + off}" y1="${topY + 5}" x2="${x + off}" y2="${botY - 2}" stroke="#7a4a21" stroke-width="1.2" opacity="0.16"/>`;
  }
  // 上面（ふた）：外側の楕円＋内側の楕円で厚みと輪郭をはっきりさせる
  s += `<ellipse cx="${x}" cy="${topY}" rx="${rx}" ry="${ry}" fill="${odd ? '#e9bd7f' : '#f2cd97'}" stroke="#7a4a21" stroke-width="2"/>`;
  s += `<ellipse cx="${x}" cy="${topY}" rx="${rx - 6}" ry="${ry - 3.5}" fill="none" stroke="#b9834a" stroke-width="1.6"/>`;
  return s;
}

function taruSVG(h) {
  const { hw, hh, ox, oy } = TARU_GEO;
  const cells = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) cells.push({ r, c, v: h[r][c] });
  cells.sort((a, b) => (a.r + a.c) - (b.r + b.c) || a.r - b.r);
  let s = '<svg class="taru-svg" viewBox="0 0 320 258" role="img" aria-label="つまれた たる">';
  s += '<defs><linearGradient id="taruWood" x1="0" y1="0" x2="1" y2="0">'
    + '<stop offset="0" stop-color="#dfa860"/><stop offset="0.45" stop-color="#c98a46"/>'
    + '<stop offset="1" stop-color="#9c652c"/></linearGradient>'
    + '<radialGradient id="taruShade">'
    + '<stop offset="0" stop-color="#3a2008" stop-opacity="0.30"/>'
    + '<stop offset="0.65" stop-color="#3a2008" stop-opacity="0.14"/>'
    + '<stop offset="1" stop-color="#3a2008" stop-opacity="0"/></radialGradient></defs>';
  // 地面のひし形タイル（市松模様で1マスずつ追えるようにする）
  for (const { r, c } of cells) {
    const x = ox + (c - r) * hw;
    const y = oy + (r + c) * hh;
    const fill = (r + c) % 2 === 0 ? '#c2e3a3' : '#add693';
    s += `<polygon points="${x},${y - hh} ${x + hw},${y} ${x},${y + hh} ${x - hw},${y}" fill="${fill}" stroke="#7cb35e" stroke-width="1.5"/>`;
  }
  // 樽の柱（マスごと：影→下の段から上の段へ）
  for (const { r, c, v } of cells) {
    if (v === 0) continue;
    const x = ox + (c - r) * hw;
    const yBase = oy + (r + c) * hh;
    s += `<ellipse cx="${x}" cy="${yBase + 5}" rx="31" ry="10" fill="#3d6027" opacity="0.28"/>`;
    for (let lv = 0; lv < v; lv++) s += taruBarrel(x, yBase, lv, lv + 1 < v);
  }
  return s + '</svg>';
}

// ヒント用：真上から見たマップ（各マスの段数を数字で表示）。r=0 が奥、r=2 が手前
function taruTopSVG(h) {
  const fills = ['#eef7e2', '#f7dfae', '#f2c879', '#eaa84f', '#dd8f33'];
  let s = '<svg class="taru-top-svg" viewBox="0 0 156 178" role="img" aria-label="うえから みた たるの マップ">';
  s += '<text x="78" y="14" text-anchor="middle" font-size="12" font-weight="bold" fill="#5b7a43">おく</text>';
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const v = h[r][c];
      const x = 4 + c * 50;
      const y = 20 + r * 50;
      s += `<rect x="${x}" y="${y}" width="46" height="46" rx="8" fill="${fills[v]}" stroke="#7cb35e" stroke-width="1.5"/>`;
      s += v > 0
        ? `<text x="${x + 23}" y="${y + 31}" text-anchor="middle" font-size="24" font-weight="bold" fill="#6b4420">${v}</text>`
        : `<text x="${x + 23}" y="${y + 30}" text-anchor="middle" font-size="16" fill="#9db98a">・</text>`;
    }
  }
  s += '<text x="78" y="174" text-anchor="middle" font-size="12" font-weight="bold" fill="#5b7a43">てまえ</text>';
  return s + '</svg>';
}

function qTaru() {
  const h = genTaruHeights();
  const total = h.flat().reduce((a, b) => a + b, 0);
  return {
    html: `<span class="prompt">たるは ぜんぶで いくつ？</span>${taruSVG(h)}`
      + '<button type="button" class="taru-hint-btn">🗺️ ヒント：うえから みる</button>'
      + `<div class="taru-topview" hidden>${taruTopSVG(h)}<span class="taru-top-cap">すうじは そのマスの たるの かずだよ</span></div>`
      + '<span class="prompt">かくれている たるも かぞえよう！</span>',
    choices: numberChoices(total).map(String),
    answer: String(total),
    hint: 'マスごとに、下から つみあがっている たるを かぞえて、ぜんぶ たしてみよう。',
    onRender: () => {
      const btn = document.querySelector('.taru-hint-btn');
      const view = document.querySelector('.taru-topview');
      if (!btn || !view) return;
      btn.addEventListener('click', () => {
        view.hidden = !view.hidden;
        btn.textContent = view.hidden ? '🗺️ ヒント：うえから みる' : '🗺️ ヒントを かくす';
      });
    },
    testMeta: { heights: h, total },
  };
}

/* ---- なぞときパズル ---- */
const ODD_SETS = {
  fruits: ['🍎', '🍊', '🍓', '🍌', '🍇', '🍉', '🍑', '🍒'],
  veggies: ['🥕', '🥦', '🍅', '🥒', '🌽'],
  animals: ['🐶', '🐱', '🐰', '🐴', '🐷', '🐮'],
  sea: ['🐟', '🐙', '🦀', '🐳', '🐠', '🦐'],
  vehicles: ['🚗', '🚌', '🚃', '✈️', '🚢', '🚲'],
  sweets: ['🍰', '🍦', '🍩', '🍬', '🍮', '🍫'],
};
// [なかま3つ の分類, なかまはずれ の分類]（分類どうしは重ならないので正解は必ず1つ）
const ODD_PAIRS = [
  ['fruits', 'vehicles'], ['veggies', 'vehicles'], ['animals', 'vehicles'],
  ['sea', 'sweets'], ['sweets', 'animals'], ['vehicles', 'fruits'],
  ['fruits', 'animals'], ['animals', 'sweets'], ['veggies', 'sweets'],
];

function qPuzzleOdd() {
  const [main, oddCat] = pick(ODD_PAIRS);
  const mains = shuffle(ODD_SETS[main].slice()).slice(0, 3);
  const odd = pick(ODD_SETS[oddCat]);
  return {
    html: '<span class="prompt">なかまはずれは どれ？</span><span class="prompt">3つは おなじ なかま、1つだけ ちがうよ</span>',
    choices: shuffle([odd, ...mains]),
    answer: odd,
    emojiChoices: true,
    hint: '3つは おなじ なかま。1つだけ ちがう なかまが まざっているよ。',
    testMeta: { type: 'odd', mainSet: ODD_SETS[main], odd },
  };
}

function seqEmojiQuestion(unit, showLen) {
  const shown = Array.from({ length: showLen }, (_, i) => unit[i % unit.length]);
  const next = unit[showLen % unit.length];
  return {
    html: `<span class="prompt">つぎに くるのは どれ？</span><span class="emoji-row">${shown.join('')} ➡️ ❓</span>`,
    choices: makeChoices(next, [...unit, '🍊', '🐱', '🚗', '🌷', '⭐']),
    answer: next,
    emojiChoices: true,
    hint: 'おなじ じゅんばんが くりかえされているよ。さいしょから 見なおしてみよう。',
    testMeta: { type: 'seq', unit, shown, next },
  };
}

function qPuzzleSeqKids() {
  const e = shuffle(['🍎', '🍌', '⭐', '🌙', '🍓', '🐶', '🌸', '🍇']).slice(0, 3);
  const unit = pick([[e[0], e[1]], [e[0], e[0], e[1]], [e[0], e[1], e[2]]]);
  return seqEmojiQuestion(unit, 5);
}

function qPuzzleSeqElem() {
  if (Math.random() < 0.3) {
    const e = shuffle(['🍎', '🍌', '⭐', '🌙', '🍓', '🐶', '🌸', '🍇']).slice(0, 3);
    const unit = pick([[e[0], e[1], e[2]], [e[0], e[0], e[1]], [e[0], e[1], e[0]]]);
    return seqEmojiQuestion(unit, 6);
  }
  const kind = pick(['add', 'sub', 'mul2']);
  let seq, next;
  if (kind === 'add') {
    const start = rand(1, 20), diff = rand(2, 9);
    seq = Array.from({ length: 5 }, (_, i) => start + diff * i);
    next = start + diff * 5;
  } else if (kind === 'sub') {
    const diff = rand(2, 8), start = rand(5 * diff + 2, 5 * diff + 40);
    seq = Array.from({ length: 5 }, (_, i) => start - diff * i);
    next = start - diff * 5;
  } else {
    const start = pick([1, 2, 3]);
    seq = Array.from({ length: 5 }, (_, i) => start * 2 ** i);
    next = start * 2 ** 5;
  }
  return {
    html: `<span class="prompt">つぎに くる かずは どれ？</span><span class="seq">${seq.join(' → ')} → ？</span>`,
    choices: numberChoices(next).map(String),
    answer: String(next),
    hint: 'となりどうしの かずが、どう かわっているか 見てみよう（たされている／ひかれている／2ばいに なっている）。',
    testMeta: { type: 'seqnum', seq, next },
  };
}

const SHAPE_EMOJIS = ['🍎', '🍌', '🐟', '🚗', '🌙', '⭐', '🍄', '🦋', '🐢', '✈️', '🍓', '🐶', '🍇', '🚃', '🌸', '🐙'];

function qPuzzleShape() {
  const target = pick(SHAPE_EMOJIS);
  const rot = course === 'elem' ? pick([0, 90, 180, 270]) : 0;
  const style = `filter: brightness(0); display: inline-block;${rot ? ` transform: rotate(${rot}deg);` : ''}`;
  return {
    html: `<span class="prompt">この シルエット（かげ）は どれかな？</span><span class="silhouette" style="${style}">${target}</span>`,
    choices: makeChoices(target, SHAPE_EMOJIS),
    answer: target,
    emojiChoices: true,
    hint: 'かたちの とくちょう（とがっている・まるい・あしや はねが あるか）を よく見てみよう。',
    testMeta: { type: 'shape', target },
  };
}

function qPuzzle() {
  const t = pick(['odd', 'seq', 'shape']);
  if (t === 'odd') return qPuzzleOdd();
  if (t === 'shape') return qPuzzleShape();
  return course === 'kids' ? qPuzzleSeqKids() : qPuzzleSeqElem();
}

const GENERATORS = {
  number: () => (course === 'kids' ? qNumberKids() : qNumberElem()),
  moji: () => (course === 'kids' ? qMojiKids() : qMojiElem()),
  clock: () => qClock(),
  shop: () => (course === 'kids' ? qShopKids() : qShopElem()),
  taru: () => qTaru(),
  puzzle: () => qPuzzle(),
};

/* ============ ゲーム進行 ============ */
const QUESTIONS_PER_SET = 10;
let currentGame = null;
let questions = [];
let qIndex = 0;
let earnedThisSet = 0;
let locked = false;

// カスタム進行ゲーム（たからさがし／まとあて）の後片付け（タイマー・キー監視の解除）
let customCleanup = null;
function runCustomCleanup() {
  if (customCleanup) {
    const f = customCleanup;
    customCleanup = null;
    f();
  }
}

const PRAISES = ['せいかい！すごい！🎉', 'やったね！せいかい！✨', 'ばっちり！せいかい！🌟'];

function startGame(game) {
  runCustomCleanup();
  comboCount = 0;
  showCombo();
  currentGame = game;
  qIndex = 0;
  earnedThisSet = 0;
  showScreen('screen-game');
  if (game === 'treasure') { startTreasure(); return; }
  if (game === 'target') { startTarget(); return; }
  if (game === 'memory') { startMemory(); return; }
  if (game === 'fishing') { startFishing(); return; }
  if (game === 'balance') { startBalance(); return; }
  if (game === 'timing') { startTiming(); return; }
  if (game === 'shiritori') { startShiritori(); return; }
  if (game === 'ondoku') { startOndoku(); return; }
  if (game === 'utsushi') { startUtsushi(); return; }
  if (game === 'kotoba') { startKotoba(); return; }
  questions = Array.from({ length: QUESTIONS_PER_SET }, () => GENERATORS[game]());
  renderQuestion();
}

function renderQuestion() {
  locked = false;
  const q = questions[qIndex];
  $('#progress').textContent = `だい ${qIndex + 1} もん ／ ${QUESTIONS_PER_SET} もん`;
  $('#question').innerHTML = q.html;
  $('#feedback').textContent = '';
  $('#feedback').className = 'feedback';
  const box = $('#choices');
  box.className = 'choices';
  box.innerHTML = '';
  q.choices.forEach((c) => {
    const btn = document.createElement('button');
    btn.className = 'choice-btn' + (q.emojiChoices ? ' emoji-choice' : '') + (q.smallChoices ? ' small-choice' : '');
    btn.textContent = c;
    btn.addEventListener('click', () => answer(btn, c));
    box.appendChild(btn);
  });
  if (q.onRender) q.onRender();
}

function answer(btn, choice) {
  if (locked || btn.classList.contains('wrong')) return;
  const q = questions[qIndex];
  const fb = $('#feedback');
  if (choice === q.answer) {
    locked = true;
    btn.classList.add('correct');
    totalStars++;
    earnedThisSet++;
    saveStars();
    soundCorrect();
    fb.textContent = `${pick(PRAISES)} スターを ゲット！`;
    fb.className = 'feedback good';
    document.querySelectorAll('.choice-btn').forEach((b) => (b.disabled = true));
    setTimeout(() => {
      qIndex++;
      if (qIndex >= QUESTIONS_PER_SET) finishSet();
      else renderQuestion();
    }, 1400);
  } else {
    btn.classList.add('wrong');
    btn.disabled = true;
    soundTry();
    fb.textContent = `おしい！ヒント：${q.hint} もういちど やってみよう💪`;
    fb.className = 'feedback try';
  }
}

function resultRankText() {
  if (earnedThisSet >= 10) return '👑 かんぺき チャンピオン！';
  if (earnedThisSet >= 8) return '🏆 すごい！スターコレクター！';
  if (earnedThisSet >= 5) return '🌟 いいぞ！しまの たんけんか！';
  if (earnedThisSet >= 1) return '🌈 よく がんばったね！';
  return '🐢 あきらめないのが いちばん！';
}
let resultCountTimer = null;
function renderResult(mainText, extraText) {
  soundFinish();
  const trophy = $('#result-trophy');
  if (trophy) trophy.textContent = earnedThisSet >= 10 ? '👑' : earnedThisSet >= 5 ? '🏆' : '🎖️';
  const rank = $('#result-rank');
  if (rank) rank.textContent = `${resultRankText()}　🏅 ${currentTitle(totalStars)}`;
  $('#result-text').textContent = mainText;
  const next = nextUnlock(totalStars);
  const unlockEl = $('#result-unlock');
  if (unlockEl) {
    unlockEl.textContent = next
      ? `🏝️ つぎは ⭐${next.stars}こで ${next.emoji}「${next.name}」が あらわれるよ！（あと ${next.stars - totalStars}こ）`
      : '🏝️ しまは かんせい！ぜんぶ あつめたね！';
  }
  showScreen('screen-result');
  // 獲得スターのカウントアップ＋星が1つずつ増える
  const starsEl = $('#result-stars');
  const target = Math.max(earnedThisSet, 0);
  clearInterval(resultCountTimer);
  let shown = 0;
  const paint = () => {
    starsEl.textContent = '⭐'.repeat(shown) +
      `\nスター ${shown}こ ゲット！（ぜんぶで ${totalStars}こ）` +
      (extraText ? `\n${extraText}` : '');
  };
  paint();
  if (target === 0 || reducedMotion) { shown = target; paint(); return; }
  resultCountTimer = setInterval(() => {
    shown++;
    paint();
    tone(900 + shown * 90, 0, 0.12, 'sine', 0.07);
    burstAt(starsEl, 10, { speed: 5 });
    if (shown >= target) clearInterval(resultCountTimer);
  }, 220);
}
function finishSet() {
  renderResult(
    earnedThisSet === QUESTIONS_PER_SET
      ? 'ぜんぶ せいかい！かんぺきだね！🏆'
      : `${QUESTIONS_PER_SET}もん おわったよ！`);
}

// カスタム進行ゲーム用の結果表示（既存の結果画面をそのまま使う）
function finishCustomSet(mainText, extraText) {
  runCustomCleanup();
  renderResult(mainText, extraText);
}

function setFeedback(text, kind) {
  const fb = $('#feedback');
  fb.textContent = text;
  fb.className = 'feedback' + (kind ? ` ${kind}` : '');
}

/* ============ まとあてアクション ============ */
const TARGET_KANA_KIDS = ['あ', 'い', 'う', 'え', 'お', 'か', 'き', 'く', 'け', 'こ', 'さ', 'し', 'す', 'せ', 'そ', 'た', 'ち', 'つ', 'て', 'と'];
const TARGET_KANA_ELEM = ['ア', 'イ', 'ウ', 'エ', 'オ', 'カ', 'キ', 'ク', 'ケ', 'コ', 'サ', 'シ', 'ス', 'セ', 'ソ', 'タ', 'チ', 'ツ', 'テ', 'ト'];

// 戻り値: { prompt, labels:[4つ], correct }（correct は labels にちょうど1つ含まれる）
function genTargetRound() {
  if (course === 'kids') {
    if (Math.random() < 0.5) {
      const c = pick(TARGET_KANA_KIDS);
      return { prompt: `「${c}」を ねらえ！`, labels: makeChoices(c, TARGET_KANA_KIDS), correct: c };
    }
    const n = rand(1, 10);
    return { prompt: `${n}を ねらえ！`, labels: numberChoices(n).map(String), correct: String(n) };
  }
  if (Math.random() < 0.5) {
    const a = rand(2, 9), b = rand(2, 9);
    return { prompt: `${a} × ${b} の こたえを ねらえ！`, labels: numberChoices(a * b).map(String), correct: String(a * b) };
  }
  const c = pick(TARGET_KANA_ELEM);
  return { prompt: `「${c}」を ねらえ！`, labels: makeChoices(c, TARGET_KANA_ELEM), correct: c };
}

let targetState = null;

function startTarget() {
  targetState = { round: 0, lock: false, timer: null, current: null };
  customCleanup = () => {
    if (targetState && targetState.timer) clearTimeout(targetState.timer);
    targetState = null;
  };
  renderTargetRound();
}

function renderTargetRound() {
  const st = targetState;
  if (!st) return;
  st.lock = false;
  const r = genTargetRound();
  st.current = r;
  $('#progress').textContent = `だい ${st.round + 1} もん ／ ${QUESTIONS_PER_SET} もん`;
  $('#question').innerHTML = `<span class="prompt">🎯 まとあてアクション</span><span class="big-word">${r.prompt}</span>`;
  setFeedback('', '');
  const box = $('#choices');
  box.className = 'choices stage-mode';
  box.innerHTML = '';
  const stage = document.createElement('div');
  stage.className = 'target-stage';
  const slots = shuffle([[5, 6], [55, 2], [28, 50], [72, 46]]);
  r.labels.forEach((label, i) => {
    const b = document.createElement('button');
    b.className = 'target-bubble';
    b.textContent = label;
    b.style.left = `${slots[i][0]}%`;
    b.style.top = `${slots[i][1]}%`;
    b.style.animationDuration = `${(2.6 + Math.random() * 1.6).toFixed(2)}s`;
    b.style.animationDelay = `${(Math.random() * 0.8).toFixed(2)}s`;
    b.addEventListener('click', () => tapTarget(b, label));
    stage.appendChild(b);
  });
  box.appendChild(stage);
}

function tapTarget(btn, label) {
  const st = targetState;
  if (!st || st.lock || btn.classList.contains('miss')) return;
  if (label === st.current.correct) {
    st.lock = true;
    btn.classList.add('hit');
    totalStars++;
    earnedThisSet++;
    saveStars();
    soundCorrect();
    setFeedback(`${pick(PRAISES)} スターを ゲット！`, 'good');
    st.timer = setTimeout(() => {
      if (targetState !== st) return; // 途中で離脱・再開していたら何もしない
      st.round++;
      if (st.round >= QUESTIONS_PER_SET) {
        targetState = null;
        finishCustomSet(
          earnedThisSet === QUESTIONS_PER_SET
            ? 'ぜんぶ あたった！かんぺきだね！🏆'
            : `${QUESTIONS_PER_SET}もん おわったよ！`
        );
      } else {
        renderTargetRound();
      }
    }, 1200);
  } else {
    btn.classList.add('miss');
    btn.disabled = true;
    soundTry();
    setFeedback('おしい！ よく見て もういちど ねらってみよう💪', 'try');
  }
}

/* ============ たからさがしアドベンチャー ============ */
// マップ記号: S=スタート, C=かぎの宝箱, B=おたから宝箱, D=かぎ付きの扉, G=ゴール(⛩️), #=き(壁), .=みち
// 流れ: 宝箱のクイズに正解して鍵を集め → 鍵で扉を開けて → 次のエリアへ → ゴール
const TREASURE_MAPS = [
  [
    'S..#C.',
    '.#.##.',
    '.#.D..',
    '.####.',
    'C...DG',
    '..B..#',
  ],
  [
    'SC.#..',
    '.#.##.',
    '.#.DC.',
    '.#####',
    '..B.DG',
    'C..#.#',
  ],
  [
    'S.#C#C',
    '..#.#.',
    '#.D...',
    '#.###.',
    'C..DB#',
    '.#.#DG',
  ],
];

function parseTreasureMap(rows) {
  const grid = rows.map((r) => r.split(''));
  let start = null;
  let goal = null;
  const chests = [];
  const doors = [];
  grid.forEach((row, y) => row.forEach((c, x) => {
    if (c === 'S') start = { x, y };
    if (c === 'G') goal = { x, y };
    if (c === 'C') chests.push({ x, y, kind: 'key', opened: false });
    if (c === 'B') chests.push({ x, y, kind: 'bonus', opened: false });
    if (c === 'D') doors.push({ x, y, opened: false });
  }));
  return { grid, start, goal, chests, doors };
}

let treasure = null;

function startTreasure() {
  const parsed = parseTreasureMap(pick(TREASURE_MAPS));
  treasure = { ...parsed, px: parsed.start.x, py: parsed.start.y, busy: false, keys: 0 };
  customCleanup = () => {
    document.removeEventListener('keydown', treasureKeys);
    treasure = null;
  };
  document.addEventListener('keydown', treasureKeys);
  setFeedback('たからばこで かぎ🔑を あつめて、とびら🚪を あけながら ゴールを めざそう！', '');
  renderTreasureMap();
}

function treasureKeys(e) {
  if (!treasure || treasure.busy) return;
  const dirs = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
  const d = dirs[e.key];
  if (d) {
    e.preventDefault();
    treasureMove(d[0], d[1]);
  }
}

function renderTreasureMap() {
  const t = treasure;
  if (!t) return;
  const opened = t.chests.filter((c) => c.opened).length;
  $('#progress').textContent = `🔑 かぎ ×${t.keys}　🎁 たからばこ ${opened}／${t.chests.length}`;
  let cells = '';
  for (let y = 0; y < t.grid.length; y++) {
    for (let x = 0; x < t.grid[y].length; x++) {
      const c = t.grid[y][x];
      let cls = 'map-cell';
      let content = '';
      if (c === '#') { cls += ' wall'; content = '🌴'; }
      else if (c === 'G') { cls += ' goal open'; content = '⛩️'; }
      const door = t.doors.find((d) => d.x === x && d.y === y);
      if (door) { cls += door.opened ? ' door-open' : ' door'; content = '🚪'; }
      const chest = t.chests.find((ch) => ch.x === x && ch.y === y);
      if (chest) content = chest.opened ? '🌟' : '🎁';
      if (t.px === x && t.py === y) { cls += ' player'; content = '🧒'; }
      cells += `<div class="${cls}">${content}</div>`;
    }
  }
  $('#question').innerHTML =
    `<span class="prompt">🗺️ かぎを あつめて とびらを あけ、ゴール（⛩️）を めざそう！</span><div class="map-grid">${cells}</div>`;
  const box = $('#choices');
  box.className = 'choices dpad-mode';
  box.innerHTML =
    `<div class="dpad">
      <span></span><button class="dpad-btn" data-dx="0" data-dy="-1" aria-label="うえ">⬆️</button><span></span>
      <button class="dpad-btn" data-dx="-1" data-dy="0" aria-label="ひだり">⬅️</button><span></span><button class="dpad-btn" data-dx="1" data-dy="0" aria-label="みぎ">➡️</button>
      <span></span><button class="dpad-btn" data-dx="0" data-dy="1" aria-label="した">⬇️</button><span></span>
    </div>`;
  box.querySelectorAll('.dpad-btn').forEach((b) => {
    b.addEventListener('click', () => treasureMove(parseInt(b.dataset.dx, 10), parseInt(b.dataset.dy, 10)));
  });
}

function treasureMove(dx, dy) {
  const t = treasure;
  if (!t || t.busy) return;
  const nx = t.px + dx;
  const ny = t.py + dy;
  if (ny < 0 || ny >= t.grid.length || nx < 0 || nx >= t.grid[ny].length) return;
  const cell = t.grid[ny][nx];
  if (cell === '#') {
    soundTry();
    setFeedback('🌴が あって すすめないよ。べつの みちを いってみよう', 'try');
    return;
  }
  const door = t.doors.find((d) => d.x === nx && d.y === ny && !d.opened);
  if (door) {
    if (t.keys <= 0) {
      soundTry();
      setFeedback('🔒 この とびらは かぎが いるよ。たからばこを さがして かぎを てにいれよう！', 'try');
      return;
    }
    t.keys--;
    door.opened = true;
    t.px = nx;
    t.py = ny;
    soundCorrect();
    renderTreasureMap();
    setFeedback(`🔑 かぎを つかって とびらを あけた！（かぎ のこり ×${t.keys}）`, 'good');
    return;
  }
  t.px = nx;
  t.py = ny;
  tone(440, 0, 0.06, 'sine', 0.06);
  const chest = t.chests.find((c) => c.x === nx && c.y === ny && !c.opened);
  if (chest) {
    openTreasureQuiz(chest);
    return;
  }
  if (cell === 'G') {
    finishTreasure();
    return;
  }
  renderTreasureMap();
}

// 宝箱マスに着いたら、かず／もじのクイズを出す（既存ジェネレータを流用）
function openTreasureQuiz(chest) {
  const t = treasure;
  t.busy = true;
  const q = pick([GENERATORS.number, GENERATORS.moji])();
  $('#question').innerHTML = `<span class="prompt">🎁 たからばこの クイズ！</span>` + q.html;
  const box = $('#choices');
  box.className = 'choices';
  box.innerHTML = '';
  q.choices.forEach((c) => {
    const btn = document.createElement('button');
    btn.className = 'choice-btn' + (q.emojiChoices ? ' emoji-choice' : '');
    btn.textContent = c;
    btn.addEventListener('click', () => treasureAnswer(btn, c, q, chest));
    box.appendChild(btn);
  });
  setFeedback('クイズに こたえると たからばこが あくよ✨', '');
}

function treasureAnswer(btn, choice, q, chest) {
  const t = treasure;
  if (!t || btn.disabled) return;
  if (choice === q.answer) {
    chest.opened = true;
    soundCorrect();
    document.querySelectorAll('.choice-btn').forEach((b) => (b.disabled = true));
    btn.classList.add('correct');
    if (chest.kind === 'key') {
      t.keys++;
      setFeedback(`🔑 かぎを てにいれた！（かぎ ×${t.keys}）`, 'good');
    } else {
      totalStars++;
      earnedThisSet++;
      saveStars();
      setFeedback(`${pick(PRAISES)} おたから💎と スターを ゲット！`, 'good');
    }
    setTimeout(() => {
      if (treasure !== t) return; // 途中で離脱・再開していたら何もしない
      t.busy = false;
      renderTreasureMap();
      if (chest.kind === 'key') {
        setFeedback('かぎを つかえる とびら🚪を さがそう！', '');
      } else {
        setFeedback('つぎの たからばこを さがそう！', '');
      }
    }, 1300);
  } else {
    btn.classList.add('wrong');
    btn.disabled = true;
    soundTry();
    setFeedback(`おしい！ヒント：${q.hint} もういちど やってみよう💪`, 'try');
  }
}

function finishTreasure() {
  const t = treasure;
  const opened = t.chests.filter((c) => c.opened).length;
  const extra = `（かぎ のこり ${t.keys}こ・たからばこ ${opened}／${t.chests.length} あけた）`;
  treasure = null;
  finishCustomSet('ゴール！ぼうけん クリア！🏆', extra);
}

/* ============ めもりーカード（神経衰弱） ============ */
// ペア生成（純粋関数寄り・検証可能）: 戻り値 { total, deck:[{pair, kind, label}] }
// deck はシャッフル済みで、各 pair はちょうど2枚（対応する2種のカード）
// ようちえん: ひらがなカード ⇔ その文字で始まる絵カード（MOJI_KIDS と整合、かなは重複させない）
// しょうがくせい: 九九の式カード ⇔ 答えカード（積が重複しない式だけを採用し、対応を一意にする）
function genMemoryDeck() {
  if (course === 'kids') {
    const usedKana = new Set();
    const items = [];
    for (const m of shuffle(MOJI_KIDS)) {
      if (items.length >= 6) break;
      if (usedKana.has(m[2])) continue;
      usedKana.add(m[2]);
      items.push(m);
    }
    const deck = [];
    items.forEach(([, emoji, kana], i) => {
      deck.push({ pair: i, kind: 'kana', label: kana });
      deck.push({ pair: i, kind: 'emoji', label: emoji });
    });
    return { total: items.length, deck: shuffle(deck) };
  }
  const usedProduct = new Set();
  const pairs = [];
  const combos = [];
  for (let a = 2; a <= 9; a++) for (let b = 2; b <= 9; b++) combos.push([a, b]);
  for (const [a, b] of shuffle(combos)) {
    if (pairs.length >= 8) break;
    const p = a * b;
    if (usedProduct.has(p)) continue;
    usedProduct.add(p);
    pairs.push([a, b, p]);
  }
  const deck = [];
  pairs.forEach(([a, b, p], i) => {
    deck.push({ pair: i, kind: 'formula', label: `${a}×${b}` });
    deck.push({ pair: i, kind: 'answer', label: String(p) });
  });
  return { total: pairs.length, deck: shuffle(deck) };
}

let memoryState = null;

function startMemory() {
  const { total, deck } = genMemoryDeck();
  memoryState = { total, deck, open: [], matched: new Set(), lock: false, flips: 0, timer: null };
  customCleanup = () => {
    if (memoryState && memoryState.timer) clearTimeout(memoryState.timer);
    memoryState = null;
  };
  renderMemory();
  setFeedback('カードを めくって、同じ ペアを さがしてね！', '');
}

function renderMemory() {
  const st = memoryState;
  if (!st) return;
  $('#progress').textContent = `ペア ${st.matched.size}／${st.total}`;
  let cards = '';
  st.deck.forEach((card, i) => {
    const up = st.matched.has(card.pair) || st.open.includes(i);
    const cls = 'memory-card' + (up ? ' up' : '') + (st.matched.has(card.pair) ? ' matched' : '')
      + (card.label.length >= 3 ? ' long' : '');
    cards += `<button class="${cls}" data-idx="${i}">${up ? card.label : '🏝️'}</button>`;
  });
  $('#question').innerHTML =
    `<span class="prompt">🃏 めもりーカード：同じ ペアを さがそう！</span><div class="memory-grid">${cards}</div>`;
  const box = $('#choices');
  box.className = 'choices stage-mode';
  box.innerHTML = '';
  $('#question').querySelectorAll('.memory-card').forEach((b) => {
    b.addEventListener('click', () => flipMemoryCard(parseInt(b.dataset.idx, 10)));
  });
}

function flipMemoryCard(idx) {
  const st = memoryState;
  if (!st || st.lock) return;
  const card = st.deck[idx];
  if (st.matched.has(card.pair) || st.open.includes(idx)) return;
  st.open.push(idx);
  st.flips++;
  tone(520, 0, 0.07, 'sine', 0.07);
  renderMemory();
  if (st.open.length < 2) return;
  const [i, j] = st.open;
  if (st.deck[i].pair === st.deck[j].pair) {
    st.matched.add(card.pair);
    st.open = [];
    totalStars++;
    earnedThisSet++;
    saveStars();
    soundCorrect();
    renderMemory();
    if (st.matched.size === st.total) {
      st.lock = true;
      setFeedback('全部の ペアが そろった！🎉', 'good');
      st.timer = setTimeout(() => {
        if (memoryState !== st) return;
        memoryState = null;
        finishCustomSet('全部の ペアが そろった！クリア！🏆', `（カードを めくった回数：${st.flips}回）`);
      }, 1300);
    } else {
      setFeedback(`${pick(PRAISES)} スターを ゲット！`, 'good');
    }
  } else {
    st.lock = true;
    soundTry();
    setFeedback('ちがう ペアだよ。場所を おぼえて もういちど！', 'try');
    st.timer = setTimeout(() => {
      if (memoryState !== st) return;
      st.open = [];
      st.lock = false;
      renderMemory();
    }, 950);
  }
}

/* ============ つりたいかい（フィッシング） ============ */
// 条件判定（検証用に分離）: ようちえんの数条件
function fishingKidsTest(cond, n) {
  if (cond.kind === 'bigger') return n > cond.t;
  if (cond.kind === 'smaller') return n < cond.t;
  if (cond.kind === 'even') return n % 2 === 0;
  return n % 2 === 1; // odd
}

// ラウンド生成（純粋関数寄り・検証可能）: 戻り値 { prompt, cond, fish:[{label, match}] }
// 条件に合う魚は必ず2〜3匹。cond は機械検証用（{kind:'bigger'|'smaller'|'even'|'odd', t} /
// {kind:'mult', base} / {kind:'formula', op:'mul'|'add', target}）
function genFishingRound() {
  if (course === 'kids') {
    const type = pick(['bigger', 'smaller', 'even', 'odd']);
    let prompt, cond;
    // しきい値は、該当・非該当どちらも4以上残る範囲にする（魚5〜6匹・該当2〜3匹を必ず作れる）
    if (type === 'bigger') { const t = rand(4, 6); cond = { kind: 'bigger', t }; prompt = `${t}より 大きい かずの さかなを 全部 つろう！`; }
    else if (type === 'smaller') { const t = rand(5, 7); cond = { kind: 'smaller', t }; prompt = `${t}より 小さい かずの さかなを 全部 つろう！`; }
    else if (type === 'even') { cond = { kind: 'even' }; prompt = 'ぐうすう（2・4・6・8・10）の さかなを 全部 つろう！'; }
    else { cond = { kind: 'odd' }; prompt = 'きすう（1・3・5・7・9）の さかなを 全部 つろう！'; }
    const test = (n) => fishingKidsTest(cond, n);
    const all = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    const yes = all.filter(test);
    const no = all.filter((n) => !test(n));
    const need = rand(2, 3);
    const count = rand(5, 6);
    const nums = shuffle([...yes.slice(0, need), ...no.slice(0, count - need)]);
    return { prompt, cond, fish: nums.map((n) => ({ label: String(n), match: test(n) })) };
  }
  if (Math.random() < 0.5) {
    // 倍数
    const base = pick([2, 3, 4, 5, 6, 7, 8, 9]);
    const cond = { kind: 'mult', base };
    const mults = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => base * k));
    const nonPool = shuffle(Array.from({ length: 68 }, (_, i) => i + 3).filter((n) => n % base !== 0));
    const need = rand(2, 3);
    const nums = shuffle([...mults.slice(0, need), ...nonPool.slice(0, 6 - need)]);
    return {
      prompt: `${base}の ばいすうの さかなを 全部 つろう！`,
      cond,
      fish: nums.map((n) => ({ label: String(n), match: n % base === 0 })),
    };
  }
  // 答えが目標になる式
  if (Math.random() < 0.5) {
    const byProduct = new Map();
    for (let a = 2; a <= 9; a++) for (let b = 2; b <= 9; b++) {
      const p = a * b;
      if (!byProduct.has(p)) byProduct.set(p, []);
      byProduct.get(p).push(`${a}×${b}`);
    }
    // 同じ答えになる式が3つ以上ある積だけを狙う（該当魚を2〜3匹そろえられる）
    const targets = [...byProduct.entries()].filter(([, list]) => list.length >= 3);
    const [target, formulas] = pick(targets);
    const need = rand(2, 3);
    const matchLabels = shuffle(formulas).slice(0, need);
    const others = [];
    byProduct.forEach((list, p) => { if (p !== target) others.push(...list); });
    const nonLabels = shuffle(others).slice(0, 6 - need);
    return {
      prompt: `答えが ${target} に なる 式の さかなを 全部 つろう！`,
      cond: { kind: 'formula', op: 'mul', target },
      fish: shuffle([
        ...matchLabels.map((label) => ({ label, match: true })),
        ...nonLabels.map((label) => ({ label, match: false })),
      ]),
    };
  }
  const target = rand(10, 30);
  const pairs = [];
  for (let a = 2; a <= target - 2; a++) pairs.push(`${a}＋${target - a}`);
  const need = rand(2, 3);
  const matchLabels = shuffle(pairs).slice(0, need);
  const used = new Set(matchLabels);
  const nonLabels = [];
  while (nonLabels.length < 6 - need) {
    const a = rand(2, 30), b = rand(2, 30);
    if (a + b === target) continue;
    const label = `${a}＋${b}`;
    if (used.has(label)) continue;
    used.add(label);
    nonLabels.push(label);
  }
  return {
    prompt: `答えが ${target} に なる 式の さかなを 全部 つろう！`,
    cond: { kind: 'formula', op: 'add', target },
    fish: shuffle([
      ...matchLabels.map((label) => ({ label, match: true })),
      ...nonLabels.map((label) => ({ label, match: false })),
    ]),
  };
}

const FISH_SLOTS = [[3, 8], [36, 3], [68, 9], [9, 55], [42, 58], [71, 52]];
const FISH_EMOJIS = ['🐟', '🐠', '🐡', '🐟', '🐠', '🐡'];
let fishingState = null;

function startFishing() {
  fishingState = { round: 0, lock: false, timer: null, current: null, left: 0 };
  customCleanup = () => {
    if (fishingState && fishingState.timer) clearTimeout(fishingState.timer);
    fishingState = null;
  };
  renderFishingRound();
}

function renderFishingRound() {
  const st = fishingState;
  if (!st) return;
  st.lock = false;
  const r = genFishingRound();
  st.current = r;
  st.left = r.fish.filter((f) => f.match).length;
  $('#progress').textContent = `だい ${st.round + 1} もん ／ ${QUESTIONS_PER_SET} もん`;
  $('#question').innerHTML = `<span class="prompt">🎣 つりたいかい</span><span class="big-word">${r.prompt}</span>`;
  setFeedback(`お題に 合う さかなは ${st.left} ひき いるよ。全部 つろう！`, '');
  const box = $('#choices');
  box.className = 'choices stage-mode';
  box.innerHTML = '';
  const stage = document.createElement('div');
  stage.className = 'target-stage sea-stage';
  r.fish.forEach((f, i) => {
    const b = document.createElement('button');
    b.className = 'fish-btn';
    b.innerHTML = `<span class="fish-emoji">${FISH_EMOJIS[i % FISH_EMOJIS.length]}</span><span class="fish-label">${f.label}</span>`;
    b.style.left = `${FISH_SLOTS[i][0]}%`;
    b.style.top = `${FISH_SLOTS[i][1]}%`;
    b.style.animationDuration = `${(2.2 + Math.random() * 1.8).toFixed(2)}s`;
    b.style.animationDelay = `${(Math.random() * 0.9).toFixed(2)}s`;
    b.addEventListener('click', () => tapFish(b, f));
    stage.appendChild(b);
  });
  box.appendChild(stage);
}

function tapFish(btn, f) {
  const st = fishingState;
  if (!st || st.lock || btn.classList.contains('caught')) return;
  if (f.match) {
    btn.classList.add('caught');
    btn.disabled = true;
    st.left--;
    tone(880, 0, 0.1, 'sine', 0.12);
    tone(1175, 0.09, 0.16, 'sine', 0.12);
    if (st.left > 0) {
      setFeedback(`つれた！🎣 あと ${st.left} ひき`, 'good');
      return;
    }
    st.lock = true;
    totalStars++;
    earnedThisSet++;
    saveStars();
    soundCorrect();
    setFeedback(`${pick(PRAISES)} スターを ゲット！`, 'good');
    st.timer = setTimeout(() => {
      if (fishingState !== st) return;
      st.round++;
      if (st.round >= QUESTIONS_PER_SET) {
        fishingState = null;
        finishCustomSet(
          earnedThisSet === QUESTIONS_PER_SET
            ? '全部の お題を クリア！かんぺきだね！🏆'
            : `${QUESTIONS_PER_SET}もん おわったよ！`
        );
      } else {
        renderFishingRound();
      }
    }, 1200);
  } else {
    btn.classList.add('wrongfish');
    soundTry();
    setFeedback('ちがうよ！その さかなは お題に 合わないよ。よく見て もういちど！', 'try');
    setTimeout(() => btn.classList.remove('wrongfish'), 650);
  }
}

/* ============ てんびんマスター ============ */
// 問題生成（純粋関数寄り・検証可能）: 戻り値 { target, targetLabel, weights:[{value, label}] }
// ようちえん: 右の皿は絵の個数（＝重さ）。手持ちは 1〜5 のおもり各1個（部分和で 0〜15 全部作れる）
// しょうがくせい: 目標は2桁。先に「解になる組み合わせ」を作ってから外れのおもりを足すので到達可能が保証される
function genBalanceQuestion() {
  if (course === 'kids') {
    const target = rand(3, 9);
    const emoji = pick(['🍎', '🍊', '🍓', '🍌', '🍑', '🍇']);
    return {
      target,
      targetLabel: emoji.repeat(target),
      weights: shuffle([1, 2, 3, 4, 5]).map((v) => ({ value: v, label: String(v) })),
    };
  }
  const target = rand(13, 58);
  const sol = [];
  let rest = target;
  while (rest >= 20) { sol.push(20); rest -= 20; }
  if (rest >= 10) { sol.push(10); rest -= 10; }
  if (rest >= 5) { sol.push(5); rest -= 5; }
  if (rest > 0) { sol.push(rest); rest = 0; }
  const values = sol.slice();
  for (const d of shuffle([1, 2, 3, 4, 5, 10])) {
    if (values.length >= sol.length + 3) break;
    values.push(d);
  }
  return {
    target,
    targetLabel: String(target),
    weights: shuffle(values).map((v) => ({ value: v, label: String(v) })),
  };
}

// 皿の上のおもり（丸チップ＋数字）をSVG文字列にする
function panChipsSVG(cx, dishY, values) {
  let s = '';
  values.forEach((v, i) => {
    const row = Math.floor(i / 4);
    const col = i % 4;
    const inRow = Math.min(values.length - row * 4, 4);
    const x = cx + (col - (inRow - 1) / 2) * 23;
    const y = dishY - 16 - row * 21;
    s += `<circle cx="${x}" cy="${y}" r="10.5" fill="#ffd93d" stroke="#b8860b" stroke-width="1.6"/>`;
    s += `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central" font-size="10.5" font-weight="bold" fill="#5c4303">${v}</text>`;
  });
  return s;
}

// 天秤のSVG。左が重いと左へ、右が重いと右へ傾く。釣り合うと水平＋✨表示
function balanceSVG(q, leftValues) {
  const leftSum = leftValues.reduce((a, b) => a + b, 0);
  const diff = leftSum - q.target;
  const ang = Math.max(-13, Math.min(13, -diff * 2.4));
  const beamStyle = `transform: rotate(${ang}deg); transform-origin: 160px 56px;`;
  const panLStyle = `transform: rotate(${-ang}deg); transform-origin: 46px 56px;`;
  const panRStyle = `transform: rotate(${-ang}deg); transform-origin: 274px 56px;`;
  return `<svg class="balance-svg" viewBox="0 0 320 196" role="img" aria-label="てんびん">
    <line x1="18" y1="182" x2="302" y2="182" stroke="#8a6d3b" stroke-width="4" stroke-linecap="round"/>
    <polygon points="160,66 138,182 182,182" fill="#c98a46" stroke="#7a4a21" stroke-width="2" stroke-linejoin="round"/>
    <g class="beam" style="${beamStyle}">
      <rect x="26" y="50" width="268" height="12" rx="6" fill="#a9713a" stroke="#7a4a21" stroke-width="2"/>
      <g class="pan" style="${panLStyle}">
        <line x1="46" y1="56" x2="24" y2="104" stroke="#7a4a21" stroke-width="2"/>
        <line x1="46" y1="56" x2="68" y2="104" stroke="#7a4a21" stroke-width="2"/>
        <path d="M 8 104 A 38 12 0 0 0 84 104 Z" fill="#74c0fc" stroke="#3f7fbf" stroke-width="2"/>
        ${panChipsSVG(46, 104, leftValues)}
      </g>
      <g class="pan" style="${panRStyle}">
        <line x1="274" y1="56" x2="252" y2="104" stroke="#7a4a21" stroke-width="2"/>
        <line x1="274" y1="56" x2="296" y2="104" stroke="#7a4a21" stroke-width="2"/>
        <path d="M 236 104 A 38 12 0 0 0 312 104 Z" fill="#ffa8a8" stroke="#c26060" stroke-width="2"/>
        ${panChipsSVG(274, 104, [q.target])}
      </g>
    </g>
    <circle cx="160" cy="56" r="8" fill="#7a4a21"/>
    ${diff === 0 ? '<text x="160" y="30" text-anchor="middle" font-size="20" font-weight="bold" fill="#2b8a3e">✨ つりあった！ ✨</text>' : ''}
  </svg>`;
}

let balanceState = null;

function startBalance() {
  balanceState = {
    idx: 0,
    questions: Array.from({ length: QUESTIONS_PER_SET }, () => genBalanceQuestion()),
    placed: new Set(),
    lock: false,
    timer: null,
    leftSum: 0,
  };
  customCleanup = () => {
    if (balanceState && balanceState.timer) clearTimeout(balanceState.timer);
    balanceState = null;
  };
  renderBalance();
  setFeedback('おもりを タップすると 左の お皿に のるよ。もういちど タップすると はずれるよ', '');
}

function renderBalance() {
  const st = balanceState;
  if (!st) return;
  const q = st.questions[st.idx];
  const leftValues = [...st.placed].map((i) => q.weights[i].value);
  st.leftSum = leftValues.reduce((a, b) => a + b, 0);
  $('#progress').textContent = `だい ${st.idx + 1} もん ／ ${QUESTIONS_PER_SET} もん`;
  const rightInfo = course === 'kids'
    ? `<span class="seq">みぎの お皿： ${q.targetLabel}（おもさ ${q.target}）</span>`
    : `<span class="seq">みぎの お皿の おもさは ${q.target}</span>`;
  $('#question').innerHTML =
    `<span class="prompt">⚖️ てんびんマスター：左と 右を 同じ おもさに しよう！</span>` +
    rightInfo +
    balanceSVG(q, leftValues) +
    `<span class="seq">ひだりの お皿： あわせて ${st.leftSum}</span>`;
  const box = $('#choices');
  box.className = 'choices balance-chips';
  box.innerHTML = '';
  q.weights.forEach((w, i) => {
    const btn = document.createElement('button');
    btn.className = 'choice-btn weight-chip' + (st.placed.has(i) ? ' placed' : '');
    btn.textContent = st.placed.has(i) ? `✓ ${w.label}` : w.label;
    btn.addEventListener('click', () => toggleWeight(i));
    box.appendChild(btn);
  });
}

function toggleWeight(i) {
  const st = balanceState;
  if (!st || st.lock) return;
  const q = st.questions[st.idx];
  if (st.placed.has(i)) st.placed.delete(i);
  else st.placed.add(i);
  tone(440, 0, 0.06, 'triangle', 0.08);
  renderBalance();
  const sum = st.leftSum;
  if (sum === q.target) {
    st.lock = true;
    totalStars++;
    earnedThisSet++;
    saveStars();
    soundCorrect();
    setFeedback(`${pick(PRAISES)} つりあった！スターを ゲット！`, 'good');
    st.timer = setTimeout(() => {
      if (balanceState !== st) return;
      st.idx++;
      st.placed = new Set();
      st.lock = false;
      if (st.idx >= QUESTIONS_PER_SET) {
        balanceState = null;
        finishCustomSet(
          earnedThisSet === QUESTIONS_PER_SET
            ? '全部 つりあった！かんぺきだね！🏆'
            : `${QUESTIONS_PER_SET}もん おわったよ！`
        );
      } else {
        renderBalance();
        setFeedback('おもりを タップして 左の お皿に のせよう。もういちど タップすると はずれるよ', '');
      }
    }, 1500);
  } else if (sum > q.target) {
    soundTry();
    setFeedback(`重すぎるよ！いま ${sum}。${q.target} に なるように おもりを はずしてみよう`, 'try');
  } else {
    setFeedback(`あと ${q.target - sum} たりないよ。おもりを 足してみよう`, '');
  }
}

/* ============ タイミングストップ ============ */
// マリオパーティ風のタイミングゲーム：0〜max を往復するはりが今さす数を見て、
// お題の数で「ストップ！」を押す。はずれても方向のヒント付きで同じ問題に再挑戦。
// 純粋関数：genTimingRound(course) -> { target, max, prompt }
//          timingPos(step, max) -> 0..max を往復する位置
function genTimingRound(c) {
  if (c === 'kids') {
    const target = rand(1, 9);
    return { target, max: 9, prompt: `「${target}」の ときに ストップ！` };
  }
  const a = rand(2, 6), b = rand(2, 6);
  return { target: a * b, max: 36, prompt: `${a} × ${b} の こたえの ときに ストップ！` };
}

function timingPos(step, max) {
  const period = 2 * max;
  const p = step % period;
  return p <= max ? p : period - p;
}

let timingState = null;

function startTiming() {
  timingState = {
    round: 0,
    step: 0,
    timer: null,
    lock: false,
    speed: course === 'kids' ? 170 : 95,
    current: null,
  };
  customCleanup = () => {
    if (timingState && timingState.timer) {
      clearInterval(timingState.timer);
      clearTimeout(timingState.timer);
    }
    timingState = null;
  };
  renderTimingRound();
  setFeedback('はりが うごいているよ。お題の かずに なったら ストップ！を おしてね', '');
}

function renderTimingRound() {
  const st = timingState;
  if (!st) return;
  st.current = genTimingRound(course);
  st.step = 0;
  st.lock = false;
  if (st.timer) { clearInterval(st.timer); clearTimeout(st.timer); }
  $('#progress').textContent = `だい ${st.round + 1} もん ／ ${QUESTIONS_PER_SET} もん`;
  const box = $('#choices');
  box.className = 'choices timing-mode';
  box.innerHTML = '';
  const stopBtn = document.createElement('button');
  stopBtn.className = 'choice-btn timing-stop-btn';
  stopBtn.textContent = '🛑 ストップ！';
  stopBtn.addEventListener('click', () => stopTiming());
  box.appendChild(stopBtn);
  drawTiming();
  st.timer = setInterval(() => {
    if (!timingState || timingState !== st) return;
    st.step++;
    drawTiming();
  }, st.speed);
}

function drawTiming() {
  const st = timingState;
  if (!st || !st.current) return;
  const pos = timingPos(st.step, st.current.max);
  const pct = (pos / st.current.max) * 100;
  const tickStep = st.current.max <= 9 ? 1 : 2;
  let ticks = '';
  for (let n = 0; n <= st.current.max; n += tickStep) {
    ticks += `<span class="timing-tick" style="left:${(n / st.current.max) * 100}%">${n}</span>`;
  }
  $('#question').innerHTML =
    `<span class="prompt">⏱️ タイミングストップ</span>` +
    `<span class="big-word">${st.current.prompt}</span>` +
    `<span class="timing-current">${pos}</span>` +
    `<div class="timing-gauge"><div class="timing-marker" style="left:${pct}%">▲</div><div class="timing-ticks">${ticks}</div></div>`;
}

function stopTiming() {
  const st = timingState;
  if (!st || st.lock || !st.current) return;
  const pos = timingPos(st.step, st.current.max);
  if (pos === st.current.target) {
    st.lock = true;
    if (st.timer) { clearInterval(st.timer); clearTimeout(st.timer); }
    totalStars++;
    earnedThisSet++;
    saveStars();
    soundCorrect();
    setFeedback(`${pick(PRAISES)} ピッタリ！スターを ゲット！`, 'good');
    st.timer = setTimeout(() => {
      if (timingState !== st) return;
      st.round++;
      if (st.round >= QUESTIONS_PER_SET) {
        timingState = null;
        finishCustomSet(
          earnedThisSet === QUESTIONS_PER_SET
            ? 'ぜんぶ ピッタリ！かんぺきだね！🏆'
            : `${QUESTIONS_PER_SET}もん おわったよ！`
        );
      } else {
        renderTimingRound();
        setFeedback('つぎの お題だよ。はりを よく 見てね！', '');
      }
    }, 1400);
  } else {
    soundTry();
    // はずれても同じ問題で再挑戦。はりは少しゆっくりにして当てやすくする。
    st.speed = Math.min(st.speed * 1.25, 320);
    if (st.timer) clearInterval(st.timer);
    st.timer = setInterval(() => {
      if (!timingState || timingState !== st) return;
      st.step++;
      drawTiming();
    }, st.speed);
    setFeedback(
      pos < st.current.target
        ? `おしい！いま ${pos}。もっと おおきい かずで とめてみよう💪`
        : `おしい！いま ${pos}。もっと ちいさい かずで とめてみよう💪`,
      'try'
    );
  }
}


/* ============ 国語系ゲーム共通（読み上げ） ============ */
// 動画の要点「語彙は音声で覚える」に対応。使えない環境・ミュート時は黙って何もしない。
// ブラウザ標準の speechSynthesis（Web Speech API）。外部API・費用なし。
// 日本語音声を優先し、速度は子ども向けにやや遅め。取得できない環境では静かに無効化する。
// iOS Safari の制約に合わせ、発話は必ずボタン押下を起点にする（自動再生しない）。
// ミュートは既存の効果音ミュートと連動（右上ボタンで効果音も読み上げも止まる）。
let japaneseVoice = null;
function refreshJapaneseVoice() {
  try {
    if (!('speechSynthesis' in window)) return;
    const voices = window.speechSynthesis.getVoices() || [];
    japaneseVoice =
      voices.find((v) => v.lang && v.lang.toLowerCase().replace('_', '-') === 'ja-jp') ||
      voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('ja')) ||
      null;
  } catch (e) { japaneseVoice = null; }
}
try {
  if ('speechSynthesis' in window) {
    refreshJapaneseVoice();
    // 音声リストは遅れて届くことがある（特に初回）ので、変化したら取り直す
    window.speechSynthesis.addEventListener('voiceschanged', refreshJapaneseVoice);
  }
} catch (e) { /* 読み上げなしでも遊べる */ }

function speakJapanese(text) {
  if (muted) return;
  try {
    if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') return;
    if (!japaneseVoice) refreshJapaneseVoice();
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'ja-JP';
    if (japaneseVoice) u.voice = japaneseVoice;
    u.rate = 0.9;
    u.pitch = 1.05;
    window.speechSynthesis.speak(u);
  } catch (e) { /* 読み上げできなくても遊べるようにする */ }
}
function stopSpeaking() {
  try {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  } catch (e) { /* 何もしない */ }
}

/* 見取り図の段階表示（子ども向けの言い換え）
   ようちえん = 会話と読み聞かせでたくさんのことばに触れる「水をためる」段階
   しょうがくせい = 読み聞かせを続けながら流暢に読む力を育てる段階 */
function kokugoStageLabel(game) {
  if (course === 'kids') {
    if (game === 'ondoku') return '💧 みずを ためる じかん：おはなしを きいて ことばに ふれよう';
    if (game === 'utsushi') return '💧 みずを ためる じかん：ことばの かたちに ふれよう';
    if (game === 'kotoba') return '💧 みずを ためる じかん：ことばを たくさん あつめよう';
    return '💧 みずを ためる じかん：ことばに たくさん ふれよう';
  }
  if (game === 'ondoku') return '🏊 すらすら よむ れんしゅう：こえに だして よんでみよう';
  if (game === 'utsushi') return '🏊 すらすら よむ ちからを そだてる：文を うつして みよう';
  if (game === 'kotoba') return '🏊 ことばを ふやす れんしゅう：しっている ことばを ふやそう';
  return '🏊 ことばを ふやす れんしゅう：つながりを かんがえて えらぼう';
}

/* ============ しりとりリレー（語彙） ============ */
// 動画の要点: しりとりの強さと語彙力／言葉を音声で覚える／「ん」で終わると負け、をヒントで学ぶ。
// 言葉は [ひらがな, 絵文字]。絵と音（読み上げ）で言葉を覚える形にする。
const SHIRITORI_KIDS = [
  ['あいす', '🍦'], ['あめ', '🍬'], ['あひる', '🦆'], ['あんぱん', '🍞'],
  ['いぬ', '🐶'], ['いちご', '🍓'], ['いす', '🪑'],
  ['うさぎ', '🐰'], ['うま', '🐴'], ['うみ', '🌊'],
  ['えんぴつ', '✏️'], ['えび', '🦐'],
  ['おにぎり', '🍙'], ['おちゃ', '🍵'],
  ['かめ', '🐢'], ['かさ', '🌂'], ['かえる', '🐸'], ['かばん', '👜'],
  ['きのこ', '🍄'], ['きつね', '🦊'], ['きりん', '🦒'],
  ['くるま', '🚗'], ['くま', '🐻'], ['くつ', '👟'], ['くじら', '🐳'],
  ['けむし', '🐛'],
  ['こあら', '🐨'], ['こおり', '🧊'],
  ['さかな', '🐟'], ['さくら', '🌸'], ['さる', '🐵'],
  ['しか', '🦌'], ['しまうま', '🦓'], ['しんぶん', '📰'],
  ['すいか', '🍉'], ['すし', '🍣'],
  ['せんせい', '🧑‍🏫'],
  ['そら', '☀️'], ['そり', '🛷'],
  ['たまご', '🥚'], ['たこ', '🐙'],
  ['ちょう', '🦋'], ['ちーず', '🧀'],
  ['つき', '🌙'], ['つみき', '🧱'],
  ['てぶくろ', '🧤'], ['てんとうむし', '🐞'],
  ['とり', '🐦'], ['とまと', '🍅'], ['とけい', '🕐'],
  ['なす', '🍆'], ['なっとう', '🫘'],
  ['にんじん', '🥕'], ['にわとり', '🐔'],
  ['ぬいぐるみ', '🧸'],
  ['ねこ', '🐱'], ['ねずみ', '🐭'],
  ['のこぎり', '🪚'],
  ['はな', '🌸'], ['はち', '🐝'], ['はさみ', '✂️'],
  ['ひこうき', '✈️'], ['ひよこ', '🐤'], ['ひつじ', '🐑'],
  ['ふね', '🚢'], ['ふくろう', '🦉'], ['ふうせん', '🎈'],
  ['へび', '🐍'],
  ['ほし', '⭐'], ['ほん', '📕'],
  ['まくら', '🛏️'], ['まめ', '🫘'],
  ['みかん', '🍊'], ['みつばち', '🐝'], ['みず', '💧'],
  ['むし', '🐛'],
  ['めがね', '👓'], ['めろん', '🍈'],
  ['もも', '🍑'], ['もち', '🍡'],
  ['やま', '⛰️'], ['やさい', '🥦'],
  ['ゆき', '❄️'],
  ['よる', '🌙'], ['よっと', '⛵'],
  ['らくだ', '🐫'], ['らっぱ', '🎺'], ['らんどせる', '🎒'],
  ['りんご', '🍎'], ['りす', '🐿️'], ['りぼん', '🎀'],
  ['るーれっと', '🎡'],
  ['れもん', '🍋'], ['れんが', '🧱'],
  ['ろうそく', '🕯️'],
  ['わに', '🐊'], ['わたあめ', '🍭'],
  ['がっこう', '🏫'],
  ['ぎゅうにゅう', '🥛'],
  ['ぐらす', '🥛'],
  ['げーむ', '🎮'],
  ['ごりら', '🦍'], ['ごはん', '🍚'],
  ['ざりがに', '🦞'],
  ['じてんしゃ', '🚲'],
  ['ずぼん', '👖'],
  ['ぜりー', '🍮'],
  ['ぞう', '🐘'],
  ['だるま', '🎎'], ['だんご', '🍡'],
  ['でんしゃ', '🚃'], ['でんわ', '📞'],
  ['どーなつ', '🍩'], ['どんぐり', '🌰'],
  ['ばなな', '🍌'], ['ばす', '🚌'],
  ['びーだま', '🔮'], ['びすけっと', '🍪'],
  ['ぶどう', '🍇'], ['ぶた', '🐷'],
  ['べっど', '🛏️'], ['べんとう', '🍱'],
  ['ぼうし', '🧢'], ['ぼーる', '⚽'],
  ['ぱんだ', '🐼'], ['ぱん', '🍞'],
  ['ぴあの', '🎹'], ['ぴーまん', '🫑'],
  ['ぷりん', '🍮'], ['ぷーる', '🏊'],
  ['ぺんぎん', '🐧'], ['ぺん', '✒️'],
  ['ぽてと', '🥔'], ['ぽすと', '📮'],
];

// しょうがくせいは自然・宇宙・スポーツなど「好きな分野」の言葉も増やして語彙を広げる
const SHIRITORI_ELEM_EXTRA = [
  ['あさがお', '🌺'], ['いわ', '🪨'], ['うんどうかい', '🏃'], ['えいせい', '🛰️'],
  ['おんがく', '🎵'], ['かがく', '🧪'], ['きょうりゅう', '🦕'], ['くうき', '💨'],
  ['こんちゅう', '🦗'], ['さばく', '🏜️'], ['しぜん', '🌳'], ['すいぞくかん', '🐠'],
  ['せいざ', '✨'], ['そらまめ', '🫛'], ['たいよう', '☀️'], ['ちきゅう', '🌏'],
  ['てんき', '🌤️'], ['としょかん', '📚'], ['なみ', '🌊'], ['にじ', '🌈'],
  ['のうぎょう', '🌾'], ['はくぶつかん', '🏛️'], ['ひまわり', '🌻'], ['ふじさん', '🗻'],
  ['へいわ', '🕊️'], ['ほうせき', '💎'], ['まつり', '🏮'], ['みらい', '🔭'],
  ['むしめがね', '🔍'], ['めだか', '🐟'], ['もみじ', '🍁'], ['やきゅう', '⚾'],
  ['ゆうえんち', '🎡'], ['ようがん', '🌋'], ['りく', '🏝️'], ['れきし', '📜'],
  ['ろけっと', '🚀'], ['わかめ', '🌿'], ['がっき', '🎺'], ['ぎんが', '🌌'],
  ['ぐんて', '🧤'], ['げんき', '💪'], ['ざっし', '📖'], ['じかん', '⏰'],
  ['ずかん', '📚'], ['ぞうきん', '🧽'], ['だいち', '🌍'], ['でんき', '💡'],
  ['どうぶつ', '🦁'], ['ばいおりん', '🎻'], ['びじゅつ', '🎨'], ['ぶんぼうぐ', '✏️'],
  ['べんきょう', '📝'], ['ぼうえんきょう', '🔭'], ['ぱそこん', '💻'],
  ['ぷらねたりうむ', '🌌'], ['ぽすたー', '🖼️'],
];
const SHIRITORI_ELEM = SHIRITORI_KIDS.concat(SHIRITORI_ELEM_EXTRA);

// 小さい「ゃゅょっ」は大きい文字として扱い、末尾の「ー」は前の文字で判定する
const SMALL_KANA = { 'ゃ': 'や', 'ゅ': 'ゆ', 'ょ': 'よ', 'っ': 'つ', 'ぁ': 'あ', 'ぃ': 'い', 'ぅ': 'う', 'ぇ': 'え', 'ぉ': 'お' };
function shiritoriFirst(word) {
  return SMALL_KANA[word[0]] || word[0];
}
function shiritoriLast(word) {
  let i = word.length - 1;
  while (i > 0 && word[i] === 'ー') i--;
  return SMALL_KANA[word[i]] || word[i];
}
// 隣接リスト（頭文字→その文字で始まり「ん」で終わらない言葉）をプールごとにキャッシュ
const shiritoriAdjCache = new WeakMap();
function shiritoriAdj(pool) {
  let adj = shiritoriAdjCache.get(pool);
  if (adj) return adj;
  const byFirst = new Map();
  pool.forEach((w) => {
    if (shiritoriLast(w[0]) === 'ん') return;
    const f = shiritoriFirst(w[0]);
    if (!byFirst.has(f)) byFirst.set(f, []);
    byFirst.get(f).push(w);
  });
  const outCount = new Map();
  pool.forEach((w) => {
    outCount.set(w[0], (byFirst.get(shiritoriLast(w[0])) || []).length);
  });
  adj = { byFirst, outCount };
  shiritoriAdjCache.set(pool, adj);
  return adj;
}
function shiritoriHasNext(pool, word, used) {
  const list = shiritoriAdj(pool).byFirst.get(shiritoriLast(word)) || [];
  return list.some((w) => w[0] !== word && !used.has(w[0]));
}
// word から depth 回つなげる道があるか（深さ優先探索、候補の少ない順に試す）
function shiritoriCanChain(pool, word, used, depth, budget) {
  if (depth <= 0) return true;
  if (budget.n-- <= 0) return true; // 探索上限を超えたら可とみなす（実プレイでは十分な上限）
  const adj = shiritoriAdj(pool);
  const cands = (adj.byFirst.get(shiritoriLast(word)) || [])
    .filter((w) => !used.has(w[0]))
    .sort((a, b) => adj.outCount.get(a[0]) - adj.outCount.get(b[0]));
  for (const c of cands) {
    used.add(c[0]);
    const ok = shiritoriCanChain(pool, c[0], used, depth - 1, budget);
    used.delete(c[0]);
    if (ok) return true;
  }
  return false;
}
function pickShiritoriStart(pool, rounds = QUESTIONS_PER_SET) {
  const cands = shuffle(pool.filter((w) => shiritoriLast(w[0]) !== 'ん'));
  for (const w of cands) {
    if (shiritoriCanChain(pool, w[0], new Set([w[0]]), rounds, { n: 20000 })) return w;
  }
  return cands[0];
}
// 純粋関数: 現在の言葉から次の1問を作る。残り回数分つなげる道がある言葉だけを正解にする
function genShiritoriRound(current, used, pool, choiceCount, remaining = 1) {
  const need = shiritoriLast(current[0]);
  const adj = shiritoriAdj(pool);
  const candidates = shuffle((adj.byFirst.get(need) || []).filter((w) => !used.has(w[0])));
  const answer = candidates.find((w) =>
    shiritoriCanChain(pool, w[0], new Set([...used, w[0]]), remaining - 1, { n: 20000 }));
  if (!answer) return null;
  const traps = pool.filter((w) => !used.has(w[0]) && w[0] !== answer[0] &&
    shiritoriFirst(w[0]) === need && shiritoriLast(w[0]) === 'ん');
  const wrongStart = pool.filter((w) => !used.has(w[0]) && w[0] !== answer[0] &&
    shiritoriFirst(w[0]) !== need);
  const distractors = [];
  // 「ん」で終わる罠を混ぜて、負けルールを体験で学べるようにする
  if (traps.length > 0 && Math.random() < 0.8) distractors.push(pick(traps));
  for (const w of shuffle(wrongStart)) {
    if (distractors.length >= choiceCount - 1) break;
    if (!distractors.includes(w)) distractors.push(w);
  }
  if (distractors.length < choiceCount - 1) {
    for (const w of shuffle(traps)) {
      if (distractors.length >= choiceCount - 1) break;
      if (!distractors.includes(w)) distractors.push(w);
    }
  }
  return { need, answer, choices: shuffle([answer, ...distractors]) };
}

let shiritoriState = null;

function startShiritori() {
  const pool = course === 'kids' ? SHIRITORI_KIDS : SHIRITORI_ELEM;
  const start = pickShiritoriStart(pool);
  shiritoriState = {
    round: 0, pool, chain: [start], used: new Set([start[0]]),
    current: null, lock: false, timer: null,
  };
  customCleanup = () => {
    if (shiritoriState && shiritoriState.timer) clearTimeout(shiritoriState.timer);
    shiritoriState = null;
    stopSpeaking();
  };
  collectWord(start[0], start[1]);
  renderShiritori();
  setFeedback(course === 'kids' ? 'ことばに たくさん ふれて、みずを ためよう！「ん」で おわる ことばは えらんじゃ ダメだよ' : 'ことばの バトンを つないでいこう！「ん」で おわる ことばは えらんじゃ ダメだよ', '');
}

function renderShiritori() {
  const st = shiritoriState;
  if (!st) return;
  st.lock = false;
  let r = genShiritoriRound(st.chain[st.chain.length - 1], st.used, st.pool, course === 'kids' ? 3 : 4, QUESTIONS_PER_SET - st.round);
  if (!r) {
    // 続きがなくなったら新しいしりとりを始める（スターはそのまま）
    const start = pickShiritoriStart(st.pool);
    st.chain = [start];
    st.used = new Set([start[0]]);
    r = genShiritoriRound(start, st.used, st.pool, course === 'kids' ? 3 : 4, QUESTIONS_PER_SET - st.round);
  }
  st.current = r;
  const cur = st.chain[st.chain.length - 1];
  $('#progress').textContent = `だい ${st.round + 1} もん ／ ${QUESTIONS_PER_SET} もん`;
  const chainHtml = st.chain.slice(-5)
    .map((w) => `<span class="chain-chip">${w[1]} ${w[0]}</span>`)
    .join('<span class="chain-arrow">→</span>');
  $('#question').innerHTML =
    `<span class="prompt">🔗 しりとりリレー</span>` +
    `<span class="stage-label">${kokugoStageLabel('shiritori')}</span>` +
    `<span class="chain-row">${chainHtml}</span>` +
    `<span class="big-word">${cur[1]} ${cur[0]}</span>` +
    `<span class="prompt">「${r.need}」から はじまる ことばは どれ？</span>`;
  const box = $('#choices');
  box.className = 'choices shiritori-mode';
  box.innerHTML = '';
  const speakBtn = document.createElement('button');
  speakBtn.className = 'choice-btn speak-btn';
  speakBtn.textContent = '🔊 もんだいを きく';
  speakBtn.addEventListener('click', () => speakJapanese(
    `${cur[0]}。${r.need}から はじまる ことばは どれ？ ${r.choices.map((w) => w[0]).join('、')}`));
  box.appendChild(speakBtn);
  r.choices.forEach((w) => {
    const btn = document.createElement('button');
    btn.className = 'choice-btn word-choice';
    btn.innerHTML = `<span class="word-emoji">${w[1]}</span><span>${w[0]}</span>`;
    btn.addEventListener('click', () => answerShiritori(btn, w));
    box.appendChild(btn);
  });
}

function answerShiritori(btn, word) {
  const st = shiritoriState;
  if (!st || st.lock || btn.classList.contains('wrong')) return;
  const r = st.current;
  if (word[0] === r.answer[0]) {
    st.lock = true;
    btn.classList.add('correct');
    totalStars++;
    earnedThisSet++;
    saveStars();
    soundCorrect();
    speakJapanese(word[0]);
    const isNewWord = collectWord(word[0], word[1]);
    st.chain.push(word);
    st.used.add(word[0]);
    setFeedback(
      `${pick(PRAISES)}「${word[0]}」つながった！つぎは「${shiritoriLast(word[0])}」からだよ` +
      (isNewWord ? ' 📚 ことばずかんに とうろく！' : ''),
      'good'
    );
    st.timer = setTimeout(() => {
      if (shiritoriState !== st) return;
      st.round++;
      if (st.round >= QUESTIONS_PER_SET) {
        const chainText = st.chain.map((w) => w[0]).join(' → ');
        shiritoriState = null;
        finishCustomSet(
          earnedThisSet === QUESTIONS_PER_SET
            ? 'ことばの バトン、ぜんぶ つながった！🏆'
            : `${QUESTIONS_PER_SET}もん おわったよ！`,
          `つないだ ことば：${chainText}`
        );
      } else {
        renderShiritori();
        setFeedback('つぎの ことばを えらんでね', '');
      }
    }, 1600);
  } else {
    btn.classList.add('wrong');
    btn.disabled = true;
    soundTry();
    if (shiritoriLast(word[0]) === 'ん') {
      setFeedback(
        `おしい！「${word[0]}」は「ん」で おわるから、しりとりが おしまいに なっちゃうよ。ほかの ことばを さがそう💪`,
        'try'
      );
    } else {
      setFeedback(
        `おしい！「${word[0]}」は「${shiritoriFirst(word[0])}」から はじまるよ。「${r.need}」から はじまる ことばを さがそう💪`,
        'try'
      );
    }
  }
}

/* ============ おんどくものがたり（音読＋内容理解） ============ */
// 動画の要点: 音読で流暢に読めるようになると、ワーキングメモリーに余裕が生まれ内容理解が進む。
// だから「こえに出して読む→内容の質問」を1セットにする。タイマーで急がせる設計はしない。
// しょうがくせいは小3・4年の壁に備え、指示語（これ・それ）・接続詞（だから・でも）の理解も問う。
// 文はすべて自作のオリジナル。
const ONDOKU_KIDS = [
  { emoji: '🐰', text: 'うさぎが にんじんを たべました。おなかが いっぱいに なりました。',
    q: 'うさぎが たべたのは なに？', choices: ['にんじん', 'りんご', 'パン', 'さかな'], answer: 'にんじん',
    hint: 'さいしょの 文を もういちど よんでみよう。' },
  { emoji: '🐶', text: 'いぬが こうえんを はしりました。ともだちが まって いました。',
    q: 'いぬが はしったのは どこ？', choices: ['こうえん', 'うみ', 'やま', 'いえ'], answer: 'こうえん',
    hint: '「○○を はしりました」の ○○を さがそう。' },
  { emoji: '🐸', text: 'あめが ふって きました。かえるが うれしそうに なきました。',
    q: 'うれしそうに ないたのは だれ？', choices: ['かえる', 'ねこ', 'とり', 'うさぎ'], answer: 'かえる',
    hint: 'あめが ふって うれしいのは どの どうぶつかな？' },
  { emoji: '🐱', text: 'ねこが まどの そばで ねむりました。ゆめで さかなを つりました。',
    q: 'ねこは ゆめで なにを した？', choices: ['さかなを つった', 'はしった', 'うたった', 'およいだ'], answer: 'さかなを つった',
    hint: '「ゆめで」の あとを よんでみよう。' },
  { emoji: '🚃', text: 'でんしゃが えきに とまりました。おばあさんが のって きました。',
    q: 'でんしゃに のって きたのは だれ？', choices: ['おばあさん', 'こども', 'せんせい', 'いぬ'], answer: 'おばあさん',
    hint: '2つめの 文を よんでみよう。' },
  { emoji: '🍓', text: 'いちごを ひとつ たべました。あまくて おいしかったです。',
    q: 'いちごは どんな あじだった？', choices: ['あまい', 'からい', 'すっぱいだけ', 'にがい'], answer: 'あまい',
    hint: '「○○くて おいしかった」の ○○だよ。' },
  { emoji: '🐢', text: 'かめが ゆっくり あるきました。はなの そばで とまりました。',
    q: 'かめが とまったのは どこ？', choices: ['はなの そば', 'かわの なか', 'きの うえ', 'いえの なか'], answer: 'はなの そば',
    hint: '「○○の そばで とまりました」を さがそう。' },
  { emoji: '🐦', text: 'あさ、たいようが のぼりました。とりが げんきに うたいました。',
    q: 'げんきに うたったのは だれ？', choices: ['とり', 'かえる', 'ねこ', 'さかな'], answer: 'とり',
    hint: 'あさに うたうのは どの どうぶつかな？' },
  { emoji: '🐘', text: 'ぞうが はなで みずを すいました。せなかに かけました。',
    q: 'ぞうは みずを どこに かけた？', choices: ['せなか', 'あたま', 'あし', 'みみ'], answer: 'せなか',
    hint: '2つめの 文の さいしょを よんでみよう。' },
  { emoji: '🎈', text: 'あかい ふうせんが そらへ とびました。こどもが てを ふりました。',
    q: 'ふうせんは なにいろ？', choices: ['あか', 'あお', 'きいろ', 'みどり'], answer: 'あか',
    hint: 'さいしょの ことばを よんでみよう。' },
  { emoji: '🐟', text: 'さかなが かわを およぎました。きらきら ひかりました。',
    q: 'さかなが およいだのは どこ？', choices: ['かわ', 'うみ', 'いけ', 'プール'], answer: 'かわ',
    hint: '「○○を およぎました」の ○○だよ。' },
  { emoji: '🍞', text: 'パンを やきました。いい においが しました。',
    q: 'いい においが したのは なにを やいたから？', choices: ['パン', 'さかな', 'にく', 'やさい'], answer: 'パン',
    hint: 'さいしょの 文を よんでみよう。' },
  { emoji: '🦋', text: 'ちょうが はなに とまりました。はねを ひらひら させました。',
    q: 'ちょうが とまったのは どこ？', choices: ['はな', 'き', 'いし', 'くさ'], answer: 'はな',
    hint: '「○○に とまりました」を さがそう。' },
  { emoji: '🦉', text: 'よるに ほしが ひかりました。ふくろうが きに とまりました。',
    q: 'きに とまったのは だれ？', choices: ['ふくろう', 'とり', 'ねこ', 'ちょう'], answer: 'ふくろう',
    hint: 'よるに うごく とりを おもいだそう。' },
];

const ONDOKU_ELEM = [
  { emoji: '⭐', text: 'としょしつで ほしの ほんを かりました。それは うちゅうの ひみつが たくさん のっている ほんでした。',
    q: '「それ」は なにを さしている？', choices: ['ほしの ほん', 'としょしつ', 'うちゅう', 'ひみつ'], answer: 'ほしの ほん',
    hint: '「それ」の まえの 文で、かりた ものを さがそう。' },
  { emoji: '🌧️', text: 'あさから あめが ふって いました。だから サッカーの しあいは ちゅうしに なりました。',
    q: 'しあいが ちゅうしに なったのは なぜ？', choices: ['あめが ふったから', 'かぜが つよかったから', 'ゆきが ふったから', 'あつかったから'], answer: 'あめが ふったから',
    hint: '「だから」の まえに、りゆうが かいてあるよ。' },
  { emoji: '🏃', text: 'ぼくは みじかい きょりを はやく はしれます。でも、ながい きょりを はしるのは にがてです。',
    q: 'ぼくが にがてなのは どれ？', choices: ['ながい きょりを はしること', 'みじかい きょりを はしること', 'およぐこと', 'とぶこと'], answer: 'ながい きょりを はしること',
    hint: '「でも」の あとに、にがてな ことが かいてあるよ。' },
  { emoji: '🌱', text: 'はたけに たねを まきました。まいにち みずを やりました。やがて、ちいさな めが でて きました。',
    q: 'めが でる まえに したことは どれ？', choices: ['まいにち みずを やった', 'はなを つんだ', 'みを たべた', 'はたけを うった'], answer: 'まいにち みずを やった',
    hint: '文の じゅんばんを おもいだそう。たね→みず→め、だね。' },
  { emoji: '🚲', text: 'おとうとは じてんしゃに のれるように なりました。しかし、さかみちでは おりて おして いきます。',
    q: 'おとうとは さかみちで どうする？', choices: ['おりて おしていく', 'はやく こぐ', 'うたを うたう', 'とまって まつ'], answer: 'おりて おしていく',
    hint: '「しかし」の あとを よんでみよう。' },
  { emoji: '🍃', text: 'けんびきょうで はっぱを みました。ちいさな あなが たくさん あいて いました。これが きこうです。',
    q: '「これ」は なにを さしている？', choices: ['はっぱの ちいさな あな', 'けんびきょう', 'はっぱ ぜんぶ', 'き'], answer: 'はっぱの ちいさな あな',
    hint: '「これ」の すぐ まえの 文を よんでみよう。' },
  { emoji: '🦋', text: 'にわで みた むしの なまえを しりたかったので、ずかんで しらべました。',
    q: 'ずかんで しらべたのは なぜ？', choices: ['むしの なまえを しりたかったから', 'むしを つかまえたかったから', 'にわに いきたかったから', 'ずかんが すきだから'], answer: 'むしの なまえを しりたかったから',
    hint: '「〜ので」の まえに りゆうが あるよ。' },
  { emoji: '🍚', text: 'きゅうしょくの まえに、てを あらいました。それから、みんなで いただきますを しました。',
    q: 'さいしょに したことは どれ？', choices: ['てを あらった', 'いただきますを した', 'ごはんを たべた', 'かたづけた'], answer: 'てを あらった',
    hint: '「それから」は、あとで することの まえに つくよ。' },
  { emoji: '☁️', text: 'そらに くもが ふえて きました。やがて かぜが つよくなり、きの はが ゆれました。',
    q: 'さいしょに おきたことは どれ？', choices: ['くもが ふえた', 'かぜが つよくなった', 'はが ゆれた', 'あめが ふった'], answer: 'くもが ふえた',
    hint: '文を じゅんばんに おもいだそう。' },
  { emoji: '🐱', text: 'ねこは ダンボールの はこに はいりました。その はこは、ぼくが さっき あけた ばかりの はこでした。',
    q: '「その はこ」は どんな はこ？', choices: ['さっき あけた ばかりの はこ', 'ふるい はこ', 'おおきな はこ', 'あかい はこ'], answer: 'さっき あけた ばかりの はこ',
    hint: '「その はこは、〜」の あとを よんでみよう。' },
  { emoji: '🎹', text: 'まいにち ピアノの れんしゅうを しました。だから、はっぴょうかいで おちついて ひけました。',
    q: 'おちついて ひけたのは なぜ？', choices: ['まいにち れんしゅうしたから', 'ピアノが あたらしかったから', 'ともだちが いたから', 'きょくが みじかかったから'], answer: 'まいにち れんしゅうしたから',
    hint: '「だから」の まえに りゆうが あるよ。' },
  { emoji: '📕', text: 'この ほんは とても あつかったです。でも、えが おおくて たのしかったので、さいごまで よめました。',
    q: 'さいごまで よめたのは なぜ？', choices: ['えが おおくて たのしかったから', 'ほんが うすかったから', 'もじが おおきかったから', 'はやく よめたから'], answer: 'えが おおくて たのしかったから',
    hint: '「でも」の あとの 文を よんでみよう。' },
  { emoji: '🏔️', text: 'かわの みずは とても つめたかったです。なぜなら、やまの ゆきが とけて ながれて くるからです。',
    q: 'みずが つめたいのは なぜ？', choices: ['やまの ゆきが とけて くるから', 'かわが ふかいから', 'あさ はやかったから', 'かぜが ふいたから'], answer: 'やまの ゆきが とけて くるから',
    hint: '「なぜなら」の あとに りゆうが かいてあるよ。' },
  { emoji: '🗺️', text: 'かのじょは ちずを よく みました。そして、みぎの みちを えらんで あるきだしました。',
    q: 'かのじょが えらんだのは どちらの みち？', choices: ['みぎの みち', 'ひだりの みち', 'まっすぐの みち', 'もどる みち'], answer: 'みぎの みち',
    hint: '「そして」の あとを よんでみよう。' },
  { emoji: '🚀', text: 'ロケットの もけいを なおしました。しかし、ぶひんが ひとつ たりませんでした。',
    q: 'たりなかったのは なに？', choices: ['ぶひん', 'のり', 'いろ', 'じかん'], answer: 'ぶひん',
    hint: '「しかし」の あとの 文を よんでみよう。' },
  { emoji: '☂️', text: 'かれは かさを もって でかけました。けれども、すぐに あめが やんで しまいました。',
    q: 'てんきは どう なった？', choices: ['あめが やんだ', 'あめが つよくなった', 'ゆきに なった', 'かぜが やんだ'], answer: 'あめが やんだ',
    hint: '「けれども」は、まえと ちがう ことが おきるときに つかうよ。' },
];

let ondokuState = null;

function startOndoku() {
  const pool = course === 'kids' ? ONDOKU_KIDS : ONDOKU_ELEM;
  const vocabPool = course === 'kids' ? ONDOKU_VOCAB_KIDS : ONDOKU_VOCAB_ELEM;
  const withVocab = pool.map((item, i) => ({ ...item, vocab: vocabPool[i] || [] }));
  ondokuState = {
    idx: 0,
    questions: shuffle(withVocab).slice(0, QUESTIONS_PER_SET),
    phase: 'read', lock: false, timer: null,
  };
  customCleanup = () => {
    if (ondokuState && ondokuState.timer) clearTimeout(ondokuState.timer);
    ondokuState = null;
    stopSpeaking();
  };
  renderOndokuRead();
  setFeedback(course === 'kids'
    ? 'おはなしを きいて、ことばの みずを ためよう。なんかい きいても いいよ'
    : 'あせらなくて いいよ。すらすら よめるまで、なんかいでも よんでみよう', '');
}

function renderOndokuRead() {
  const st = ondokuState;
  if (!st) return;
  st.phase = 'read';
  st.lock = false;
  const item = st.questions[st.idx];
  $('#progress').textContent = `だい ${st.idx + 1} もん ／ ${QUESTIONS_PER_SET} もん`;
  // 知らないことばはタップで意味と読み上げが出る（未知語で理解が崩れないよう支える）
  let storyHtml = item.text;
  const vocabByWord = new Map();
  (item.vocab || []).slice()
    .sort((a, b) => b[0].length - a[0].length)
    .forEach(([w, e, m], i) => {
      vocabByWord.set(w, [e, m]);
      storyHtml = storyHtml.replace(w, `\u0001${i}\u0002`);
    });
  (item.vocab || []).slice()
    .sort((a, b) => b[0].length - a[0].length)
    .forEach(([w], i) => {
      storyHtml = storyHtml.replace(`\u0001${i}\u0002`,
        `<button class="vocab-word" data-vocab="${w}">${w}</button>`);
    });
  $('#question').innerHTML =
    `<span class="prompt">📖 おんどくものがたり</span>` +
    `<span class="stage-label">${kokugoStageLabel('ondoku')}</span>` +
    `<span class="story-emoji">${item.emoji}</span>` +
    `<span class="story-text">${storyHtml}</span>` +
    `<span class="vocab-meaning-box" id="vocab-meaning">わからない ことば（あおい ことば）は タップしてみよう。いみと こえが でるよ🔊</span>` +
    (course === 'kids'
      ? `<span class="prompt">おはなしを きいてみよう。おうちのひとに よんでもらっても いいよ</span>`
      : `<span class="prompt">こえに だして よんでみよう</span>`);
  document.querySelectorAll('.vocab-word').forEach((btn) => {
    btn.addEventListener('click', () => {
      const w = btn.dataset.vocab;
      const info = vocabByWord.get(w) || ['🔤', ''];
      const isNewWord = collectWord(w, info[0], info[1], 'おはなし');
      const boxEl = document.getElementById('vocab-meaning');
      if (boxEl) {
        boxEl.textContent = `${info[0]}「${w}」は ${info[1]}、だよ。` +
          (isNewWord ? ' 📚 ことばずかんに とうろく！' : '');
      }
      speakJapanese(`${w}。${info[1]}`);
    });
  });
  const box = $('#choices');
  box.className = 'choices ondoku-mode';
  box.innerHTML = '';
  const speakBtn = document.createElement('button');
  speakBtn.className = 'choice-btn speak-btn';
  speakBtn.textContent = course === 'kids' ? '🔊 おはなしを きく' : '🔊 おてほんを きく';
  speakBtn.addEventListener('click', () => speakJapanese(item.text));
  box.appendChild(speakBtn);
  const doneBtn = document.createElement('button');
  doneBtn.className = 'choice-btn ondoku-done-btn';
  doneBtn.textContent = course === 'kids' ? '👂 きいたよ！クイズへ' : '🗣️ こえに だして よんだよ！';
  doneBtn.addEventListener('click', () => renderOndokuQuiz());
  box.appendChild(doneBtn);
}

function renderOndokuQuiz() {
  const st = ondokuState;
  if (!st) return;
  st.phase = 'quiz';
  st.lock = false;
  const item = st.questions[st.idx];
  $('#progress').textContent = `だい ${st.idx + 1} もん ／ ${QUESTIONS_PER_SET} もん`;
  $('#question').innerHTML =
    `<span class="prompt">📖 おんどくものがたり クイズ</span>` +
    `<span class="stage-label">${kokugoStageLabel('ondoku')}</span>` +
    `<span class="story-emoji">${item.emoji}</span>` +
    `<span class="big-word">${item.q}</span>`;
  setFeedback('おはなしを おもいだして こたえてね', '');
  const box = $('#choices');
  box.className = 'choices ondoku-mode';
  box.innerHTML = '';
  shuffle(item.choices).forEach((c) => {
    const btn = document.createElement('button');
    btn.className = 'choice-btn small-choice';
    btn.textContent = c;
    btn.addEventListener('click', () => answerOndoku(btn, c));
    box.appendChild(btn);
  });
  const quizSpeakBtn = document.createElement('button');
  quizSpeakBtn.className = 'choice-btn speak-btn';
  quizSpeakBtn.textContent = '🔊 もんだいを きく';
  quizSpeakBtn.addEventListener('click', () =>
    speakJapanese(`${item.q} ${item.choices.join('、')}`));
  box.appendChild(quizSpeakBtn);
  // 精読の工夫: もう一度読みに戻れる（ペナルティなし）
  const rereadBtn = document.createElement('button');
  rereadBtn.className = 'choice-btn speak-btn';
  rereadBtn.textContent = course === 'kids' ? '↩️ もういちど おはなしを きく' : '↩️ もういちど おはなしを よむ';
  rereadBtn.addEventListener('click', () => {
    renderOndokuRead();
    setFeedback(course === 'kids' ? 'もういちど きくと、こたえが みつかりやすいよ' : 'もういちど よむと、こたえが みつかりやすいよ', '');
  });
  box.appendChild(rereadBtn);
}

function answerOndoku(btn, choice) {
  const st = ondokuState;
  if (!st || st.lock || btn.classList.contains('wrong')) return;
  const item = st.questions[st.idx];
  if (choice === item.answer) {
    st.lock = true;
    btn.classList.add('correct');
    totalStars++;
    earnedThisSet++;
    saveStars();
    soundCorrect();
    (item.vocab || []).forEach(([w, e, m]) => collectWord(w, e, m, 'おはなし'));
    setFeedback(course === 'kids' ? `${pick(PRAISES)} よく きけて いたね！スターを ゲット！` : `${pick(PRAISES)} よく よめて いたね！スターを ゲット！`, 'good');
    st.timer = setTimeout(() => {
      if (ondokuState !== st) return;
      st.idx++;
      if (st.idx >= QUESTIONS_PER_SET) {
        ondokuState = null;
        finishCustomSet(
          earnedThisSet === QUESTIONS_PER_SET
            ? 'ぜんぶ よく よめた！かんぺきだね！🏆'
            : `${QUESTIONS_PER_SET}もん おわったよ！`,
          course === 'kids' ? 'おはなしを たくさん きくと、ことばの みずが たまっていくよ💧' : 'こえに だして よむと、おはなしが あたまに のこりやすいよ📖'
        );
      } else {
        renderOndokuRead();
        setFeedback(course === 'kids' ? 'つぎの おはなしだよ。よく きいてみよう' : 'つぎの おはなしだよ。こえに だして よんでみよう', '');
      }
    }, 1500);
  } else {
    btn.classList.add('wrong');
    btn.disabled = true;
    soundTry();
    setFeedback(`おしい！ヒント：${item.hint} もういちど やってみよう💪`, 'try');
  }
}

/* ============ うつしがきノート（転写） ============ */
// 動画の要点: 転写（書き写し）は流暢に読む力を育てる手段。お手本を見ながら一文字ずつ写す。
// しょうがくせいは接続詞・指示語を含む文を写し、小3・4年の壁（文法の基礎）に備える。
// 文はすべて自作のオリジナル。[表示文（分かち書き）, 絵文字]
const UTSUSHI_KIDS = [
  ['あかい はな', '🌸'],
  ['おおきい いぬ', '🐶'],
  ['ちいさい ねこ', '🐱'],
  ['あまい いちご', '🍓'],
  ['そらを とぶ とり', '🐦'],
  ['かわを およぐ さかな', '🐟'],
  ['あめが ふる', '🌧️'],
  ['ゆきが つもる', '❄️'],
  ['ほしが ひかる', '⭐'],
  ['つきが でる', '🌙'],
  ['はなが さく', '🌷'],
  ['ともだちと あそぶ', '🧒'],
  ['えほんを よむ', '📖'],
  ['うたを うたう', '🎵'],
  ['てを あらう', '🧼'],
  ['あさごはんを たべる', '🍚'],
];

const UTSUSHI_ELEM = [
  ['あめが ふった。だから かさを さした。', '☂️'],
  ['かぜが つよい。でも たこは よく あがった。', '🪁'],
  ['これは わたしの ほんです。', '📕'],
  ['それは だれの かばんですか。', '🎒'],
  ['ほんを よんだ。そして えを かいた。', '🎨'],
  ['あしたは はれる。だから えんそくに いく。', '🚌'],
  ['さむい けれども そとで あそんだ。', '🧣'],
  ['その はなは あかくて きれいだ。', '🌹'],
  ['この みちを まっすぐ いこう。', '🛣️'],
  ['ゆきが とけた。やがて はるが きた。', '🌸'],
  ['まどを あけたら かぜが はいった。', '🪟'],
  ['ともだちが きたので いっしょに あそんだ。', '🧒'],
  ['やまに のぼると うみが みえた。', '⛰️'],
  ['かれは はやく おきた。なぜなら でんしゃに のるからだ。', '🚃'],
];

// 転写の文字タイルを作る純粋関数: 正解の文字（重複あり）＋ダミー文字を混ぜる
const UTSUSHI_DUMMY_KANA = 'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん';
function genUtsushiTiles(target, dummyCount) {
  const chars = [...target];
  const dummies = [];
  const pool = shuffle([...UTSUSHI_DUMMY_KANA].filter((c) => !chars.includes(c)));
  for (const c of pool) {
    if (dummies.length >= dummyCount) break;
    dummies.push(c);
  }
  return shuffle(chars.concat(dummies).map((c, i) => ({ ch: c, id: i })));
}

let utsushiState = null;

function startUtsushi() {
  const pool = course === 'kids' ? UTSUSHI_KIDS : UTSUSHI_ELEM;
  utsushiState = {
    idx: 0,
    questions: shuffle(pool).slice(0, QUESTIONS_PER_SET),
    pos: 0, tiles: [], usedTiles: new Set(), mistakes: 0,
    lock: false, timer: null,
  };
  customCleanup = () => {
    if (utsushiState && utsushiState.timer) clearTimeout(utsushiState.timer);
    utsushiState = null;
    stopSpeaking();
  };
  renderUtsushi(true);
  setFeedback('おてほんを よく 見て、文字タイルを じゅんばんに タップしよう', '');
}

function utsushiTarget(st) {
  return st.questions[st.idx][0].replace(/ /g, '');
}

function renderUtsushi(newQuestion) {
  const st = utsushiState;
  if (!st) return;
  const [display, emoji] = st.questions[st.idx];
  const target = utsushiTarget(st);
  if (newQuestion) {
    st.pos = 0;
    st.mistakes = 0;
    st.usedTiles = new Set();
    st.tiles = genUtsushiTiles(target, course === 'kids' ? 2 : 3);
    st.lock = false;
  }
  $('#progress').textContent = `だい ${st.idx + 1} もん ／ ${QUESTIONS_PER_SET} もん`;
  const built = [...target].map((c, i) => {
    if (i < st.pos) return `<span class="built-char done">${c}</span>`;
    if (i === st.pos) return '<span class="built-char next">＿</span>';
    return '<span class="built-char">・</span>';
  }).join('');
  $('#question').innerHTML =
    `<span class="prompt">✏️ うつしがきノート</span>` +
    `<span class="stage-label">${kokugoStageLabel('utsushi')}</span>` +
    `<span class="story-emoji">${emoji}</span>` +
    `<span class="model-sentence">${display}</span>` +
    `<span class="built-row">${built}</span>`;
  const box = $('#choices');
  box.className = 'choices utsushi-mode';
  box.innerHTML = '';
  const modelSpeakBtn = document.createElement('button');
  modelSpeakBtn.className = 'choice-btn speak-btn';
  modelSpeakBtn.textContent = '🔊 おてほんを きく';
  modelSpeakBtn.addEventListener('click', () => speakJapanese(display.replace(/ /g, '')));
  box.appendChild(modelSpeakBtn);
  const grid = document.createElement('div');
  grid.className = 'tile-grid';
  st.tiles.forEach((tile) => {
    const btn = document.createElement('button');
    btn.className = 'tile-btn' + (st.usedTiles.has(tile.id) ? ' used' : '');
    btn.textContent = tile.ch;
    btn.disabled = st.usedTiles.has(tile.id);
    btn.addEventListener('click', () => tapUtsushiTile(btn, tile));
    grid.appendChild(btn);
  });
  box.appendChild(grid);
}

function tapUtsushiTile(btn, tile) {
  const st = utsushiState;
  if (!st || st.lock || st.usedTiles.has(tile.id)) return;
  const target = utsushiTarget(st);
  const expected = [...target][st.pos];
  if (tile.ch === expected) {
    st.usedTiles.add(tile.id);
    st.pos++;
    tone(440 + st.pos * 40, 0, 0.08, 'triangle', 0.1);
    if (st.pos >= [...target].length) {
      st.lock = true;
      totalStars++;
      earnedThisSet++;
      saveStars();
      soundCorrect();
      speakJapanese(st.questions[st.idx][0].replace(/ /g, ''));
      renderUtsushi(false);
      setFeedback(`${pick(PRAISES)} ぜんぶ うつせたね！スターを ゲット！`, 'good');
      st.timer = setTimeout(() => {
        if (utsushiState !== st) return;
        st.idx++;
        if (st.idx >= QUESTIONS_PER_SET) {
          utsushiState = null;
          finishCustomSet(
            earnedThisSet === QUESTIONS_PER_SET
              ? 'ぜんぶ きれいに うつせた！かんぺきだね！🏆'
              : `${QUESTIONS_PER_SET}もん おわったよ！`,
            'うつしがきを つづけると、文が すらすら 読めるように なるよ✏️'
          );
        } else {
          renderUtsushi(true);
          setFeedback('つぎの 文だよ。おてほんを よく 見てね', '');
        }
      }, 1600);
    } else {
      renderUtsushi(false);
      setFeedback(`いいね！つぎは ${st.pos + 1}ばんめの 文字だよ`, '');
    }
  } else {
    st.mistakes++;
    soundTry();
    btn.classList.add('wrong');
    setTimeout(() => btn.classList.remove('wrong'), 500);
    if (st.mistakes >= 2) {
      // 2回間違えたら次の文字そのものを手がかりとして出す（自信を削らない）
      setFeedback(`おしい！ヒント：つぎは「${expected}」だよ。おてほんの ${st.pos + 1}ばんめを 見てね💪`, 'try');
    } else {
      setFeedback(`おしい！おてほんの ${st.pos + 1}ばんめの 文字を よく 見て、同じ かたちの タイルを さがそう💪`, 'try');
    }
  }
}


/* ============ ことばあつめ・ことばずかん（語彙の量と幅） ============ */
// 動画の要点: 知っていることばの多さが読む力を安定して支える。
// 未知語が文章の1割を超えると理解が崩れる／先に語彙が伸びた子はあとから読解も伸びる。
// だから語彙そのものを集めて増やすゲーム（ことばあつめ）と、
// 出会った言葉が貯まっていくコレクション（ことばずかん）を中心に据える。
// 言葉・意味・場面はすべて自作のオリジナル。[ことば, 絵文字, 短い意味, 分野]

// ようちえん: 身近な言葉（動物・食べ物・自然・からだ・乗り物・道具）
const KOTOBA_KIDS = [
  ['いぬ', '🐶', 'わんわん なく どうぶつ', 'どうぶつ'],
  ['ねこ', '🐱', 'にゃあと なく どうぶつ', 'どうぶつ'],
  ['うさぎ', '🐰', 'みみが ながい どうぶつ', 'どうぶつ'],
  ['ぞう', '🐘', 'はなが ながい おおきな どうぶつ', 'どうぶつ'],
  ['きりん', '🦒', 'くびが とても ながい どうぶつ', 'どうぶつ'],
  ['かめ', '🐢', 'こうらを せおった のろい どうぶつ', 'どうぶつ'],
  ['ぺんぎん', '🐧', 'とべないけれど およげる とり', 'どうぶつ'],
  ['かえる', '🐸', 'ぴょんぴょん とぶ みどりの いきもの', 'どうぶつ'],
  ['ちょう', '🦋', 'はねで ひらひら とぶ むし', 'どうぶつ'],
  ['さかな', '🐟', 'みずの なかを およぐ いきもの', 'どうぶつ'],
  ['りんご', '🍎', 'あかくて まるい くだもの', 'たべもの'],
  ['ばなな', '🍌', 'きいろくて ながい くだもの', 'たべもの'],
  ['いちご', '🍓', 'あかくて あまい くだもの', 'たべもの'],
  ['にんじん', '🥕', 'オレンジいろの ながい やさい', 'たべもの'],
  ['おにぎり', '🍙', 'ごはんを にぎって つくる たべもの', 'たべもの'],
  ['ぱん', '🍞', 'こむぎこを やいて つくる たべもの', 'たべもの'],
  ['ぎゅうにゅう', '🥛', 'うしから とれる しろい のみもの', 'たべもの'],
  ['たまご', '🥚', 'とりが うむ まるい もの', 'たべもの'],
  ['あめ', '🌧️', 'そらから ふる みず', 'しぜん'],
  ['ゆき', '❄️', 'そらから ふる しろくて つめたい もの', 'しぜん'],
  ['たいよう', '☀️', 'ひるま ひかって あたたかくする ほし', 'しぜん'],
  ['つき', '🌙', 'よるの そらに ひかる まるい もの', 'しぜん'],
  ['ほし', '⭐', 'よるの そらで ひかる もの', 'しぜん'],
  ['うみ', '🌊', 'しおみずが ひろがる ところ', 'しぜん'],
  ['やま', '⛰️', 'たかく もりあがった ところ', 'しぜん'],
  ['はな', '🌸', 'きれいに さく しょくぶつ', 'しぜん'],
  ['かわ', '🏞️', 'みずが ながれる ところ', 'しぜん'],
  ['にじ', '🌈', 'あめの あと そらに でる 7いろの もの', 'しぜん'],
  ['あたま', '🧠', 'からだの いちばん うえの ところ', 'からだ'],
  ['て', '✋', 'ものを つかむ からだの ところ', 'からだ'],
  ['あし', '🦶', 'あるくときに つかう からだの ところ', 'からだ'],
  ['め', '👀', 'ものを みる からだの ところ', 'からだ'],
  ['みみ', '👂', 'おとを きく からだの ところ', 'からだ'],
  ['くち', '👄', 'たべたり はなしたりする ところ', 'からだ'],
  ['おなか', '🍽️', 'たべものが はいる からだの ところ', 'からだ'],
  ['くるま', '🚗', 'みちを はしる のりもの', 'のりもの'],
  ['でんしゃ', '🚃', 'せんろを はしる のりもの', 'のりもの'],
  ['ひこうき', '✈️', 'そらを とぶ のりもの', 'のりもの'],
  ['ふね', '🚢', 'うみを すすむ のりもの', 'のりもの'],
  ['じてんしゃ', '🚲', 'ペダルを こいで すすむ のりもの', 'のりもの'],
  ['かさ', '🌂', 'あめの ひに さす どうぐ', 'どうぐ'],
  ['はさみ', '✂️', 'かみを きる どうぐ', 'どうぐ'],
  ['えんぴつ', '✏️', 'もじや えを かく どうぐ', 'どうぐ'],
  ['とけい', '🕐', 'じかんを おしえる どうぐ', 'どうぐ'],
  ['ぼうし', '🧢', 'あたまに かぶる もの', 'どうぐ'],
  ['くつ', '👟', 'あしに はく もの', 'どうぐ'],
  ['ほん', '📕', 'もじや えが のっている もの', 'どうぐ'],
  ['かばん', '👜', 'ものを いれて もつ ふくろ', 'どうぐ'],
];

// しょうがくせい: 分野を広げ、少し上の語彙・気持ち・つなぎことばも混ぜる
const KOTOBA_ELEM = [
  ['かんさつ', '🔍', 'よく みて ようすを しらべる こと', 'べんきょう'],
  ['じっけん', '🧪', 'ためして ほんとうか たしかめる こと', 'べんきょう'],
  ['ずかん', '📚', 'どうぶつや しょくぶつを しらべる ほん', 'べんきょう'],
  ['としょかん', '🏫', 'ほんを かりられる ところ', 'ばしょ'],
  ['はくぶつかん', '🏛️', 'めずらしい ものを あつめて みせる ところ', 'ばしょ'],
  ['すいぞくかん', '🐠', 'うみの いきものを みせる ところ', 'ばしょ'],
  ['うちゅう', '🚀', 'ほしや ちきゅうが ある ひろい ところ', 'うちゅう'],
  ['ちきゅう', '🌏', 'わたしたちが すんでいる ほし', 'うちゅう'],
  ['わくせい', '🪐', 'たいようの まわりを まわる ほし', 'うちゅう'],
  ['せいざ', '✨', 'ほしを つないで かたちに したもの', 'うちゅう'],
  ['ぎんが', '🌌', 'ほしが たくさん あつまった もの', 'うちゅう'],
  ['ろけっと', '🚀', 'うちゅうへ とぶ のりもの', 'うちゅう'],
  ['えいせい', '🛰️', 'ちきゅうの まわりを まわる もの', 'うちゅう'],
  ['ぼうえんきょう', '🔭', 'とおくの ものを おおきく みせる どうぐ', 'どうぐ'],
  ['けんびきょう', '🔬', 'ちいさい ものを おおきく みせる どうぐ', 'どうぐ'],
  ['むしめがね', '🔎', 'ちいさい ものを おおきく みせる どうぐ', 'どうぐ'],
  ['かんきょう', '🌏', 'まわりの しぜんや くらしの ようす', 'しぜん'],
  ['きせつ', '🍂', 'はる・なつ・あき・ふゆの こと', 'しぜん'],
  ['しんりん', '🌲', 'きが たくさん はえた ところ', 'しぜん'],
  ['さばく', '🏜️', 'すなが ひろがる あつい ところ', 'しぜん'],
  ['かざん', '🌋', 'ようがんが ふきだす ことがある やま', 'しぜん'],
  ['かいよう', '🌊', 'ひろい うみの こと', 'しぜん'],
  ['てんき', '🌤️', 'はれや あめなど そらの ようす', 'しぜん'],
  ['きょうりゅう', '🦕', 'むかし いた おおきな いきもの', 'どうぶつ'],
  ['こんちゅう', '🦗', 'あしが 6ほんある むしの なかま', 'どうぶつ'],
  ['やきゅう', '⚾', 'ボールを うったり とったりする スポーツ', 'スポーツ'],
  ['うんどうかい', '🏃', 'はしったり おどったりする がっこうの ぎょうじ', 'スポーツ'],
  ['きょうそう', '🏁', 'はやさや ちからを くらべあう こと', 'スポーツ'],
  ['れんしゅう', '🔁', 'できるように くりかえし やる こと', 'こころ'],
  ['どりょく', '💪', 'めあてに むかって がんばる こと', 'こころ'],
  ['ゆうき', '🦁', 'こわくても やってみようとする こころ', 'こころ'],
  ['やくそく', '🤝', 'まもると きめた こと', 'こころ'],
  ['うれしい', '😊', 'こころが ぽかぽかして よろこぶ きもち', 'きもち'],
  ['かなしい', '😢', 'なみだが でそうな さみしい きもち', 'きもち'],
  ['たのしい', '😄', 'わくわくして わらいたくなる きもち', 'きもち'],
  ['こわい', '😨', 'どきどきして にげたくなる きもち', 'きもち'],
  ['おどろく', '😲', 'びっくりして めが まるくなる こと', 'きもち'],
  ['はずかしい', '😳', 'かおが あつくなって もじもじする きもち', 'きもち'],
  ['くやしい', '😖', 'まけて ざんねんで、つぎは がんばりたい きもち', 'きもち'],
  ['ほっとする', '😌', 'しんぱいが なくなって あんしんする こと', 'きもち'],
  ['だから', '🔗', 'まえの ことが りゆうで、あとの ことが おきる つなぎことば', 'つなぎことば'],
  ['しかし', '🔗', 'まえと ちがう ことを いう つなぎことば', 'つなぎことば'],
  ['でも', '🔗', 'まえと ちがう ことを いう つなぎことば', 'つなぎことば'],
  ['なぜなら', '❓', 'りゆうを あとで せつめいする つなぎことば', 'つなぎことば'],
  ['やがて', '⏳', 'しばらくして あとに、という いみ', 'つなぎことば'],
  ['それから', '⏭️', 'その あとで、という いみ', 'つなぎことば'],
  ['そして', '🔗', 'ことを つづけて いう つなぎことば', 'つなぎことば'],
  ['けれども', '🔗', 'まえと ちがう ことが おきる つなぎことば', 'つなぎことば'],
  ['つまり', '💡', 'まとめて いうと、という いみ', 'つなぎことば'],
  ['たとえば', '👉', 'れいを あげるときに つかう ことば', 'つなぎことば'],
  ['りゆう', '❓', 'なぜ そうなるのかの わけ', 'べんきょう'],
  ['けっか', '🏁', 'やった あとに どう なったか', 'べんきょう'],
  ['ほうほう', '🛠️', 'やりかたの こと', 'べんきょう'],
  ['ようす', '👀', 'ものの ありさまや みえかた', 'べんきょう'],
  ['とくちょう', '✨', 'ほかと ちがう ところ', 'べんきょう'],
  ['れきし', '📜', 'むかしから いままでの できごと', 'べんきょう'],
  ['かがく', '🧪', 'ものを しらべる べんきょう', 'べんきょう'],
  ['びじゅつ', '🎨', 'えや かたちで きれいな ものを つくる こと', 'べんきょう'],
  ['おんがく', '🎵', 'うたや がっきの おと', 'べんきょう'],
];

// しりとりで出会った言葉も図鑑に登録できるよう、しりとりの全語彙に短い意味を持たせる
const SHIRITORI_MEANINGS = {
  'あいす': 'つめたくて あまい おやつ', 'あめ': 'あまくて ちいさい おかし',
  'あひる': 'みずべで およぐ とり', 'あんぱん': 'あんこが はいった パン',
  'いぬ': 'わんわん なく どうぶつ', 'いちご': 'あかくて あまい くだもの',
  'いす': 'すわる ための どうぐ', 'うさぎ': 'みみが ながい どうぶつ',
  'うま': 'はやく はしる どうぶつ', 'うみ': 'しおみずが ひろがる ところ',
  'えんぴつ': 'もじや えを かく どうぐ', 'えび': 'うみに すむ あかい からだの いきもの',
  'おにぎり': 'ごはんを にぎって つくる たべもの', 'おちゃ': 'はっぱから つくる のみもの',
  'かめ': 'こうらを せおった のろい どうぶつ', 'かさ': 'あめの ひに さす どうぐ',
  'かえる': 'ぴょんぴょん とぶ みどりの いきもの', 'かばん': 'ものを いれて もつ ふくろ',
  'きのこ': 'じめんや きに はえる たべもの', 'きつね': 'しっぽが ふさふさの どうぶつ',
  'きりん': 'くびが とても ながい どうぶつ', 'くるま': 'みちを はしる のりもの',
  'くま': 'おおきくて つよい どうぶつ', 'くつ': 'あしに はく もの',
  'くじら': 'うみで いちばん おおきい いきもの', 'けむし': 'ちょうに なる むし',
  'こあら': 'きの うえで ねむる どうぶつ', 'こおり': 'みずが こおった もの',
  'さかな': 'みずの なかを およぐ いきもの', 'さくら': 'はるに さく ピンクの はな',
  'さる': 'きに のぼるのが じょうずな どうぶつ', 'しか': 'つのが ある どうぶつ',
  'しまうま': 'しろと くろの しまもようの どうぶつ', 'しんぶん': 'ニュースが のっている かみ',
  'すいか': 'なつに たべる おおきい くだもの', 'すし': 'ごはんに さかなを のせた たべもの',
  'せんせい': 'おしえてくれる ひと', 'そら': 'あたまの うえに ひろがる ところ',
  'そり': 'ゆきの うえを すべる のりもの', 'たまご': 'とりが うむ まるい もの',
  'たこ': 'あしが 8ほんある うみの いきもの', 'ちょう': 'はねで ひらひら とぶ むし',
  'ちーず': 'ぎゅうにゅうから つくる たべもの', 'つき': 'よるの そらに ひかる まるい もの',
  'つみき': 'かたちを つんで あそぶ おもちゃ', 'てぶくろ': 'てに はめる もの',
  'てんとうむし': 'あかくて くろい てんてんの むし', 'とり': 'はねが あって とぶ いきもの',
  'とまと': 'あかくて まるい やさい', 'とけい': 'じかんを おしえる どうぐ',
  'なす': 'むらさきいろの やさい', 'なっとう': 'まめを ねばねばに した たべもの',
  'にんじん': 'オレンジいろの ながい やさい', 'にわとり': 'たまごを うむ とり',
  'ぬいぐるみ': 'ぬので つくった おもちゃの どうぶつ', 'ねこ': 'にゃあと なく どうぶつ',
  'ねずみ': 'ちいさくて しっぽが ながい どうぶつ', 'のこぎり': 'きを きる どうぐ',
  'はな': 'きれいに さく しょくぶつ', 'はち': 'はちみつを つくる むし',
  'はさみ': 'かみを きる どうぐ', 'ひこうき': 'そらを とぶ のりもの',
  'ひよこ': 'にわとりの あかちゃん', 'ひつじ': 'もこもこの けの どうぶつ',
  'ふね': 'うみを すすむ のりもの', 'ふくろう': 'よるに うごく とり',
  'ふうせん': 'くうきを いれて ふくらませる もの', 'へび': 'あしが なくて はう いきもの',
  'ほし': 'よるの そらで ひかる もの', 'ほん': 'もじや えが のっている もの',
  'まくら': 'ねるとき あたまを のせる もの', 'まめ': 'ちいさくて まるい たべもの',
  'みかん': 'オレンジいろの あまい くだもの', 'みつばち': 'はちみつを あつめる むし',
  'みず': 'のんだり あらったりする もの', 'むし': 'あしが 6ほんある ちいさい いきもの',
  'めがね': 'めに かけて よく みえる どうぐ', 'めろん': 'あまくて おおきい くだもの',
  'もも': 'ピンクいろの あまい くだもの', 'もち': 'おこめを ついて つくる たべもの',
  'やま': 'たかく もりあがった ところ', 'やさい': 'はたけで そだつ たべもの',
  'ゆき': 'そらから ふる しろくて つめたい もの', 'よる': 'たいようが しずんだ あとの くらい じかん',
  'よっと': 'かぜで すすむ ちいさい ふね', 'らくだ': 'せなかに こぶが ある どうぶつ',
  'らっぱ': 'ふいて おとを だす がっき', 'らんどせる': 'しょうがくせいが せおう かばん',
  'りんご': 'あかくて まるい くだもの', 'りす': 'しっぽが ふさふさの ちいさい どうぶつ',
  'りぼん': 'かざりに むすぶ ひも', 'るーれっと': 'ぐるぐる まわして あそぶ もの',
  'れもん': 'すっぱい きいろい くだもの', 'れんが': 'いえを つくる かたい ブロック',
  'ろうそく': 'ひを ともして あかるくする もの', 'わに': 'くちが おおきい かわの どうぶつ',
  'わたあめ': 'ふわふわで あまい おかし', 'がっこう': 'べんきょうを する ところ',
  'ぎゅうにゅう': 'うしから とれる しろい のみもの', 'ぐらす': 'のみものを いれる うつわ',
  'げーむ': 'あそびの こと', 'ごりら': 'おおきくて ちからもちの どうぶつ',
  'ごはん': 'たべものの こと。おこめを たいもの', 'ざりがに': 'はさみが ある かわの いきもの',
  'じてんしゃ': 'ペダルを こいで すすむ のりもの', 'ずぼん': 'あしに はく ふく',
  'ぜりー': 'ぷるぷるした あまい おやつ', 'ぞう': 'はなが ながい おおきな どうぶつ',
  'だるま': 'まるい かたちの にんぎょう', 'だんご': 'まるくて もちもちした たべもの',
  'でんしゃ': 'せんろを はしる のりもの', 'でんわ': 'はなれた ひとと はなす どうぐ',
  'どーなつ': 'あなが あいた あまい おかし', 'どんぐり': 'きの したに おちる ちいさい み',
  'ばなな': 'きいろくて ながい くだもの', 'ばす': 'たくさんの ひとを のせる のりもの',
  'びーだま': 'ガラスで できた まるい たま', 'びすけっと': 'さくさくした あまい おかし',
  'ぶどう': 'むらさきの つぶが あつまった くだもの', 'ぶた': 'ぶうぶう なく どうぶつ',
  'べっど': 'ねる ための たいらな もの', 'べんとう': 'はこに いれた たべもの',
  'ぼうし': 'あたまに かぶる もの', 'ぼーる': 'まるくて ころがる もの',
  'ぱんだ': 'しろと くろの くまの なかま', 'ぱん': 'こむぎこを やいて つくる たべもの',
  'ぴあの': 'ゆびで ひく がっき', 'ぴーまん': 'みどりいろの やさい',
  'ぷりん': 'たまごと ぎゅうにゅうの あまい おやつ', 'ぷーる': 'およぐ ための みずたまり',
  'ぺんぎん': 'とべないけれど およげる とり', 'ぺん': 'もじを かく どうぐ',
  'ぽてと': 'じめんの なかで そだつ やさい', 'ぽすと': 'てがみを いれる はこ',
  'あさがお': 'あさに はなが さく しょくぶつ', 'いわ': 'おおきくて かたい いし',
  'うんどうかい': 'はしったり おどったりする がっこうの ぎょうじ',
  'えいせい': 'ちきゅうの まわりを まわる もの', 'おんがく': 'うたや がっきの おと',
  'かがく': 'ものを しらべる べんきょう', 'きょうりゅう': 'むかし いた おおきな いきもの',
  'くうき': 'まわりに ある めに みえない もの', 'こんちゅう': 'あしが 6ほんある むしの なかま',
  'さばく': 'すなが ひろがる あつい ところ', 'しぜん': 'やまや かわ、きや いきものの こと',
  'すいぞくかん': 'うみの いきものを みせる ところ', 'せいざ': 'ほしを つないで かたちに したもの',
  'そらまめ': 'さやが そらを むく まめ', 'たいよう': 'ひるま ひかって あたたかくする ほし',
  'ちきゅう': 'わたしたちが すんでいる ほし', 'てんき': 'はれや あめなど そらの ようす',
  'としょかん': 'ほんを かりられる ところ', 'なみ': 'うみの みずが うごく もの',
  'にじ': 'あめの あと そらに でる 7いろの もの', 'のうぎょう': 'やさいや おこめを そだてる しごと',
  'はくぶつかん': 'めずらしい ものを あつめて みせる ところ',
  'ひまわり': 'なつに さく おおきい きいろい はな', 'ふじさん': 'にほんで いちばん たかい やま',
  'へいわ': 'あらそいが なくて おだやかな こと', 'ほうせき': 'きらきら ひかる たからもの',
  'まつり': 'みんなで あつまって たのしむ ぎょうじ', 'みらい': 'これから くる じかん',
  'むしめがね': 'ちいさい ものを おおきく みせる どうぐ', 'めだか': 'ちいさい かわの さかな',
  'もみじ': 'あきに あかくなる はっぱ', 'やきゅう': 'ボールを うったり とったりする スポーツ',
  'ゆうえんち': 'のりもので あそべる ところ', 'ようがん': 'やまから ながれでる あつい もの',
  'りく': 'うみでは ない じめんの ところ', 'れきし': 'むかしから いままでの できごと',
  'ろけっと': 'うちゅうへ とぶ のりもの', 'わかめ': 'うみに はえる みどりの しょくぶつ',
  'がっき': 'おんがくを かなでる どうぐ', 'ぎんが': 'ほしが たくさん あつまった もの',
  'ぐんて': 'てに はめる てぶくろの こと', 'げんき': 'からだが じょうぶで いきいきしている こと',
  'ざっし': 'いろいろな きじが のっている ほん', 'じかん': 'ときの ながれ',
  'ずかん': 'どうぶつや しょくぶつを しらべる ほん', 'ぞうきん': 'ふいて きれいに する ぬの',
  'だいち': 'ひろい じめんの こと',
  'でんき': 'あかりを つけたり きかいを うごかしたりする ちから',
  'どうぶつ': 'いきものの なかま', 'ばいおりん': 'ゆみで ひく がっき',
  'びじゅつ': 'えや かたちで きれいな ものを つくる こと',
  'ぶんぼうぐ': 'えんぴつや ノートなど かく どうぐ', 'べんきょう': 'あたらしい ことを おぼえる こと',
  'ぼうえんきょう': 'とおくの ものを おおきく みせる どうぐ',
  'ぱそこん': 'もじを かいたり しらべたりする きかい',
  'ぷらねたりうむ': 'ほしぞらを うつして みせる ところ', 'ぽすたー': 'かべに はる おおきい かみ',
};

// おんどくものがたりの語彙注釈（ONDOKU_KIDS / ONDOKU_ELEM と同じ並び順）
// 未知語が文章の1割を超えると理解が崩れるため、注釈対象は1話に2〜3語だけに絞り、
// 残りは身近な言葉で構成してある。タップすると意味と読み上げが出て、図鑑にも登録される。
const ONDOKU_VOCAB_KIDS = [
  [['にんじん', '🥕', 'オレンジいろの ながい やさい'], ['いっぱい', '🍽️', 'たくさん はいって もう はいらない こと']],
  [['こうえん', '🌳', 'あそべる ひろい ところ'], ['ともだち', '🧒', 'なかよく あそぶ ひと']],
  [['あめ', '🌧️', 'そらから ふる みず'], ['かえる', '🐸', 'ぴょんぴょん とぶ みどりの いきもの']],
  [['まど', '🪟', 'ひかりや かぜを いれる あな'], ['ゆめ', '💭', 'ねむっているときに みる もの']],
  [['えき', '🚉', 'でんしゃが とまる ところ'], ['おばあさん', '👵', 'としを とった おんなの ひと']],
  [['いちご', '🍓', 'あかくて あまい くだもの'], ['あまくて', '🍬', 'あまい あじが すること']],
  [['かめ', '🐢', 'こうらを せおった のろい どうぶつ'], ['そば', '📍', 'すぐ ちかくの こと']],
  [['たいよう', '☀️', 'ひるま ひかって あたたかくする ほし'], ['げんき', '💪', 'からだが いきいきしている こと']],
  [['ぞう', '🐘', 'はなが ながい おおきな どうぶつ'], ['せなか', '🎒', 'からだの うしろがわ']],
  [['あかい', '🔴', 'あかい いろの こと'], ['ふうせん', '🎈', 'くうきを いれて ふくらませる もの']],
  [['さかな', '🐟', 'みずの なかを およぐ いきもの'], ['きらきら', '✨', 'ひかって みえる ようす']],
  [['パン', '🍞', 'こむぎこを やいて つくる たべもの'], ['におい', '👃', 'はなで かんじる もの']],
  [['ちょう', '🦋', 'はねで ひらひら とぶ むし'], ['はね', '🪽', 'とぶための もの']],
  [['よる', '🌙', 'たいようが しずんだ あとの くらい じかん'], ['ふくろう', '🦉', 'よるに うごく とり']],
];
const ONDOKU_VOCAB_ELEM = [
  [['としょしつ', '📚', 'がっこうで ほんを よむ へや'], ['うちゅう', '🚀', 'ほしや ちきゅうが ある ひろい ところ'], ['ひみつ', '🤫', 'ひとに いわない こと']],
  [['だから', '🔗', 'まえの ことが りゆうで、あとの ことが おきる つなぎことば'], ['ちゅうし', '🚫', 'やめる こと']],
  [['きょり', '📏', 'ものと ものの あいだの ながさ'], ['にがて', '😣', 'うまく できなくて すきでない こと']],
  [['はたけ', '🌾', 'やさいを そだてる ところ'], ['たね', '🌱', 'しょくぶつの あかちゃん'], ['やがて', '⏳', 'しばらくして あとに、という いみ']],
  [['さかみち', '⛰️', 'かたむいた みち'], ['しかし', '🔗', 'まえと ちがう ことを いう つなぎことば'], ['おして', '🖐️', 'てで おして すすめる こと']],
  [['けんびきょう', '🔬', 'ちいさい ものを おおきく みせる どうぐ'], ['きこう', '🍃', 'はっぱで いきをする ちいさい あな'], ['これ', '👉', 'ちかくに ある ものを さす ことば']],
  [['にわ', '🌳', 'いえの まわりの じめん'], ['ずかん', '📚', 'どうぶつや しょくぶつを しらべる ほん'], ['なまえ', '🏷️', 'ものを よぶ ことば']],
  [['きゅうしょく', '🍚', 'がっこうの ひるごはん'], ['それから', '⏭️', 'その あとで、という いみ']],
  [['くも', '☁️', 'そらに うかぶ しろい もの'], ['かぜ', '💨', 'くうきが うごく もの'], ['やがて', '⏳', 'しばらくして あとに、という いみ']],
  [['ダンボール', '📦', 'あつい かみで できた はこ'], ['その', '👉', 'すこし はなれた ものを さす ことば']],
  [['はっぴょうかい', '🎹', 'みんなの まえで みせる あつまり'], ['おちついて', '😌', 'あわてずに ゆっくり'], ['だから', '🔗', 'まえの ことが りゆうで、あとの ことが おきる つなぎことば']],
  [['あつかった', '📕', 'ページが たくさんある こと'], ['さいご', '🏁', 'いちばん おわり'], ['でも', '🔗', 'まえと ちがう ことを いう つなぎことば']],
  [['なぜなら', '❓', 'りゆうを あとで せつめいする つなぎことば'], ['ゆき', '❄️', 'そらから ふる しろくて つめたい もの'], ['とけて', '🧊', 'こおりが みずに なる こと']],
  [['ちず', '🗺️', 'とちの ようすを かいた もの'], ['そして', '🔗', 'ことを つづけて いう つなぎことば'], ['えらんで', '👆', 'いいものを とりだす こと']],
  [['もけい', '🚀', 'ほんものに にせて つくった もの'], ['ぶひん', '⚙️', 'きかいを つくる ひとつひとつの もの'], ['しかし', '🔗', 'まえと ちがう ことを いう つなぎことば']],
  [['かさ', '☂️', 'あめの ひに さす どうぐ'], ['けれども', '🔗', 'まえと ちがう ことが おきる つなぎことば'], ['やんで', '🌤️', 'ふるのが おわる こと']],
];

// 言葉の情報（絵文字・意味・分野）を引くための索引
const WORD_INFO = new Map();
function registerWordInfo(word, emoji, meaning, category) {
  if (!WORD_INFO.has(word)) WORD_INFO.set(word, { word, emoji, meaning, category: category || 'そのほか' });
}
KOTOBA_KIDS.forEach(([w, e, m, c]) => registerWordInfo(w, e, m, c));
KOTOBA_ELEM.forEach(([w, e, m, c]) => registerWordInfo(w, e, m, c));
SHIRITORI_ELEM.forEach(([w, e]) => registerWordInfo(w, e, SHIRITORI_MEANINGS[w] || '', 'しりとり'));
ONDOKU_VOCAB_KIDS.concat(ONDOKU_VOCAB_ELEM).flat()
  .forEach(([w, e, m]) => registerWordInfo(w, e, m, 'おはなし'));

/* ことばずかん（localStorage保存。既存キー manabi-course / manabi-stars / manabi-muted と衝突しない） */
const ZUKAN_KEY = 'manabi-kotoba-zukan';
function loadZukan() {
  try {
    const raw = localStorage.getItem(ZUKAN_KEY);
    const data = raw ? JSON.parse(raw) : {};
    return (data && typeof data === 'object' && !Array.isArray(data)) ? data : {};
  } catch (e) { return {}; }
}
function saveZukan(data) {
  try { localStorage.setItem(ZUKAN_KEY, JSON.stringify(data)); } catch (e) { /* 保存できなくても遊べる */ }
}
// 出会った・正解した言葉を図鑑に登録する。新しく増えたら true を返す
function collectWord(word, emoji, meaning, category) {
  const info = WORD_INFO.get(word) || { word, emoji: emoji || '🔤', meaning: meaning || '', category: category || 'そのほか' };
  const data = loadZukan();
  const isNew = !data[word];
  if (isNew) {
    data[word] = { emoji: emoji || info.emoji, meaning: meaning || info.meaning, category: category || info.category, n: 1 };
  } else {
    data[word].n = (data[word].n || 1) + 1;
    if (!data[word].meaning && (meaning || info.meaning)) data[word].meaning = meaning || info.meaning;
  }
  saveZukan(data);
  refreshZukanButton();
  if (isNew) celebrateNewWord(word, emoji || info.emoji);
  return isNew;
}
function zukanCount() {
  return Object.keys(loadZukan()).length;
}
function refreshZukanButton() {
  const el = document.getElementById('zukan-count');
  if (el) el.textContent = `あつめた ことば ${zukanCount()}こ`;
}
function renderZukan() {
  const data = loadZukan();
  const words = Object.keys(data).sort((a, b) =>
    (data[a].category || '').localeCompare(data[b].category || '', 'ja') || a.localeCompare(b, 'ja'));
  const starsEl = document.getElementById('zukan-stars');
  if (starsEl) starsEl.textContent = totalStars;
  const summary = document.getElementById('zukan-summary');
  if (summary) {
    summary.textContent = words.length === 0
      ? 'まだ ことばが あつまって いないよ。しりとり・ことばあつめ・おんどくで ことばに であうと、ここに たまっていくよ📚'
      : `あつめた ことばは ${words.length}こ！しっている ことばが ふえると、おはなしが もっと よく わかるように なるよ📚`;
  }
  const grid = document.getElementById('zukan-grid');
  if (!grid) return;
  grid.innerHTML = '';
  if (words.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'zukan-empty';
    empty.textContent = '🧺 まずは「ことばあつめ」や「しりとりリレー」で あそんでみよう！';
    grid.appendChild(empty);
    return;
  }
  words.forEach((word) => {
    const entry = data[word];
    const card = document.createElement('div');
    card.className = 'zukan-card';
    const emojiEl = document.createElement('span');
    emojiEl.className = 'zukan-emoji';
    emojiEl.textContent = entry.emoji || '🔤';
    const wordEl = document.createElement('span');
    wordEl.className = 'zukan-word';
    wordEl.textContent = word;
    const meaningEl = document.createElement('span');
    meaningEl.className = 'zukan-meaning';
    meaningEl.textContent = entry.meaning || '';
    const catEl = document.createElement('span');
    catEl.className = 'zukan-cat';
    catEl.textContent = entry.category || 'そのほか';
    const speakBtn = document.createElement('button');
    speakBtn.className = 'zukan-speak-btn';
    speakBtn.textContent = '🔊 きく';
    speakBtn.addEventListener('click', () =>
      speakJapanese(entry.meaning ? `${word}。${entry.meaning}` : word));
    card.appendChild(emojiEl);
    card.appendChild(wordEl);
    card.appendChild(meaningEl);
    card.appendChild(catEl);
    card.appendChild(speakBtn);
    grid.appendChild(card);
  });
}
function showZukan() {
  runCustomCleanup();
  renderZukan();
  showScreen('screen-zukan');
}

/* ことばあつめ: 絵・場面・意味から言葉を選ぶ／言葉から意味を選ぶ語彙クイズ */
// 純粋関数: 1問を作る。type は 'emoji'（絵→言葉）/ 'meaning'（意味→言葉）/ 'word'（言葉→意味）
function genKotobaQuestion(pool, target, choiceCount) {
  const type = pick(['emoji', 'meaning', 'word']);
  const sameCat = shuffle(pool.filter((w) => w[0] !== target[0] && w[3] === target[3]));
  const others = shuffle(pool.filter((w) => w[0] !== target[0] && w[3] !== target[3]));
  const distractors = [];
  for (const w of sameCat.concat(others)) {
    if (distractors.length >= choiceCount - 1) break;
    // 意味が同じ選択肢（例: しかし／でも）が並ぶと正解が2つになるので除く
    if (type === 'word' && (w[2] === target[2] || distractors.some((d) => d[2] === w[2]))) continue;
    if (!distractors.some((d) => d[0] === w[0])) distractors.push(w);
  }
  const choices = shuffle([target, ...distractors]);
  return { type, target, choices, answer: target[0] };
}

let kotobaState = null;

function startKotoba() {
  const pool = course === 'kids' ? KOTOBA_KIDS : KOTOBA_ELEM;
  kotobaState = {
    idx: 0, pool,
    targets: shuffle(pool).slice(0, QUESTIONS_PER_SET),
    current: null, lock: false, timer: null, newWords: 0,
  };
  customCleanup = () => {
    if (kotobaState && kotobaState.timer) clearTimeout(kotobaState.timer);
    kotobaState = null;
    stopSpeaking();
  };
  renderKotoba();
  setFeedback(course === 'kids'
    ? 'えや いみを 見て、ことばを あつめよう！あつめた ことばは ずかんに たまるよ📚'
    : 'しっている ことばを ふやそう！あつめた ことばは ずかんに たまるよ📚', '');
}

function renderKotoba() {
  const st = kotobaState;
  if (!st) return;
  st.lock = false;
  const target = st.targets[st.idx];
  const q = genKotobaQuestion(st.pool, target, course === 'kids' ? 3 : 4);
  st.current = q;
  $('#progress').textContent = `だい ${st.idx + 1} もん ／ ${QUESTIONS_PER_SET} もん`;
  let sceneHtml = '';
  if (q.type === 'emoji') {
    sceneHtml = `<span class="kotoba-scene"><span class="kotoba-scene-emoji">${target[1]}</span>この えの ことばは どれ？</span>`;
  } else if (q.type === 'meaning') {
    sceneHtml = `<span class="kotoba-scene">「${target[2]}」<br>この いみの ことばは どれ？</span>`;
  } else {
    sceneHtml = `<span class="kotoba-scene"><span class="kotoba-scene-emoji">${target[1]}</span>「${target[0]}」の いみは どれ？</span>`;
  }
  $('#question').innerHTML =
    `<span class="prompt">🧺 ことばあつめ</span>` +
    `<span class="stage-label">${kokugoStageLabel('kotoba')}</span>` +
    sceneHtml;
  const box = $('#choices');
  box.className = 'choices kotoba-mode';
  box.innerHTML = '';
  const speakBtn = document.createElement('button');
  speakBtn.className = 'choice-btn speak-btn';
  speakBtn.textContent = '🔊 もんだいを きく';
  speakBtn.addEventListener('click', () => {
    if (q.type === 'emoji') speakJapanese(`この えの ことばは どれ？ ${q.choices.map((w) => w[0]).join('、')}`);
    else if (q.type === 'meaning') speakJapanese(`${target[2]}。この いみの ことばは どれ？ ${q.choices.map((w) => w[0]).join('、')}`);
    else speakJapanese(`${target[0]}の いみは どれ？ ${q.choices.map((w) => w[2]).join('。')}`);
  });
  box.appendChild(speakBtn);
  q.choices.forEach((w) => {
    const btn = document.createElement('button');
    if (q.type === 'word') {
      btn.className = 'choice-btn meaning-choice';
      btn.textContent = w[2];
    } else {
      btn.className = 'choice-btn word-choice';
      btn.innerHTML = `<span class="word-emoji">${w[1]}</span><span>${w[0]}</span>`;
    }
    btn.addEventListener('click', () => answerKotoba(btn, w));
    box.appendChild(btn);
  });
}

function answerKotoba(btn, word) {
  const st = kotobaState;
  if (!st || st.lock || btn.classList.contains('wrong')) return;
  const q = st.current;
  const target = q.target;
  if (word[0] === q.answer) {
    st.lock = true;
    btn.classList.add('correct');
    totalStars++;
    earnedThisSet++;
    saveStars();
    soundCorrect();
    const isNew = collectWord(target[0], target[1], target[2], target[3]);
    if (isNew) st.newWords++;
    speakJapanese(`${target[0]}。${target[2]}`);
    setFeedback(
      `${pick(PRAISES)}「${target[0]}」は ${target[2]}、だね！` +
      (isNew ? ' 📚 ことばずかんに とうろく！' : ' 📚 ずかんの ことばに また であったね！'),
      'good'
    );
    st.timer = setTimeout(() => {
      if (kotobaState !== st) return;
      st.idx++;
      if (st.idx >= QUESTIONS_PER_SET) {
        const newWords = st.newWords;
        kotobaState = null;
        finishCustomSet(
          earnedThisSet === QUESTIONS_PER_SET
            ? 'ことばを ぜんぶ あつめられた！かんぺきだね！🏆'
            : `${QUESTIONS_PER_SET}もん おわったよ！`,
          `あたらしく あつめた ことば ${newWords}こ。ずかんには ぜんぶで ${zukanCount()}こ たまっているよ📚`
        );
      } else {
        renderKotoba();
        setFeedback('つぎの ことばを あつめよう', '');
      }
    }, 1900);
  } else {
    btn.classList.add('wrong');
    btn.disabled = true;
    soundTry();
    // ヒント: 分野と最初の文字で支える（自信を削らない）
    setFeedback(
      `おしい！ヒント：${target[3]}の ことばで、「${target[0][0]}」から はじまるよ。もういちど やってみよう💪`,
      'try'
    );
  }
}


/* ============ イベント ============ */
document.querySelectorAll('.course-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    course = btn.dataset.course;
    localStorage.setItem('manabi-course', course);
    refreshCourseButtons();
    tone(660, 0, 0.1);
  });
});
function refreshCourseButtons() {
  document.querySelectorAll('.course-btn').forEach((b) => {
    b.classList.toggle('selected', b.dataset.course === course);
  });
}

document.querySelectorAll('.game-card').forEach((card) => {
  card.addEventListener('click', () => startGame(card.dataset.game));
});

$('#back-btn').addEventListener('click', () => { runCustomCleanup(); showScreen('screen-top'); });
$('#zukan-btn').addEventListener('click', () => showZukan());
$('#zukan-back-btn').addEventListener('click', () => { stopSpeaking(); refreshZukanButton(); showScreen('screen-top'); });
$('#retry-btn').addEventListener('click', () => startGame(currentGame));
$('#home-btn').addEventListener('click', () => { runCustomCleanup(); showScreen('screen-top'); });

const muteBtn = $('#mute-btn');
function refreshMute() { muteBtn.textContent = muted ? '🔇' : '🔊'; }
muteBtn.addEventListener('click', () => {
  muted = !muted;
  if (muted) stopSpeaking();
  localStorage.setItem('manabi-muted', muted ? '1' : '0');
  refreshMute();
  if (!muted) tone(660, 0, 0.1);
});

/* ============ 初期化 ============ */
refreshCourseButtons();
refreshMute();
refreshZukanButton();
loadSeenUnlocks();
saveStars();
renderIsland();
showScreen('screen-top');
