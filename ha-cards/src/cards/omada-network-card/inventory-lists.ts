import { html, nothing } from "lit";
import { repeat } from "lit/directives/repeat.js";
import { inspectionAriaLabel } from "../../domain/accessibility";
import { formatPercent } from "../../domain/format";
import { isDeviceConnected } from "../../domain/model";
import type { ClientRecord, DashboardModel, DeviceRecord } from "../../types/ha-types";
import type { ClientFilter, ClientMeta, DeviceFilter, DeviceMeta, Selection } from "./omada-network-card.model";

export interface DeviceListView {
  model: DashboardModel;
  visible: DeviceRecord[];
  filteredCount: number;
  filter: DeviceFilter;
  selection: Selection | undefined;
  meta(device: DeviceRecord): DeviceMeta;
  select(key: string): void;
  setFilter(filter: DeviceFilter): void;
}

export interface ClientListView {
  visible: ClientRecord[];
  filteredCount: number;
  filter: ClientFilter;
  selection: Selection | undefined;
  meta(client: ClientRecord): ClientMeta;
  select(key: string): void;
  setFilter(filter: ClientFilter): void;
}

/** Left column: device filter pills and one inspection button per visible device. */
export function renderDeviceList(view: DeviceListView) {
  const devices = view.visible;
  return html`
    <div class="list-shell">
      <div class="list-toolbar">
        <div class="section-title">Devices</div>
        <div class="row-subtitle">${view.filteredCount} shown</div>
      </div>
      <div class="pill-row" role="group" aria-label="Device filters">
        ${renderDeviceFilterPill(view, "all", `All (${view.model.devices.length})`)}
        ${renderDeviceFilterPill(view, "controller", `Controller (${view.model.siteSummary.controllers})`)}
        ${renderDeviceFilterPill(view, "gateway", `Gateway (${view.model.siteSummary.gateways})`)}
        ${renderDeviceFilterPill(view, "switch", `Switch (${view.model.siteSummary.switches})`)}
        ${renderDeviceFilterPill(view, "ap", `AP (${view.model.siteSummary.aps})`)}
      </div>
      <div class="list-scroll">
        ${repeat(devices, (device) => device.key, (device) => {
          const selected = view.selection?.kind === "device" && view.selection.key === device.key;
          const cpu = device.metrics.omada_device_cpu_percentage ?? 0;
          const mem = device.metrics.omada_device_mem_percentage ?? 0;
          const isUp = isDeviceConnected(device.status);
          const meta = view.meta(device);
          return html`
            <button
              type="button"
              class="card-row ${selected ? "selected" : ""}"
              aria-label=${inspectionAriaLabel("device", device.name)}
              aria-pressed=${selected}
              @click=${() => view.select(device.key)}
            >
              <span class="row-top">
                <span>
                  <span class="row-title">${device.name}</span>
                  <span class="row-subtitle">${device.model || device.type}</span>
                </span>
                <span class="metric-tag"><span class="status-dot ${isUp ? "status-up" : "status-down"}"></span>${isUp ? "Online" : "Offline"}</span>
              </span>
              <span class="metric-group">
                <span class="metric-tag">${device.type}</span>
                <span class="metric-tag">CPU ${formatPercent(cpu)}</span>
                <span class="metric-tag">RAM ${formatPercent(mem)}</span>
                ${meta.pendingUpdate ? html`<span class="metric-tag">Update ${meta.updateTarget || "pending"}</span>` : nothing}
                <span class="metric-tag">${device.clients.length} clients</span>
              </span>
              <span class="row-bottom">
                <span class="row-subtitle">${device.ip || "No IP"} · ${device.version || "n/a"}</span>
                <span class="row-subtitle">${device.ports.length} ports</span>
              </span>
            </button>
          `;
        })}
      </div>
    </div>
  `;
}

function renderDeviceFilterPill(view: DeviceListView, filter: DeviceFilter, label: string) {
  return html`
    <button
      type="button"
      class="mini-pill ${view.filter === filter ? "active" : ""}"
      aria-pressed=${view.filter === filter}
      @click=${() => view.setFilter(filter)}
    >
      ${label}
    </button>
  `;
}

/** Right column: client filter pills and one inspection button per visible client. */
export function renderClientList(view: ClientListView) {
  const clients = view.visible;
  return html`
    <div class="list-shell">
      <div class="list-toolbar">
        <div class="section-title">Clients</div>
        <div class="row-subtitle">${view.filteredCount} shown</div>
      </div>
      <div class="pill-row" role="group" aria-label="Client filters">
        ${renderClientFilterPill(view, "all", "All")}
        ${renderClientFilterPill(view, "wireless", "Wireless")}
        ${renderClientFilterPill(view, "wired", "Wired")}
      </div>
      <div class="list-scroll">
        ${repeat(clients, (client) => client.key, (client) => {
          const selected = view.selection?.kind === "client" && view.selection.key === client.key;
          const signal = client.metrics.omada_client_signal_pct ?? 0;
          const rssi = client.metrics.omada_client_rssi_dbm ?? 0;
          const meta = view.meta(client);
          const attachment = meta.attachmentLabel;
          return html`
            <button
              type="button"
              class="card-row ${selected ? "selected" : ""}"
              aria-label=${inspectionAriaLabel("client", client.name)}
              aria-pressed=${selected}
              @click=${() => view.select(client.key)}
            >
              <span class="row-top">
                <span>
                  <span class="row-title">${client.name}</span>
                  <span class="row-subtitle">${attachment}${client.attachmentPort && !client.wireless ? ` · port ${client.attachmentPort}` : ""}</span>
                </span>
                <span class="metric-tag">${client.wireless ? "Wireless" : "Wired"}</span>
              </span>
              <span class="metric-group">
                ${client.ssid ? html`<span class="metric-tag">${client.ssid}</span>` : nothing}
                ${client.vendor ? html`<span class="metric-tag">${client.vendor}</span>` : nothing}
                <span class="metric-tag">${meta.liveRateLabel}</span>
                <span class="metric-tag">${meta.quality}</span>
                <span class="metric-tag">${rssi ? `${rssi} dBm` : "n/a"}</span>
              </span>
              <span class="signal-bar"><span style="width:${Math.max(0, Math.min(signal, 100))}%"></span></span>
              <span class="row-bottom">
                <span class="row-subtitle">${client.ip || "No IP"} · VLAN ${client.vlanId || "-"}</span>
                <span class="row-subtitle">${meta.rateBreakdown}</span>
              </span>
            </button>
          `;
        })}
      </div>
    </div>
  `;
}

function renderClientFilterPill(view: ClientListView, filter: ClientFilter, label: string) {
  return html`
    <button
      type="button"
      class="mini-pill ${view.filter === filter ? "active" : ""}"
      aria-pressed=${view.filter === filter}
      @click=${() => view.setFilter(filter)}
    >
      ${label}
    </button>
  `;
}
