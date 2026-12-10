import { html, nothing } from "lit";
import { repeat } from "lit/directives/repeat.js";
import { formatBytes, formatLatency, formatRateBytes, formatSpeedMbps, formatUptimeSeconds } from "../../domain/format";
import { vpnModeLabel, vpnPeerLoginSeconds, vpnRemoteLabel, vpnTotalBytes, vpnUptimeSeconds } from "../../domain/model";
import { wanDisplayStatus } from "../../domain/wan-status-model";
import type { DashboardModel, LinkRow } from "../../types/ha-types";
import { formatVpnPeerLogin, ispDisplayName } from "./omada-network-card.model";

/** ISP / WAN table of the header; findWan pairs each ISP row with its WAN port. */
export function renderIspTable(model: DashboardModel, findWan: (row: LinkRow) => LinkRow | undefined) {
  return html`
    <div class="section-title"><span>ISP / WAN</span><span>${model.isps.length} links</span></div>
    <div class="table">
      <table>
        <thead>
          <tr>
            <th>ISP</th>
            <th>IP</th>
            <th>Status</th>
            <th>Latency</th>
            <th>Link</th>
            <th>RX / TX</th>
          </tr>
        </thead>
        <tbody>
          ${repeat(model.isps, (row) => row.key, (row) => {
            const wan = findWan(row);
            const ispName = ispDisplayName(row, wan);
            const status = wanDisplayStatus(row, wan);
            const latency = wan?.metrics.omada_wan_latency ?? 0;
            const speed = wan?.metrics.omada_wan_link_speed_mbps ?? 0;
            const rx = (wan?.metrics.omada_wan_rx_rate ?? 0) * 1024;
            const tx = (wan?.metrics.omada_wan_tx_rate ?? 0) * 1024;
            return html`
              <tr>
                <td>${ispName}</td>
                <td>${String(row.attrs.ip ?? "-")}</td>
                <td><span class="status-dot ${status.className}"></span>${status.label}</td>
                <td>${formatLatency(latency)}</td>
                <td>${formatSpeedMbps(speed)}</td>
                <td>${formatRateBytes(rx)} / ${formatRateBytes(tx)}</td>
              </tr>
            `;
          })}
        </tbody>
      </table>
    </div>
  `;
}

/** VPN tunnels table of the header, with site-to-site peers unless showPeers is false. */
export function renderVpnTable(model: DashboardModel, showPeers: boolean) {
  const vpnPeerCount = showPeers ? model.vpnPeers.length : 0;
  return html`
    <div class="section-title"><span>VPN</span><span>${model.vpns.length} tunnels${vpnPeerCount ? ` / ${vpnPeerCount} peers` : ""}</span></div>
    <div class="table">
      <table>
        <thead>
          <tr>
            <th>VPN</th>
            <th>Remote / Allowed</th>
            <th>Mode</th>
            <th>Status</th>
            <th>Uptime</th>
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          ${repeat(model.vpns, (row) => row.key, (row) => {
            const isUp = (row.metrics.omada_vpn_status ?? 0) > 0;
            const uptime = vpnUptimeSeconds(row);
            const total = vpnTotalBytes(row);
            const remoteIp = vpnRemoteLabel(row);
            return html`
              <tr>
                <td>${row.name}</td>
                <td>${remoteIp}</td>
                <td>${vpnModeLabel(row)}</td>
                <td><span class="status-dot ${isUp ? "status-up" : "status-down"}"></span>${isUp ? "Online" : "Offline"}</td>
                <td>${formatUptimeSeconds(uptime)}</td>
                <td>${formatBytes(total)}</td>
              </tr>
            `;
          })}
          ${showPeers ? repeat(model.vpnPeers, (row) => row.key, (row) => {
            const statusMetric = row.metrics.omada_site_to_site_vpn_peer_status;
            const login = vpnPeerLoginSeconds(row);
            const isUp = statusMetric == null ? login > 0 : statusMetric > 0;
            const total = vpnTotalBytes(row);
            const remoteIp = vpnRemoteLabel(row);
            return html`
              <tr>
                <td>${String(row.attrs.name ?? "-")} / ${row.name}</td>
                <td>${remoteIp}</td>
                <td>${vpnModeLabel(row)}</td>
                <td><span class="status-dot ${isUp ? "status-up" : "status-down"}"></span>${isUp ? "Online" : "Offline"}</td>
                <td>${formatVpnPeerLogin(login)}</td>
                <td>${formatBytes(total)}</td>
              </tr>
            `;
          }) : nothing}
        </tbody>
      </table>
    </div>
  `;
}
