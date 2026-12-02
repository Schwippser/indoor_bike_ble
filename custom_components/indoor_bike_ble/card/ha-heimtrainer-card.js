/* HA Heimtrainer Card – Live-Anzeige und Verlauf für die Integration indoor_bike_ble (neutral, Look kommt vom Theme / HA Style Card) */
(() => {
const TAG = "ha-heimtrainer-card";
const EDITOR = TAG + "-editor";
const VERSION = "0.12.7";
const ARC_S = "M28.9 87.1A44 44 0 1 1 91.1 87.1", ARC_M = "M34.54 85.46A36 36 0 1 1 85.46 85.46";
const DOMAIN = "indoor_bike_ble";
const ZONE_LIMITS = [55, 75, 90, 105, 120, 150];
const LAYOUTS = [["standard", "Standard"], ["compact", "Kompakt (Kacheln oder Diagramm)"], ["cockpit", "Cockpit (3 Instrumente und Liste)"]];
const ZONE_COLORS = ["#9e9e9e", "#2196f3", "#4caf50", "#fdd835", "#ff9800", "#f44336", "#ab47bc"];

const I18N = { de: {
  "Title (optional)": "Titel (optional)", "Connection": "Verbindung", "Training state": "Trainingsstatus", "Countdown": "Countdown",
  "User": "Benutzer", "Training time": "Trainingszeit", "Speed": "Geschwindigkeit", "Distance": "Strecke", "Cadence": "Trittfrequenz", "Power": "Leistung", "Calories": "Kalorien", "Resistance": "Widerstand", "Watt per kg": "Watt pro kg", "Power zone": "Leistungszone", "Goal": "Ziel", "Resistance color": "Farbe Widerstand", "Not supported by this trainer": "Von diesem Trainer nicht unterstützt (wird nicht geliefert)", "Calories color": "Farbe Kalorien", "Cadence color": "Farbe Trittfrequenz",
  "Chart: hours of history (maximum)": "Diagramm: Verlauf in Stunden (höchstens)", "Speed color": "Farbe Geschwindigkeit", "Power color": "Farbe Leistung",
  "Style (default)": "Stil (Vorgabe)", "Standard": "Standard", "Morph metal": "Morph-Metall",
  "Gauge scale from user history (+10 %)": "Gauge-Skala aus Benutzer-Historie (+10 %)", "Gauge end: speed (km/h)": "Gauge Skalenende: Geschwindigkeit (km/h)", "Gauge end: cadence (rpm)": "Gauge Skalenende: Trittfrequenz (U/min)", "Gauge end: power (W)": "Gauge Skalenende: Leistung (W)",
  "Show header bar": "Kopfleiste anzeigen", "Show chart": "Diagramm anzeigen", "Show end button": "Knopf „Training beenden“ anzeigen",
} };
const lang = (h) => String(h?.locale?.language ?? h?.language ?? "en").slice(0, 2).toLowerCase();
const tr = (h, t) => I18N[lang(h)]?.[t] ?? t;
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const DEFAULTS = {
  title: "", connection: "", training_state: "", countdown: "", user: "",
  training_time: "", speed: "", distance: "", cadence: "", power: "", calories: "", watt_per_kg: "", power_zone: "", goal: "", resistance: "",
  history_hours: 3, speed_color: "#ff9800", power_color: "#2196f3", calories_color: "#4caf50", cadence_color: "#00bcd4", resistance_color: "#ab47bc",
  style: "standard", gauge_auto: true, gauge_speed_max: 40, gauge_cadence_max: 120, gauge_power_max: 300,
  show_header: true, show_chart: true, show_end_button: true,
};
const ENTITY_KEYS = ["connection", "training_state", "countdown", "user", "training_time", "speed", "distance", "cadence", "power"];

const CSS = `
  :host { display: block; }
  ha-card { overflow: hidden; height: 100%; display: flex; flex-direction: column; }
  .bar { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 8px; padding: 6px 16px; min-height: 32px;
    border-bottom: 1px solid var(--divider-color, rgba(127,127,127,.3)); font-size: 13px; color: var(--secondary-text-color); }
  .bar .conn { white-space: nowrap; }
  .bar .l { justify-self: start; display: flex; align-items: center; gap: 6px; }
  .bar .m { justify-self: center; font-weight: 600; color: var(--primary-text-color); }
  .bar .r { justify-self: end; font-variant-numeric: tabular-nums; }
  .bar .m { display: flex; align-items: center; gap: 6px; }
  .menu { position: relative; display: inline-block; }
  .mn { border: 0; background: none; color: var(--secondary-text-color); font-size: 17px; line-height: 1; padding: 2px 5px; cursor: pointer; border-radius: 6px; }
  .mn:hover { color: var(--primary-text-color); background: var(--divider-color, rgba(127,127,127,.2)); }
  .mdd { position: absolute; top: calc(100% + 6px); left: 50%; transform: translateX(-50%); z-index: 5; min-width: 130px; display: flex; flex-direction: column; gap: 4px; padding: 6px; border-radius: 10px; background: var(--card-background-color, #1c1c1c); border: 1px solid var(--divider-color, rgba(127,127,127,.4)); box-shadow: 0 6px 18px #0009; }
  .mdd[hidden] { display: none; }
  .mi { border: 0; background: none; color: var(--primary-text-color); font: inherit; font-size: 13px; text-align: left; padding: 7px 10px; border-radius: 8px; cursor: pointer; white-space: nowrap; }
  .mi:hover { background: var(--divider-color, rgba(127,127,127,.25)); }
  .rl, .gear { border: 0; background: none; color: var(--secondary-text-color); font-size: 16px; line-height: 1; padding: 2px 4px; cursor: pointer; border-radius: 6px; }
  .rl:hover, .gear:hover { color: var(--primary-text-color); background: var(--divider-color, rgba(127,127,127,.2)); }
  .rl.armed { color: var(--warning-color, #ffa600); font-size: 12px; }
  .rl.spin { animation: rlspin 1s linear infinite; pointer-events: none; }
  @keyframes rlspin { to { transform: rotate(360deg); } }
  .dot { flex: none; width: 9px; height: 9px; border-radius: 50%; background: var(--disabled-text-color, #888); }
  .dot.ok { background: var(--success-color, #43a047); } .dot.pend { background: var(--warning-color, #ffa600); } .dot.off { background: var(--error-color, #db4437); }
  h3 { margin: 0; padding: 12px 16px 0; font-size: 16px; font-weight: 500; }
  .body { flex: 1; display: grid; grid-template-columns: minmax(220px, 34%) 1fr; gap: 16px; padding: 16px; min-height: 0; }
  .body.nochart { grid-template-columns: 1fr; }
  .left { position: relative; container-type: inline-size; display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .time { text-align: center; display: grid; grid-template-columns: 1fr; gap: 8px; }
  .time.two { grid-template-columns: 1fr 1fr; }
  @container (max-width: 250px) { .time.two .big { font-size: min(52px, 19cqw); } }
  .tcell { min-width: 0; }
  .tcell[hidden] { display: none; }

  .time .cap { font-size: 12px; color: var(--secondary-text-color); }
  .time .big { font-size: 52px; line-height: 57px; height: 57px; white-space: nowrap; font-weight: 300; font-variant-numeric: tabular-nums; }
  .time .big.cd { color: var(--warning-color, #ffa600); }
  .tiles { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .tile { border: 1px solid var(--divider-color, rgba(127,127,127,.3)); border-radius: 10px; padding: 8px 10px; text-align: center; min-width: 0; }
  .tile .cap { font-size: 11px; color: var(--secondary-text-color); }
  .tile .v { font-size: 24px; font-weight: 500; font-variant-numeric: tabular-nums; line-height: 1.2; }
  .tile .u { font-size: 12px; line-height: 16px; min-height: 16px; color: var(--secondary-text-color); margin-left: 2px; }
  .wait { position: absolute; left: 12px; right: 12px; top: 84px; z-index: 2; text-align: center; color: var(--primary-text-color); background: rgba(0,0,0,.55); border-radius: 8px; padding: 6px 8px; font-size: 14px; pointer-events: none; }
  .wait[hidden] { display: none; }
  .tiles.dim .v { color: var(--disabled-text-color, #888); }
  button.end { border: 0; border-radius: 10px; padding: 10px 14px; font: inherit; font-weight: 500; cursor: pointer;
    background: var(--primary-color); color: var(--text-primary-color, #fff); }
  button.end:disabled { opacity: .4; cursor: default; }
  .right { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
  .chart { position: relative; flex: 1; min-height: 220px; min-width: 0; }
  .legend { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; }
  .lg { display: inline-flex; align-items: center; gap: 6px; border: 1px solid var(--divider-color, rgba(127,127,127,.3)); background: none; color: var(--primary-text-color); border-radius: 16px; padding: 4px 12px; font: inherit; font-size: 12px; cursor: pointer; }
  .lg i { width: 10px; height: 10px; border-radius: 50%; display: inline-block; }
  .lg.off { opacity: .45; text-decoration: line-through; }
  .lg.off i { background: transparent !important; box-shadow: inset 0 0 0 2px var(--disabled-text-color, #888); }
  .tile.wide { grid-column: 1 / -1; }
  .tile { user-select: none; -webkit-user-select: none; transition: opacity .15s; }
  .tile { position: relative; display: flex; flex-direction: column; }
  .tile:not(.g) .v { margin-top: auto; }
  .tile:not(.g) .u { margin-bottom: auto; }
  .tile .grip { position: absolute; top: 7px; right: 8px; width: 12px; height: 9px; opacity: .35; cursor: grab; touch-action: none; transition: opacity .15s;
    background: linear-gradient(currentColor, currentColor) 0 0 / 100% 2px no-repeat, linear-gradient(currentColor, currentColor) 0 50% / 100% 2px no-repeat, linear-gradient(currentColor, currentColor) 0 100% / 100% 2px no-repeat; color: var(--secondary-text-color); }
  .tile .grip::after { content: ""; position: absolute; inset: -9px; }
  .tile .grip:hover { opacity: .95; }
  .tile.dragging { opacity: .45; cursor: grabbing; outline: 2px dashed var(--primary-color); }
  .tile.g .gw { position: relative; width: 100%; max-width: 150px; margin: auto; }
  .tile.g svg { display: block; width: 100%; height: auto; }
  .tile.g .gc { position: absolute; left: 0; right: 0; top: 38%; display: flex; flex-direction: column; align-items: center; pointer-events: none; }
  .tile.g .gc .u { margin: 0; min-height: 0; }
  .gtrack, .gval, .gz path { fill: none; stroke-width: 9; }
  .gtrack { stroke: var(--divider-color, rgba(127,127,127,.3)); stroke-linecap: round; }
  .gz path { opacity: .4; stroke-linecap: butt; }
  .gin, .gsh { display: none; fill: none; }
  .tile.g[data-k="power"] .gtrack, .tile.g[data-k="power"] .gin { stroke-linecap: butt; }
  @keyframes zpulse { 0%, 100% { box-shadow: inset 0 0 14px 1px color-mix(in srgb, var(--zc) 38%, transparent); } 50% { box-shadow: inset 0 0 28px 6px color-mix(in srgb, var(--zc) 72%, transparent); } }
  @keyframes zpulse-m { 0%, 100% { box-shadow: inset 0 2px 5px #0009, inset 0 0 14px 2px color-mix(in srgb, var(--zc) 42%, transparent), 0 1px 0 #ffffff22; } 50% { box-shadow: inset 0 2px 5px #0009, inset 0 0 30px 7px color-mix(in srgb, var(--zc) 75%, transparent), 0 1px 0 #ffffff22; } }
  .tile.g[data-k="power"].zglow { animation: zpulse 2.4s ease-in-out infinite; }
  @media (prefers-reduced-motion: reduce) { .tile.g[data-k="power"].zglow { animation: none !important; } }
  .tile.g[data-k="power"] { transition: box-shadow .5s, border-color .5s; }
  .tile.g[data-k="power"].zglow { border-color: color-mix(in srgb, var(--zc) 70%, transparent); box-shadow: inset 0 0 22px 3px color-mix(in srgb, var(--zc) 55%, transparent); }
  .gval { color: var(--primary-color); stroke: var(--primary-color); stroke-linecap: round; transition: stroke-dasharray .4s, stroke .3s, opacity .3s; }
  .tiles.dim .gval { opacity: .35; }
  .goal { display: flex; flex-direction: column; gap: 6px; }
  .goal .row { min-height: 26px; display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 13px; }
  .goal .gtxt { color: var(--secondary-text-color); min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tools { display: flex; gap: 8px; }
  .tools .tbtn { flex: 1; border: 1px solid var(--divider-color, rgba(127,127,127,.4)); background: none; color: var(--primary-text-color); border-radius: 8px; padding: 6px 10px; font: inherit; font-size: 12px; cursor: pointer; }
  .goal .gbtn, dialog.dlg button { border: 1px solid var(--divider-color, rgba(127,127,127,.4)); background: none; color: var(--primary-text-color); border-radius: 8px; padding: 4px 10px; font: inherit; font-size: 12px; cursor: pointer; white-space: nowrap; }
  .gbar { height: 8px; border-radius: 4px; background: var(--divider-color, rgba(127,127,127,.3)); overflow: hidden; }
  .gbar i { display: block; height: 100%; width: 0; background: var(--primary-color); transition: width .4s; }
  .gbar.done i { background: var(--success-color, #43a047); }
  .pbars { position: relative; display: flex; align-items: flex-end; gap: 2px; height: 56px; padding: 0 40px; }
  .pbars[hidden] { display: none; }
  .pb { background: var(--primary-color); opacity: .35; border-radius: 3px 3px 0 0; min-width: 4px; position: relative; }
  .pb.cur { opacity: 1; }
  .pb span { position: absolute; top: -14px; left: 0; right: 0; text-align: center; font-size: 10px; color: var(--secondary-text-color); }
  .pc { position: absolute; top: 0; bottom: 0; width: 2px; background: var(--primary-text-color); }
  dialog.dlg { border: 0; border-radius: 12px; padding: 16px; width: min(520px, 92vw); background: var(--card-background-color, #1c1c1c); color: var(--primary-text-color); font-family: inherit; }
  dialog.dlg::backdrop { background: rgba(0, 0, 0, .6); }
  dialog.dlg .tabs { display: flex; gap: 8px; margin-bottom: 12px; }
  dialog.dlg .tabs button.on { background: var(--primary-color); color: var(--text-primary-color, #fff); }
  dialog.dlg label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--secondary-text-color); margin-bottom: 10px; }
  dialog.dlg input, dialog.dlg select { font: inherit; font-size: 14px; padding: 6px 8px; border-radius: 8px; border: 1px solid var(--divider-color, rgba(127,127,127,.4)); background: transparent; color: var(--primary-text-color); min-width: 0; }
  dialog.dlg .line { display: flex; gap: 8px; align-items: end; margin-bottom: 8px; }
  dialog.dlg .line label { flex: 1; margin: 0; }
  dialog.dlg .acts { display: flex; gap: 8px; justify-content: flex-end; margin-top: 12px; }
  dialog.dlg .item { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 0; border-bottom: 1px solid var(--divider-color, rgba(127,127,127,.3)); font-size: 14px; }
  dialog.dlg .err { color: var(--error-color, #db4437); font-size: 12px; min-height: 16px; }
  .chart svg { position: absolute; inset: 0; width: 100%; height: 100%; }
  .chart .none[hidden] { display: none; }
  .chart .none { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; color: var(--secondary-text-color); font-size: 13px; }

  /* ---- Layout: Kompakt ---- */
  .vbtn { display: none; border: 1px solid var(--divider-color, rgba(127,127,127,.4)); background: none; color: var(--primary-text-color); border-radius: 8px; padding: 8px 10px; font: inherit; font-size: 13px; cursor: pointer; }
  ha-card:is([data-layout="compact"],[data-layout="cockpit"]) .body { grid-template-columns: 1fr; grid-template-rows: auto minmax(360px, 1fr) auto auto auto; row-gap: 10px; }
  ha-card:is([data-layout="compact"],[data-layout="cockpit"]) .left { display: contents; }
  ha-card:is([data-layout="compact"],[data-layout="cockpit"]) .time { grid-row: 1; grid-column: 1; }
  ha-card:is([data-layout="compact"],[data-layout="cockpit"]) .tiles, ha-card:is([data-layout="compact"],[data-layout="cockpit"]) .right { grid-row: 2; grid-column: 1; min-height: 0; }
  ha-card:is([data-layout="compact"],[data-layout="cockpit"]) .goal { grid-row: 3; grid-column: 1; }
  ha-card:is([data-layout="compact"],[data-layout="cockpit"]) .vbtn { display: block; grid-row: 4; grid-column: 1; }
  ha-card:is([data-layout="compact"],[data-layout="cockpit"]) button.end { grid-row: 5; grid-column: 1; }
  ha-card:is([data-layout="compact"],[data-layout="cockpit"])[data-view="chart"] .tiles { display: none; }
  ha-card:is([data-layout="compact"],[data-layout="cockpit"]):not([data-view="chart"]) .right { display: none; }
  ha-card:is([data-layout="compact"],[data-layout="cockpit"]) .tile.wide { grid-column: auto; }
  ha-card:is([data-layout="compact"],[data-layout="cockpit"]) .tile.g .gw { position: relative; flex: 1; min-height: 0; max-width: none; margin: 0; }
  ha-card:is([data-layout="compact"],[data-layout="cockpit"]) .tile.g svg { position: absolute; inset: 0; width: 100%; height: 100%; }

  /* ---- Stil: Morph-Metall (Werte aus der HA Style Card, intern "skeuomorph") ---- */
  ha-card[data-style="morph-metal"], dialog.dlg[data-style="morph-metal"] { --primary-color: #ffb454; --text-primary-color: #2b2f36; --primary-text-color: #eceff3; --secondary-text-color: #aab2bd; --divider-color: #1c1f24; --disabled-text-color: #7d8590; --success-color: #7bd88f; color: #eceff3; }
  ha-card[data-style="morph-metal"] { background: linear-gradient(180deg, #4d535c 0%, #3a3f47 45%, #2b2f36 100%); border: 1px solid #1c1f24; border-radius: 14px; box-shadow: inset 0 1px 0 #ffffff40, inset 0 -2px 4px #00000066, 0 4px 10px #0009; }
  ha-card[data-style="morph-metal"] .bar { border-bottom: 1px solid #1c1f24; box-shadow: 0 1px 0 #ffffff22; }
  .mm { display: none; }
  .tile.g svg { overflow: visible; }
  ha-card[data-style="morph-metal"] .mm { display: inline; }
  ha-card[data-style="morph-metal"] { background: #393f46; }
  ha-card[data-style="morph-metal"] .tile { background: none; border: 1px solid transparent; box-shadow: none; }
  ha-card[data-style="morph-metal"] .tile.g[data-k="power"].zglow { animation: none; border-color: transparent; box-shadow: none; }
  .mpl { fill: #393f46; } .mrg { fill: none; stroke-width: 6; } .mrg2 { fill: none; stroke: #000; stroke-opacity: .55; stroke-width: .8; }
  .mr1 { fill: none; stroke: #fff; stroke-opacity: .13; stroke-width: .6; } .mr2 { fill: none; stroke: #000; stroke-opacity: .7; stroke-width: .7; }
  .mtk { stroke: #7f8a96; stroke-opacity: .5; stroke-width: .7; }
  .mp { fill: none; stroke: var(--zc, #d4b73a); stroke-width: 6; opacity: 0; transition: opacity .4s; }
  @keyframes mpulse { 0%, 100% { opacity: .12; } 50% { opacity: .7; } }
  .tile.g[data-k="power"].zglow .mp { animation: mpulse 2.4s ease-in-out infinite; }
  @media (prefers-reduced-motion: reduce) { .tile.g[data-k="power"].zglow .mp { animation: none; opacity: .45; } }
  ha-card[data-style="morph-metal"] .gtrack, ha-card[data-style="morph-metal"] .gval, ha-card[data-style="morph-metal"] .gz path { stroke-linecap: butt; }
  ha-card[data-style="morph-metal"] .gtrack { stroke: #06080a; stroke-width: 9; filter: none; }
  ha-card[data-style="morph-metal"] .gval, ha-card[data-style="morph-metal"] .gz path { stroke-width: 4.6; }
  ha-card[data-style="morph-metal"] .gval { filter: drop-shadow(0 0 1.8px currentColor); }
  ha-card[data-style="morph-metal"] .gz path { opacity: .36; filter: none; }
  ha-card[data-style="morph-metal"] .gin, ha-card[data-style="morph-metal"] .gsh, ha-card[data-style="morph-metal"] .ge { display: none; }
  ha-card[data-style="morph-metal"] .tiles { gap: 2px; }
  ha-card[data-style="morph-metal"] .tile.g { padding: 6px 2px; }
  ha-card[data-style="morph-metal"] .tile.g .gw { max-width: 240px; }
  ha-card[data-style="morph-metal"] .tile.g .gc { top: 50%; transform: translateY(-52%); }
  ha-card[data-style="morph-metal"] .chart { background: #31363c; border: 1px solid #2c3036; box-shadow: inset 4px 5px 10px #000a, inset -3px -4px 8px #ffffff10; }
  ha-card[data-style="morph-metal"] .chart .ln { filter: drop-shadow(0 2px 2px #000c); }
  ha-card[data-style="morph-metal"] .mdd { background: linear-gradient(180deg, #4d535c, #2b2f36); border: 1px solid #1c1f24; box-shadow: inset 0 1px 0 #ffffff40, 0 8px 18px #000c; }
  ha-card[data-style="morph-metal"] .mi:hover { background: linear-gradient(180deg, #666d78, #3b4048); }
  ha-card[data-style="morph-metal"] .mn:hover, ha-card[data-style="morph-metal"] .rl:hover, ha-card[data-style="morph-metal"] .gear:hover { background: #00000040; box-shadow: inset 0 1px 3px #000a; }
  ha-card[data-style="morph-metal"] .gbar { background: #15171b; border: 1px solid #0c0d10; border-radius: 999px; box-shadow: inset 0 2px 4px #000c, 0 1px 0 #ffffff22; }
  ha-card[data-style="morph-metal"] .gbar i { background: linear-gradient(180deg, #ffd08a, #ffb454 45%, #c47a1c); box-shadow: inset 0 1px 0 #ffffff88; }
  ha-card[data-style="morph-metal"] .gbar.done i { background: linear-gradient(180deg, #b4f0c2, #7bd88f 45%, #3f9a56); }
  ha-card[data-style="morph-metal"] .tbtn, ha-card[data-style="morph-metal"] .vbtn, ha-card[data-style="morph-metal"] .gbtn, dialog.dlg[data-style="morph-metal"] button { background: linear-gradient(180deg, #666d78, #3b4048); border: 1px solid #1c1f24; border-radius: 10px; color: #eceff3; box-shadow: inset 0 1px 0 #ffffff55, 0 2px 3px #0008; }
  ha-card[data-style="morph-metal"] .tbtn:active, ha-card[data-style="morph-metal"] .vbtn:active, ha-card[data-style="morph-metal"] .gbtn:active, dialog.dlg[data-style="morph-metal"] button:active { background: linear-gradient(180deg, #2b2f36, #3b4048); box-shadow: inset 0 2px 5px #000b; }
  ha-card[data-style="morph-metal"] .tbtn:hover, ha-card[data-style="morph-metal"] .vbtn:hover, ha-card[data-style="morph-metal"] .gbtn:hover, dialog.dlg[data-style="morph-metal"] button:hover { border-color: #ffb454; }
  ha-card[data-style="morph-metal"] button.end, dialog.dlg[data-style="morph-metal"] .tabs button.on { background: linear-gradient(180deg, #ffd08a, #ffb454 45%, #c47a1c); border: 1px solid #1c1f24; border-radius: 10px; color: #2b2f36; box-shadow: inset 0 1px 0 #ffffff88, 0 2px 3px #0008; }
  ha-card[data-style="morph-metal"] button.end:active { background: linear-gradient(180deg, #c47a1c, #ffb454); box-shadow: inset 0 2px 5px #000b; }
  ha-card[data-style="morph-metal"] .lg { background: linear-gradient(180deg, #00000040, #00000020); border: 1px solid #1c1f24; box-shadow: inset 0 2px 4px #0009, 0 1px 0 #ffffff22; }
  ha-card[data-style="morph-metal"] .tbtn, ha-card[data-style="morph-metal"] .vbtn, ha-card[data-style="morph-metal"] .gbtn, dialog.dlg[data-style="morph-metal"] button { background: #3f454d; border: 1px solid #2c3036; box-shadow: 3px 4px 8px #0000008a, -2px -3px 6px #ffffff14; }
  ha-card[data-style="morph-metal"] .tbtn:active, ha-card[data-style="morph-metal"] .vbtn:active, ha-card[data-style="morph-metal"] .gbtn:active, dialog.dlg[data-style="morph-metal"] button:active { background: #353a41; box-shadow: inset 3px 4px 8px #000a, inset -2px -3px 6px #ffffff10; }
  ha-card[data-style="morph-metal"] button.end { box-shadow: 3px 4px 8px #0000008a, -2px -3px 6px #ffffff14; }
  ha-card[data-style="morph-metal"] .gbar { background: #2f343a; border: 1px solid #2c3036; box-shadow: inset 2px 3px 6px #000a, inset -2px -2px 5px #ffffff10; }
  dialog.dlg[data-style="morph-metal"] { background: linear-gradient(180deg, #4d535c, #2b2f36); border: 1px solid #1c1f24; border-radius: 14px; box-shadow: inset 0 1px 0 #ffffff40, 0 8px 24px #000c; }
  dialog.dlg[data-style="morph-metal"] input, dialog.dlg[data-style="morph-metal"] select { background: #15171b; border: 1px solid #0c0d10; border-radius: 10px; color: #eceff3; box-shadow: inset 0 2px 4px #000c, 0 1px 0 #ffffff22; }
  dialog.dlg[data-style="morph-metal"] .item { border-bottom: 1px solid #1c1f24; box-shadow: 0 1px 0 #ffffff18; }
  ha-card[data-layout="cockpit"] .body { grid-template-rows: auto auto auto auto auto; }
  ha-card[data-layout="cockpit"] .tiles { min-height: 340px; align-items: start; }
  ha-card[data-layout="cockpit"] .right { min-height: 340px; }
  ha-card[data-layout="cockpit"] .tile.g { padding: 6px 2px; }
  ha-card[data-layout="cockpit"] .tile.g[data-role="side"] { align-self: center; }
  ha-card[data-layout="cockpit"] .tile.g .gw { flex: none; min-height: 0; margin: 0 auto; width: 100%; }
  ha-card[data-layout="cockpit"] .tile.g[data-role="main"] .gw { max-width: 330px; }
  ha-card[data-layout="cockpit"] .tile.g[data-role="side"] .gw { max-width: 230px; }
  ha-card[data-layout="cockpit"] .tile.g svg { position: static; inset: auto; height: auto; }
  .gzl { font-size: 8px; font-weight: 600; letter-spacing: .4px; }
  ha-card[data-layout="cockpit"] .tile.g .gw { container-type: inline-size; }
  ha-card[data-layout="cockpit"] .tile.g .gc .v { font-size: 17cqw; line-height: 1.05; }
  ha-card[data-layout="cockpit"] .tile.g .gc .u { font-size: 6.4cqw; }
  ha-card[data-layout="cockpit"] .tile .cap, ha-card[data-layout="cockpit"] .time .cap { font-size: 14px; }
  ha-card[data-layout="cockpit"] .goal .row { font-size: 15px; }
  ha-card[data-layout="cockpit"] .vbtn, ha-card[data-layout="cockpit"] button.end { font-size: 16px; padding: 10px 12px; }
  ha-card[data-layout="cockpit"] .tiles::before { content: none; }
  ha-card[data-layout="cockpit"] .tiles:not(.noins)::before { content: ""; grid-column: var(--ic); grid-row: var(--ir); align-self: stretch; justify-self: stretch; z-index: 0; border-radius: 10px; border: 1px solid var(--divider-color, rgba(127,127,127,.4)); }
  ha-card[data-layout="cockpit"] .tile { z-index: 1; }
  ha-card[data-layout="cockpit"] .tile[data-role="row"] { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; padding: 16px 6px 14px; text-align: center; }
  ha-card[data-layout="cockpit"] .tile[data-role="row"] .cap { font-size: 15px; }
  ha-card[data-layout="cockpit"] .tile[data-role="row"] .v { font-size: 32px; font-weight: 500; line-height: 1.1; }
  ha-card[data-layout="cockpit"] .tile[data-role="row"] .u { font-size: 14px; min-height: 0; margin: 0; }
  ha-card[data-layout="cockpit"] .tile[data-role="row"]:not([data-i="0"]) { border-left: 1px solid var(--divider-color, rgba(127,127,127,.4)); border-radius: 0; }
  ha-card[data-layout="cockpit"][data-style="morph-metal"] .tile[data-role="row"]:not([data-i="0"]) { border-left: 1px solid #00000099; box-shadow: -1px 0 0 #ffffff1c; }
  ha-card[data-layout="cockpit"][data-style="morph-metal"] .tiles:not(.noins)::before { border-radius: 16px; border: 6px solid transparent; background: linear-gradient(145deg, #101215, #2a2f36) padding-box, linear-gradient(135deg, #9aa1a9, #565c64 30%, #848a92 55%, #40454c 80%, #6b7179) border-box; box-shadow: 8px 10px 16px #000000d0, -6px -7px 14px #ffffff1e; }
  ha-card[data-layout="cockpit"][data-style="morph-metal"] .chart { box-sizing: border-box; border: 6px solid transparent; border-radius: 16px; background: linear-gradient(145deg, #101215, #2a2f36) padding-box, linear-gradient(135deg, #9aa1a9, #565c64 30%, #848a92 55%, #40454c 80%, #6b7179) border-box; box-shadow: 8px 10px 16px #000000d0, -6px -7px 14px #ffffff1e; }
  ha-card[data-layout="cockpit"][data-style="morph-metal"] .right { padding: 4px 8px 10px 4px; }
  ha-card[data-layout="cockpit"] .tiles { row-gap: 18px; }
  ha-card[data-layout="cockpit"] .tile.g .cap { position: relative; z-index: 2; margin-bottom: 8px; }
  ha-card[data-layout="cockpit"][data-style="morph-metal"] .mpl { filter: drop-shadow(1.5px 1.9px 1.5px rgba(0,0,0,.7)) drop-shadow(-1.2px -1.4px 1.4px rgba(125,134,146,.25)); }
  ha-card[data-layout="cockpit"][data-style="morph-metal"] .tiles:not(.noins)::before { box-shadow: 3px 3px 5px #0000008c, -2px -2px 5px #ffffff10; }
  ha-card[data-layout="cockpit"][data-style="morph-metal"] .chart { box-shadow: 3px 3px 5px #0000008c, -2px -2px 5px #ffffff10; }
  ha-card[data-layout="compact"][data-style="morph-metal"] .mpl { filter: drop-shadow(1.5px 1.9px 1.5px rgba(0,0,0,.7)) drop-shadow(-1.2px -1.4px 1.4px rgba(125,134,146,.25)); }
  ha-card[data-layout="compact"][data-style="morph-metal"] .tile.g .cap { position: relative; z-index: 2; }
  ha-card[data-layout="compact"][data-style="morph-metal"] .chart { box-shadow: 3px 3px 5px #0000008c, -2px -2px 5px #ffffff10; }
  @media (max-width: 640px) { .body { grid-template-columns: 1fr; } .chart { height: 240px; flex: none; } .right.hasp .chart { height: 176px; } }
`;

const zoneOf = (p, ftp) => { const pct = (p / ftp) * 100; const z = ZONE_LIMITS.findIndex((lim) => pct <= lim); return z < 0 ? ZONE_LIMITS.length : z; };
/* Beschriftung Z1..Z7 mittig in zusammenhängenden Zonenabschnitten (xs: x-Positionen, ps: Leistung je Punkt) */
const zoneLabels = (xs, ps, ftp, base) => {
  const runs = [];
  for (let i = 1; i < xs.length; i++) {
    const avg = (ps[i - 1] + ps[i]) / 2; if (avg <= 0) continue;
    const z = zoneOf(avg, ftp), last = runs[runs.length - 1];
    if (last && last.z === z && Math.abs(last.x2 - xs[i - 1]) < 0.5) last.x2 = xs[i]; else runs.push({ z, x1: xs[i - 1], x2: xs[i] });
  }
  return runs.filter((r) => r.x2 - r.x1 >= 22).map((r) => `<text x="${((r.x1 + r.x2) / 2).toFixed(1)}" y="${(base - 5).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="600" fill="#fff" fill-opacity=".85">Z${r.z + 1}</text>`).join("");
};
/* Weiche Kurve: monotone kubische Interpolation (kein Überschwingen unter 0 / über Spitzen). P: [[x,y],…] → Bézier-Segmente */
const curveSegs = (P) => {
  const n = P.length, dx = [], m = [];
  for (let i = 0; i < n - 1; i++) { dx[i] = P[i + 1][0] - P[i][0]; m[i] = dx[i] > 0 ? (P[i + 1][1] - P[i][1]) / dx[i] : 0; }
  const t = new Array(n).fill(0);
  if (n > 1) { t[0] = m[0]; t[n - 1] = m[n - 2]; }
  for (let i = 1; i < n - 1; i++) {
    if (m[i - 1] * m[i] <= 0 || !(dx[i - 1] > 0) || !(dx[i] > 0)) t[i] = 0;
    else t[i] = (3 * (dx[i - 1] + dx[i])) / ((2 * dx[i] + dx[i - 1]) / m[i - 1] + (dx[i] + 2 * dx[i - 1]) / m[i]);
  }
  return P.slice(1).map((q, i) => { const a = P[i], d = dx[i] / 3; return [a[0] + d, a[1] + t[i] * d, q[0] - d, q[1] - t[i + 1] * d]; });
};
const f1 = (v) => v.toFixed(1);
const curveD = (P, S) => `M${f1(P[0][0])} ${f1(P[0][1])}` + S.map((c, i) => `C${f1(c[0])} ${f1(c[1])} ${f1(c[2])} ${f1(c[3])} ${f1(P[i + 1][0])} ${f1(P[i + 1][1])}`).join("");
const areaD = (P, S, i, base) => `M${f1(P[i][0])} ${f1(base)}L${f1(P[i][0])} ${f1(P[i][1])}C${f1(S[i][0])} ${f1(S[i][1])} ${f1(S[i][2])} ${f1(S[i][3])} ${f1(P[i + 1][0])} ${f1(P[i + 1][1])}L${f1(P[i + 1][0])} ${f1(base)}Z`;
const GOAL_NAMES = { time: "Zeit", distance: "Strecke", calories: "Kalorien", program: "Programm" };
const num = (s) => { const n = parseFloat(s); return Number.isFinite(n) ? n : null; };
const fmtTime = (sec) => {
  sec = Math.max(0, Math.round(sec)); const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
  const p = (x) => String(x).padStart(2, "0");
  return h > 0 ? `${h}:${p(m)}:${p(s)}` : `${p(m)}:${p(s)}`;
};
const toSeconds = (st) => {
  const v = num(st?.state); if (v === null) return null;
  const u = String(st.attributes?.unit_of_measurement ?? "").toLowerCase();
  return u === "min" ? v * 60 : u === "h" ? v * 3600 : v;
};

class HaHeimtrainerCard extends HTMLElement {
  static getConfigElement() { return document.createElement(EDITOR); }
  static getStubConfig(hass) {
    const cfg = { type: "custom:" + TAG };
    const reg = hass?.entities ?? {};
    const ids = Object.keys(hass?.states ?? {}).filter((i) => i.startsWith("sensor.") && (reg[i]?.platform === DOMAIN || i.startsWith("sensor.indoor_bike")));
    const find = (...words) => ids.find((i) => words.some((w) => i.includes(w)));
    Object.assign(cfg, {
      connection: find("verbindung", "connection"), training_state: find("trainingsstatus", "training_state"), countdown: find("countdown"),
      user: find("benutzer", "user"), training_time: find("trainingszeit", "training_time"), speed: find("_geschwindigkeit", "_speed"),
      distance: find("strecke", "distance"), cadence: find("trittfrequenz", "cadence"), power: find("leistung", "power"), calories: find("kalorien", "calories"), resistance: find("widerstand", "resistance"), watt_per_kg: find("watt_pro", "watt_per"), power_zone: find("leistungszone", "power_zone"), goal: find("_ziel", "_goal"),
    });
    for (const k of Object.keys(cfg)) if (!cfg[k]) delete cfg[k];
    return cfg;
  }

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._hist = null; this._histAt = 0; this._loading = false;
    this.shadowRoot.innerHTML = `<style>${CSS}</style><ha-card></ha-card>`;
    this._card = this.shadowRoot.querySelector("ha-card");
    this._card.addEventListener("click", (e) => {
      if (e.target.closest?.("button.end")) this._end();
      if (e.target.closest?.("button.vbtn")) { this._cview = !this._cview; this._applyView(); }
      const lg = e.target.closest?.("button.lg"); if (lg) this._toggle(lg.dataset.k);
      if (e.target.closest?.("button.gbtn")) this._openDialog();
      if (e.target.closest?.("button.rl")) this._reload(e.target.closest("button.rl"));
      const mi = e.target.closest?.("button.mi"); if (mi) this._open2(mi.dataset.t);
      const dd = this._card.querySelector(".mdd");
      if (dd) { if (e.target.closest?.("button.mn")) dd.hidden = !dd.hidden; else dd.hidden = true; }
    });
    try { const sv = localStorage.getItem("ha-heimtrainer-hidden2"); this._hidden = new Set(sv === null ? ["speed"] : JSON.parse(sv)); } catch { this._hidden = new Set(["speed"]); }
    this._ro = new ResizeObserver(() => this._drawChart());
    this._ro2 = new ResizeObserver(() => this._layoutTiles());
    this._docClick = (e) => { if (!e.composedPath().includes(this._card)) { const dd = this._card.querySelector(".mdd"); if (dd) dd.hidden = true; } };
  }

  setConfig(config) {
    this._config = { ...DEFAULTS, ...config };
    this._build();
    if (this._hass) this._update();
  }

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    if (this._config && first) this._build(); /* Beschriftungen erst mit bekannter Sprache aufbauen */
    if (this._config) this._update();
  }

  connectedCallback() {
    document.addEventListener("click", this._docClick);
    { const tl = this._card?.querySelector(".tiles"); if (tl) { this._ro2.disconnect(); this._ro2.observe(tl); } }
    clearInterval(this._clock);
    this._clock = setInterval(() => this._tickClock(), 1000);
    this._tickClock();
    if (this._chartEl) this._ro.observe(this._chartEl);
  }
  disconnectedCallback() { clearInterval(this._clock); this._ro.disconnect(); this._ro2.disconnect(); document.removeEventListener("click", this._docClick); }

  getCardSize() { return 6; }
  getGridOptions() { return { columns: 12, rows: 6, min_columns: 6, min_rows: 4 }; }

  _s(key) { return this._hass?.states?.[this._config?.[key]]; }

  _build() {
    const c = this._config, h = this._hass;
    const tile = (k, label, unit) => `<div class="tile" data-k="${k}"><span class="grip"></span><div class="cap">${esc(label)}</div><div class="v" data-v="${k}">–</div><div class="u" data-u="${k}">${esc(unit)}</div></div>`;
    const ARC = "M28.9 87.1A44 44 0 1 1 91.1 87.1";
    const gtile = (k, label, unit) => `<div class="tile g" data-k="${k}"><span class="grip"></span><div class="cap">${esc(label)}</div><div class="gw"><svg viewBox="0 0 120 96"><defs><linearGradient id="mmm-${k}" x1="0.15" y1="0" x2="0.85" y2="1"><stop offset="0" stop-color="#9aa1a9"/><stop offset=".3" stop-color="#565c64"/><stop offset=".55" stop-color="#848a92"/><stop offset=".8" stop-color="#40454c"/><stop offset="1" stop-color="#6b7179"/></linearGradient><linearGradient id="mmf-${k}" x1="0.2" y1="0" x2="0.8" y2="1"><stop offset="0" stop-color="#101215"/><stop offset="1" stop-color="#2a2f36"/></linearGradient><filter id="mmr-${k}" x="-40%" y="-40%" width="190%" height="190%"><feDropShadow dx="6.6" dy="8.4" stdDeviation="5.4" flood-color="#080a0c" flood-opacity=".95"/><feDropShadow dx="-5.4" dy="-6" stdDeviation="4.8" flood-color="#7d8692" flood-opacity=".55"/></filter><filter id="mmg-${k}" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.6"/></filter></defs><g class="mm"><circle class="mpl" cx="60" cy="60" r="55" filter="url(#mmr-${k})"/><circle class="mrg" cx="60" cy="60" r="51.6" stroke="url(#mmm-${k})"/><circle class="mp" cx="60" cy="60" r="51.6" filter="url(#mmg-${k})"/><circle class="mp" cx="60" cy="60" r="51.6"/><circle class="mrg2" cx="60" cy="60" r="48.6"/><circle class="mfc" cx="60" cy="60" r="48" fill="url(#mmf-${k})"/><circle class="mr1" cx="60" cy="60" r="40.5"/><circle class="mr2" cx="60" cy="60" r="31.5"/><g class="mtk"><line x1="41.33" y1="78.67" x2="39.49" y2="80.51"/><line x1="33.60" y1="60.00" x2="31.00" y2="60.00"/><line x1="41.33" y1="41.33" x2="39.49" y2="39.49"/><line x1="60.00" y1="33.60" x2="60.00" y2="31.00"/><line x1="78.67" y1="41.33" x2="80.51" y2="39.49"/><line x1="86.40" y1="60.00" x2="89.00" y2="60.00"/><line x1="78.67" y1="78.67" x2="80.51" y2="80.51"/></g></g><path class="gtrack" d="${ARC}" pathLength="100"/><path class="gin" d="${ARC}" pathLength="100"/><g class="gz"></g><path class="gval" d="${ARC}" pathLength="100" stroke-dasharray="0 100" style="opacity:0"/><path class="gsh" d="M27.5 88.5A46 46 0 1 1 92.5 88.5" pathLength="100" stroke-dasharray="0 100" style="opacity:0"/>${k === "power" ? '<text class="gzl" x="60" y="93" text-anchor="middle"></text>' : ""}</svg><div class="gc"><div class="v" data-v="${k}">–</div><div class="u" data-u="${k}">${esc(unit)}</div></div></div></div>`;
    const tileList = [gtile("speed", tr(h, "Speed"), "km/h"), gtile("cadence", tr(h, "Cadence"), "U/min"), gtile("power", tr(h, "Power"), "W"), tile("distance", tr(h, "Distance"), "km"), tile("calories", tr(h, "Calories"), "kcal"),
      c.watt_per_kg && tile("watt_per_kg", tr(h, "Watt per kg"), "W/kg"), c.resistance && tile("resistance", tr(h, "Resistance"), "")].filter(Boolean).join("");
    this._card.innerHTML =
      (c.show_header ? `<div class="bar"><div class="l"><span class="dot"></span><span class="conn">–</span><button class="rl" title="Integration neu laden">⟳</button></div><div class="m"><span class="user"></span><span class="menu"><button class="mn" title="Menü">☰</button><div class="mdd" hidden><button class="mi" data-t="trainings">Trainings</button><button class="mi" data-t="users">Benutzer</button><button class="mi" data-t="display">Darstellung</button></div></span></div><div class="r clock"></div></div>` : "")
      + (c.title ? `<h3>${esc(c.title)}</h3>` : "")
      + `<div class="body ${c.show_chart ? "" : "nochart"}"><div class="left">`
      + `<div class="time"><div class="tcell clk" hidden><div class="cap">Uhrzeit</div><div class="big clkbig">--:--</div></div><div class="tcell tt"><div class="cap">${esc(tr(h, "Training time"))}</div><div class="big">00:00</div></div></div>`
      + `<div class="tiles">${tileList}</div>`
      + (c.goal ? `<div class="goal"><div class="row"><span class="gtxt">Kein Ziel gewählt</span><button class="gbtn">Ziel / Programm</button></div><div class="gbar"><i></i></div></div>` : "")
      + (c.show_chart ? `<button class="vbtn">Diagramm anzeigen</button>` : "")
      + (c.show_end_button ? `<button class="end">Training beenden</button>` : "")
      + `</div>` + (c.show_chart ? `<div class="right"><div class="chart"><svg></svg><div class="none" hidden>Noch keine Daten</div></div><div class="pbars" hidden></div><div class="legend">${this._series().map((x) => `<button class="lg" data-k="${x.key}"><i style="background:${x.color}"></i>${esc(x.label)}</button>`).join("")}</div></div>` : "") + `</div>`;
    this._pSig = "";
    this._applyOrder(); this._initDrag();
    this._chartEl = this._card.querySelector(".chart");
    this._ro.disconnect();
    if (this._chartEl && this.isConnected) this._ro.observe(this._chartEl);
    this._ro2.disconnect(); { const tl = this._card.querySelector(".tiles"); if (tl && this.isConnected) this._ro2.observe(tl); }
    this._tickClock();
  }

  _tickClock() {
    const el = this._card?.querySelector(".clock"), cb = this._card?.querySelector(".clkbig");
    const t = new Date().toLocaleTimeString(lang(this._hass) === "de" ? "de-DE" : undefined, { hour: "2-digit", minute: "2-digit" });
    if (el) el.textContent = this._bigClock() ? "" : t;
    if (cb) cb.textContent = t;
  }

  _update() {
    const q = (sel) => this._card.querySelector(sel);
    const conn = this._s("connection")?.state, state = this._s("training_state")?.state;
    const connected = conn === "Verbunden";
    const running = state === "Läuft";
    const countdown = state === "Countdown";
    const waiting = !connected && !running;

    const dot = q(".dot"); if (dot) dot.className = "dot " + (connected ? "ok" : conn === "Verbindet" ? "pend" : "off");
    const cl = q(".conn"); if (cl) cl.textContent = (conn ?? "–") + (waiting && state !== "Beendet" && conn === "Getrennt" ? " · Warte auf Verbindung" : "");
    const ul = q(".user"); if (ul) ul.textContent = this._s("user")?.state ?? "";

    const big = q(".tt .big"), cap = q(".tt .cap");
    if (countdown) {
      big.textContent = String(Math.round(num(this._s("countdown")?.state) ?? 0)); big.classList.add("cd"); cap.textContent = "Training startet in";
    } else {
      big.classList.remove("cd"); cap.textContent = tr(this._hass, "Training time");
      const sec = toSeconds(this._s("training_time")); big.textContent = fmtTime(sec ?? 0);
    }
    
    const tiles = q(".tiles"); tiles.classList.toggle("dim", waiting);
    for (const k of ["speed", "distance", "cadence", "power", "calories", "watt_per_kg", "power_zone", "resistance"]) {
      const el = q(`[data-v="${k}"]`); if (!el) continue; const st = this._s(k); let v = num(st?.state);
      if (v === null) { el.textContent = "–"; el.style.color = ""; if (k === "power_zone") { const u = q('[data-u="power_zone"]'); if (u) u.textContent = ""; const pe = q('[data-v="power"]'); if (pe) pe.style.color = ""; } continue; }
      if (k === "distance") { const u = String(st.attributes?.unit_of_measurement ?? "").toLowerCase(); if (u === "m") v /= 1000; el.textContent = v.toFixed(2); }
      else if (k === "speed") el.textContent = v.toFixed(1);
      else if (k === "power_zone") {
        const z = Math.round(v), col = ZONE_COLORS[z - 1] ?? "";
        el.textContent = "Z" + z; el.style.color = col;
        const u = q('[data-u="power_zone"]'); if (u) u.textContent = st.attributes?.zone_name ?? "";
        const pe = q('[data-v="power"]'); if (pe) pe.style.color = col;
      }
      else if (k === "resistance") el.textContent = String(Math.round(v));
      else if (k === "watt_per_kg") el.textContent = v.toFixed(2);
      else if (k === "calories") el.textContent = v < 10 ? v.toFixed(1) : String(Math.round(v));
      else el.textContent = String(Math.round(v));
    }
    const btn = q("button.end"); if (btn) btn.disabled = !running;
    if (this._styleNow !== undefined && (this._s("user")?.attributes?.display?.style ?? "") === this._styleNow) this._styleNow = undefined;
    if (this._clockNow !== undefined && !!this._s("user")?.attributes?.display?.big_clock === this._clockNow) this._clockNow = undefined;
    if (this._layoutNow !== undefined && (this._s("user")?.attributes?.display?.layout || "standard") === this._layoutNow) this._layoutNow = undefined;
    this._applyStyle(); this._applyClock();
    this._maybeLoadMaxima();
    const ord = JSON.stringify(this._s("user")?.attributes?.tile_order ?? null);
    if (ord !== this._ordSig && !this._card.querySelector(".tile.dragging")) this._applyOrder();
    this._updateGauges();
    this._updateGoal();

    this._maybeLoadHistory(running);
  }

  _end() { this._hass?.callService(DOMAIN, "end_training", {}); }

  _goalAttrs() { return this._s("goal")?.attributes ?? {}; }

  _goalText(a) {
    if (a.reached) return "Ziel erreicht ✓";
    switch (a.goal_type) {
      case "time": return `${fmtTime(a.current)} von ${fmtTime(a.target)} · noch ${fmtTime(a.remaining)}`;
      case "distance": return `${(a.current / 1000).toFixed(2)} von ${(a.target / 1000).toFixed(1)} km`;
      case "calories": return `${Number(a.current).toFixed(1)} von ${a.target} kcal`;
      case "program": return `${a.program_name}: Stufe ${a.step}/${a.steps_total} · ${a.step_target_w ?? "–"} W · noch ${fmtTime(a.step_remaining_s)}`;
      default: return "Kein Ziel gewählt";
    }
  }

  _updateGoal() {
    const q = (sel) => this._card.querySelector(sel);
    const box = q(".goal"); if (!box) return;
    const a = this._goalAttrs(), has = !!a.goal_type;
    q(".gtxt").textContent = has ? this._goalText(a) : "Kein Ziel gewählt";
    q(".goal .gbar").classList.toggle("done", !!a.reached);
    q(".goal .gbar i").style.width = (has ? a.progress : 0) + "%";
    const pb = q(".pbars"); if (!pb) return;
    const steps = a.goal_type === "program" ? (a.program_steps ?? []) : [];
    pb.hidden = !steps.length; this._card.querySelector(".right")?.classList.toggle("hasp", !!steps.length);
    if (!steps.length) { this._pSig = ""; return; }
    const sig = JSON.stringify(steps) + "|" + a.step;
    if (sig !== this._pSig) {
      this._pSig = sig;
      const max = Math.max(1, ...steps.map((x) => x.power_w));
      pb.innerHTML = steps.map((x, i) => `<div class="pb ${i + 1 === a.step ? "cur" : ""}" style="flex:${x.duration_s};height:${Math.max(8, (x.power_w / max) * 100)}%"><span>${x.power_w}</span></div>`).join("") + `<i class="pc"></i>`;
    }
    const cur = pb.querySelector(".pc"); if (cur) cur.style.left = `calc(40px + (100% - 80px) * ${(a.progress ?? 0) / 100})`;
  }

  /* ---- Dialog: Ziel wählen und Programme verwalten ---- */
  _openDialog() {
    if (this._dlg?.el?.isConnected) return;
    const g = this._goalAttrs().goal ?? {};
    const el = document.createElement("dialog"); el.className = "dlg"; el.dataset.style = this._effStyle();
    this.shadowRoot.append(el);
    this._dlg = { el, tab: "goal", type: g.type ?? "none", value: g.value ?? "", programId: g.program_id ?? "", edit: null, del: null, err: "" };
    el.addEventListener("click", (e) => this._dlgClick(e));
    el.addEventListener("input", (e) => this._dlgInput(e));
    el.addEventListener("change", (e) => this._dlgChange(e));
    el.addEventListener("close", () => { el.remove(); this._dlg = null; });
    this._dlgRender();
    try { el.showModal(); } catch { el.setAttribute("open", ""); }
  }

  _dlgRender() {
    const d = this._dlg; if (!d) return;
    const programs = this._goalAttrs().programs ?? [];
    const opt = (v, l, cur) => `<option value="${esc(v)}" ${String(cur) === String(v) ? "selected" : ""}>${esc(l)}</option>`;
    let body = "";
    if (d.tab === "goal") {
      const unit = { time: "Minuten", distance: "Kilometer", calories: "kcal" }[d.type];
      body = `<label>Ziel<select data-f="type">${opt("none", "Kein Ziel", d.type)}${opt("time", "Zeit", d.type)}${opt("distance", "Strecke", d.type)}${opt("calories", "Kalorien", d.type)}${opt("program", "Programm", d.type)}</select></label>`
        + (unit ? `<label>Wert (${unit})<input data-f="value" type="number" min="0" step="any" value="${esc(d.value)}"></label>` : "")
        + (d.type === "program" ? `<label>Programm<select data-f="program"><option value="">${programs.length ? "– wählen –" : "Noch keine Programme angelegt"}</option>${programs.map((p) => opt(p.id, `${p.name} (${fmtTime(p.total_s)})`, d.programId)).join("")}</select></label>` : "")
        + `<div class="err">${esc(d.err)}</div><div class="acts"><button data-act="close">Schließen</button><button data-act="apply">Übernehmen</button></div>`;
    } else if (!d.edit) {
      body = (programs.length ? programs.map((p) => `<div class="item"><span>${esc(p.name)} · ${p.steps.length} Stufen · ${fmtTime(p.total_s)}</span><span><button data-act="edit" data-id="${esc(p.id)}">Bearbeiten</button> <button data-act="del" data-id="${esc(p.id)}">${d.del === p.id ? "Wirklich löschen?" : "Löschen"}</button></span></div>`).join("") : `<div class="item">Noch keine Programme.</div>`)
        + `<div class="err">${esc(d.err)}</div><div class="acts"><button data-act="close">Schließen</button><button data-act="new">Neues Programm</button></div>`;
    } else {
      const e = d.edit;
      body = `<label>Name<input data-f="name" maxlength="30" value="${esc(e.name)}"></label>`
        + e.steps.map((s, i) => `<div class="line"><label>Stufe ${i + 1}: Minuten<input data-f="minutes" data-i="${i}" type="number" min="0.1" step="any" value="${esc(s.minutes)}"></label><label>Watt<input data-f="power" data-i="${i}" type="number" min="0" max="1000" step="1" value="${esc(s.power_w)}"></label><button data-act="rmstep" data-i="${i}" ${e.steps.length < 2 ? "disabled" : ""}>–</button></div>`).join("")
        + `<button data-act="addstep">+ Stufe</button><div class="err">${esc(d.err)}</div><div class="acts"><button data-act="cancel">Abbrechen</button><button data-act="save">Speichern</button></div>`;
    }
    d.el.innerHTML = `<div class="tabs"><button data-act="tab" data-tab="goal" class="${d.tab === "goal" ? "on" : ""}">Ziel</button><button data-act="tab" data-tab="programs" class="${d.tab === "programs" ? "on" : ""}">Programme</button></div>${body}`;
  }

  _dlgInput(e) {
    const d = this._dlg, t = e.target, f = t.dataset?.f; if (!d || !f) return;
    if (f === "value") d.value = t.value;
    else if (f === "name" && d.edit) d.edit.name = t.value;
    else if (f === "minutes" && d.edit) d.edit.steps[+t.dataset.i].minutes = t.value;
    else if (f === "power" && d.edit) d.edit.steps[+t.dataset.i].power_w = t.value;
  }

  _dlgChange(e) {
    const d = this._dlg, t = e.target, f = t.dataset?.f; if (!d) return;
    if (f === "type") { d.type = t.value; d.err = ""; this._dlgRender(); }
    else if (f === "program") d.programId = t.value;
  }

  async _dlgClick(e) {
    const d = this._dlg, b = e.target.closest?.("[data-act]"); if (!d || !b) return;
    const act = b.dataset.act, programs = this._goalAttrs().programs ?? [];
    try {
      if (act === "close") { d.el.close(); return; }
      if (act === "tab") { d.tab = b.dataset.tab; d.edit = null; d.err = ""; d.del = null; }
      else if (act === "apply") {
        const data = { type: d.type };
        if (["time", "distance", "calories"].includes(d.type)) { if (!(parseFloat(d.value) > 0)) { d.err = "Bitte einen Wert größer 0 eingeben."; this._dlgRender(); return; } data.value = parseFloat(d.value); }
        if (d.type === "program") { if (!d.programId) { d.err = "Bitte ein Programm wählen."; this._dlgRender(); return; } data.program = d.programId; }
        await this._hass.callService(DOMAIN, "set_goal", data); d.el.close(); return;
      }
      else if (act === "new") d.edit = { id: null, name: "", steps: [{ minutes: 3, power_w: 60 }] };
      else if (act === "edit") { const p = programs.find((x) => x.id === b.dataset.id); if (p) d.edit = { id: p.id, name: p.name, steps: p.steps.map((s) => ({ minutes: +(s.duration_s / 60).toFixed(2), power_w: s.power_w })) }; }
      else if (act === "del") {
        if (d.del !== b.dataset.id) d.del = b.dataset.id;
        else { await this._hass.callService(DOMAIN, "delete_program", { program: b.dataset.id }); d.del = null; }
      }
      else if (act === "addstep") { const l = d.edit.steps[d.edit.steps.length - 1]; d.edit.steps.push({ minutes: l?.minutes ?? 3, power_w: l?.power_w ?? 60 }); }
      else if (act === "rmstep") d.edit.steps.splice(+b.dataset.i, 1);
      else if (act === "cancel") { d.edit = null; d.err = ""; }
      else if (act === "save") {
        const ed = d.edit, steps = ed.steps.map((s) => ({ minutes: parseFloat(s.minutes), power_w: parseFloat(s.power_w) }));
        if (!ed.name.trim()) { d.err = "Bitte einen Namen eingeben."; this._dlgRender(); return; }
        if (steps.some((s) => !(s.minutes > 0) || !(s.power_w >= 0))) { d.err = "Jede Stufe braucht Minuten größer 0 und Watt."; this._dlgRender(); return; }
        await this._hass.callService(DOMAIN, "save_program", { name: ed.name.trim(), steps, ...(ed.id ? { program: ed.id } : {}) });
        d.edit = null; d.err = "";
      }
      d.err = d.err && act === "tab" ? "" : d.err;
    } catch (err) { d.err = String(err?.message ?? err); }
    this._dlgRender();
    if (act === "save" || act === "del" || act === "edit") setTimeout(() => this._dlgRender(), 600); /* Attribute kommen kurz verzögert */
  }

  /* ---- Dialoge: Trainings und Benutzer ---- */
  async _svc(service, data = {}, resp = false) {
    const r = await this._hass.callWS({ type: "call_service", domain: DOMAIN, service, service_data: data, return_response: resp });
    return r?.response ?? r;
  }

  _ftp() {
    return num(this._s("power_zone")?.attributes?.ftp_w) ?? num(this._s("user")?.attributes?.ftp_w);
  }

  async _reload(btn) {
    const c = this._config, st = this._s("training_state")?.state;
    if ((st === "Läuft" || st === "Countdown") && !btn.classList.contains("armed")) {
      btn.classList.add("armed"); btn.textContent = "Training läuft – sicher? Noch einmal klicken";
      clearTimeout(this._rlT); this._rlT = setTimeout(() => { btn.classList.remove("armed"); btn.textContent = "⟳"; }, 5000);
      return;
    }
    clearTimeout(this._rlT); btn.classList.remove("armed"); btn.textContent = "⟳"; btn.classList.add("spin");
    try {
      await this._hass.callService("homeassistant", "reload_config_entry", { entity_id: c.connection });
    } catch (err) {
      const cn = this._card.querySelector(".conn"); if (cn) cn.textContent = "Neuladen fehlgeschlagen: " + String(err?.message ?? err);
    }
    setTimeout(() => btn.classList.remove("spin"), 4000);
  }

  /* ---- Kacheln: Reihenfolge und Drag & Drop ---- */
  _applyWide() {
    const t = this._card.querySelector(".tiles"); if (!t) return;
    const list = [...t.children]; list.forEach((x) => x.classList.remove("wide"));
    if (list.length % 2 === 1) list[list.length - 1].classList.add("wide");
  }

  _applyOrder() {
    const t = this._card.querySelector(".tiles"); if (!t) return;
    let order = this._s("user")?.attributes?.tile_order;
    if (!Array.isArray(order) || !order.length) { order = []; try { order = JSON.parse(localStorage.getItem("ha-heimtrainer-order") || "[]"); } catch { /* ignorieren */ } }
    this._ordSig = JSON.stringify(this._s("user")?.attributes?.tile_order ?? null);
    const idx = (el) => { const i = order.indexOf(el.dataset.k); return i < 0 ? 999 : i; };
    [...t.children].map((el, i) => [el, i]).sort((a, b) => idx(a[0]) - idx(b[0]) || a[1] - b[1]).forEach(([el]) => t.appendChild(el));
    this._applyWide(); this._layoutTiles();
  }

  _initDrag() {
    const t = this._card.querySelector(".tiles"); if (!t) return;
    t.addEventListener("pointerdown", (e) => {
      const grip = e.target.closest?.(".grip"), tile = grip?.closest(".tile"); if (!tile || e.button > 0) return; /* Ziehen nur am Griff */
      const st = { tile, x: e.clientX, y: e.clientY, on: false, id: e.pointerId, timer: null };
      const begin = () => { st.on = true; tile.classList.add("dragging"); };
      const touch = e.pointerType === "touch";
      if (touch) begin(); /* Griff hat touch-action: none, Ziehen beginnt sofort */
      const move = (ev) => {
        if (ev.pointerId !== st.id) return;
        if (!st.on) {
          if (Math.hypot(ev.clientX - st.x, ev.clientY - st.y) < 8) return;
          begin();
        }
        ev.preventDefault();
        const el = this.shadowRoot.elementFromPoint(ev.clientX, ev.clientY)?.closest?.(".tile");
        if (el && el !== tile && el.parentElement === t) {
          const before = tile.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING;
          t.insertBefore(tile, before ? el : el.nextSibling); this._applyWide(); this._layoutTiles();
        }
      };
      const stop = (ev) => {
        if (ev.pointerId !== st.id) return;
        if (st.on) {
          const order = [...t.children].map((x) => x.dataset.k);
          this._ordSig = JSON.stringify(order);
          this._svc("set_tile_order", { order }).catch(() => { try { localStorage.setItem("ha-heimtrainer-order", JSON.stringify(order)); } catch { /* ignorieren */ } });
        }
        cleanup();
      };
      const block = (ev) => { if (st.on && ev.cancelable) ev.preventDefault(); };
      const cleanup = () => {
        clearTimeout(st.timer); tile.classList.remove("dragging");
        window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", stop);
        window.removeEventListener("pointercancel", stop); window.removeEventListener("touchmove", block);
      };
      window.addEventListener("pointermove", move); window.addEventListener("pointerup", stop);
      window.addEventListener("pointercancel", stop); window.addEventListener("touchmove", block, { passive: false });
    });
  }

  /* ---- Gauge-Skala: Höchstwerte des aktiven Benutzers aus der Historie + 10 % ---- */
  async _maybeLoadMaxima() {
    if (this._config.gauge_auto === false || !this._hass) return;
    const a = this._s("user")?.attributes ?? {}, sig = `${a.user_id ?? "Gast"}|${a.training_count ?? ""}`;
    if (this._gmaxSig === sig || this._gmaxBusy) return;
    this._gmaxBusy = true; this._gmaxSig = sig;
    try {
      const r = await this._svc("list_users", {}, true);
      const m = a.user_id ? r.users?.find((u) => u.id === a.user_id)?.maxima : r.guest_maxima;
      const up = (v) => (v > 0 ? Math.ceil(v * 1.1) : null);
      this._gmax = m ? { speed: up(m.max_speed_kmh), cadence: up(m.max_cadence_rpm), power: up(m.max_power_w) } : null;
    } catch { this._gmax = null; this._gmaxSig = ""; }
    this._gmaxBusy = false; this._updateGauges();
  }

  /* ---- Gauges (Dreiviertelkreis) ---- */
  _updateGauges() {
    const c = this._config, q = (sel) => this._card.querySelector(sel);
    const g = c.gauge_auto !== false ? this._gmax : null;
    const maxes = { speed: g?.speed || num(c.gauge_speed_max) || 40, cadence: g?.cadence || num(c.gauge_cadence_max) || 120, power: g?.power || num(c.gauge_power_max) || 300 };
    const ftp = this._ftp();
    for (const k of ["speed", "cadence", "power"]) {
      const tile = q(`.tile.g[data-k="${k}"]`); if (!tile) continue;
      const v = num(this._s(k)?.state), mx = maxes[k], frac = v === null ? 0 : Math.max(0, Math.min(1, v / mx));
      const arc = tile.querySelector(".gval");
      arc.setAttribute("stroke-dasharray", `${(frac * 100).toFixed(2)} 100`); arc.style.opacity = frac > 0 ? "" : "0";
      const sh = tile.querySelector(".gsh"); if (sh) { sh.setAttribute("stroke-dasharray", `${(frac * 100).toFixed(2)} 100`); sh.style.opacity = frac > 0 ? "" : "0"; }
      let col = k === "speed" ? c.speed_color : k === "power" ? c.power_color : "";
      if (k === "power" && ftp > 0) {
        if (v !== null) col = ZONE_COLORS[zoneOf(v, ftp)];
        const arcD = this._effStyle() === "morph-metal" ? ARC_M : ARC_S, sig = ftp + "/" + mx + "/" + arcD, gz = tile.querySelector(".gz");
        if (gz.dataset.sig !== sig) {
          gz.dataset.sig = sig;
          gz.innerHTML = ZONE_COLORS.map((zc, j) => {
            const lo = j === 0 ? 0 : (ZONE_LIMITS[j - 1] * ftp) / 100, hi = j < ZONE_LIMITS.length ? (ZONE_LIMITS[j] * ftp) / 100 : mx;
            const a = Math.min(lo, mx) / mx * 100, b = Math.min(hi, mx) / mx * 100; if (b - a <= 0) return "";
            return `<path d="${arcD}" pathLength="100" stroke="${zc}" stroke-dasharray="${(b - a).toFixed(2)} 200" stroke-dashoffset="${(-a).toFixed(2)}"/>`;
          }).join("");
        }
      }
      if (col) { arc.style.stroke = col; arc.style.color = col; } else { arc.style.stroke = ""; arc.style.color = ""; }
      if (k === "power") { const on = ftp > 0 && v !== null && v > 0; tile.classList.toggle("zglow", on); if (on) tile.style.setProperty("--zc", col); const zl = tile.querySelector(".gzl"); if (zl) { zl.textContent = on ? "Z" + (zoneOf(v, ftp) + 1) : ""; zl.style.fill = on ? col : ""; } }
    }
  }

  _activeUserRef() {
    const a = this._s("user")?.attributes ?? {};
    return a.user_id ?? "Gast";
  }

  _open2(kind) {
    if (this._dlg2?.el?.isConnected) return;
    const el = document.createElement("dialog"); el.className = "dlg"; el.dataset.style = this._effStyle();
    this.shadowRoot.append(el);
    el.addEventListener("change", (e) => this._d2Change(e));
    this._dlg2 = { el, kind, busy: true, err: "", items: [], users: null, detail: null, del: null, form: null, period: null };
    el.addEventListener("click", (e) => this._d2Click(e));
    el.addEventListener("input", (e) => this._d2Input(e));
    el.addEventListener("close", () => { el.remove(); this._dlg2 = null; });
    this._d2Render();
    try { el.showModal(); } catch { el.setAttribute("open", ""); }
    this._d2Load();
  }

  async _d2Load() {
    const d = this._dlg2; if (!d) return;
    d.busy = true; d.err = ""; this._d2Render();
    try {
      if (d.kind === "trainings") d.items = (await this._svc("list_trainings", { user: this._activeUserRef(), limit: 500 }, true)).trainings ?? [];
      else if (d.kind === "users") d.users = await this._svc("list_users", {}, true);
    } catch (err) { d.err = String(err?.message ?? err); }
    d.busy = false; this._d2Render();
  }

  _d2Stats(items) {
    const now = Date.now(), DAY = 864e5;
    const agg = (list) => {
      const n = list.length, sec = list.reduce((a, t) => a + (t.duration_s || 0), 0), km = list.reduce((a, t) => a + (t.distance_m || 0), 0) / 1000, kcal = list.reduce((a, t) => a + (t.kcal || 0), 0);
      const pw = list.filter((t) => t.avg_power_w != null), pws = pw.reduce((a, t) => a + t.duration_s, 0);
      return { n, sec, km, kcal, w: pws ? pw.reduce((a, t) => a + t.avg_power_w * t.duration_s, 0) / pws : null };
    };
    const inRange = (a, b) => items.filter((t) => { const ms = Date.parse(t.start); return ms >= a && ms < b; });
    const mk = (days) => ({ cur: agg(inRange(now - days * DAY, now + 1)), prev: agg(inRange(now - 2 * days * DAY, now - days * DAY)) });
    return { d7: mk(7), d30: mk(30), all: { cur: agg(items), prev: null } };
  }

  _d2Delta(cur, prev) {
    if (!prev || !(prev > 0)) return "";
    const p = Math.round((cur / prev - 1) * 100);
    return `<small style="color:${p >= 0 ? "var(--success-color,#43a047)" : "var(--error-color,#db4437)"}"> ${p >= 0 ? "+" : ""}${p} %</small>`;
  }

  _miniChart(samples, ftp) {
    const pts = samples.map((r) => ({ t: parseFloat(r.zeit_s), p: parseFloat(r.leistung_w), v: parseFloat(r.geschwindigkeit_kmh) })).filter((r) => Number.isFinite(r.t) && Number.isFinite(r.p));
    if (pts.length && pts[0].t > 0) pts.unshift({ t: 0, p: 0, v: 0 }); /* Verlauf beginnt im Ursprung (erstes Messpaket kommt erst nach dem Abtastintervall) */
    if (pts.length < 2) return `<div class="err" style="color:var(--secondary-text-color)">Kein Verlauf gespeichert.</div>`;
    const W = 480, H = 170, l = 34, r = 8, t = 10, b = 20, pw = W - l - r, ph = H - t - b;
    const tmax = Math.max(...pts.map((x) => x.t)) || 1, step = (m) => (m <= 100 ? 20 : m <= 200 ? 40 : 100), pm0 = Math.max(50, ...pts.map((x) => x.p)), pm = Math.ceil(pm0 / step(pm0)) * step(pm0);
    const X = (s) => l + (s / tmax) * pw, Y = (v) => t + ph - (v / pm) * ph;
    let o = "";
    for (let i = 0; i <= 4; i++) { const y = t + (ph * i) / 4; o += `<line x1="${l}" x2="${W - r}" y1="${y}" y2="${y}" stroke="rgba(127,127,127,.3)"/><text x="${l - 4}" y="${y + 4}" text-anchor="end" font-size="10" fill="#2196f3">${Math.round(pm * (1 - i / 4))}</text>`; }
    for (let i = 0; i <= 4; i++) o += `<text x="${l + (pw * i) / 4}" y="${H - 5}" text-anchor="${i === 0 ? "start" : i === 4 ? "end" : "middle"}" font-size="10" fill="#999">${fmtTime((tmax * i) / 4)}</text>`;
    const P = pts.map((x) => [X(x.t), Y(x.p)]), S = curveSegs(P);
    if (ftp > 0) for (let i = 1; i < pts.length; i++) {
      const avg = (pts[i - 1].p + pts[i].p) / 2; if (avg <= 0) continue;
      o += `<path d="${areaD(P, S, i - 1, t + ph)}" fill="${ZONE_COLORS[zoneOf(avg, ftp)]}" fill-opacity="0.35"/>`;
    }
    if (ftp > 0) o += zoneLabels(pts.map((x) => X(x.t)), pts.map((x) => x.p), ftp, t + ph);
    o += `<path d="${curveD(P, S)}" fill="none" stroke="#2196f3" stroke-width="2" stroke-linejoin="round"/>`;
    return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block">${o}</svg>`;
  }

  _fmtDate(iso) {
    const dt = new Date(iso); return Number.isNaN(dt.getTime()) ? iso : dt.toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" });
  }

  _d2Render() {
    const d = this._dlg2; if (!d) return;
    const tabs = `<div class="tabs"><button data-act="tab" data-tab="trainings" class="${d.kind === "trainings" ? "on" : ""}">Trainings</button><button data-act="tab" data-tab="users" class="${d.kind === "users" ? "on" : ""}">Benutzer</button><button data-act="tab" data-tab="display" class="${d.kind === "display" ? "on" : ""}">Darstellung</button></div>`;
    const err = `<div class="err">${esc(d.err)}</div>`;
    let body = "";
    if (d.busy) body = `<div class="item">Lade …</div>`;
    else if (d.kind === "trainings") {
      if (d.detail) {
        const t = d.detail.rec, ftp = this._ftp();
        body = `<div class="item"><span><b>${esc(this._fmtDate(t.start))}</b> · ${esc(t.user_name ?? "")}</span></div>`
          + this._miniChart(d.detail.samples, ftp)
          + `<div class="item"><span>Dauer ${fmtTime(t.duration_s)} · ${(t.distance_m / 1000).toFixed(2)} km · ${t.kcal ?? "–"} kcal</span></div>`
          + `<div class="item"><span>Ø ${t.avg_power_w ?? "–"} W · max ${t.max_power_w ?? "–"} W · Ø ${t.avg_speed_kmh} km/h · Ø ${t.avg_cadence_rpm ?? "–"} U/min</span></div>`
          + (t.goal ? `<div class="item"><span>Ziel ${esc(GOAL_NAMES[t.goal.goal_type] ?? t.goal.goal_type)}${t.goal.program_name ? " „" + esc(t.goal.program_name) + "“" : ""}${t.goal.target != null ? ": " + esc(t.goal.current ?? "–") + " von " + esc(t.goal.target) + " " + esc(t.goal.unit ?? "") : ""} · ${t.goal.reached ? "✓ erreicht" : "nicht erreicht"}</span></div>` : "")
          + err + `<div class="acts"><button data-act="back">Zurück</button><button data-act="deltr" data-id="${esc(t.id)}">${d.del === t.id ? "Wirklich löschen?" : "Löschen"}</button></div>`;
      } else {
        const st = this._d2Stats(d.items), cell = (k, f) => ["d7", "d30", "all"].map((p) => `<td>${f(st[p].cur)}${st[p].prev ? this._d2Delta(st[p].cur[k] ?? 0, st[p].prev[k]) : ""}</td>`).join("");
        const rows = [["Trainings", "n", (c) => c.n], ["Zeit", "sec", (c) => fmtTime(c.sec)], ["Strecke", "km", (c) => c.km.toFixed(1) + " km"], ["Kalorien", "kcal", (c) => Math.round(c.kcal) + " kcal"], ["Ø Leistung", "w", (c) => (c.w != null ? Math.round(c.w) + " W" : "–")]];
        body = `<table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:10px"><tr style="color:var(--secondary-text-color);text-align:left"><th></th><th>7 Tage</th><th>30 Tage</th><th>Gesamt</th></tr>${rows.map(([l, k, f]) => `<tr><td style="padding:3px 0;color:var(--secondary-text-color)">${l}</td>${cell(k, f)}</tr>`).join("")}</table>`
          + `<div style="max-height:40vh;overflow:auto">` + (d.items.length ? d.items.map((t) => `<div class="item" style="cursor:pointer" data-act="open" data-id="${esc(t.id)}"><span>${esc(this._fmtDate(t.start))} · ${fmtTime(t.duration_s)} · ${(t.distance_m / 1000).toFixed(2)} km · ${t.kcal ?? "–"} kcal${t.avg_power_w != null ? " · Ø " + t.avg_power_w + " W" : ""}</span><span>›</span></div>`).join("") : `<div class="item">Noch keine Trainings für ${esc(this._s("user")?.state ?? "diesen Benutzer")}.</div>`) + `</div>`
          + err + `<div class="acts"><button data-act="close">Schließen</button></div>`;
      }
    } else if (d.kind === "display") {
      const cur = this._s("user")?.attributes?.display?.style ?? "", opt = (v, l) => `<option value="${v}" ${cur === v ? "selected" : ""}>${l}</option>`;
      body = `<label>Stil<select data-f="style">${opt("", "Vorgabe der Karte (" + (this._config.style === "morph-metal" ? "Morph-Metall" : "Standard") + ")")}${opt("standard", "Standard (Home-Assistant-Design)")}${opt("morph-metal", "Morph-Metall")}</select></label>`
        + `<label style="flex-direction:row;align-items:center;gap:8px;font-size:14px;color:var(--primary-text-color)"><input type="checkbox" data-f="big_clock" style="width:auto" ${this._bigClock() ? "checked" : ""}>Uhr groß (statt in der Kopfleiste)</label>`
        + `<label>Layout<select data-f="layout">${LAYOUTS.map(([v, l]) => `<option value="${v}" ${this._effLayout() === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>`
        + `<div class="item" style="color:var(--secondary-text-color)">Die Auswahl gilt für ${esc(this._s("user")?.state ?? "diesen Benutzer")} auf allen Geräten.</div>`
        + err + `<div class="acts"><button data-act="close">Schließen</button></div>`;
    } else {
      const f = d.form;
      if (f) {
        const fld = (k, l, type = "text", extra = "") => `<label>${l}<input data-f="${k}" type="${type}" ${extra} value="${esc(f[k] ?? "")}"></label>`;
        body = fld("name", "Name", "text", 'maxlength="30"')
          + `<label>Geschlecht<select data-f="gender">${["", "männlich", "weiblich", "divers"].map((g) => `<option value="${g}" ${f.gender === g ? "selected" : ""}>${g || "– keine Angabe –"}</option>`).join("")}</select></label>`
          + `<div class="line">${fld("height_cm", "Größe (cm)", "number", 'min="50" max="250" step="1"')}${fld("weight_kg", "Gewicht (kg)", "number", 'min="20" max="300" step="0.1"')}</div>`
          + `<div class="line">${fld("birth_year", "Geburtsjahr", "number", 'min="1900" step="1"')}${fld("ftp_w", "Richtwert FTP (W)", "number", 'min="30" max="600" step="1"')}</div>`
          + err + `<div class="acts"><button data-act="cancelform">Abbrechen</button><button data-act="saveform">Speichern</button></div>`;
      } else {
        const u = d.users ?? { users: [] };
        body = `<div class="item"><span>Gast ${u.guest_active ? "<b>(aktiv)</b>" : ""} · ${u.guest_trainings ?? 0} Trainings</span><span>${u.guest_active ? "" : `<button data-act="pick" data-id="">Wählen</button>`}</span></div>`
          + u.users.map((x) => `<div class="item"><span>${esc(x.name)} ${x.active ? "<b>(aktiv)</b>" : ""} · ${x.trainings} Trainings${x.ftp_w ? " · FTP " + x.ftp_w + " W" : ""}</span><span>${x.active ? "" : `<button data-act="pick" data-id="${esc(x.id)}">Wählen</button> `}<button data-act="edituser" data-id="${esc(x.id)}">Ändern</button> <button data-act="deluser" data-id="${esc(x.id)}">${d.del === x.id ? "Wirklich löschen?" : "Löschen"}</button></span></div>`).join("")
          + err + `<div class="acts"><button data-act="close">Schließen</button><button data-act="newuser">Neu anlegen</button></div>`;
      }
    }
    d.el.innerHTML = tabs + body;
  }

  async _d2Change(e) {
    const d = this._dlg2, f = e.target.dataset?.f; if (!d || (f !== "style" && f !== "big_clock" && f !== "layout")) return;
    if (f === "layout") {
      try {
        const v = LAYOUTS.some(([k]) => k === e.target.value) ? e.target.value : "standard";
        this._layoutNow = v; this._applyStyle();
        await this._svc("set_display", { layout: v === "standard" ? "" : v });
      } catch (err) { d.err = String(err?.message ?? err); this._d2Render(); }
      return;
    }
    if (f === "big_clock") {
      try {
        this._clockNow = e.target.checked; this._applyClock();
        await this._svc("set_display", { big_clock: e.target.checked ? "1" : "" });
      } catch (err) { d.err = String(err?.message ?? err); this._d2Render(); }
      return;
    }
    try {
      this._styleNow = e.target.value; this._applyStyle();
      await this._svc("set_display", { style: e.target.value });
    } catch (err) { d.err = String(err?.message ?? err); this._d2Render(); }
  }

  _bigClock() {
    const v = this._clockNow !== undefined ? this._clockNow : !!this._s("user")?.attributes?.display?.big_clock;
    return !!v;
  }

  _applyClock() {
    const on = this._bigClock();
    this._card.querySelector(".time")?.classList.toggle("two", on);
    const c = this._card.querySelector(".tcell.clk"); if (c) c.hidden = !on;
    this._tickClock();
  }

  _applyView() {
    const compact = this._effLayout() !== "standard";
    const chart = compact && !!this._cview;
    this._card.dataset.view = chart ? "chart" : "tiles";
    const b = this._card.querySelector(".vbtn"); if (b) b.textContent = chart ? "Kacheln anzeigen" : "Diagramm anzeigen";
    this._layoutTiles();
  }

  _layoutTiles() {
    const t = this._card?.querySelector(".tiles"); if (!t) return;
    const kids = [...t.children]; kids.forEach((k) => { k.style.gridColumn = ""; k.style.gridRow = ""; delete k.dataset.role; });
    const lay = this._effLayout();
    if (lay === "standard") { t.style.gridTemplateColumns = ""; t.style.gridTemplateRows = ""; return; }
    if (lay === "cockpit") {
      const gs = kids.filter((k) => k.classList.contains("g")), ls = kids.filter((k) => !k.classList.contains("g")), nl = ls.length;
      const narrow = t.clientWidth < 560; t.style.gridTemplateRows = ""; t.classList.toggle("noins", nl === 0);
      const [mid, left, right] = gs;
      if (narrow) {
        const n2 = Math.max(nl, 1);
        t.style.gridTemplateColumns = `repeat(${2 * n2}, minmax(0, 1fr))`;
        if (mid) { mid.dataset.role = "main"; mid.style.gridColumn = "1 / -1"; mid.style.gridRow = "1"; }
        if (left) { left.dataset.role = "side"; left.style.gridColumn = `1 / ${n2 + 1}`; left.style.gridRow = "2"; }
        if (right) { right.dataset.role = "side"; right.style.gridColumn = `${n2 + 1} / -1`; right.style.gridRow = "2"; }
        ls.forEach((k, i) => { k.style.gridColumn = `${1 + 2 * i} / span 2`; k.style.gridRow = "3"; k.dataset.role = "row"; k.dataset.i = i; });
        t.style.setProperty("--ic", "1 / -1"); t.style.setProperty("--ir", "3");
      } else {
        t.style.gridTemplateColumns = nl ? `minmax(0, 1.1fr) repeat(${nl}, minmax(0, ${(1.8 / nl).toFixed(3)}fr)) minmax(0, 1.1fr)` : "minmax(0, 1.1fr) minmax(0, 1.8fr) minmax(0, 1.1fr)";
        const mc = nl ? `2 / ${2 + nl}` : "2", rc = String((nl || 1) + 2), sr = nl ? "1 / 3" : "1";
        if (mid) { mid.dataset.role = "main"; mid.style.gridColumn = mc; mid.style.gridRow = "1"; }
        if (left) { left.dataset.role = "side"; left.style.gridColumn = "1"; left.style.gridRow = sr; }
        if (right) { right.dataset.role = "side"; right.style.gridColumn = rc; right.style.gridRow = sr; }
        ls.forEach((k, i) => { k.style.gridColumn = String(2 + i); k.style.gridRow = "2"; k.dataset.role = "row"; k.dataset.i = i; });
        t.style.setProperty("--ic", mc); t.style.setProperty("--ir", "2");
      }
      return;
    }
    const W = t.clientWidth, H = t.clientHeight, n = kids.length; if (!W || !H || !n) return;
    let best = null;
    for (let c = 1; c <= n; c++) {
      const r = Math.ceil(n / c), ratio = (W / c) / (H / r);
      const score = Math.abs(Math.log(ratio / 1.1)) + (c * r - n) * 0.04;
      if (!best || score < best.score) best = { c, r, score };
    }
    t.style.gridTemplateColumns = `repeat(${best.c}, 1fr)`; t.style.gridTemplateRows = `repeat(${best.r}, 1fr)`;
    const empty = best.c * best.r - n; if (empty > 0) kids[n - 1].style.gridColumn = `span ${empty + 1}`;
  }

  _effLayout() {
    const v = this._layoutNow !== undefined ? this._layoutNow : this._s("user")?.attributes?.display?.layout;
    return LAYOUTS.some(([k]) => k === v) ? v : "standard";
  }

  _effStyle() {
    const own = this._styleNow !== undefined ? this._styleNow : this._s("user")?.attributes?.display?.style;
    return own || this._config.style || "standard";
  }

  _applyStyle() {
    const st = this._effStyle(); this._card.dataset.style = st; this._card.dataset.layout = this._effLayout(); this._applyView(); this._drawChart?.();
    const mo = st === "morph-metal";
    for (const sv of this._card.querySelectorAll(".tile.g svg")) { sv.setAttribute("viewBox", mo ? "4 4 112 112" : "0 0 120 96"); sv.querySelector(".gzl")?.setAttribute("y", mo ? "101" : "93"); sv.querySelectorAll(".gtrack,.gin,.gval").forEach((pp) => pp.setAttribute("d", mo ? ARC_M : ARC_S)); }
    try { this._updateGauges(); } catch {}
    for (const d of [this._dlg?.el, this._dlg2?.el]) if (d) d.dataset.style = st;
  }

  _d2Input(e) {
    const d = this._dlg2, f = e.target.dataset?.f; if (d?.form && f) d.form[f] = e.target.value;
  }

  async _d2Click(e) {
    const d = this._dlg2, b = e.target.closest?.("[data-act]"); if (!d || !b) return;
    const act = b.dataset.act, id = b.dataset.id;
    try {
      if (act === "close") { d.el.close(); return; }
      if (act === "tab") { d.kind = b.dataset.tab; d.detail = null; d.form = null; d.del = null; await this._d2Load(); return; }
      if (act === "open") { d.busy = true; this._d2Render(); const r = await this._svc("get_training", { id }, true); d.detail = { rec: r.training, samples: r.samples ?? [] }; d.busy = false; }
      else if (act === "back") { d.detail = null; d.del = null; d.err = ""; }
      else if (act === "deltr") {
        if (d.del !== id) d.del = id;
        else { await this._svc("delete_training", { id }); d.detail = null; d.del = null; await this._d2Load(); return; }
      }
      else if (act === "pick") { await this._svc("set_active_user", { user: id || "Gast" }); await this._d2Load(); return; }
      else if (act === "newuser") d.form = { id: null, name: "", gender: "", height_cm: "", weight_kg: "", birth_year: "", ftp_w: "" };
      else if (act === "edituser") { const u = d.users.users.find((x) => x.id === id); if (u) d.form = { ...u, gender: u.gender ?? "", height_cm: u.height_cm ?? "", weight_kg: u.weight_kg ?? "", birth_year: u.birth_year ?? "", ftp_w: u.ftp_w ?? "" }; }
      else if (act === "cancelform") { d.form = null; d.err = ""; }
      else if (act === "saveform") {
        const f = d.form; if (!f.name.trim()) { d.err = "Bitte einen Namen eingeben."; this._d2Render(); return; }
        const data = { name: f.name.trim(), gender: f.gender || "", height_cm: f.height_cm === "" ? "" : parseFloat(f.height_cm), weight_kg: f.weight_kg === "" ? "" : parseFloat(f.weight_kg), birth_year: f.birth_year === "" ? "" : parseInt(f.birth_year, 10), ftp_w: f.ftp_w === "" ? "" : parseFloat(f.ftp_w) };
        if (f.id) await this._svc("update_user", { user: f.id, ...data }); else await this._svc("create_user", data);
        d.form = null; d.err = ""; await this._d2Load(); return;
      }
      else if (act === "deluser") {
        if (d.del !== id) d.del = id;
        else { await this._svc("delete_user", { user: id }); d.del = null; await this._d2Load(); return; }
      }
      d.err = "";
    } catch (err) { d.err = String(err?.message ?? err); d.busy = false; }
    this._d2Render();
  }

  _maybeLoadHistory(running) {
    if (!this._config.show_chart) return;
    const now = Date.now();
    const state = this._s("training_state")?.state;
    const age = now - this._histAt;
    const due = running ? age > 5000 : (age > 60000 || this._lastState !== state);
    this._lastState = state;
    if (due && !this._loading) this._loadHistory(running);
    else this._drawChart();
  }

  async _loadHistory(running) {
    const c = this._config, h = this._hass;
    const ids = [c.speed, c.power, c.cadence, c.calories, c.resistance].filter(Boolean);
    if (!h || !ids.length) return;
    this._loading = true;
    try {
      const sec = toSeconds(this._s("training_time")) ?? 0;
      const upd = this._s("training_state")?.last_changed ?? this._s("training_time")?.last_updated;
      const at = this._s("training_state")?.attributes ?? {};
      const ts = at.training_start ? Date.parse(at.training_start) : NaN, te = at.training_end ? Date.parse(at.training_end) : NaN;
      const endMs = running ? Date.now() : (Number.isFinite(te) ? te : (upd ? new Date(upd).getTime() : Date.now()));
      const maxMs = c.history_hours * 3600e3;
      const startMs = Math.max(Number.isFinite(ts) ? ts : endMs - (sec > 0 ? sec : 60) * 1000, endMs - maxMs);
      const res = await h.callWS({ type: "history/history_during_period", start_time: new Date(startMs).toISOString(), end_time: new Date(endMs + 1000).toISOString(),
        entity_ids: ids, minimal_response: true, no_attributes: true, significant_changes_only: false });
      const series = {};
      for (const id of ids) {
        series[id] = (res?.[id] ?? []).map((p) => ({ t: (p.lu ?? p.last_updated ?? p.last_changed) ? (typeof (p.lu ?? 0) === "number" && p.lu ? p.lu * 1000 : new Date(p.last_updated ?? p.last_changed).getTime()) : startMs, v: num(p.s ?? p.state) })).filter((p) => p.v !== null);
      }
      this._hist = { series, startMs, endMs };
      this._histAt = Date.now();
    } catch (e) { this._hist = null; }
    this._loading = false;
    this._drawChart();
  }

  _series() {
    const c = this._config, h = this._hass;
    return [
      { key: "power", label: tr(h, "Power"), unit: "W", color: c.power_color, id: c.power, side: "r", min: 50 },
      { key: "cadence", label: tr(h, "Cadence"), unit: "U/min", color: c.cadence_color, id: c.cadence, side: "l", min: 40 },
      { key: "calories", label: tr(h, "Calories"), unit: "kcal", color: c.calories_color, id: c.calories, side: "r", min: 10 },
      { key: "resistance", label: tr(h, "Resistance"), unit: "", color: c.resistance_color, id: c.resistance, side: "r", min: 10 },
      { key: "speed", label: tr(h, "Speed"), unit: "km/h", color: c.speed_color, id: c.speed, side: "r", min: 10 },
    ].filter((x) => x.id);
  }

  _toggle(key) {
    if (this._hidden.has(key)) this._hidden.delete(key); else this._hidden.add(key);
    try { localStorage.setItem("ha-heimtrainer-hidden2", JSON.stringify([...this._hidden])); } catch { /* ignorieren */ }
    this._drawChart();
  }

  _drawChart() {
    const box = this._chartEl; if (!box) return;
    const svg = box.querySelector("svg"), none = box.querySelector(".none");
    const w = box.clientWidth, h = box.clientHeight;
    const hist = this._hist;
    this._card.querySelectorAll("button.lg").forEach((b) => b.classList.toggle("off", this._hidden.has(b.dataset.k)));
    if (!w || !h) return;
    const all = this._series();
    const data = (x) => hist?.series?.[x.id] ?? [];
    if (!hist || !all.some((x) => data(x).length)) { svg.innerHTML = ""; none.hidden = false; return; }
    none.hidden = true;
    const vis = all.filter((x) => !this._hidden.has(x.key));
    const nR = vis.filter((x) => x.side === "r").length, hasL = vis.some((x) => x.side === "l");
    const m = { l: hasL ? 40 : 8, r: nR ? 8 + 34 * nR : 8, t: 22, b: 24 };
    const pwid = w - m.l - m.r, phei = h - m.t - m.b;
    const t0 = hist.startMs, t1 = Math.max(hist.endMs, t0 + 10000), span = t1 - t0;
    const X = (t) => m.l + ((t - t0) / span) * pwid;
    const maxOf = (arr, min) => { const v = Math.max(min, ...arr.map((p) => p.v)); const step = v <= 20 ? 4 : v <= 40 ? 8 : v <= 100 ? 20 : 40; return Math.ceil(v / step) * step; };
    const text = "var(--secondary-text-color,#999)", grid = "var(--divider-color,rgba(127,127,127,.3))";
    let out = "";
    for (let i = 0; i <= 4; i++) {
      const y = m.t + (phei * i) / 4;
      out += `<line x1="${m.l}" x2="${w - m.r}" y1="${y}" y2="${y}" stroke="${grid}" stroke-width="1"/>`;
    }
    let ri = 0;
    const paths = [], areas = [];
    const ftp = this._ftp();
    const morph = this._effStyle() === "morph-metal";
    for (const x of vis) {
      const arr = data(x), mx = maxOf(arr, x.min); let lineStroke = x.color;
      const Y = (v) => m.t + phei - (v / mx) * phei;
      const ax = x.side === "l" ? m.l - 6 : w - m.r + 6 + 34 * ri;
      const anchor = x.side === "l" ? "end" : "start";
      if (x.side === "r") ri++;
      for (let i = 0; i <= 4; i++) out += `<text x="${ax}" y="${m.t + (phei * i) / 4 + 4}" text-anchor="${anchor}" font-size="11" fill="${x.color}">${Math.round(mx * (1 - i / 4))}</text>`;
      out += `<text x="${ax}" y="11" text-anchor="${anchor}" font-size="10" fill="${x.color}">${x.unit}</text>`;
      if (arr.length) {
        const pts = arr.map((p) => [Math.min(w - m.r, Math.max(m.l, X(p.t))), Y(p.v)]);
        const last = pts[pts.length - 1], ext = last[0] < w - m.r ? [...pts, [w - m.r, last[1]]] : pts;
        const segs = ext.length > 1 ? curveSegs(ext) : [], d = ext.length > 1 ? curveD(ext, segs) : "";
        if (x.key === "power" && ftp > 0 && ext.length > 1) {
          const base = m.t + phei, pw = [...arr.map((p) => p.v), arr[arr.length - 1].v];
          const x0 = ext[0][0], x1 = ext[ext.length - 1][0], sp = Math.max(1, x1 - x0);
          const stops = ext.map((q, i) => `<stop offset="${((q[0] - x0) / sp).toFixed(4)}" stop-color="${ZONE_COLORS[zoneOf(pw[i], ftp)]}"/>`).join("");
          out += `<defs><linearGradient id="zgl" gradientUnits="userSpaceOnUse" x1="${x0}" x2="${x1}" y1="0" y2="0">${stops}</linearGradient></defs>`;
          lineStroke = "url(#zgl)";
          if (morph) {
            out += `<defs><linearGradient id="zgh" gradientUnits="userSpaceOnUse" x1="${x0}" x2="${x1}" y1="0" y2="0">${stops}</linearGradient><linearGradient id="zgv" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${m.t}" y2="${base}"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".55" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity=".18"/></linearGradient><mask id="zgm" maskUnits="userSpaceOnUse" x="0" y="0" width="${w}" height="${h}"><rect x="0" y="0" width="${w}" height="${h}" fill="url(#zgv)"/></mask></defs>`;
            areas.push(`<path d="${d} L ${x1} ${base} L ${x0} ${base} Z" fill="url(#zgh)" mask="url(#zgm)" stroke="none"/>`);
          }
          else for (let i = 1; i < ext.length; i++) {
            const avg = (pw[i - 1] + pw[i]) / 2;
            if (avg <= 0) continue;
            areas.push(`<path d="${areaD(ext, segs, i - 1, base)}" fill="${morph ? `url(#zg${zoneOf(avg, ftp)})` : ZONE_COLORS[zoneOf(avg, ftp)]}" ${morph ? "" : `fill-opacity="0.35"`} stroke="none"/>`);
          }
          areas.push(zoneLabels(ext.map((q) => q[0]), pw, ftp, base));
        }
        paths.push(`<path class="ln" d="${d}" fill="none" stroke="${lineStroke}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`);
      }
    }
    for (let i = 0; i <= 4; i++) {
      const t = t0 + (span * i) / 4, px = X(t);
      out += `<text x="${px}" y="${h - 6}" text-anchor="${i === 0 ? "start" : i === 4 ? "end" : "middle"}" font-size="11" fill="${text}">${fmtTime((t - t0) / 1000)}</text>`;
    }
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    svg.innerHTML = out + areas.join("") + paths.join("");
  }
}

class HaHeimtrainerCardEditor extends HTMLElement {
  setConfig(config) { this._config = { ...DEFAULTS, ...config }; this._render(); }
  set hass(hass) { const first = !this._hass; this._hass = hass; if (this._form) this._form.hass = hass; if (first && this._config) this._render(); }
  _render() {
    if (!this._form) {
      this._form = document.createElement("ha-form");
      this._form.computeLabel = (f) => tr(this._hass, f.label ?? f.name);
      this._form.addEventListener("value-changed", (e) => { e.stopPropagation(); this._change(e.detail.value); });
      this.append(this._form);
    }
    const reg = this._hass?.entities ?? {};
    const own = Object.keys(this._hass?.states ?? {}).filter((i) => i.startsWith("sensor.") && (reg[i]?.platform === DOMAIN || i.startsWith("sensor.indoor_bike")));
    const sel = { entity: { domain: "sensor", integration: DOMAIN, ...(own.length ? { include_entities: own } : {}) } };
    const ent = (label, name) => ({ name, label, selector: sel });
    this._form.computeHelper = (f) => (f.name === "resistance" && !this._hasRes ? tr(this._hass, "Not supported by this trainer") : "");
    this._form.hass = this._hass;
    this._form.schema = [
      { name: "title", label: "Title (optional)", selector: { text: {} } },
      ent("Connection", "connection"), ent("Training state", "training_state"), ent("Countdown", "countdown"), ent("User", "user"),
      ent("Training time", "training_time"), ent("Speed", "speed"), ent("Distance", "distance"), ent("Cadence", "cadence"), ent("Power", "power"), ent("Calories", "calories"), ent("Watt per kg", "watt_per_kg"), ent("Power zone", "power_zone"), ent("Goal", "goal"), this._resField(reg, own),
      { type: "grid", name: "", schema: [
        { name: "history_hours", label: "Chart: hours of history (maximum)", selector: { number: { min: 1, max: 24, mode: "box" } } },
        { name: "speed_color", label: "Speed color", selector: { text: {} } },
        { name: "power_color", label: "Power color", selector: { text: {} } },
        { name: "calories_color", label: "Calories color", selector: { text: {} } },
        { name: "cadence_color", label: "Cadence color", selector: { text: {} } },
        { name: "resistance_color", label: "Resistance color", selector: { text: {} } },
        { name: "style", label: "Style (default)", selector: { select: { mode: "dropdown", options: [{ value: "standard", label: "Standard" }, { value: "morph-metal", label: "Morph metal" }] } } },
        { name: "gauge_auto", label: "Gauge scale from user history (+10 %)", selector: { boolean: {} } },
        { name: "gauge_speed_max", label: "Gauge end: speed (km/h)", selector: { number: { min: 10, max: 100, mode: "box" } } },
        { name: "gauge_cadence_max", label: "Gauge end: cadence (rpm)", selector: { number: { min: 30, max: 250, mode: "box" } } },
        { name: "gauge_power_max", label: "Gauge end: power (W)", selector: { number: { min: 50, max: 2000, mode: "box" } } },
      ] },
      { type: "grid", name: "", schema: [
        { name: "show_header", label: "Show header bar", selector: { boolean: {} } },
        { name: "show_chart", label: "Show chart", selector: { boolean: {} } },
        { name: "show_end_button", label: "Show end button", selector: { boolean: {} } },
      ] },
    ];
    this._form.data = this._config;
  }
  _resField(reg, own) {
    const res = own.filter((i) => /widerstand|resistance/.test(i));
    this._hasRes = res.length > 0;
    return { name: "resistance", label: "Resistance", disabled: !this._hasRes, selector: { entity: { domain: "sensor", ...(res.length ? { include_entities: res } : {}) } } };
  }
  _change(value) {
    const lean = { type: this._config.type };
    for (const [k, v] of Object.entries({ ...this._config, ...value })) if (k !== "type" && v !== "" && v != null && JSON.stringify(v) !== JSON.stringify(DEFAULTS[k])) lean[k] = v;
    this._config = { ...DEFAULTS, ...lean };
    this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: lean }, bubbles: true, composed: true }));
  }
}

if (!customElements.get(TAG)) customElements.define(TAG, HaHeimtrainerCard);
if (!customElements.get(EDITOR)) customElements.define(EDITOR, HaHeimtrainerCardEditor);
window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === TAG)) {
  window.customCards.push({ type: TAG, name: "HA Heimtrainer Card", description: "Live display and history for the indoor_bike_ble integration", preview: false });
}
console.info(`%c ${TAG} %c v${VERSION} `, "background:#ff9800;color:#fff", "background:#222;color:#fff");
})();
