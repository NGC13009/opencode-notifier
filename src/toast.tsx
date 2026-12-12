/** @jsxImportSource @opentui/solid */
import type { Plugin } from "@opencode/plugin/tui"
import { loadConfig } from "./config"
import { isToastEnabled, saveState } from "./state"

export interface ToastController {
  dispose(): void
}

function buttonLines(text: string): string[] {
  return text.split("\n").map(line => line.trim()).filter(line => line.length > 0)
}

// The button and `/toast` share one store so a click and a command update the same view. The
// notifier reads the state file on every event, so both stay in sync without a callback.
export function setupToastUi(ctx: Plugin.Context): ToastController | undefined {
  const { keymap, storage, ui } = ctx
  if (!keymap?.layer || !storage?.memory || !ui?.slot) return undefined

  const config = loadConfig()
  const [toast, updateToast] = storage.memory<{ enabled: boolean }>("toast", { initial: { enabled: isToastEnabled() } })

  const setEnabled = (value: boolean) => {
    saveState({ toastEnabled: value })
    updateToast(draft => { draft.enabled = value })
    try {
      ui.toast.show({
        title: "OpenCode Notifier",
        message: value ? "Toast notifications enabled." : "Toast notifications disabled.",
        variant: value ? "success" : "warning",
      })
    } catch {}
  }

  let disposeButton: (() => void) | undefined
  let disposeFooter: (() => void) | undefined
  if (config.toastButton.show) {
    disposeButton = ui.slot({
      append: "sidebar.content",
      render: () => {
        const lines = buttonLines(toast.enabled ? config.toastButton.enabledText : config.toastButton.disabledText)
        const [title = "", ...rest] = lines
        const strong = toast.enabled ? ctx.theme.text.feedback.success.base : ctx.theme.text.muted
        return (
          <box
            marginTop={1}
            paddingLeft={1}
            paddingRight={1}
            borderStyle="rounded"
            borderColor={toast.enabled ? ctx.theme.border.base : ctx.theme.text.muted}
            backgroundColor={ctx.theme.background.raised.base}
            onMouseDown={event => {
              event.preventDefault()
              setEnabled(!toast.enabled)
            }}
          >
            <box flexDirection="column">
              <text fg={strong}>{`${toast.enabled ? "●" : "○"} ${title}`}</text>
              {rest.map(line => <text fg={ctx.theme.text.muted}>{line}</text>)}
            </box>
          </box>
        )
      },
    })
    disposeFooter = ui.slot({
      append: "home.footer.status",
      render: () => (
        <text fg={toast.enabled ? ctx.theme.text.feedback.success.base : ctx.theme.text.muted}>
          {toast.enabled ? "🔔 toast" : "🔕 toast"}
        </text>
      ),
    })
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
        if (action === "on" || action === "开启") return setEnabled(true)
        if (action === "off" || action === "关闭") return setEnabled(false)
        if (action === "toggle" || action === "切换") return setEnabled(!toast.enabled)
        if (action === "" || action === "status" || action === "状态") {
          try {
            ui.toast.show({
              title: "OpenCode Notifier",
              message: toast.enabled ? "Toast notifications are on." : "Toast notifications are off.",
              variant: "info",
            })
          } catch {}
          return
        }
        try {
          ui.toast.show({
            title: "OpenCode Notifier",
            message: `Unknown argument: ${action}. Use /toast on|off.`,
            variant: "warning",
          })
        } catch {}
      },
    }],
  }))

  return {
    dispose() {
      disposeButton?.()
      disposeFooter?.()
    },
  }
}
