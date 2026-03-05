import { useState, useEffect, useRef, useCallback } from "react";

// ─── CONSTANTS ───────────────────────────────────────────────────────────────
// Works locally (Vite proxy) and on Vercel/Netlify (corsproxy.io fallback)
const IS_DEV = typeof window !== "undefined" && window.location.hostname === "localhost";
const SKINS_URL  = IS_DEV
  ? "/api/skins"
  : "https://corsproxy.io/?url=https://raw.githubusercontent.com/ByMykel/CSGO-API/main/public/api/en/skins.json";
const PRICES_URL = IS_DEV
  ? "/api/prices"
  : "https://corsproxy.io/?url=https://prices.csgotrader.app/latest/prices_v6.json";
const USD_TO_RUB = 90;
const PAGE_SIZE = 40;

const RARITY_META = {
  "Contraband":   { cls: "rc-contraband", glow: "#e4ae39", label: "Контрабанда",    order: 6 },
  "Covert":       { cls: "rc-covert",     glow: "#eb4b4b", label: "Тайное",         order: 5 },
  "Classified":   { cls: "rc-classified", glow: "#d32ce6", label: "Засекреченное",  order: 4 },
  "Restricted":   { cls: "rc-restricted", glow: "#8847ff", label: "Запрещённое",    order: 3 },
  "Mil-Spec":     { cls: "rc-milspec",    glow: "#4b69ff", label: "Военного класса",order: 2 },
  "Industrial":   { cls: "rc-industrial", glow: "#5e98d9", label: "Промышленное",   order: 1 },
  "Consumer":     { cls: "rc-consumer",   glow: "#b0c3d9", label: "Ширпотреб",      order: 0 },
};

const WEAR_SUFFIXES = [
  "(Factory New)", "(Minimal Wear)", "(Field-Tested)", "(Well-Worn)", "(Battle-Scarred)"
];

function rarityMeta(name) {
  if (!name) return RARITY_META["Consumer"];
  for (const key of Object.keys(RARITY_META)) {
    if (name.includes(key)) return RARITY_META[key];
  }
  return RARITY_META["Consumer"];
}

function fmtUsd(v) { return "$" + v.toFixed(2); }
function fmtRub(v) { return "₽" + Math.round(v).toLocaleString("ru-RU"); }

function getBestPrice(priceData, skinName) {
  if (!priceData || !skinName) return null;
  let best = null;
  for (const wear of WEAR_SUFFIXES) {
    const key = `${skinName} ${wear}`;
    const entry = priceData[key];
    const price = entry?.steam?.last_24h;
    if (price && price > 0) {
      if (!best || price > best.usd) best = { usd: price, wear, key };
    }
  }
  // Also try without wear suffix (for knives/gloves)
  const plain = priceData[skinName];
  const plainPrice = plain?.steam?.last_24h;
  if (plainPrice && plainPrice > 0) {
    if (!best || plainPrice > best.usd) best = { usd: plainPrice, wear: "", key: skinName };
  }
  return best;
}

// ─── STYLES ──────────────────────────────────────────────────────────────────
const styles = `
  @import url('https://fonts.googleapis.com/css2?family=Rajdhani:wght@400;500;600;700&family=JetBrains+Mono:wght@400;700&display=swap');

  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  :root {
    --bg:        #080c14;
    --surface:   #0d1220;
    --card:      #111827;
    --card2:     #161f30;
    --brd:       #1e2d42;
    --brd2:      #243344;
    --gold:      #e8b84b;
    --gold2:     #ffd166;
    --accent:    #00d4ff;
    --green:     #00ff88;
    --red:       #ff3c5c;
    --text:      #e8f0f8;
    --muted:     #5a7a9a;
    --rc-contraband: #e4ae39;
    --rc-covert:     #eb4b4b;
    --rc-classified: #d32ce6;
    --rc-restricted: #8847ff;
    --rc-milspec:    #4b69ff;
    --rc-industrial: #5e98d9;
    --rc-consumer:   #b0c3d9;
    --font-display: 'Rajdhani', sans-serif;
    --font-mono: 'JetBrains Mono', monospace;
  }

  .upg-root {
    background: var(--bg);
    color: var(--text);
    font-family: var(--font-display);
    min-height: 100vh;
    padding: 24px;
    background-image:
      radial-gradient(ellipse 80% 40% at 50% -10%, rgba(0,212,255,0.06) 0%, transparent 70%),
      linear-gradient(180deg, #080c14 0%, #060911 100%);
  }

  /* HEADER */
  .upg-header {
    display: flex; align-items: center; justify-content: space-between;
    margin-bottom: 28px; padding-bottom: 20px;
    border-bottom: 1px solid var(--brd);
  }
  .upg-logo {
    font-size: 28px; font-weight: 700; letter-spacing: 3px;
    text-transform: uppercase;
    background: linear-gradient(135deg, var(--gold) 0%, var(--accent) 100%);
    -webkit-background-clip: text; -webkit-text-fill-color: transparent;
    background-clip: text;
  }
  .upg-logo span { -webkit-text-fill-color: var(--muted); }
  .upg-hstats { display: flex; gap: 24px; align-items: center; }
  .upg-hstat { text-align: right; }
  .upg-hstat-v { font-size: 18px; font-weight: 700; color: var(--gold); font-family: var(--font-mono); }
  .upg-hstat-l { font-size: 11px; color: var(--muted); text-transform: uppercase; letter-spacing: 1px; }

  /* LOADING */
  .upg-loading {
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    min-height: 60vh; gap: 20px;
  }
  .upg-spinner {
    width: 56px; height: 56px; border: 3px solid var(--brd);
    border-top-color: var(--accent); border-radius: 50%;
    animation: spin 0.8s linear infinite;
  }
  @keyframes spin { to { transform: rotate(360deg); } }
  .upg-load-txt { font-size: 14px; color: var(--muted); letter-spacing: 1px; font-family: var(--font-mono); }
  .upg-load-bar { width: 280px; height: 2px; background: var(--brd); border-radius: 1px; overflow: hidden; }
  .upg-load-fill { height: 100%; background: linear-gradient(90deg, var(--accent), var(--gold)); border-radius: 1px; transition: width .3s; }

  /* ERROR */
  .upg-error {
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    min-height: 60vh; gap: 16px; text-align: center;
  }
  .upg-error-icon { font-size: 48px; }
  .upg-error-msg { font-size: 16px; color: var(--red); font-family: var(--font-mono); }
  .upg-error-sub { font-size: 13px; color: var(--muted); max-width: 480px; line-height: 1.6; }
  .upg-retry-btn {
    margin-top: 8px; background: var(--card2); border: 1px solid var(--accent);
    color: var(--accent); padding: 10px 24px; border-radius: 8px;
    font-family: var(--font-display); font-size: 14px; font-weight: 600;
    cursor: pointer; letter-spacing: 1px; transition: all .2s;
  }
  .upg-retry-btn:hover { background: rgba(0,212,255,.1); }

  /* THREE-COLUMN LAYOUT */
  .upg-layout {
    display: grid;
    grid-template-columns: 1fr 340px 1fr;
    gap: 16px;
    align-items: start;
  }
  @media (max-width: 1200px) {
    .upg-layout { grid-template-columns: 1fr 300px 1fr; gap: 12px; }
  }

  /* PANEL */
  .upg-panel {
    background: var(--surface);
    border: 1px solid var(--brd);
    border-radius: 14px;
    overflow: hidden;
  }
  .upg-panel-hdr {
    padding: 14px 16px; border-bottom: 1px solid var(--brd);
    display: flex; align-items: center; justify-content: space-between;
    background: var(--card);
  }
  .upg-panel-title {
    font-size: 13px; font-weight: 700; text-transform: uppercase;
    letter-spacing: 2px; color: var(--muted);
  }
  .upg-panel-count {
    font-size: 12px; font-family: var(--font-mono); color: var(--accent);
    background: rgba(0,212,255,.08); padding: 2px 8px; border-radius: 4px;
    border: 1px solid rgba(0,212,255,.15);
  }

  /* SEARCH + FILTERS */
  .upg-filters { padding: 12px 14px; border-bottom: 1px solid var(--brd); display: flex; flex-direction: column; gap: 8px; }
  .upg-search-wrap { position: relative; }
  .upg-search {
    width: 100%; background: var(--card); border: 1px solid var(--brd2);
    border-radius: 8px; padding: 9px 12px 9px 36px;
    color: var(--text); font-family: var(--font-display); font-size: 13px; outline: none;
    transition: border-color .2s;
  }
  .upg-search:focus { border-color: var(--accent); }
  .upg-search::placeholder { color: var(--muted); }
  .upg-search-icon {
    position: absolute; left: 11px; top: 50%; transform: translateY(-50%);
    color: var(--muted); pointer-events: none; font-size: 14px;
  }
  .upg-filter-row { display: flex; gap: 6px; flex-wrap: wrap; }
  .upg-filter-btn {
    padding: 4px 10px; border-radius: 5px; font-size: 11px; font-weight: 600;
    font-family: var(--font-display); letter-spacing: .5px; cursor: pointer;
    border: 1px solid var(--brd2); background: var(--card); color: var(--muted);
    transition: all .15s; white-space: nowrap;
  }
  .upg-filter-btn:hover { border-color: var(--accent); color: var(--text); }
  .upg-filter-btn.active { background: rgba(0,212,255,.1); border-color: var(--accent); color: var(--accent); }

  /* SKIN LIST */
  .upg-skin-list { height: 640px; overflow-y: auto; }
  .upg-skin-list::-webkit-scrollbar { width: 4px; }
  .upg-skin-list::-webkit-scrollbar-thumb { background: var(--brd2); border-radius: 2px; }

  .upg-skin-row {
    display: flex; align-items: center; gap: 10px;
    padding: 8px 14px; cursor: pointer;
    border-bottom: 1px solid rgba(30,45,66,.6);
    transition: background .15s;
    position: relative;
  }
  .upg-skin-row:hover { background: rgba(0,212,255,.04); }
  .upg-skin-row.selected { background: rgba(0,212,255,.08); border-left: 2px solid var(--accent); }
  .upg-skin-row.target-sel { background: rgba(232,184,75,.08); border-left: 2px solid var(--gold); }

  .upg-skin-img-wrap {
    width: 76px; height: 48px; flex-shrink: 0; display: flex;
    align-items: center; justify-content: center; border-radius: 6px;
    background: var(--card); overflow: hidden; position: relative;
  }
  .upg-skin-img { width: 100%; height: 100%; object-fit: contain; }
  .upg-skin-img-err { font-size: 22px; color: var(--muted); }

  .upg-skin-info { flex: 1; min-width: 0; }
  .upg-skin-weapon { font-size: 10px; color: var(--muted); text-transform: uppercase; letter-spacing: .5px; }
  .upg-skin-name {
    font-size: 13px; font-weight: 600; white-space: nowrap;
    overflow: hidden; text-overflow: ellipsis; margin: 1px 0;
  }
  .upg-skin-wear { font-size: 10px; color: var(--muted); }

  .upg-skin-price {
    font-family: var(--font-mono); font-size: 13px; font-weight: 700;
    color: var(--gold); flex-shrink: 0; text-align: right;
  }
  .upg-skin-price small { display: block; font-size: 10px; color: var(--muted); font-weight: 400; }

  .upg-rarity-bar {
    position: absolute; left: 0; top: 0; bottom: 0; width: 3px;
    border-radius: 1.5px 0 0 1.5px;
  }

  /* PAGINATION */
  .upg-pagination {
    display: flex; align-items: center; justify-content: center;
    gap: 8px; padding: 12px 14px; border-top: 1px solid var(--brd);
    background: var(--card);
  }
  .upg-page-btn {
    width: 30px; height: 30px; border-radius: 6px; display: flex;
    align-items: center; justify-content: center; cursor: pointer;
    background: var(--card2); border: 1px solid var(--brd2); color: var(--muted);
    font-size: 12px; font-weight: 700; transition: all .15s;
  }
  .upg-page-btn:hover:not(:disabled) { border-color: var(--accent); color: var(--accent); }
  .upg-page-btn:disabled { opacity: .35; cursor: not-allowed; }
  .upg-page-btn.active { background: rgba(0,212,255,.12); border-color: var(--accent); color: var(--accent); }
  .upg-page-info { font-size: 11px; font-family: var(--font-mono); color: var(--muted); }

  /* CENTER PANEL */
  .upg-center {
    background: var(--surface); border: 1px solid var(--brd);
    border-radius: 14px; overflow: hidden; position: sticky; top: 24px;
  }
  .upg-center-hdr {
    padding: 16px; border-bottom: 1px solid var(--brd);
    background: var(--card); text-align: center;
  }
  .upg-center-title {
    font-size: 11px; font-weight: 700; letter-spacing: 3px;
    text-transform: uppercase; color: var(--muted);
  }
  .upg-center-body { padding: 20px 16px; display: flex; flex-direction: column; gap: 16px; }

  /* UPGRADE SLOTS */
  .upg-slots { display: grid; grid-template-columns: 1fr auto 1fr; gap: 10px; align-items: center; }
  .upg-slot {
    background: var(--card); border-radius: 10px; border: 1px solid var(--brd2);
    min-height: 130px; display: flex; flex-direction: column; align-items: center;
    justify-content: center; gap: 8px; padding: 12px 8px; cursor: pointer;
    transition: all .2s; position: relative; overflow: hidden;
  }
  .upg-slot:hover:not(.filled) { border-color: var(--brd); }
  .upg-slot.filled { cursor: default; }
  .upg-slot.stake.filled {
    border-color: rgba(0,212,255,.4);
    box-shadow: 0 0 20px rgba(0,212,255,.08);
  }
  .upg-slot.target.filled {
    border-color: rgba(232,184,75,.4);
    box-shadow: 0 0 20px rgba(232,184,75,.08);
  }
  .upg-slot-empty-icon { font-size: 28px; opacity: .25; }
  .upg-slot-empty-txt { font-size: 11px; color: var(--muted); text-align: center; letter-spacing: .5px; }
  .upg-slot-img { width: 90px; height: 58px; object-fit: contain; filter: drop-shadow(0 4px 12px rgba(0,0,0,.5)); }
  .upg-slot-name { font-size: 11px; font-weight: 700; text-align: center; line-height: 1.3; }
  .upg-slot-price { font-size: 14px; font-weight: 700; font-family: var(--font-mono); color: var(--gold); }
  .upg-slot-lbl {
    position: absolute; top: 6px; left: 6px; font-size: 9px; font-weight: 700;
    letter-spacing: 1px; text-transform: uppercase; color: var(--muted); opacity: .6;
  }
  .upg-slot-rm {
    position: absolute; top: 5px; right: 5px; width: 18px; height: 18px;
    background: rgba(255,60,92,.12); border: 1px solid rgba(255,60,92,.25);
    border-radius: 4px; color: var(--red); font-size: 10px; display: flex;
    align-items: center; justify-content: center; cursor: pointer; transition: all .15s;
    font-family: monospace;
  }
  .upg-slot-rm:hover { background: rgba(255,60,92,.25); }

  .upg-arrow { font-size: 20px; color: var(--muted); text-align: center; }

  /* CHANCE CIRCLE */
  .upg-chance-wrap { display: flex; flex-direction: column; align-items: center; gap: 8px; }
  .upg-chance-ring { position: relative; width: 110px; height: 110px; }
  .upg-chance-ring svg { transform: rotate(-90deg); }
  .upg-chance-bg { fill: none; stroke: var(--brd2); stroke-width: 8; }
  .upg-chance-fill { fill: none; stroke-width: 8; stroke-linecap: round; transition: stroke-dasharray 1s cubic-bezier(.4,0,.2,1), stroke .5s; }
  .upg-chance-inner {
    position: absolute; inset: 0; display: flex; flex-direction: column;
    align-items: center; justify-content: center;
  }
  .upg-chance-pct { font-size: 22px; font-weight: 700; font-family: var(--font-mono); }
  .upg-chance-sub { font-size: 9px; color: var(--muted); letter-spacing: 1px; text-transform: uppercase; }
  .upg-chance-label { font-size: 11px; color: var(--muted); letter-spacing: 1px; text-transform: uppercase; }
  .upg-profit-badge {
    background: rgba(0,255,136,.08); border: 1px solid rgba(0,255,136,.2);
    color: var(--green); padding: 4px 12px; border-radius: 6px;
    font-size: 12px; font-weight: 700; font-family: var(--font-mono);
  }

  /* UPGRADE BUTTON */
  .upg-btn {
    width: 100%; padding: 14px; border-radius: 10px; border: none; cursor: pointer;
    font-family: var(--font-display); font-size: 16px; font-weight: 700;
    letter-spacing: 2px; text-transform: uppercase; position: relative;
    overflow: hidden; transition: all .2s;
  }
  .upg-btn:disabled { opacity: .4; cursor: not-allowed; }
  .upg-btn.ready {
    background: linear-gradient(135deg, #1a3a5c 0%, #0d2540 100%);
    border: 1px solid var(--accent); color: var(--accent);
    box-shadow: 0 0 20px rgba(0,212,255,.15);
  }
  .upg-btn.ready:hover:not(:disabled) {
    background: linear-gradient(135deg, #1e4a76 0%, #112e55 100%);
    box-shadow: 0 0 32px rgba(0,212,255,.28);
    transform: translateY(-1px);
  }
  .upg-btn.spinning {
    background: linear-gradient(135deg, #1a2a14 0%, #0d1a0a 100%);
    border: 1px solid var(--gold); color: var(--gold);
  }
  .upg-btn.win {
    background: linear-gradient(135deg, #0d2a1a 0%, #071510 100%);
    border: 1px solid var(--green); color: var(--green);
    animation: pulseWin .5s ease;
  }
  .upg-btn.lose {
    background: linear-gradient(135deg, #2a0d14 0%, #15070a 100%);
    border: 1px solid var(--red); color: var(--red);
    animation: pulseLose .5s ease;
  }
  @keyframes pulseWin {
    0%,100% { box-shadow: 0 0 20px rgba(0,255,136,.2); }
    50% { box-shadow: 0 0 50px rgba(0,255,136,.5); transform: scale(1.02); }
  }
  @keyframes pulseLose {
    0%,100% { box-shadow: 0 0 20px rgba(255,60,92,.2); }
    50% { box-shadow: 0 0 50px rgba(255,60,92,.5); transform: scale(1.02); }
  }
  .upg-btn .shine {
    position: absolute; inset: 0;
    background: linear-gradient(105deg, transparent 40%, rgba(255,255,255,.15) 50%, transparent 60%);
    transform: translateX(-100%);
  }
  .upg-btn.ready:hover:not(:disabled) .shine { animation: shimmer 1.4s infinite; }
  @keyframes shimmer { to { transform: translateX(200%); } }

  /* SPIN ANIMATION */
  .upg-spin-overlay {
    position: absolute; inset: 0; background: rgba(8,12,20,.92);
    backdrop-filter: blur(6px); display: flex; flex-direction: column;
    align-items: center; justify-content: center; gap: 14px;
    border-radius: 10px; z-index: 10;
  }
  .upg-spin-ring {
    width: 64px; height: 64px; border: 3px solid var(--brd2);
    border-top-color: var(--accent); border-radius: 50%;
    animation: spin .6s linear infinite;
  }
  .upg-spin-txt { font-size: 14px; color: var(--accent); letter-spacing: 2px; font-family: var(--font-mono); }
  .upg-spin-pct { font-size: 32px; font-weight: 700; font-family: var(--font-mono); color: var(--text); animation: countUp 2s ease-out; }
  @keyframes countUp { from { opacity: 0; transform: scale(.8); } to { opacity: 1; transform: scale(1); } }

  /* RESULT BADGE */
  .upg-result {
    text-align: center; padding: 10px; border-radius: 8px;
    font-size: 16px; font-weight: 700; letter-spacing: 2px; text-transform: uppercase;
    animation: resultIn .4s cubic-bezier(.34,1.56,.64,1);
  }
  @keyframes resultIn { from { transform: scale(.8); opacity: 0; } to { transform: scale(1); opacity: 1; } }
  .upg-result.win { background: rgba(0,255,136,.08); border: 1px solid rgba(0,255,136,.3); color: var(--green); }
  .upg-result.lose { background: rgba(255,60,92,.08); border: 1px solid rgba(255,60,92,.3); color: var(--red); }

  /* HISTORY */
  .upg-history { margin-top: 20px; }
  .upg-history-title {
    font-size: 11px; font-weight: 700; letter-spacing: 2px; text-transform: uppercase;
    color: var(--muted); margin-bottom: 10px; display: flex; align-items: center; gap: 8px;
  }
  .upg-history-title::after { content: ''; flex: 1; height: 1px; background: var(--brd); }
  .upg-history-list { display: flex; flex-direction: column; gap: 5px; max-height: 280px; overflow-y: auto; }
  .upg-history-list::-webkit-scrollbar { width: 3px; }
  .upg-history-list::-webkit-scrollbar-thumb { background: var(--brd2); }
  .upg-hist-row {
    display: flex; align-items: center; gap: 10px; padding: 8px 10px;
    background: var(--card); border-radius: 8px; border: 1px solid var(--brd);
    transition: opacity .2s;
  }
  .upg-hist-result { width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0; }
  .upg-hist-result.win { background: var(--green); box-shadow: 0 0 6px var(--green); }
  .upg-hist-result.lose { background: var(--red); box-shadow: 0 0 6px var(--red); }
  .upg-hist-imgs { display: flex; align-items: center; gap: 4px; }
  .upg-hist-img { width: 40px; height: 26px; object-fit: contain; }
  .upg-hist-arrow { font-size: 10px; color: var(--muted); }
  .upg-hist-info { flex: 1; min-width: 0; }
  .upg-hist-name { font-size: 11px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .upg-hist-pct { font-size: 11px; font-family: var(--font-mono); color: var(--muted); flex-shrink: 0; }
  .upg-hist-win-name { font-size: 12px; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

  /* EMPTY STATE */
  .upg-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; height: 200px; gap: 10px; }
  .upg-empty-icon { font-size: 32px; opacity: .25; }
  .upg-empty-txt { font-size: 13px; color: var(--muted); }

  /* RARITY COLORS inline */
  .upg-rc-contraband { background: var(--rc-contraband); }
  .upg-rc-covert     { background: var(--rc-covert); }
  .upg-rc-classified { background: var(--rc-classified); }
  .upg-rc-restricted { background: var(--rc-restricted); }
  .upg-rc-milspec    { background: var(--rc-milspec); }
  .upg-rc-industrial { background: var(--rc-industrial); }
  .upg-rc-consumer   { background: var(--rc-consumer); }
`;

// ─── SKIN ROW COMPONENT ───────────────────────────────────────────────────────
function SkinRow({ skin, isSelected, onClick, variant = "stake" }) {
  const [imgErr, setImgErr] = useState(false);
  const meta = rarityMeta(skin.rarity?.name);

  return (
    <div
      className={`upg-skin-row ${isSelected ? (variant === "target" ? "target-sel" : "selected") : ""}`}
      onClick={onClick}
    >
      <div className={`upg-rarity-bar upg-${meta.cls}`} />
      <div className="upg-skin-img-wrap">
        {!imgErr && skin.image ? (
          <img className="upg-skin-img" src={skin.image} alt={skin.name} onError={() => setImgErr(true)} loading="lazy" />
        ) : (
          <span className="upg-skin-img-err">🔫</span>
        )}
      </div>
      <div className="upg-skin-info">
        <div className="upg-skin-weapon">{skin.weapon?.name || "—"}</div>
        <div className="upg-skin-name">{skin.pattern?.name || skin.name}</div>
        <div className="upg-skin-wear">{skin.bestPrice?.wear || ""}</div>
      </div>
      <div className="upg-skin-price">
        {fmtUsd(skin.bestPrice.usd)}
        <small>{fmtRub(skin.bestPrice.usd * USD_TO_RUB)}</small>
      </div>
    </div>
  );
}

// ─── SLOT COMPONENT ───────────────────────────────────────────────────────────
function Slot({ skin, label, type, onRemove }) {
  const [imgErr, setImgErr] = useState(false);
  const meta = skin ? rarityMeta(skin.rarity?.name) : null;

  return (
    <div className={`upg-slot ${skin ? "filled " + type : type}`}>
      <span className="upg-slot-lbl">{label}</span>
      {skin ? (
        <>
          <button className="upg-slot-rm" onClick={onRemove}>✕</button>
          {!imgErr && skin.image ? (
            <img className="upg-slot-img" src={skin.image} alt={skin.name} onError={() => setImgErr(true)} />
          ) : <span style={{ fontSize: 28, opacity: .5 }}>🔫</span>}
          <div className="upg-slot-name">{skin.pattern?.name || skin.name}</div>
          <div className="upg-slot-price">{fmtUsd(skin.bestPrice.usd)}</div>
          {meta && (
            <div style={{
              position: "absolute", bottom: 0, left: 0, right: 0, height: 3,
              background: meta.glow, borderRadius: "0 0 10px 10px", opacity: .7
            }} />
          )}
        </>
      ) : (
        <>
          <div className="upg-slot-empty-icon">{type === "stake" ? "🎯" : "🏆"}</div>
          <div className="upg-slot-empty-txt">{type === "stake" ? "Выберите ставку" : "Выберите цель"}</div>
        </>
      )}
    </div>
  );
}

// ─── CHANCE CIRCLE ────────────────────────────────────────────────────────────
function ChanceCircle({ chance }) {
  const R = 46, circ = 2 * Math.PI * R;
  const fill = (chance / 100) * circ;
  const color = chance > 70 ? "#00ff88" : chance > 40 ? "#e8b84b" : "#ff3c5c";

  return (
    <div className="upg-chance-wrap">
      <div className="upg-chance-ring">
        <svg width="110" height="110" viewBox="0 0 110 110">
          <circle className="upg-chance-bg" cx="55" cy="55" r={R} />
          <circle
            className="upg-chance-fill"
            cx="55" cy="55" r={R}
            strokeDasharray={`${fill} ${circ - fill}`}
            stroke={color}
          />
        </svg>
        <div className="upg-chance-inner">
          <span className="upg-chance-pct" style={{ color }}>{chance.toFixed(1)}%</span>
          <span className="upg-chance-sub">шанс</span>
        </div>
      </div>
      <span className="upg-chance-label">Вероятность победы</span>
    </div>
  );
}

// ─── MAIN COMPONENT ───────────────────────────────────────────────────────────
export default function CS2Upgrades() {
  const [loadState, setLoadState] = useState({ phase: "idle", pct: 0, msg: "Инициализация..." });
  const [allSkins, setAllSkins] = useState([]);
  const [error, setError] = useState(null);

  // Filters
  const [stakeSearch, setStakeSearch] = useState("");
  const [targetSearch, setTargetSearch] = useState("");
  const [rarityFilter, setRarityFilter] = useState("Все");
  const [stakePage, setStakePage] = useState(0);
  const [targetPage, setTargetPage] = useState(0);

  // Upgrade state
  const [stakeSkin, setStakeSkin] = useState(null);
  const [targetSkin, setTargetSkin] = useState(null);
  const [upgradeState, setUpgradeState] = useState("idle"); // idle | spinning | win | lose
  const [spinPct, setSpinPct] = useState(0);
  const [history, setHistory] = useState([]);

  // Stats
  const [stats, setStats] = useState({ wins: 0, losses: 0, profit: 0 });

  const spinTimerRef = useRef(null);

  // ── LOAD DATA ──────────────────────────────────────────────────────────────
  const loadData = useCallback(async () => {
    setError(null);
    setLoadState({ phase: "loading", pct: 5, msg: "Подключение к API скинов..." });
    try {
      // Load skins
      const skinsRes = await fetch(SKINS_URL);
      if (!skinsRes.ok) throw new Error(`Skins API: ${skinsRes.status}`);
      setLoadState({ phase: "loading", pct: 35, msg: "Загрузка базы скинов..." });
      const skinsRaw = await skinsRes.json();

      // Load prices
      setLoadState({ phase: "loading", pct: 55, msg: "Загрузка цен CSGOTrader..." });
      const pricesRes = await fetch(PRICES_URL);
      if (!pricesRes.ok) throw new Error(`Prices API: ${pricesRes.status}`);
      setLoadState({ phase: "loading", pct: 80, msg: "Сопоставление скинов и цен..." });
      const pricesRaw = await pricesRes.json();

      // Match skins with prices
      const matched = [];
      for (const skin of skinsRaw) {
        if (!skin.image || !skin.name) continue;
        const best = getBestPrice(pricesRaw, skin.name);
        if (!best || best.usd < 0.01) continue;
        matched.push({ ...skin, bestPrice: best });
      }

      // Sort by price desc
      matched.sort((a, b) => b.bestPrice.usd - a.bestPrice.usd);

      setLoadState({ phase: "done", pct: 100, msg: `Загружено ${matched.length.toLocaleString("ru-RU")} скинов` });
      setAllSkins(matched);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  // ── DERIVED LISTS ──────────────────────────────────────────────────────────
  const RARITIES = ["Все", ...Object.keys(RARITY_META)];

  const filteredStake = allSkins.filter(s => {
    const q = stakeSearch.toLowerCase();
    const matchQ = !q || s.name.toLowerCase().includes(q) || (s.weapon?.name || "").toLowerCase().includes(q);
    const matchR = rarityFilter === "Все" || (s.rarity?.name || "").includes(rarityFilter);
    return matchQ && matchR;
  });

  const filteredTarget = stakeSkin
    ? allSkins.filter(s => {
        const q = targetSearch.toLowerCase();
        const matchQ = !q || s.name.toLowerCase().includes(q) || (s.weapon?.name || "").toLowerCase().includes(q);
        return matchQ && s.bestPrice.usd >= stakeSkin.bestPrice.usd * 1.5;
      })
    : allSkins.filter(s => {
        const q = targetSearch.toLowerCase();
        return !q || s.name.toLowerCase().includes(q) || (s.weapon?.name || "").toLowerCase().includes(q);
      });

  // Pagination
  const stakePages = Math.max(1, Math.ceil(filteredStake.length / PAGE_SIZE));
  const targetPages = Math.max(1, Math.ceil(filteredTarget.length / PAGE_SIZE));
  const stakePaged = filteredStake.slice(stakePage * PAGE_SIZE, (stakePage + 1) * PAGE_SIZE);
  const targetPaged = filteredTarget.slice(targetPage * PAGE_SIZE, (targetPage + 1) * PAGE_SIZE);

  // Reset page when filter changes
  useEffect(() => { setStakePage(0); }, [stakeSearch, rarityFilter]);
  useEffect(() => { setTargetPage(0); }, [targetSearch, stakeSkin]);

  // ── CHANCE ────────────────────────────────────────────────────────────────
  const chance = stakeSkin && targetSkin
    ? Math.min(90, (stakeSkin.bestPrice.usd / targetSkin.bestPrice.usd) * 100)
    : 0;

  // ── UPGRADE ───────────────────────────────────────────────────────────────
  const doUpgrade = () => {
    if (!stakeSkin || !targetSkin || upgradeState === "spinning") return;
    setUpgradeState("spinning");

    // Animate counter
    let frame = 0;
    const dur = 2000 + Math.random() * 800;
    const start = Date.now();
    const tick = () => {
      const elapsed = Date.now() - start;
      const t = Math.min(1, elapsed / dur);
      setSpinPct(Math.round(Math.random() * 100));
      if (t < 1) { spinTimerRef.current = requestAnimationFrame(tick); }
      else {
        const win = Math.random() * 100 < chance;
        const result = win ? "win" : "lose";
        setUpgradeState(result);
        setSpinPct(chance.toFixed(1));

        const entry = {
          id: Date.now(), result,
          stake: stakeSkin, target: targetSkin, chance,
        };
        setHistory(prev => [entry, ...prev].slice(0, 10));
        setStats(prev => ({
          wins: prev.wins + (win ? 1 : 0),
          losses: prev.losses + (win ? 0 : 1),
          profit: prev.profit + (win ? targetSkin.bestPrice.usd - stakeSkin.bestPrice.usd : -stakeSkin.bestPrice.usd),
        }));

        setTimeout(() => {
          setUpgradeState("idle");
          if (win) { setStakeSkin(null); setTargetSkin(null); }
          else setStakeSkin(null);
        }, 3000);
      }
    };
    spinTimerRef.current = requestAnimationFrame(tick);
  };

  // ── RENDER ────────────────────────────────────────────────────────────────
  if (error) return (
    <div className="upg-root">
      <style>{styles}</style>
      <div className="upg-error">
        <div className="upg-error-icon">⚠️</div>
        <div className="upg-error-msg">ОШИБКА ЗАГРУЗКИ</div>
        <div className="upg-error-sub">
          {error}<br /><br />
          Возможные причины: CORS-блокировка, нет интернета, API временно недоступен.
          Если вы запускаете локально — откройте сервер без CORS-ограничений.
        </div>
        <button className="upg-retry-btn" onClick={loadData}>↺ ПОВТОРИТЬ</button>
      </div>
    </div>
  );

  if (loadState.phase !== "done") return (
    <div className="upg-root">
      <style>{styles}</style>
      <div className="upg-loading">
        <div className="upg-spinner" />
        <div className="upg-load-txt">{loadState.msg}</div>
        <div className="upg-load-bar">
          <div className="upg-load-fill" style={{ width: loadState.pct + "%" }} />
        </div>
        <div style={{ fontSize: 12, color: "var(--muted)", fontFamily: "var(--font-mono)" }}>
          {loadState.pct}%
        </div>
      </div>
    </div>
  );

  const winRate = stats.wins + stats.losses > 0
    ? ((stats.wins / (stats.wins + stats.losses)) * 100).toFixed(1)
    : "—";

  return (
    <div className="upg-root">
      <style>{styles}</style>

      {/* HEADER */}
      <div className="upg-header">
        <div className="upg-logo">SKIN<span>MEAT</span> · <span style={{ fontSize: 14, letterSpacing: 2 }}>АПГРЕЙДЫ</span></div>
        <div className="upg-hstats">
          <div className="upg-hstat">
            <div className="upg-hstat-v" style={{ color: "var(--green)" }}>{stats.wins}</div>
            <div className="upg-hstat-l">Побед</div>
          </div>
          <div className="upg-hstat">
            <div className="upg-hstat-v" style={{ color: "var(--red)" }}>{stats.losses}</div>
            <div className="upg-hstat-l">Поражений</div>
          </div>
          <div className="upg-hstat">
            <div className="upg-hstat-v" style={{ color: stats.profit >= 0 ? "var(--green)" : "var(--red)" }}>
              {stats.profit >= 0 ? "+" : ""}{fmtUsd(stats.profit)}
            </div>
            <div className="upg-hstat-l">Профит</div>
          </div>
          <div className="upg-hstat">
            <div className="upg-hstat-v">{allSkins.length.toLocaleString("ru-RU")}</div>
            <div className="upg-hstat-l">Скинов в базе</div>
          </div>
        </div>
      </div>

      {/* MAIN LAYOUT */}
      <div className="upg-layout">

        {/* LEFT — STAKE */}
        <div className="upg-panel">
          <div className="upg-panel-hdr">
            <div className="upg-panel-title">Ставка</div>
            <div className="upg-panel-count">{filteredStake.length.toLocaleString("ru-RU")} скинов</div>
          </div>
          <div className="upg-filters">
            <div className="upg-search-wrap">
              <span className="upg-search-icon">🔍</span>
              <input
                className="upg-search"
                placeholder="Поиск скина..."
                value={stakeSearch}
                onChange={e => setStakeSearch(e.target.value)}
              />
            </div>
            <div className="upg-filter-row">
              {RARITIES.map(r => (
                <button
                  key={r}
                  className={`upg-filter-btn ${rarityFilter === r ? "active" : ""}`}
                  onClick={() => setRarityFilter(r)}
                >
                  {r === "Все" ? "Все" : (RARITY_META[r]?.label || r)}
                </button>
              ))}
            </div>
          </div>
          <div className="upg-skin-list">
            {stakePaged.length === 0 ? (
              <div className="upg-empty">
                <div className="upg-empty-icon">🔍</div>
                <div className="upg-empty-txt">Скины не найдены</div>
              </div>
            ) : stakePaged.map(skin => (
              <SkinRow
                key={skin.id}
                skin={skin}
                isSelected={stakeSkin?.id === skin.id}
                onClick={() => setStakeSkin(stakeSkin?.id === skin.id ? null : skin)}
                variant="stake"
              />
            ))}
          </div>
          <div className="upg-pagination">
            <button className="upg-page-btn" disabled={stakePage === 0} onClick={() => setStakePage(0)}>«</button>
            <button className="upg-page-btn" disabled={stakePage === 0} onClick={() => setStakePage(p => p - 1)}>‹</button>
            <span className="upg-page-info">{stakePage + 1} / {stakePages}</span>
            <button className="upg-page-btn" disabled={stakePage >= stakePages - 1} onClick={() => setStakePage(p => p + 1)}>›</button>
            <button className="upg-page-btn" disabled={stakePage >= stakePages - 1} onClick={() => setStakePage(stakePages - 1)}>»</button>
          </div>
        </div>

        {/* CENTER — UPGRADE */}
        <div className="upg-center">
          <div className="upg-center-hdr">
            <div className="upg-center-title">Панель апгрейда</div>
          </div>
          <div className="upg-center-body">

            {/* SLOTS */}
            <div className="upg-slots">
              <Slot skin={stakeSkin} label="СТАВКА" type="stake" onRemove={() => setStakeSkin(null)} />
              <div className="upg-arrow">→</div>
              <Slot skin={targetSkin} label="ЦЕЛЬ" type="target" onRemove={() => setTargetSkin(null)} />
            </div>

            {/* CHANCE */}
            {stakeSkin && targetSkin ? (
              <>
                <ChanceCircle chance={chance} />
                <div className="upg-profit-badge">
                  Прибыль: +{fmtUsd(targetSkin.bestPrice.usd - stakeSkin.bestPrice.usd)}
                  &nbsp;({((targetSkin.bestPrice.usd / stakeSkin.bestPrice.usd)).toFixed(1)}x)
                </div>
              </>
            ) : (
              <div style={{ textAlign: "center", padding: "20px 0" }}>
                <div style={{ fontSize: 32, marginBottom: 8, opacity: .25 }}>⚡</div>
                <div style={{ fontSize: 12, color: "var(--muted)", letterSpacing: 1 }}>
                  {!stakeSkin ? "Выберите скин-ставку слева" : "Выберите целевой скин справа"}
                </div>
              </div>
            )}

            {/* RESULT */}
            {(upgradeState === "win" || upgradeState === "lose") && (
              <div className={`upg-result ${upgradeState}`}>
                {upgradeState === "win" ? "🎉 ПОБЕДА! СКИН ВАШ!" : "💀 ПОРАЖЕНИЕ! СТАВКА ПОТЕРЯНА"}
              </div>
            )}

            {/* BUTTON */}
            <div style={{ position: "relative" }}>
              {upgradeState === "spinning" && (
                <div className="upg-spin-overlay">
                  <div className="upg-spin-ring" />
                  <div className="upg-spin-txt">КРУТИМ...</div>
                  <div className="upg-spin-pct">{spinPct}%</div>
                </div>
              )}
              <button
                className={`upg-btn ${upgradeState === "idle" ? "ready" : upgradeState}`}
                disabled={!stakeSkin || !targetSkin || upgradeState !== "idle"}
                onClick={doUpgrade}
              >
                <div className="shine" />
                {upgradeState === "idle" && "▶ АПГРЕЙД"}
                {upgradeState === "spinning" && "КРУТИМ..."}
                {upgradeState === "win" && "✓ ПОБЕДА"}
                {upgradeState === "lose" && "✗ ПОРАЖЕНИЕ"}
              </button>
            </div>

            {/* HISTORY */}
            {history.length > 0 && (
              <div className="upg-history">
                <div className="upg-history-title">История апгрейдов</div>
                <div className="upg-history-list">
                  {history.map(h => (
                    <div key={h.id} className="upg-hist-row">
                      <div className={`upg-hist-result ${h.result}`} />
                      <div className="upg-hist-imgs">
                        <img className="upg-hist-img" src={h.stake.image} alt="" onError={e => e.target.style.display="none"} />
                        <span className="upg-hist-arrow">→</span>
                        <img className="upg-hist-img" src={h.target.image} alt="" onError={e => e.target.style.display="none"} />
                      </div>
                      <div className="upg-hist-info">
                        {h.result === "win"
                          ? <div className="upg-hist-win-name" style={{ color: "var(--green)" }}>+{fmtUsd(h.target.bestPrice.usd)}</div>
                          : <div className="upg-hist-win-name" style={{ color: "var(--red)" }}>-{fmtUsd(h.stake.bestPrice.usd)}</div>
                        }
                        <div className="upg-hist-name">{h.stake.name} → {h.target.name}</div>
                      </div>
                      <div className="upg-hist-pct">{h.chance.toFixed(1)}%</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT — TARGET */}
        <div className="upg-panel">
          <div className="upg-panel-hdr">
            <div className="upg-panel-title">Цель</div>
            <div className="upg-panel-count">
              {stakeSkin
                ? `×1.5+ от ${fmtUsd(stakeSkin.bestPrice.usd)}`
                : `${filteredTarget.length.toLocaleString("ru-RU")} скинов`}
            </div>
          </div>
          <div className="upg-filters">
            <div className="upg-search-wrap">
              <span className="upg-search-icon">🔍</span>
              <input
                className="upg-search"
                placeholder="Поиск цели..."
                value={targetSearch}
                onChange={e => setTargetSearch(e.target.value)}
              />
            </div>
            {!stakeSkin && (
              <div style={{ fontSize: 11, color: "var(--muted)", padding: "2px 0", letterSpacing: .5 }}>
                ℹ️ Сначала выберите скин-ставку слева
              </div>
            )}
          </div>
          <div className="upg-skin-list">
            {targetPaged.length === 0 ? (
              <div className="upg-empty">
                <div className="upg-empty-icon">{stakeSkin ? "🔍" : "⬅"}</div>
                <div className="upg-empty-txt">
                  {stakeSkin ? "Нет скинов дороже ×1.5" : "Выберите ставку слева"}
                </div>
              </div>
            ) : targetPaged.map(skin => (
              <SkinRow
                key={skin.id}
                skin={skin}
                isSelected={targetSkin?.id === skin.id}
                onClick={() => setTargetSkin(targetSkin?.id === skin.id ? null : skin)}
                variant="target"
              />
            ))}
          </div>
          <div className="upg-pagination">
            <button className="upg-page-btn" disabled={targetPage === 0} onClick={() => setTargetPage(0)}>«</button>
            <button className="upg-page-btn" disabled={targetPage === 0} onClick={() => setTargetPage(p => p - 1)}>‹</button>
            <span className="upg-page-info">{targetPage + 1} / {targetPages}</span>
            <button className="upg-page-btn" disabled={targetPage >= targetPages - 1} onClick={() => setTargetPage(p => p + 1)}>›</button>
            <button className="upg-page-btn" disabled={targetPage >= targetPages - 1} onClick={() => setTargetPage(targetPages - 1)}>»</button>
          </div>
        </div>

      </div>
    </div>
  );
}
