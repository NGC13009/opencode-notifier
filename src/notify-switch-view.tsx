/** @jsxImportSource @opentui/solid */
import type { Plugin } from "@opencode/plugin/tui"
import { loadConfig } from "./config"
import type { NotifySwitchController } from "./notify-switch"

function buttonLines(text: string): string[] {
  return text.split("\n").map(line => line.trim()).filter(line => line.length > 0)
}

// JSX lives here so the command and delivery do not depend on the TUI renderer. The caller loads
// this module dynamically and skips it when it cannot be imported.
export function registerNotifySlots(ctx: Plugin.Context, controller: NotifySwitchController): () => void {
  const config = loadConfig()
  const store = controller.store
  if (!config.notifyButton.show || !store || !ctx.ui?.slot) return () => {}

  const disposeButton = ctx.ui.slot({
    append: "sidebar.content",
    render: () => {
      try {
        const lines = buttonLines(store.enabled ? config.notifyButton.enabledText : config.notifyButton.disabledText)
        const [title = "", ...rest] = lines
        const strong = store.enabled ? ctx.theme.text.feedback.success.base : ctx.theme.text.muted
        return (
          <box
            marginTop={1}
            paddingLeft={1}
            paddingRight={1}
            borderStyle="rounded"
            borderColor={store.enabled ? ctx.theme.border.base : ctx.theme.text.muted}
            backgroundColor={ctx.theme.background.raised.base}
            onMouseDown={event => {
              event.preventDefault()
              try { controller.setEnabled(!store.enabled) } catch {}
            }}
          >
            <box flexDirection="column">
              <text fg={strong}>{`${store.enabled ? "●" : "○"} ${title}`}</text>
              {rest.map(line => <text fg={ctx.theme.text.muted}>{line}</text>)}
            </box>
          </box>
        )
      } catch {
        // A host with missing theme tokens must lose the button, not the whole TUI.
        return <text>{store.enabled ? "Notifier: ON" : "Notifier: OFF"}</text>
      }
    },
  })
  const disposeFooter = ctx.ui.slot({
    append: "home.footer.status",
    render: () => {
      try {
        return (
          <text fg={store.enabled ? ctx.theme.text.feedback.success.base : ctx.theme.text.muted}>
            {store.enabled ? "🔔 notifier" : "🔕 notifier"}
          </text>
        )
      } catch {
        return <text>{store.enabled ? "🔔" : "🔕"}</text>
      }
    },
  })
  return () => {
    disposeButton()
    disposeFooter()
  }
}
