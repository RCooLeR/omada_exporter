import type { EChartsOption } from "echarts";
import { html, LitElement, nothing } from "lit";
import { unsafeSVG } from "lit/directives/unsafe-svg.js";
import logoDark from "../../assets/logo-dark.svg?raw";
import logoLight from "../../assets/logo-light.svg?raw";
import { ChartController } from "../../components/chart-controller";
import { controlAvailable, controlTarget, findControlEntity, poePortTargets, poePoweredTarget } from "../../domain/control-model";
import type { ControlTarget } from "../../domain/control-model";
import { formatPercent } from "../../domain/format";
import { cardHassChanged, findWanForRow, getDashboardModel } from "../../domain/model";
import { registerCustomCard } from "../../ha/register-card";
import type {
  ClientRecord,
  DashboardModel,
  DeviceRecord,
  HomeAssistant,
  LinkRow,
  LovelaceCardConfig
} from "../../types/ha-types";
import { renderControlBox } from "./control-box";
import { renderClientDetail, renderDeviceDetail, type DetailContext } from "./detail-views";
import { renderDpiDetail } from "./dpi-detail";
import { renderClientList, renderDeviceList } from "./inventory-lists";
import { renderIspTable, renderVpnTable } from "./link-tables";
import {
  buildClientPrimaryOption,
  buildClientSecondaryOption,
  buildDevicePrimaryOption,
  buildDeviceSecondaryOption,
  cachedChartOption,
  clientPrimarySignature,
  clientSecondarySignature,
  devicePrimarySignature,
  deviceSecondarySignature,
  type ChartOptionCacheEntry
} from "./omada-network-card.charts";
import {
  buildClientMeta,
  buildDeviceMeta,
  controlContextKey,
  filterClients,
  filterDevices,
  selectionExists,
  vpnPeerCountLabel,
  type ClientFilter,
  type ClientMeta,
  type ControlState,
  type DeviceFilter,
  type DeviceMeta,
  type Selection
} from "./omada-network-card.model";
import { omadaNetworkCardStyles } from "./omada-network-card.styles";

export class OmadaNetworkCard extends LitElement {
  static override properties = {
    hass: { attribute: false, noAccessor: true },
    _config: { state: true },
    _model: { state: true },
    _selection: { state: true },
    _dpiCategoryFilters: { state: true },
    _clientFilter: { state: true },
    _deviceFilter: { state: true },
    _controlState: { state: true },
    _controlPending: { state: true }
  };

  static override styles = omadaNetworkCardStyles;

  private _hass: HomeAssistant | undefined;
  public get hass(): HomeAssistant | undefined { return this._hass; }
  public set hass(value: HomeAssistant | undefined) {
    const previous = this._hass;
    this._hass = value;
    if (cardHassChanged(value, previous, this._config)) this.requestUpdate("hass", previous);
  }
  private _config?: LovelaceCardConfig;
  private _model?: DashboardModel;
  private _selection: Selection | undefined;
  private _dpiCategoryFilters: ReadonlyMap<string, string> = new Map();
  private _clientFilter: ClientFilter = "all";
  private _deviceFilter: DeviceFilter = "all";
  private _filteredClients: ClientRecord[] = [];
  private _filteredDevices: DeviceRecord[] = [];
  private _visibleClients: ClientRecord[] = [];
  private _visibleDevices: DeviceRecord[] = [];
  private _pendingUpdateCount = 0;
  private _selectedDevice: DeviceRecord | undefined;
  private _selectedClient: ClientRecord | undefined;
  private _controlState: ControlState | undefined;
  private _controlPending = false;
  private readonly _chartController = new ChartController(this, () => this.syncCharts());
  private readonly _deviceMeta = new WeakMap<DeviceRecord, DeviceMeta>();
  private readonly _clientMeta = new WeakMap<ClientRecord, ClientMeta>();
  private readonly _devicePrimaryOptionCache = new WeakMap<DeviceRecord, ChartOptionCacheEntry>();
  private readonly _deviceSecondaryOptionCache = new WeakMap<DeviceRecord, ChartOptionCacheEntry>();
  private readonly _clientPrimaryOptionCache = new WeakMap<ClientRecord, ChartOptionCacheEntry>();
  private readonly _clientSecondaryOptionCache = new WeakMap<ClientRecord, ChartOptionCacheEntry>();
  public setConfig(config: LovelaceCardConfig): void {
    if (!config?.type) {
      throw new Error("Card type is required");
    }
    this._controlState = undefined;
    this._config = { logo_mode: "auto", device_limit: 100, client_limit: 150, show_vpn_peers: true, ...config };
  }

  public getCardSize(): number {
    return 16;
  }

  protected override willUpdate(changed: Map<string, unknown>): void {
    let modelChanged = false;
    const configChanged = changed.has("_config");
    if ((changed.has("hass") || configChanged) && this.hass) {
      this._model = getDashboardModel(this.hass, this._config);
      modelChanged = true;
    }

    if (modelChanged || changed.has("_clientFilter")) {
      this._filteredClients = this.computeFilteredClients();
    }

    if (modelChanged || changed.has("_deviceFilter")) {
      this._filteredDevices = this.computeFilteredDevices();
    }

    if (modelChanged && this._model) {
      const model = this._model;
      this._dpiCategoryFilters = new Map([...this._dpiCategoryFilters].filter(([siteKey, categoryKey]) =>
        model.dpi.sites.some((site) => site.key === siteKey && site.categories.some((row) => row.key === categoryKey))
      ));
      this._pendingUpdateCount = model.devices.reduce(
        (count, device) => count + (this.getDeviceMeta(device).pendingUpdate ? 1 : 0),
        0
      );
      if (!this._selection || !selectionExists(this._model, this._selection)) {
        const device = model.devices[0];
        const client = this._filteredClients[0];
        this._selection = device ? { kind: "device", key: device.key } : client ? { kind: "client", key: client.key } : model.dpi.available ? { kind: "dpi", key: "dpi" } : undefined;
      }
    }

    if (modelChanged || configChanged || changed.has("_clientFilter") || changed.has("_deviceFilter")) {
      this.refreshVisibleLists();
    }

    if (modelChanged || changed.has("_selection")) {
      this.refreshSelectedRecords();
    }
    if (this._controlState && (this._controlState.context !== this.controlContext() ||
        !this.currentControl(this._controlState.target))) {
      this._controlState = undefined;
    }
  }

  private refreshVisibleLists(): void {
    this._visibleDevices = this._filteredDevices.slice(0, this._config?.device_limit ?? this._filteredDevices.length);
    this._visibleClients = this._filteredClients.slice(0, this._config?.client_limit ?? this._filteredClients.length);
  }

  private refreshSelectedRecords(): void {
    if (!this._model || !this._selection) {
      this._selectedDevice = undefined;
      this._selectedClient = undefined;
      return;
    }

    this._selectedDevice = this._selection.kind === "device" ? this._model.deviceByKey.get(this._selection.key) : undefined;
    this._selectedClient = this._selection.kind === "client" ? this._model.clientByKey.get(this._selection.key) : undefined;
  }

  protected override render() {
    if (!this._config) {
      return html`<ha-card><div class="empty">Card is not configured.</div></ha-card>`;
    }
    if (!this._model) {
      return html`<ha-card><div class="empty">Waiting for Omada MQTT entities.</div></ha-card>`;
    }
    return html`
      <ha-card>
        <div class="frame">
          <section class="header">
            <div class="panel brand">
              <div class="brand-logo">${unsafeSVG(this.logoSvg)}</div>
            </div>
            <div class="panel header-right">
              <div class="chips ${this._model.dpi.available ? "has-dpi" : ""}">${this.renderSummaryChips()}</div>
              <div class="link-grid">
                <div class="panel table-card">${this.renderIspBlock()}</div>
                <div class="panel table-card">${renderVpnTable(this._model, this._config?.show_vpn_peers !== false)}</div>
              </div>
            </div>
          </section>
          <section class="content">
            <div class="panel list-panel">${renderDeviceList({
              model: this._model,
              visible: this._visibleDevices,
              filteredCount: this._filteredDevices.length,
              filter: this._deviceFilter,
              selection: this._selection,
              meta: (device) => this.getDeviceMeta(device),
              select: (key) => this.selectDevice(key),
              setFilter: (filter) => this.setDeviceFilter(filter)
            })}</div>
            <div id="inspection-detail" class="panel detail-panel">${this.renderDetail()}</div>
            <div class="panel list-panel">${renderClientList({
              visible: this._visibleClients,
              filteredCount: this._filteredClients.length,
              filter: this._clientFilter,
              selection: this._selection,
              meta: (client) => this.getClientMeta(client),
              select: (key) => this.selectClient(key),
              setFilter: (filter) => this.setClientFilter(filter)
            })}</div>
          </section>
        </div>
      </ha-card>
    `;
  }

  private computeFilteredClients(filter = this._clientFilter): ClientRecord[] {
    return filterClients(this._model?.clients ?? [], filter, (client) => this.getClientMeta(client).liveRate);
  }

  private computeFilteredDevices(filter = this._deviceFilter): DeviceRecord[] {
    return filterDevices(this._model?.devices ?? [], filter);
  }

  private setDeviceFilter(filter: DeviceFilter): void {
    if (this._deviceFilter === filter) {
      return;
    }

    const nextDevices = this.computeFilteredDevices(filter);
    this._deviceFilter = filter;

    if (this._selection?.kind === "device" && !nextDevices.some((device) => device.key === this._selection?.key)) {
      const fallback = nextDevices[0];
      if (fallback) {
        this.selectDevice(fallback.key);
      }
    }
  }

  private setClientFilter(filter: ClientFilter): void {
    if (this._clientFilter === filter) {
      return;
    }

    const nextClients = this.computeFilteredClients(filter);
    this._clientFilter = filter;

    if (this._selection?.kind === "client" && !nextClients.some((client) => client.key === this._selection?.key)) {
      const fallback = nextClients[0];
      if (fallback) {
        this.selectClient(fallback.key);
      }
    }
  }

  private get logoSvg(): string {
    const mode = this._config?.logo_mode ?? "auto";
    const darkMode = this.hass?.themes?.darkMode ?? true;
    if (mode === "light") {
      return logoLight;
    }
    if (mode === "dark") {
      return logoDark;
    }
    return darkMode ? logoDark : logoLight;
  }

  private selectDevice(key: string): void {
    if (this._selection?.kind !== "device" || this._selection.key !== key) this._controlState = undefined;
    this._selection = { kind: "device", key };
  }

  private selectClient(key: string): void {
    if (this._selection?.kind !== "client" || this._selection.key !== key) this._controlState = undefined;
    this._selection = { kind: "client", key };
  }

  private selectDpiCategory(siteKey: string, categoryKey: string | undefined): void {
    const filters = new Map(this._dpiCategoryFilters);
    if (categoryKey === undefined) {
      filters.delete(siteKey);
    } else {
      filters.set(siteKey, categoryKey);
    }
    this._dpiCategoryFilters = filters;
  }

  private renderSummaryChips() {
    const summary = this._model!.siteSummary;
    const totalClients = summary.wiredClients + summary.wirelessClients;
    const chips = [
      { label: "Clients", value: String(totalClients), sub: `${summary.wirelessClients} wireless` },
      { label: "Devices", value: String(this._model!.devices.length), sub: `${summary.devicesOnline} online` },
      { label: "Updates", value: String(this._pendingUpdateCount), sub: "Devices pending" },
      { label: "Peak CPU", value: formatPercent(summary.maxCpu), sub: summary.maxCpuDevice || "-" },
      { label: "Peak RAM", value: formatPercent(summary.maxMem), sub: summary.maxMemDevice || "-" },
      { label: "VPN", value: String(this._model!.vpns.length), sub: vpnPeerCountLabel(this._model) }
    ].map(
      (chip) => html`
        <div class="chip">
          <div class="chip-copy">
            <div class="chip-label">${chip.label}</div>
            <div class="chip-sub">${chip.sub}</div>
          </div>
          <div class="chip-value">${chip.value}</div>
        </div>
      `
    );
    const dpi = this._model!.dpi;
    return html`${chips}${dpi.available ? html`
      <button type="button" class="chip ${this._selection?.kind === "dpi" ? "active" : ""}"
        aria-label="Show DPI traffic insights" aria-controls="inspection-detail" aria-pressed=${this._selection?.kind === "dpi"}
        @click=${() => { this._controlState = undefined; this._selection = { kind: "dpi", key: "dpi" }; }}>
        <span class="chip-copy"><span class="chip-label">DPI</span><span class="chip-sub">${dpi.categories.length} categories</span></span>
        <span class="chip-value">${dpi.applications.length} apps</span>
      </button>
    ` : nothing}`;
  }

  private renderIspBlock() {
    return renderIspTable(this._model!, (row) => this.findWanFor(row));
  }

  private renderDetail() {
    if (!this._model || !this._selection) {
      return html`<div class="empty">Select a device or client to inspect it.</div>`;
    }
    if (this._selection.kind === "dpi") {
      return renderDpiDetail(this._model.dpi, this._dpiCategoryFilters, (siteKey, categoryKey) => this.selectDpiCategory(siteKey, categoryKey));
    }
    const ctx: DetailContext = {
      hass: this.hass,
      deviceMeta: (device) => this.getDeviceMeta(device),
      clientMeta: (client) => this.getClientMeta(client),
      renderControl: (target) => this.renderControl(target),
      selectClient: (key) => this.selectClient(key)
    };
    if (this._selection.kind === "device") {
      return this._selectedDevice ? renderDeviceDetail(this._selectedDevice, ctx) : html`<div class="empty">Device not found.</div>`;
    }
    return this._selectedClient ? renderClientDetail(this._selectedClient, ctx) : html`<div class="empty">Client not found.</div>`;
  }

  private controlContext(): string {
    return controlContextKey(this._selection, this._config);
  }

  private currentControl(requested: ControlTarget) {
    if (!this.hass || typeof this.hass.callService !== "function" || !this._selection || this._selection.kind === "dpi") return undefined;
    // Re-read the current HA snapshot, even if Lit has not processed a pending
    // selection/configuration/state update yet.
    const model = getDashboardModel(this.hass, this._config);
    const kind = this._selection.kind;
    const record = kind === "device" ? model.deviceByKey.get(this._selection.key) : model.clientByKey.get(this._selection.key);
    if (!record) return undefined;
    const targets = [controlTarget(kind, record), poePoweredTarget(this.hass, kind, record)];
    if (kind === "device") targets.push(...poePortTargets(this.hass, record as DeviceRecord));
    const target = targets.find((entry) => entry?.key === requested.key);
    if (!target) return undefined;
    const entity = findControlEntity(this.hass, target);
    return entity ? { target, entity } : undefined;
  }

  private beginControl(target: ControlTarget): void {
    if (this._controlPending) return;
    const current = this.currentControl(target);
    if (!current || current.target.key !== target.key || !controlAvailable(current.entity)) return;
    this._controlState = { phase: "confirm", context: this.controlContext(), target, entityId: current.entity.entity_id };
  }

  private async confirmControl(): Promise<void> {
    const confirmation = this._controlState;
    if (!confirmation || confirmation.phase !== "confirm" || this._controlPending) return;
    const current = this.currentControl(confirmation.target);
    if (confirmation.context !== this.controlContext()) {
      this._controlState = undefined;
      return;
    }
    if (!current || current.target.key !== confirmation.target.key || current.entity.entity_id !== confirmation.entityId || !controlAvailable(current.entity)) {
      this._controlState = { ...confirmation, phase: "error", message: "Control is no longer available. Refresh the selection before trying again." };
      return;
    }
    const operation: ControlState = { ...confirmation, phase: "pending" };
    this._controlPending = true;
    this._controlState = operation;
    try {
      await this.hass!.callService!("button", "press", { entity_id: operation.entityId });
      if (this._controlState === operation && operation.context === this.controlContext() && this.currentControl(operation.target)) {
        this._controlState = { ...operation, phase: "success", message: "Request sent to bridge. This does not confirm the controller completed the operation." };
      }
    } catch {
      if (this._controlState === operation && operation.context === this.controlContext() && this.currentControl(operation.target)) {
        this._controlState = { ...operation, phase: "error", message: "Unable to send the request through Home Assistant. Check your permissions, bridge availability and logs before retrying." };
      }
    } finally {
      this._controlPending = false;
    }
  }

  private renderControl(target: ControlTarget | undefined) {
    if (!target || !this.hass || typeof this.hass.callService !== "function") return nothing;
    const entity = findControlEntity(this.hass, target);
    if (!entity) return nothing;
    const state = this._controlState?.target.key === target.key && this._controlState.context === this.controlContext() ? this._controlState : undefined;
    return renderControlBox(target, entity, state, this._controlPending, {
      begin: (requested) => this.beginControl(requested),
      confirm: () => this.confirmControl(),
      cancel: () => { this._controlState = undefined; }
    });
  }

  private getDeviceMeta(device: DeviceRecord): DeviceMeta {
    let meta = this._deviceMeta.get(device);
    if (!meta) {
      meta = buildDeviceMeta(device);
      this._deviceMeta.set(device, meta);
    }
    return meta;
  }

  private getClientMeta(client: ClientRecord): ClientMeta {
    let meta = this._clientMeta.get(client);
    if (!meta) {
      meta = buildClientMeta(client, this._model);
      this._clientMeta.set(client, meta);
    }
    return meta;
  }

  private findWanFor(row: LinkRow): LinkRow | undefined {
    if (!this._model) {
      return undefined;
    }

    return findWanForRow(this._model, row);
  }

  private syncCharts(): void {
    if (!this._model) {
      this._chartController.clear();
      return;
    }
    if (this._selection?.kind === "device" && this._selectedDevice) {
      const device = this._selectedDevice;
      const meta = this.getDeviceMeta(device);
      const primarySignature = devicePrimarySignature(device, meta);
      const secondarySignature = deviceSecondarySignature(device, meta);
      this.renderChart(
        "detail-primary",
        cachedChartOption(this._devicePrimaryOptionCache, device, primarySignature, () => buildDevicePrimaryOption(device, meta)),
        primarySignature
      );
      this.renderChart(
        "detail-secondary",
        cachedChartOption(this._deviceSecondaryOptionCache, device, secondarySignature, () => buildDeviceSecondaryOption(device, meta)),
        secondarySignature
      );
    } else if (this._selection?.kind === "client" && this._selectedClient) {
      const client = this._selectedClient;
      const primarySignature = clientPrimarySignature(client);
      const secondarySignature = clientSecondarySignature(client);
      this.renderChart(
        "detail-primary",
        cachedChartOption(this._clientPrimaryOptionCache, client, primarySignature, () =>
          buildClientPrimaryOption(client, this.getClientMeta(client))
        ),
        primarySignature
      );
      this.renderChart(
        "detail-secondary",
        cachedChartOption(this._clientSecondaryOptionCache, client, secondarySignature, () => buildClientSecondaryOption(client)),
        secondarySignature
      );
    } else {
      this._chartController.clear();
    }
  }

  private renderChart(key: string, option: EChartsOption, signature: string): void {
    const element = this.renderRoot.querySelector<HTMLElement>(`[data-chart="${key}"]`);
    if (!element) {
      return;
    }
    this._chartController.render(key, element, option, signature);
  }
}

registerCustomCard(customElements, window, "omada-network-card", OmadaNetworkCard, {
  type: "omada-network-card",
  name: "Omada Network Card",
  description: "Full-screen Omada operations card for Home Assistant."
});
