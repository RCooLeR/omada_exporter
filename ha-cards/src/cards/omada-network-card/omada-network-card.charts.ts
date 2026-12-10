import { BarChart, GaugeChart, RadarChart } from "echarts/charts";
import { AriaComponent, GridComponent, RadarComponent } from "echarts/components";
import { use } from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";
import type { EChartsOption } from "echarts";
import { deviceResourceSummarySignature } from "../../components/chart-controller";
import { formatPercent, formatRateBits, formatSpeedMbps } from "../../domain/format";
import type { ClientRecord, DeviceRecord } from "../../types/ha-types";
import type { ClientMeta, DeviceMeta } from "./omada-network-card.model";

export type ChartOptionCacheEntry = {
  signature: string;
  option: EChartsOption;
};

use([BarChart, GaugeChart, RadarChart, AriaComponent, GridComponent, RadarComponent, CanvasRenderer]);

function chartAria(description: string) {
  return {
    enabled: true,
    label: { enabled: true, description },
    decal: { show: true }
  } as const;
}

/** Reuse the option built for this record while its signature is unchanged. */
export function cachedChartOption<T extends object>(
  cache: WeakMap<T, ChartOptionCacheEntry>,
  key: T,
  signature: string,
  build: () => EChartsOption
): EChartsOption {
  const cached = cache.get(key);
  if (cached && cached.signature === signature) {
    return cached.option;
  }

  const option = build();
  cache.set(key, { signature, option });
  return option;
}

export function buildDevicePrimaryOption(device: DeviceRecord, meta: DeviceMeta): EChartsOption {
  const portLoad = device.ports.length ? (meta.connectedPorts / device.ports.length) * 100 : 0;
  const clientDensity = Math.min(device.clients.length * 12, 100);
  const uplink = Math.min(meta.uplinkMbps / 100, 100);
  return {
    aria: chartAria(
      `${device.name} health: CPU ${formatPercent(device.metrics.omada_device_cpu_percentage ?? 0)}, ` +
      `memory ${formatPercent(device.metrics.omada_device_mem_percentage ?? 0)}, ` +
      `${meta.connectedPorts} connected ports and ${device.clients.length} clients.`
    ),
    radar: {
      radius: "63%",
      indicator: [
        { name: "CPU", max: 100 },
        { name: "RAM", max: 100 },
        { name: "Ports", max: 100 },
        { name: "Clients", max: 100 },
        { name: "Uplink", max: 100 }
      ],
      splitLine: { lineStyle: { color: "rgba(255,255,255,0.08)" } },
      splitArea: { areaStyle: { color: ["rgba(255,255,255,0.02)", "rgba(255,255,255,0.035)"] } },
      axisName: { color: "#97aac0" }
    },
    series: [{
      type: "radar",
      symbolSize: 6,
      lineStyle: { width: 2, color: "#54d1ff" },
      itemStyle: { color: "#54d1ff" },
      areaStyle: { color: "rgba(84, 209, 255, 0.22)" },
      data: [{ value: [device.metrics.omada_device_cpu_percentage ?? 0, device.metrics.omada_device_mem_percentage ?? 0, portLoad, clientDensity, uplink] }]
    }]
  };
}

export function buildDeviceSecondaryOption(device: DeviceRecord, meta: DeviceMeta): EChartsOption {
  if (device.type === "ap") {
    const rows = meta.radioRows;
    if (rows.length) {
      return {
        aria: chartAria(`${device.name} radio utilization: ${rows.map((row) => `${row.label} ${formatPercent(row.value)}`).join(", ")}.`),
        grid: { top: 10, left: 14, right: 18, bottom: 12, containLabel: true },
        xAxis: {
          type: "value",
          max: 100,
          axisLabel: { color: "#97aac0", formatter: (value: number) => `${value}%` },
          splitLine: { lineStyle: { color: "rgba(255,255,255,0.06)" } }
        },
        yAxis: { type: "category", data: rows.map((row) => row.label), axisLabel: { color: "#edf4ff" } },
        series: [{
          type: "bar",
          data: rows.map((row) => ({ value: row.value, itemStyle: { color: "#54d1ff" } })),
          barWidth: 16,
          itemStyle: { borderRadius: 99 }
        }]
      };
    }
  }

  const rows = meta.topPorts;
  if (!rows.length) {
    return {
      aria: chartAria(
        `${device.name} resource summary: CPU ${formatPercent(device.metrics.omada_device_cpu_percentage ?? 0)}, ` +
        `memory ${formatPercent(device.metrics.omada_device_mem_percentage ?? 0)} and ${device.clients.length} clients.`
      ),
      grid: { top: 10, left: 14, right: 18, bottom: 12, containLabel: true },
      xAxis: { type: "value", axisLabel: { color: "#97aac0" } },
      yAxis: { type: "category", data: ["CPU", "RAM", "Clients"], axisLabel: { color: "#edf4ff" } },
      series: [{
        type: "bar",
        data: [
          { value: device.metrics.omada_device_cpu_percentage ?? 0, itemStyle: { color: "#54d1ff" } },
          { value: device.metrics.omada_device_mem_percentage ?? 0, itemStyle: { color: "#ffb648" } },
          { value: Math.min(device.clients.length * 10, 100), itemStyle: { color: "#1eb980" } }
        ],
        barWidth: 18,
        itemStyle: { borderRadius: 99 }
      }]
    };
  }
  return {
    aria: chartAria(
      `${device.name} port link speeds: ${rows
        .map((port) => `${port.name} ${formatSpeedMbps(port.metrics.omada_port_link_speed_mbps ?? 0)}`)
        .join(", ")}.`
    ),
    grid: { top: 10, left: 14, right: 18, bottom: 12, containLabel: true },
    xAxis: {
      type: "value",
      axisLabel: { color: "#97aac0", formatter: (value: number) => value / 1000 >= 1 ? `${(value / 1000).toFixed(1)}G` : `${value}` },
      splitLine: { lineStyle: { color: "rgba(255,255,255,0.06)" } }
    },
    yAxis: { type: "category", data: rows.map((port) => port.name), axisLabel: { color: "#edf4ff" } },
    series: [{
      type: "bar",
      data: rows.map((port) => ({ value: port.metrics.omada_port_link_speed_mbps ?? 0, itemStyle: { color: port.poe ? "#ffb648" : "#54d1ff" } })),
      barWidth: 16,
      itemStyle: { borderRadius: 99 }
    }]
  };
}

export function buildClientPrimaryOption(client: ClientRecord, meta: ClientMeta): EChartsOption {
  if (!client.wireless) {
    return {
      aria: chartAria(
        `${client.name} traffic: receive ${formatRateBits(client.metrics.omada_client_rx_rate ?? 0)}, ` +
        `transmit ${formatRateBits(client.metrics.omada_client_tx_rate ?? 0)}.`
      ),
      grid: { top: 10, left: 18, right: 18, bottom: 20, containLabel: true },
      xAxis: {
        type: "value",
        axisLabel: {
          color: "#97aac0",
          formatter: (value: number) => value >= 1024 * 1024 ? `${(value / (1024 * 1024)).toFixed(1)}M` : value >= 1024 ? `${(value / 1024).toFixed(1)}K` : `${value}`
        },
        splitLine: { lineStyle: { color: "rgba(255,255,255,0.06)" } }
      },
      yAxis: {
        type: "category",
        data: ["RX", "TX", "Traffic Down", "Traffic Up"],
        axisLabel: { color: "#edf4ff" }
      },
      series: [{
        type: "bar",
        data: [
          { value: client.metrics.omada_client_rx_rate ?? 0, itemStyle: { color: "#54d1ff" } },
          { value: client.metrics.omada_client_tx_rate ?? 0, itemStyle: { color: "#1eb980" } },
          { value: client.metrics.omada_client_traffic_down_bytes ?? 0, itemStyle: { color: "#ffb648" } },
          { value: client.metrics.omada_client_traffic_up_bytes ?? 0, itemStyle: { color: "#ff6b7e" } }
        ],
        barWidth: 16,
        itemStyle: { borderRadius: 99 }
      }]
    };
  }

  const signal = client.metrics.omada_client_signal_pct ?? 0;
  return {
    aria: chartAria(`${client.name} Wi-Fi signal is ${formatPercent(signal)}, rated ${meta.quality}.`),
    series: [{
      type: "gauge",
      center: ["50%", "58%"],
      radius: "84%",
      min: 0,
      max: 100,
      progress: { show: true, width: 14, itemStyle: { color: signal >= 70 ? "#1eb980" : signal >= 50 ? "#ffb648" : "#ff6b7e" } },
      axisLine: { lineStyle: { width: 14, color: [[1, "rgba(255,255,255,0.08)"]] } },
      axisTick: { show: false },
      splitLine: { show: false },
      axisLabel: { show: false },
      pointer: { show: false },
      anchor: { show: false },
      detail: { valueAnimation: true, offsetCenter: [0, "6%"], color: "#edf4ff", fontSize: 30, formatter: "{value}%" },
      title: { offsetCenter: [0, "42%"], color: "#97aac0", fontSize: 14 },
      data: [{ value: signal, name: meta.quality }]
    }]
  };
}

export function buildClientSecondaryOption(client: ClientRecord): EChartsOption {
  return {
    aria: chartAria(`${client.name} receive, transmit, download, and upload activity.`),
    grid: { top: 10, left: 18, right: 18, bottom: 20, containLabel: true },
    xAxis: { type: "category", data: ["RX", "TX", "Down act.", "Up act."], axisLabel: { color: "#97aac0" } },
    yAxis: {
      type: "value",
      axisLabel: {
        color: "#97aac0",
        formatter: (value: number) => value >= 1024 * 1024 ? `${(value / (1024 * 1024)).toFixed(1)}M` : value >= 1024 ? `${(value / 1024).toFixed(1)}K` : `${value}`
      },
      splitLine: { lineStyle: { color: "rgba(255,255,255,0.06)" } }
    },
    series: [{
      type: "bar",
      barWidth: 22,
      data: [
        { value: client.metrics.omada_client_rx_rate ?? 0, itemStyle: { color: "#54d1ff" } },
        { value: client.metrics.omada_client_tx_rate ?? 0, itemStyle: { color: "#1eb980" } },
        { value: client.metrics.omada_client_download_activity_bytes ?? 0, itemStyle: { color: "#ffb648" } },
        { value: client.metrics.omada_client_upload_activity_bytes ?? 0, itemStyle: { color: "#ff6b7e" } }
      ],
      itemStyle: { borderRadius: 99 }
    }]
  };
}

export function devicePrimarySignature(device: DeviceRecord, meta: DeviceMeta): string {
  return [
    device.key,
    device.name,
    device.metrics.omada_device_cpu_percentage ?? 0,
    device.metrics.omada_device_mem_percentage ?? 0,
    meta.connectedPorts,
    device.ports.length,
    device.clients.length,
    meta.uplinkMbps
  ].join("|");
}

export function deviceSecondarySignature(device: DeviceRecord, meta: DeviceMeta): string {
  if (device.type === "ap" && meta.radioRows.length) {
    return `ap|${device.name}|${meta.radioRows.map((row) => `${row.label}:${row.value}`).join("|")}`;
  }

  if (!meta.topPorts.length) {
    return deviceResourceSummarySignature(
      device.name,
      device.metrics.omada_device_cpu_percentage ?? 0,
      device.metrics.omada_device_mem_percentage ?? 0,
      device.clients.length
    );
  }

  return `ports|${device.name}|${meta.topPorts.map((port) => `${port.key}:${port.name}:${port.metrics.omada_port_link_speed_mbps ?? 0}:${port.poe ? 1 : 0}`).join("|")}`;
}

export function clientPrimarySignature(client: ClientRecord): string {
  if (!client.wireless) {
    return [
      client.key,
      client.name,
      client.metrics.omada_client_rx_rate ?? 0,
      client.metrics.omada_client_tx_rate ?? 0,
      client.metrics.omada_client_traffic_down_bytes ?? 0,
      client.metrics.omada_client_traffic_up_bytes ?? 0
    ].join("|");
  }

  return [
    client.key,
    client.name,
    client.metrics.omada_client_signal_pct ?? 0,
    client.metrics.omada_client_rssi_dbm ?? 0
  ].join("|");
}

export function clientSecondarySignature(client: ClientRecord): string {
  return [
    client.key,
    client.name,
    client.metrics.omada_client_rx_rate ?? 0,
    client.metrics.omada_client_tx_rate ?? 0,
    client.metrics.omada_client_download_activity_bytes ?? 0,
    client.metrics.omada_client_upload_activity_bytes ?? 0
  ].join("|");
}
