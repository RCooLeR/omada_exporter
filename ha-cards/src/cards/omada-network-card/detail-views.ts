import { html, nothing, type TemplateResult } from "lit";
import { repeat } from "lit/directives/repeat.js";
import { inspectionAriaLabel } from "../../domain/accessibility";
import { controlTarget, poePortTargets, poePoweredTarget } from "../../domain/control-model";
import type { ControlTarget } from "../../domain/control-model";
import { formatBytes, formatPercent, formatRateBits, formatRateBytes, formatSpeedMbps, formatUptimeSeconds } from "../../domain/format";
import type { ClientRecord, DeviceRecord, HomeAssistant } from "../../types/ha-types";
import { renderNetworkQualityDetail } from "./network-quality-detail";
import { deviceSecondaryTitle, formatWatts, portPoeLabel } from "./omada-network-card.model";
import type { ClientMeta, DeviceMeta } from "./omada-network-card.model";

/** What the detail views need from the card. */
export interface DetailContext {
  hass: HomeAssistant | undefined;
  deviceMeta(device: DeviceRecord): DeviceMeta;
  clientMeta(client: ClientRecord): ClientMeta;
  renderControl(target: ControlTarget | undefined): TemplateResult | typeof nothing;
  selectClient(key: string): void;
}

function renderDetailStat(label: string, value: string) {
  return html`<div class="detail-stat"><div class="detail-stat-label">${label}</div><div class="detail-stat-value">${value}</div></div>`;
}

function attributeRow(label: string, value: string) {
  return html`<tr><th>${label}</th><td>${value || "-"}</td></tr>`;
}

/** Middle column for a device: health, controls, network quality, charts, ports and attached clients. */
export function renderDeviceDetail(device: DeviceRecord, ctx: DetailContext) {
  const meta = ctx.deviceMeta(device);
  const cpu = device.metrics.omada_device_cpu_percentage ?? 0;
  const mem = device.metrics.omada_device_mem_percentage ?? 0;
  const uptime =
    device.metrics.omada_device_uptime_seconds ??
    device.metrics.omada_controller_uptime_seconds ??
    device.metrics.omada_device_uptime ??
    0;
  const rx = device.metrics.omada_device_rx_rate ?? 0;
  const download = device.metrics.omada_device_download ?? 0;
  const pendingUpdate = meta.pendingUpdate;
  const updateTarget = meta.updateTarget;
  const poeBudget = meta.poeBudget;
  const portControls = new Map((ctx.hass ? poePortTargets(ctx.hass, device) : []).map((target) => [String(target.port), target]));
  const qualityDetail = renderNetworkQualityDetail(device);
  return html`
    <div class="detail-shell ${qualityDetail === nothing ? "" : "has-quality"}">
      <div class="detail-hero">
        <div class="detail-card">
          <div class="detail-title">
            <div>
              <div class="detail-name">${device.name}</div>
              <div class="detail-sub">${device.model || device.type} · ${device.ip || "No IP"} · ${device.status || "Unknown"}</div>
            </div>
            <div class="metric-group">
              <span class="metric-tag">${device.type}</span>
              <span class="metric-tag">${device.version || "No version"}</span>
              ${pendingUpdate ? html`<span class="metric-tag">Update ${updateTarget || "pending"}</span>` : nothing}
            </div>
          </div>
          <div class="detail-stats">
            ${renderDetailStat("CPU", formatPercent(cpu))}
            ${renderDetailStat("RAM", formatPercent(mem))}
            ${renderDetailStat("Uptime", formatUptimeSeconds(uptime))}
            ${renderDetailStat("Clients", String(device.clients.length))}
          </div>
          ${ctx.renderControl(controlTarget("device", device))}
          ${ctx.renderControl(ctx.hass ? poePoweredTarget(ctx.hass, "device", device) : undefined)}
        </div>
        <div class="detail-card">
          <div class="section-title">Quick Read</div>
          <div class="detail-stats">
            ${renderDetailStat("Ports", String(device.ports.length))}
            ${renderDetailStat("RX Rate", formatRateBytes(rx))}
            ${poeBudget
              ? renderDetailStat("PoE Used", formatWatts(poeBudget.used))
              : renderDetailStat("Traffic", formatBytes(download))}
            ${poeBudget
              ? renderDetailStat("PoE Left", formatWatts(poeBudget.remaining))
              : renderDetailStat(pendingUpdate ? "Update" : "PoE", pendingUpdate ? (updateTarget || "Pending") : String(meta.poePortCount))}
          </div>
        </div>
      </div>
      ${qualityDetail}
      <div class="chart-stack">
        <div class="chart-card"><div class="section-title">Health Profile</div><div class="chart" data-chart="detail-primary"></div></div>
        <div class="chart-card"><div class="section-title">${deviceSecondaryTitle(device, meta)}</div><div class="chart" data-chart="detail-secondary"></div></div>
      </div>
      <div class="detail-bottom">
        <div class="panel table-card">
          <div class="section-title"><span>Ports</span><span>${device.ports.length}</span></div>
          <div class="table">
            <table>
              <thead><tr><th>Port</th><th>Status</th><th>Speed</th><th>PoE</th></tr></thead>
              <tbody>
                ${repeat(meta.portsPreview, (port) => port.key, (port) => {
                  const speed = port.metrics.omada_port_link_speed_mbps ?? 0;
                  const isUp = port.status === "Connected";
                  return html`
                    <tr>
                      <td>${port.name}</td>
                      <td><span class="status-dot ${isUp ? "status-up" : "status-down"}"></span>${port.status || "-"}</td>
                      <td>${formatSpeedMbps(speed)}</td>
                      <td>${portPoeLabel(port)}${ctx.renderControl(portControls.get(port.port))}</td>
                    </tr>
                  `;
                })}
              </tbody>
            </table>
          </div>
        </div>
        <div class="panel table-card">
          <div class="section-title"><span>Attached Clients</span><span>${device.clients.length}</span></div>
          <div class="table tight clickable">
            <table>
              <thead><tr><th class="col-name">Name</th><th class="col-ip">IP</th><th class="col-signal">Signal</th><th class="col-path">Path</th></tr></thead>
              <tbody>
                ${repeat(meta.clientPreview, (client) => client.key, (client) => {
                  const clientMeta = ctx.clientMeta(client);
                  return html`<tr @click=${() => ctx.selectClient(client.key)}>
                    <td class="col-name" title=${client.name}>
                      <button
                        type="button"
                        class="client-row-action"
                        aria-label=${inspectionAriaLabel("client", client.name)}
                        @click=${(event: Event) => {
                          event.stopPropagation();
                          ctx.selectClient(client.key);
                        }}
                      >${client.name}</button>
                    </td>
                    <td class="col-ip" title=${client.ip || "-"}>${client.ip || "-"}</td>
                    <td class="col-signal">${client.wireless ? formatPercent(client.metrics.omada_client_signal_pct ?? 0) : "-"}</td>
                    <td class="col-path" title=${client.wireless ? clientMeta.bandLabel : clientMeta.wiredPathLabel}>${client.wireless ? clientMeta.bandLabel : clientMeta.wiredPathLabel}</td>
                  </tr>
                `;})}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  `;
}

/** Middle column for a client: link stats, control, path, charts and attribute tables. */
export function renderClientDetail(client: ClientRecord, ctx: DetailContext) {
  const meta = ctx.clientMeta(client);
  const signal = client.metrics.omada_client_signal_pct ?? 0;
  const rssi = client.metrics.omada_client_rssi_dbm ?? 0;
  const rx = client.metrics.omada_client_rx_rate ?? 0;
  const tx = client.metrics.omada_client_tx_rate ?? 0;
  const downActivity = client.metrics.omada_client_download_activity_bytes ?? 0;
  const upActivity = client.metrics.omada_client_upload_activity_bytes ?? 0;
  const totalTraffic = (client.metrics.omada_client_traffic_down_bytes ?? 0) + (client.metrics.omada_client_traffic_up_bytes ?? 0);
  const pathMetricLabel = client.wireless ? "Band" : "Path";
  const pathMetricValue = client.wireless ? meta.bandLabel : meta.wiredPathLabel;
  const wiredLinkSpeed = meta.wiredLinkSpeed;
  return html`
    <div class="detail-shell">
      <div class="detail-hero">
        <div class="detail-card">
          <div class="detail-title">
            <div>
              <div class="detail-name">${client.name}</div>
              <div class="detail-sub">${client.ip || "No IP"} · ${client.vendor || "Unknown vendor"} · ${client.wireless ? "Wireless" : "Wired"}</div>
            </div>
            <div class="metric-group">
              ${client.ssid ? html`<span class="metric-tag">${client.ssid}</span>` : nothing}
              ${client.wifiMode ? html`<span class="metric-tag">${client.wifiMode}</span>` : nothing}
            </div>
          </div>
          <div class="detail-stats ${client.wireless ? "" : "detail-stats-wired"}">
            ${client.wireless
              ? renderDetailStat("Signal", formatPercent(signal))
              : renderDetailStat("Link", wiredLinkSpeed)}
            ${client.wireless
              ? renderDetailStat("RSSI", rssi ? `${rssi} dBm` : "-")
              : renderDetailStat("Download", downActivity ? formatRateBytes(downActivity) : formatRateBits(rx))}
            ${client.wireless
              ? renderDetailStat("RX", formatRateBits(rx))
              : renderDetailStat("Upload", upActivity ? formatRateBytes(upActivity) : formatRateBits(tx))}
            ${client.wireless ? renderDetailStat("TX", formatRateBits(tx)) : nothing}
          </div>
          ${ctx.renderControl(controlTarget("client", client))}
          ${ctx.renderControl(ctx.hass ? poePoweredTarget(ctx.hass, "client", client) : undefined)}
        </div>
        <div class="detail-card">
          <div class="section-title">Path</div>
          <div class="path-layout">
            <div class="path-main">
              ${renderDetailStat("Attachment", client.wireless ? client.apName || "-" : meta.attachmentLabel)}
            </div>
            <div class="path-grid">
              ${renderDetailStat(pathMetricLabel, pathMetricValue)}
              ${renderDetailStat("VLAN", client.vlanId || "-")}
              ${renderDetailStat("Traffic", formatBytes(totalTraffic))}
            </div>
          </div>
        </div>
      </div>
      <div class="chart-stack">
        <div class="chart-card"><div class="section-title">${client.wireless ? "Link Quality" : "Connection"}</div><div class="chart" data-chart="detail-primary"></div></div>
        <div class="chart-card"><div class="section-title">Live Activity</div><div class="chart" data-chart="detail-secondary"></div></div>
      </div>
      <div class="detail-bottom">
        <div class="panel table-card">
          <div class="section-title"><span>Client Attributes</span><span>${client.wireless ? meta.quality : "Wired"}</span></div>
          <div class="table">
            <table><tbody>
              ${attributeRow("MAC", client.mac)}
              ${attributeRow("Host", client.hostName)}
              ${attributeRow("Vendor", client.vendor)}
              ${attributeRow("Category", client.category)}
              ${attributeRow("Type", client.clientType)}
              ${client.wireless ? attributeRow("SSID", client.ssid) : nothing}
              ${client.wireless ? attributeRow("AP", client.apName) : attributeRow("Switch", client.switchName)}
              ${client.wireless ? attributeRow("Band", meta.bandLabel) : attributeRow("Gateway", client.gatewayName)}
              ${!client.wireless ? attributeRow("Attachment port", client.attachmentPort) : nothing}
            </tbody></table>
          </div>
        </div>
        <div class="panel table-card">
          <div class="section-title"><span>Traffic + Link Metrics</span><span>${client.wireless ? "Wireless path" : "Wired path"}</span></div>
          <div class="table">
            <table><tbody>
              ${attributeRow("Download activity", formatRateBytes(downActivity))}
              ${attributeRow("Upload activity", formatRateBytes(upActivity))}
              ${attributeRow("RX rate", formatRateBits(rx))}
              ${attributeRow("TX rate", formatRateBits(tx))}
              ${attributeRow("Traffic down", formatBytes(client.metrics.omada_client_traffic_down_bytes ?? 0))}
              ${attributeRow("Traffic up", formatBytes(client.metrics.omada_client_traffic_up_bytes ?? 0))}
              ${client.wireless ? attributeRow("Signal", formatPercent(signal)) : attributeRow("Connection", meta.wiredConnectionLabel)}
              ${client.wireless ? attributeRow("RSSI", rssi ? `${rssi} dBm` : "-") : attributeRow("Link speed", wiredLinkSpeed)}
              ${!client.wireless && meta.lagPorts ? attributeRow("LAG ports", meta.lagPorts) : nothing}
              ${attributeRow("VLAN", client.vlanId)}
            </tbody></table>
          </div>
        </div>
      </div>
    </div>
  `;
}
