import { css } from "lit";
import { dpiStyles } from "./dpi-detail";
import { networkQualityStyles } from "./network-quality-detail";

/** Shadow-DOM styles of omada-network-card, including its DPI and network-quality sub-views. */
export const omadaNetworkCardStyles = [css`
  :host {
    display: block;
    --bg: linear-gradient(135deg, #08131d, #0b1d2f 42%, #10253a);
    --surface: rgba(9, 20, 34, 0.76);
    --surface-strong: rgba(13, 26, 42, 0.92);
    --border: rgba(146, 196, 255, 0.16);
    --text: #edf4ff;
    --muted: #97aac0;
    --accent: #54d1ff;
    --good: #1eb980;
    --warn: #ffb648;
    --bad: #ff6b7e;
    font-family: "Segoe UI", "Trebuchet MS", sans-serif;
    color: var(--text);
  }
  ha-card {
    overflow: hidden;
    color: var(--text);
    background: var(--bg);
    border: 1px solid rgba(255, 255, 255, 0.06);
    border-radius: 28px;
    box-shadow: 0 24px 56px rgba(0, 0, 0, 0.28);
  }
  .frame {
    aspect-ratio: 16 / 9;
    display: grid;
    grid-template-rows: auto 1fr;
    gap: 1rem;
    padding: 1rem;
    background:
      radial-gradient(circle at top left, rgba(84, 209, 255, 0.18), transparent 28%),
      radial-gradient(circle at 85% 10%, rgba(30, 185, 128, 0.16), transparent 24%);
  }
  .panel {
    border: 1px solid var(--border);
    border-radius: 24px;
    background: var(--surface);
    backdrop-filter: blur(18px);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.04);
  }
  .header, .content, .link-grid, .detail-hero, .chart-stack, .detail-bottom { display: grid; gap: 1rem; }
  .header { grid-template-columns: minmax(160px, 0.45fr) minmax(0, 2.55fr); }
  .content { grid-template-columns: minmax(260px, 0.92fr) minmax(0, 1.7fr) minmax(320px, 1.02fr); min-height: 0; height: 100%; }
  .link-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.75rem; }
  .brand { padding: 0.9rem 1rem; display: grid; place-items: center; min-height: 7rem; }
  .brand-logo { display: flex; align-items: center; justify-content: center; }
  .brand-logo svg { width: clamp(88px, 9vw, 128px); height: auto; }
  .eyebrow, th { color: var(--accent); letter-spacing: 0.1em; text-transform: uppercase; font-size: 0.7rem; font-weight: 600; }
  .site-name { font-size: clamp(1.6rem, 2.6vw, 2.3rem); font-weight: 600; line-height: 1; }
  .site-meta, .row-subtitle, .chip-sub, .detail-sub { color: var(--muted); }
  .header-right, .list-shell, .detail-shell, .table-card { display: grid; gap: 0.75rem; padding: 0.9rem; min-height: 0; min-width: 0; }
  .header-right {
    grid-template-rows: auto 1fr;
    background: none;
    box-shadow: none;
    border: none;
  }
  .table-card { grid-template-rows: auto minmax(0, 1fr); align-content: start; align-items: start; height: 100%; align-self: stretch; padding: 0.75rem 0.75rem 0; }
  .chips { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 0.65rem; }
  .chips.has-dpi { grid-template-columns: repeat(7, minmax(0, 1fr)); }
  .chip, .detail-stat, .card-row, .detail-card, .chart-card {
    border-radius: 18px;
    border: 1px solid rgba(255, 255, 255, 0.05);
    background: linear-gradient(180deg, rgba(255, 255, 255, 0.04), rgba(255, 255, 255, 0.015));
  }
  .chip, .detail-stat { padding: 0.65rem 0.75rem; }
  .chip-label, .detail-stat-label { color: var(--muted); font-size: 0.7rem; text-transform: uppercase; letter-spacing: 0.08em; font-weight: 600; }
  .chip-value, .detail-stat-value { margin-top: 0.35rem; font-size: 1rem; font-weight: 600; }
  .chip {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.7rem;
    min-height: 3rem;
    border-color: rgba(84, 209, 255, 0.35);
    background: linear-gradient(180deg, rgba(84, 209, 255, 0.12), rgba(255, 255, 255, 0.02));
  }
  .chip-copy {
    min-width: 0;
    display: grid;
    gap: 0.16rem;
  }
  .chip-value {
    margin-top: 0;
    font-size: 1rem;
    flex: 0 0 auto;
  }
  button.chip { appearance: none; color: inherit; font: inherit; text-align: left; width: 100%; cursor: pointer; }
  button.chip:hover, button.chip.active { border-color: var(--accent); background: rgba(84, 209, 255, 0.2); }
  button.chip:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .table { overflow: auto; min-width: 0; min-height: 0; align-self: stretch; border-radius: 18px; border: 1px solid rgba(255, 255, 255, 0.05); }
  table { width: 100%; border-collapse: collapse; font-size: 0.82rem; }
  th, td { padding: 0.7rem 0.75rem; text-align: left; white-space: nowrap; }
  th { position: sticky; top: 0; z-index: 1; background: rgba(9, 20, 34, 0.94); color: var(--muted); }
  tbody tr:nth-child(odd) { background: rgba(255, 255, 255, 0.015); }
  .table.tight table { table-layout: fixed; }
  .table.tight th, .table.tight td { overflow: hidden; text-overflow: ellipsis; }
  .table.clickable tbody tr { cursor: pointer; }
  .table.clickable tbody tr:hover { background: rgba(84, 209, 255, 0.08); }
  .table.clickable tbody tr:focus-within { background: rgba(84, 209, 255, 0.08); }
  .client-row-action {
    appearance: none;
    padding: 0;
    border: 0;
    color: inherit;
    background: none;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .col-name { width: 46%; }
  .col-ip { width: 24%; }
  .col-signal, .col-path { width: 15%; }
  .section-title, .row-top, .row-bottom, .list-toolbar, .detail-title { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; }
  .section-title, .row-title, .detail-name { font-weight: 600; }
  .row-title { font-size: 0.95rem; line-height: 1.2; }
  .card-row .row-title, .card-row .row-subtitle { display: block; }
  .detail-name { font-size: clamp(1.35rem, 2vw, 1.9rem); line-height: 1.05; }
  .pill-row, .metric-group { display: flex; gap: 0.45rem; flex-wrap: wrap; }
  .mini-pill, .metric-tag {
    border-radius: 999px;
    padding: 0.38rem 0.6rem;
    background: rgba(255, 255, 255, 0.04);
    border: 1px solid rgba(255, 255, 255, 0.08);
    color: var(--text);
    font-size: 0.74rem;
  }
  .mini-pill { cursor: pointer; color: var(--muted); }
  .card-row:focus-visible, .mini-pill:focus-visible, .client-row-action:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
  .mini-pill.active, .card-row.selected { border-color: rgba(84, 209, 255, 0.35); background: linear-gradient(180deg, rgba(84, 209, 255, 0.12), rgba(255, 255, 255, 0.02)); }
  .list-panel, .detail-panel { min-height: 0; height: 100%; display: grid; overflow: hidden; }
  .list-shell { grid-template-rows: auto auto minmax(0, 1fr); min-height: 0; height: 100%; }
  .list-scroll { overflow: auto; min-height: 0; height: calc(100% - 2rem); display: grid; gap: 0.7rem; align-content: start; padding-right: 0.2rem; }
  .card-row {
    box-sizing: border-box;
    width: 100%;
    padding: 0.9rem;
    display: grid;
    gap: 0.55rem;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
    transition: transform 120ms ease, border-color 120ms ease;
  }
  .card-row:hover { transform: translateY(-1px); border-color: rgba(84, 209, 255, 0.28); }
  .signal-bar { display: block; height: 0.42rem; border-radius: 999px; background: rgba(255, 255, 255, 0.06); overflow: hidden; }
  .signal-bar > span { display: block; height: 100%; background: linear-gradient(90deg, var(--bad), var(--warn), var(--good)); }
  .status-dot { width: 0.7rem; height: 0.7rem; border-radius: 999px; display: inline-block; margin-right: 0.45rem; background: var(--muted); box-shadow: 0 0 18px currentColor; vertical-align: middle; }
  .status-up { color: var(--good); background: var(--good); }
  .status-down { color: var(--bad); background: var(--bad); }
  .status-unknown { color: var(--muted); background: var(--muted); }
  .detail-shell { grid-template-rows: auto auto minmax(0, 1fr); min-height: 0; height: calc(100% - 2rem); }
  .detail-panel .detail-stat { padding: 0.5rem; }
  .detail-hero { grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr); }
  .detail-stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.65rem; }
  .detail-stats-wired { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .chart-stack, .detail-bottom { grid-template-columns: repeat(2, minmax(0, 1fr)); min-height: 0; align-items: stretch; }
  .chart-card { padding: 0.75rem; min-height: 14rem; display: grid; grid-template-rows: auto 1fr; }
  .chart { min-height: 0; width: 100%; height: 100%; }
  .path-layout { display: grid; gap: 0.65rem; }
  .path-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.65rem; }
  .path-main .detail-stat-value { font-size: 0.96rem; line-height: 1.25; }
  .empty { display: grid; place-items: center; color: var(--muted); min-height: 18rem; text-align: center; padding: 2rem; }
  @media (max-width: 1400px) {
    .chips, .chips.has-dpi { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .detail-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .detail-stats-wired { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .path-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
  @media (max-width: 1100px) {
    .frame { height: auto; aspect-ratio: auto; min-height: auto; }
    .header, .content, .link-grid, .detail-hero, .chart-stack, .detail-bottom { grid-template-columns: 1fr; }
  }
  @media (max-width: 600px) { .chips, .chips.has-dpi { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  .control-box { margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--border); font-size: 12px; white-space: normal; }
  .control-box p { margin: 8px 0; overflow-wrap: anywhere; }
  .control-actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  .control-action { cursor: pointer; font: inherit; color: inherit; border: 1px solid var(--border); border-radius: 8px; padding: 8px 12px; background: var(--surface-strong); }
  .control-action.danger { border-color: #f19a68; color: #ffd2b8; }
  .control-action:focus-visible { outline: 2px solid #54d1ff; outline-offset: 3px; }
  .control-action:disabled { opacity: 0.55; cursor: not-allowed; }
  .control-error { color: #ffb1b1; }
`, dpiStyles, networkQualityStyles];
