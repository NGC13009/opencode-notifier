import { afterEach, beforeEach, expect, test } from "bun:test"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "fs"
import { tmpdir } from "os"
import { join } from "path"
import { setupToastUi } from "./toast"

let directory: string
let configPath: string
let previous: string | undefined

function readState() {
  return JSON.parse(readFileSync(join(directory, "opencode-notifier-state.json"), "utf-8"))
}

function fakeContext() {
  const shown: string[] = []
  const slots: string[] = []
  const store = { enabled: true }
  let layer: any
  const ctx = {
    keymap: { layer(input: () => any) { layer = input() } },
    storage: {
      memory(_key: string, { initial }: { initial: { enabled: boolean } }) {
        store.enabled = initial.enabled
        return [store, (mutation: (draft: { enabled: boolean }) => void) => mutation(store)]
      },
    },
    ui: {
      slot(claim: { append: string }) { slots.push(claim.append); return () => {} },
      toast: { show(options: { message: string }) { shown.push(options.message) } },
    },
    theme: {
      text: { feedback: { success: { base: "green" } }, muted: "gray" },
      border: { base: "white" },
      background: { raised: { base: "black" } },
    },
  }
  return { ctx, shown, slots, layer: () => layer }
}

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), "notifier-toast-ui-test-"))
  configPath = join(directory, "config.json")
  writeFileSync(configPath, "{}")
  previous = process.env.OPENCODE_NOTIFIER_CONFIG_PATH
  process.env.OPENCODE_NOTIFIER_CONFIG_PATH = configPath
})

afterEach(() => {
  if (previous === undefined) delete process.env.OPENCODE_NOTIFIER_CONFIG_PATH
  else process.env.OPENCODE_NOTIFIER_CONFIG_PATH = previous
  rmSync(directory, { recursive: true, force: true })
})

test("/toast on and off persist the master switch and report back", () => {
  const fake = fakeContext()
  const controller = setupToastUi(fake.ctx as never)
  expect(controller).toBeDefined()
  expect(fake.slots).toEqual(["sidebar.content", "home.footer.status"])

  const command = fake.layer().commands[0]
  command.run("off")
  expect(readState()).toEqual({ turn: 0, toastEnabled: false })
  expect(fake.shown.at(-1)).toContain("disabled")

  command.run("on")
  expect(readState()).toEqual({ turn: 0, toastEnabled: true })
  expect(fake.shown.at(-1)).toContain("enabled")
})

test("toastButton.show false keeps the command and drops both slots", () => {
  writeFileSync(configPath, JSON.stringify({ toastButton: { show: false } }))
  const fake = fakeContext()
  setupToastUi(fake.ctx as never)
  expect(fake.slots).toEqual([])
  expect(fake.layer().commands[0].slash.name).toBe("toast")
})

test("an unknown argument warns instead of toggling", () => {
  const fake = fakeContext()
  setupToastUi(fake.ctx as never)
  expect(() => fake.layer().commands[0].run("maybe")).not.toThrow()
  expect(fake.shown.at(-1)).toContain("Use /toast on|off")
  expect(readState).toThrow()
})
