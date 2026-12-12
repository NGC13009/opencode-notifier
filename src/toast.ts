import type { Plugin } from "@opencode/plugin/tui"
import { loadConfig } from "./config"
import { isToastEnabled, saveState } from "./state"

export interface ToastController {
  // Reactive store for the button view; undefined when the host has no storage.
  readonly store: { enabled: boolean } | undefined
  enabled(): boolean
  setEnabled(value: boolean): boolean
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

  const setEnabled = (value: boolean) => {
    if (!saveState({ toastEnabled: value })) {
      notify("Could not save the switch. Check the state file path.", "error")
      return false
    }
    update?.(draft => { draft.enabled = value })
    notify(value ? "Toast notifications enabled." : "Toast notifications disabled.", value ? "success" : "warning")
    return true
  }

  keymap.layer(() => ({
    mode: "global",
    commands: [{
      id: "opencode-notifier.toast",
      title: "Toast Notify",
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
          notify(enabled() ? "Toast notifications are on." : "Toast notifications are off.", "info")
        } else {
          notify(`Unknown argument: ${action}. Use /toast on|off.`, "warning")
        }
      },
    }],
  }))

  return { store, enabled, setEnabled }
}
