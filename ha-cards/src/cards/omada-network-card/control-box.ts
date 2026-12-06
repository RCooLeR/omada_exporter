import { html, nothing } from "lit";
import { controlAvailable, controlScopeLabel } from "../../domain/control-model";
import type { ControlTarget } from "../../domain/control-model";
import type { HassEntity } from "../../types/ha-types";
import type { ControlState } from "./omada-network-card.model";

export interface ControlBoxActions {
  begin(target: ControlTarget): void;
  confirm(): void;
  cancel(): void;
}

/**
 * Two-step control button for one target: the action, then a confirmation naming the
 * equipment and its scope. state is the card's control state when it belongs to target.
 */
export function renderControlBox(
  target: ControlTarget,
  entity: HassEntity,
  state: ControlState | undefined,
  pending: boolean,
  actions: ControlBoxActions
) {
  const label = target.action === "reboot_device" ? "Reboot device" : target.action === "reconnect_client" ? "Reconnect Wi-Fi client" : "Power-cycle PoE port";
  const warning = target.action === "reboot_device"
    ? "Rebooting disconnects this device and may interrupt the network and access to this bridge."
    : target.action === "reconnect_client"
      ? "This momentarily disconnects the client's Wi-Fi connection; reconnecting depends on the client."
      : "This cuts power to all equipment powered through this port before restoring it. A hard power loss may interrupt the network, access to this bridge and unsaved work on connected equipment.";
  const available = controlAvailable(entity);
  return html`<div class="control-box" aria-busy=${state?.phase === "pending"}>
    ${state?.phase === "confirm" ? html`
      <p><strong>${label}: ${target.name}</strong> · ${target.mac}</p>
      ${target.action === "power_cycle_poe" && target.poweredDeviceMac ? html`<p>Powered endpoint: ${target.poweredDeviceName || target.poweredDeviceMac} · ${target.poweredDeviceMac}</p>` : nothing}
      <p>${controlScopeLabel(target)}</p>
      <p>${warning}</p>
      <div class="control-actions">
        <button type="button" class="control-action danger" ?disabled=${!available || pending}
          aria-label=${`Confirm ${label.toLowerCase()} for ${target.name} at ${controlScopeLabel(target)}`}
          @click=${() => actions.confirm()}>Confirm ${label.toLowerCase()}</button>
        <button type="button" class="control-action" @click=${() => actions.cancel()}>Cancel</button>
      </div>
    ` : html`
      <div class="control-actions">
        <button type="button" class="control-action" ?disabled=${!available || pending}
          aria-label=${`${label} ${target.name} at ${controlScopeLabel(target)}`}
          @click=${() => actions.begin(target)}>${state?.phase === "pending" ? "Sending request…" : label}</button>
        ${!available ? html`<span>Unavailable</span>` : nothing}
      </div>
    `}
    ${state?.message ? html`<p class=${state.phase === "error" ? "control-error" : ""} role=${state.phase === "error" ? "alert" : "status"}>${state.message}</p>` : nothing}
  </div>`;
}
