import type { Plugin } from "@opencode/plugin/tui"
import { loadConfig } from "./config"
import { isToastEnabled, saveState } from "./state"

// How often the TUI re-reads the state file so edits from another window or from a text editor
// update the button. Polling also survives the atomic rename `saveState` uses.
export const TOAST_STATE_POLL_MS = 2000

export interface ToastController {
  // Reactive store for the button view; undefined when the host has no storage.
  readonly store: { enabled: boolean } | undefined
  enabled(): boolean
  setEnabled(value: boolean): boolean
  dispose(): void
}

// The command and the button share one store and one state write. The notifier reads the state
// file on every event, so both stay in sync without a callback. No JSX here: the slash command
// must keep working when the TUI renderer cannot be loaded.
export function createToastController(ctx: Plugin.Context): ToastController | undefined {
  const { keymap, storage, ui } = ctx
  if (!keymap?.layer) return undefined

  const memory = storage?.memory?.<{ enabled: boolean }>("toast", { initial: { enabled: isToastEnabled() } })
  const store = memory?.[0]
  const update = memory?.[1]

  const enabled = () => store ? store.enabled : isToastEnabled()

  const notify = (message: string, variant: "info" | "success" | "warning" | "error") => {
    try { ui?.toast?.show({ title: "OpenCode Notifier", message, variant }) } catch {}
  }

  const refresh = () => {
    try {
      if (!store) return
      const next = isToastEnabled()
      if (store.enabled === next) return
      update?.(draft => { draft.enabled = next })
    } catch {}
  }

  const setEnabled = (value: boolean) => {
    if (!saveState({ toastEnabled: value })) {
      notify("Could not save the switch. Check the state file path.", "error")
      return false
    }
    try { update?.(draft => { draft.enabled = value }) } catch {}
    notify(value ? "Notifications enabled." : "Notifications disabled.", value ? "success" : "warning")
    return true
  }

  keymap.layer(() => ({
    mode: "global",
    commands: [{
      id: "opencode-notifier.toast",
      title: "Notifier On/Off",
      description: "Enable or disable every alert: /toast on|off",
      group: "OpenCode Notifier",
      palette: true,
      suggested: true,
      slash: { name: "toast", arguments: true },
      run: (input) => {
        const action = (input ?? "").trim().toLowerCase()
        if (action === "on" || action === "开启") setEnabled(true)
        else if (action === "off" || action === "关闭") setEnabled(false)
        else if (action === "toggle" || action === "切换") setEnabled(!enabled())
        else if (action === "" || action === "status" || action === "状态") {
          notify(enabled() ? "Notifications are on." : "Notifications are off.", "info")
        } else {
          notify(`Unknown argument: ${action}. Use /toast on|off.`, "warning")
        }
      },
    }],
  }))

  // Another TUI or a manual edit changes the file behind our back; keep the button in step.
  const poll = store ? setInterval(refresh, TOAST_STATE_POLL_MS) : undefined
  poll?.unref?.()

  return {
    store,
    enabled,
    setEnabled,
    dispose() {
      if (poll) clearInterval(poll)
    },
  }
}
