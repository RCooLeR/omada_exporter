import { formatRateBits, formatRateBytes, formatSpeedMbps, qualityLabel } from "../../domain/format";
import { normalizeMacKey, scopedRecordKey } from "../../domain/model";
import type { ControlTarget } from "../../domain/control-model";
import type { ClientRecord, DashboardModel, DeviceRecord, LinkRow, LovelaceCardConfig } from "../../types/ha-types";

export type Selection = { kind: "device"; key: string } | { kind: "client"; key: string } | { kind: "dpi"; key: "dpi" };
export type DeviceFilter = "all" | "controller" | "gateway" | "switch" | "ap";
export type ClientFilter = "all" | "wireless" | "wired";
export type ControlState = {
  phase: "confirm" | "pending" | "success" | "error";
  context: string;
  target: ControlTarget;
  entityId: string;
  message?: string;
};
export type PoeBudget = { used: number; remaining: number; total: number };
export type DeviceMeta = {
  pendingUpdate: boolean;
  updateTarget: string;
  poeBudget: PoeBudget | undefined;
  poePortCount: number;
  connectedPorts: number;
  uplinkMbps: number;
  radioRows: Array<{ label: string; value: number }>;
  topPorts: DeviceRecord["ports"];
  portsPreview: DeviceRecord["ports"];
  clientPreview: ClientRecord[];
};
export type ClientMeta = {
  liveRate: number;
  liveRateLabel: string;
  rateBreakdown: string;
  bandLabel: string;
  wiredPathLabel: string;
  wiredConnectionLabel: string;
  wiredLinkSpeed: string;
  lagPorts: string;
  attachmentLabel: string;
  quality: string;
};

const RADIO_METRICS = [
  ["2.4 GHz RX", "omada_device_2g_rx_util"],
  ["2.4 GHz TX", "omada_device_2g_tx_util"],
  ["5 GHz RX", "omada_device_5g_rx_util"],
  ["5 GHz TX", "omada_device_5g_tx_util"],
  ["5 GHz-2 RX", "omada_device_5g2_rx_util"],
  ["5 GHz-2 TX", "omada_device_5g2_tx_util"],
  ["6 GHz RX", "omada_device_6g_rx_util"],
  ["6 GHz TX", "omada_device_6g_tx_util"]
] satisfies Array<[string, string]>;

/** Key that invalidates a pending control confirmation when the selection or the card scope changes. */
export function controlContextKey(selection: Selection | undefined, config: LovelaceCardConfig | undefined): string {
  return JSON.stringify([selection, config?.bridge_id ?? "", config?.site_id ?? "", config?.site ?? ""]);
}

export function selectionExists(model: DashboardModel | undefined, selection: Selection): boolean {
  if (!model) {
    return false;
  }
  if (selection.kind === "dpi") {
    return model.dpi.available;
  }
  return selection.kind === "device"
    ? model.deviceByKey.has(selection.key)
    : model.clientByKey.has(selection.key);
}

export function filterDevices(devices: DeviceRecord[], filter: DeviceFilter): DeviceRecord[] {
  if (filter === "all") {
    return devices;
  }
  return devices.filter((device) => device.type === filter);
}

/** Clients of the filter, busiest first, then by signal and name. */
export function filterClients(
  clients: ClientRecord[],
  filter: ClientFilter,
  liveRate: (client: ClientRecord) => number
): ClientRecord[] {
  const filtered =
    filter === "wireless"
      ? clients.filter((client) => client.wireless)
      : filter === "wired"
        ? clients.filter((client) => !client.wireless)
        : clients;

  return filtered
    .map((client) => ({
      client,
      liveRate: liveRate(client),
      signal: client.metrics.omada_client_signal_pct ?? 0
    }))
    .sort((left, right) => {
      const rateDelta = right.liveRate - left.liveRate;
      if (rateDelta !== 0) {
        return rateDelta;
      }

      const signalDelta = right.signal - left.signal;
      if (signalDelta !== 0) {
        return signalDelta;
      }

      return left.client.name.localeCompare(right.client.name);
    })
    .map(({ client }) => client);
}

export function buildDeviceMeta(device: DeviceRecord): DeviceMeta {
  const radioRows = RADIO_METRICS
    .map(([label, metric]) => ({ label, value: device.metrics[metric] ?? -1 }))
    .filter((row) => row.value >= 0);
  const topPorts = device.ports
    .slice()
    .sort((left, right) => (right.metrics.omada_port_link_speed_mbps ?? 0) - (left.metrics.omada_port_link_speed_mbps ?? 0))
    .slice(0, 12);

  return {
    pendingUpdate: deviceHasPendingUpdate(device),
    updateTarget: deviceUpdateTarget(device),
    poeBudget: devicePoeBudget(device),
    poePortCount: device.ports.reduce((count, port) => count + (port.poe ? 1 : 0), 0),
    connectedPorts: device.ports.reduce((count, port) => count + (port.status === "Connected" ? 1 : 0), 0),
    uplinkMbps: device.ports.reduce((max, port) => Math.max(max, port.metrics.omada_port_link_speed_mbps ?? 0), 0),
    radioRows,
    topPorts,
    portsPreview: device.ports,
    clientPreview: device.clients.slice(0, 18)
  };
}

/** Client labels for lists and details; the model resolves the wired attachment port. */
export function buildClientMeta(client: ClientRecord, model: DashboardModel | undefined): ClientMeta {
  return {
    liveRate: clientLiveRate(client),
    liveRateLabel: clientLiveRateLabel(client),
    rateBreakdown: clientRateBreakdown(client),
    bandLabel: clientBandLabel(client),
    wiredPathLabel: wiredPathLabel(client),
    wiredConnectionLabel: wiredConnectionLabel(client),
    wiredLinkSpeed: wiredClientLinkSpeed(client, model),
    lagPorts: client.attachmentLagPorts,
    attachmentLabel: client.wireless ? client.apName || "AP" : client.switchName || client.gatewayName || "Wired",
    quality: client.wireless
      ? qualityLabel(client.metrics.omada_client_signal_pct ?? 0, client.metrics.omada_client_rssi_dbm ?? 0)
      : "Wired"
  };
}

function deviceHasPendingUpdate(device: DeviceRecord): boolean {
  if ((device.metrics.omada_device_need_upgrade ?? 0) > 0) {
    return true;
  }

  if ((device.metrics.omada_controller_upgrade_available ?? 0) > 0) {
    return true;
  }

  const versionUpgrade = String(device.attrs.device_version_upgrade ?? "").trim();
  const currentVersion = String(device.version ?? "").trim();
  return Boolean(versionUpgrade && currentVersion && versionUpgrade !== currentVersion);
}

function deviceUpdateTarget(device: DeviceRecord): string {
  const versionUpgrade = String(device.attrs.device_version_upgrade ?? "").trim();
  const currentVersion = String(device.version ?? "").trim();
  if (versionUpgrade && versionUpgrade !== currentVersion) {
    return versionUpgrade;
  }

  return "";
}

function devicePoeBudget(device: DeviceRecord): PoeBudget | undefined {
  const remaining = device.metrics.omada_device_poe_remain_watts ?? 0;
  const used = device.ports.reduce((sum, port) => sum + (port.metrics.omada_port_power_watts ?? 0), 0);
  const hasBudget =
    String(device.attrs.device_poe_support ?? "").toLowerCase() === "yes" ||
    remaining > 0 ||
    used > 0;

  if (!hasBudget) {
    return undefined;
  }

  return {
    used,
    remaining,
    total: used + remaining
  };
}

export function formatWatts(value: number): string {
  if (!Number.isFinite(value) || value <= 0) {
    return "0 W";
  }

  return `${value >= 10 ? value.toFixed(0) : value.toFixed(1)} W`;
}

function wiredPathLabel(client: ClientRecord): string {
  const lagId = client.attachmentLagId;
  if (lagId && lagId !== "0") {
    const parent = client.switchName || client.gatewayName || "parent device";
    return `${parent} / LAG ${lagId}`;
  }

  return client.attachmentPort ? `Port ${client.attachmentPort}` : "-";
}

function wiredClientLinkSpeed(client: ClientRecord, model: DashboardModel | undefined): string {
  const lagId = client.attachmentLagId;
  if (lagId && lagId !== "0") {
    const lagSpeed = client.attachmentLinkSpeedMbps ?? 0;
    return formatSpeedMbps(lagSpeed);
  }

  const port = clientAttachmentPort(client, model);
  if (port) {
    const portSpeed =
      port.metrics.omada_port_link_speed_mbps ??
      Number(port.attrs.link_speed ?? port.attrs.max_speed ?? 0);
    return formatSpeedMbps(portSpeed);
  }

  return "-";
}

function clientAttachmentPort(client: ClientRecord, model: DashboardModel | undefined): DeviceRecord["ports"][number] | undefined {
  if (!model) {
    return undefined;
  }

  const deviceMac = client.switchMac || client.gatewayMac;
  if (!deviceMac || !client.attachmentPort) {
    return undefined;
  }

  return model.portByDeviceMacAndPort.get(scopedRecordKey(client.attrs, `${normalizeMacKey(deviceMac)}:${client.attachmentPort}`));
}

function clientLiveRate(client: ClientRecord): number {
  const downloadActivity = client.metrics.omada_client_download_activity_bytes ?? 0;
  const uploadActivity = client.metrics.omada_client_upload_activity_bytes ?? 0;
  const activityRate = downloadActivity + uploadActivity;
  if (activityRate > 0) {
    return activityRate * 8;
  }

  return (client.metrics.omada_client_rx_rate ?? 0) + (client.metrics.omada_client_tx_rate ?? 0);
}

function clientLiveRateLabel(client: ClientRecord): string {
  const downloadActivity = client.metrics.omada_client_download_activity_bytes ?? 0;
  const uploadActivity = client.metrics.omada_client_upload_activity_bytes ?? 0;
  const activityRate = downloadActivity + uploadActivity;
  if (activityRate > 0) {
    return formatRateBytes(activityRate);
  }

  const negotiationRate = (client.metrics.omada_client_rx_rate ?? 0) + (client.metrics.omada_client_tx_rate ?? 0);
  return formatRateBits(negotiationRate);
}

function clientRateBreakdown(client: ClientRecord): string {
  const downloadActivity = client.metrics.omada_client_download_activity_bytes ?? 0;
  const uploadActivity = client.metrics.omada_client_upload_activity_bytes ?? 0;

  if (downloadActivity > 0 || uploadActivity > 0) {
    return `${formatRateBytes(downloadActivity)} down / ${formatRateBytes(uploadActivity)} up`;
  }

  const rx = client.metrics.omada_client_rx_rate ?? 0;
  const tx = client.metrics.omada_client_tx_rate ?? 0;
  return `${formatRateBits(rx)} down / ${formatRateBits(tx)} up`;
}

function clientBandLabel(client: ClientRecord): string {
  const mode = (client.wifiMode || "").toLowerCase();
  if (mode.includes("bea") || mode.includes("6g")) {
    return "6 GHz";
  }
  if (mode.includes("axa") || mode.includes("ac") || mode.includes("na") || mode.endsWith("a")) {
    return "5 GHz";
  }
  if (mode.includes("axg") || mode.includes("ng") || mode.includes("11g") || mode.endsWith("g") || mode.endsWith("b")) {
    return "2.4 GHz";
  }
  return client.ssid ? "Wi-Fi" : "-";
}

function wiredConnectionLabel(client: ClientRecord): string {
  const lagId = client.attachmentLagId;
  if (lagId && lagId !== "0") {
    const parent = client.switchName || client.gatewayName || "parent device";
    return `Wired via ${parent} LAG ${lagId}`;
  }

  if (client.attachmentPort && client.attachmentPort !== "0") {
    return "Wired";
  }

  return "Wired";
}

export function ispDisplayName(row: LinkRow, wan?: LinkRow): string {
  return String(wan?.attrs.desc ?? row.attrs.desc ?? row.name ?? "-") || "-";
}

export function vpnPeerCountLabel(model: DashboardModel | undefined): string {
  const peers = model?.vpnPeers.length ?? 0;
  return peers ? `${peers} peers` : "Discovered tunnels";
}

export function formatVpnPeerLogin(value: number): string {
  if (!value) {
    return "-";
  }

  return new Date(value * 1000).toLocaleString();
}

export function deviceSecondaryTitle(device: DeviceRecord, meta: DeviceMeta): string {
  if (device.type === "ap") {
    return meta.radioRows.length ? "Radio Utilization" : "Port Throughput";
  }
  return "Port Throughput";
}

export function portPoeLabel(port: DeviceRecord["ports"][number]): string {
  if (!port.poe) {
    return "-";
  }

  const activityLabel = String(port.attrs.port_activity_label ?? "");
  const match = activityLabel.match(/⚡\s*([0-9]+(?:\.[0-9]+)?)\s*w/i);
  if (match) {
    return `⚡ ${match[1]} W`;
  }

  return "⚡";
}
