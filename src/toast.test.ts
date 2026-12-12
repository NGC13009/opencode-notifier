import { afterEach, beforeEach, expect, jest, test } from "bun:test"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "fs"
import { tmpdir } from "os"
import { join } from "path"
import { TOAST_STATE_POLL_MS, createToastController } from "./toast"
import type { ToastController } from "./toast"
import { registerToastSlots } from "./toast-view"

let directory: string
let configPath: string
let previous: string | undefined
let controllers: ToastController[] = []

function readState() {
  return JSON.parse(readFileSync(join(directory, "opencode-notifier-state.json"), "utf-8"))
}

function create(fake: ReturnType<typeof fakeContext>): ToastController | undefined {
  const controller = createToastController(fake.ctx as never)
  if (controller) controllers.push(controller)
  return controller
}

function fakeContext() {
  const shown: string[] = []
  const slots: string[] = []
  const claims: { append: string; render: () => unknown }[] = []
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
      slot(claim: { append: string; render: () => unknown }) { slots.push(claim.append); claims.push(claim); return () => {} },
      toast: { show(options: { message: string }) { shown.push(options.message) } },
    },
    theme: {
      text: { feedback: { success: { base: "green" } }, muted: "gray" },
      border: { base: "white" },
      background: { raised: { base: "black" } },
    },
  }
  return { ctx, shown, slots, claims, store, layer: () => layer }
}

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), "notifier-toast-ui-test-"))
  configPath = join(directory, "config.json")
  writeFileSync(configPath, "{}")
  previous = process.env.OPENCODE_NOTIFIER_CONFIG_PATH
  process.env.OPENCODE_NOTIFIER_CONFIG_PATH = configPath
})

afterEach(() => {
  for (const controller of controllers) controller.dispose()
  controllers = []
  jest.useRealTimers()
  if (previous === undefined) delete process.env.OPENCODE_NOTIFIER_CONFIG_PATH
  else process.env.OPENCODE_NOTIFIER_CONFIG_PATH = previous
  rmSync(directory, { recursive: true, force: true })
})

test("/toast on and off persist the master switch and report back", () => {
  const fake = fakeContext()
  const controller = create(fake)
  expect(controller).toBeDefined()

  const command = fake.layer().commands[0]
  command.run("off")
  expect(readState()).toEqual({ turn: 0, toastEnabled: false })
  expect(controller!.enabled()).toBe(false)
  expect(fake.shown.at(-1)).toContain("disabled")

  command.run("on")
  expect(readState()).toEqual({ turn: 0, toastEnabled: true })
  expect(controller!.enabled()).toBe(true)
  expect(fake.shown.at(-1)).toContain("enabled")
})

test("the command stays available when the button view is not registered", () => {
  const fake = fakeContext()
  create(fake)
  // No registerToastSlots call here: this is the fallback when the renderer cannot load.
  expect(fake.layer().commands[0].slash.name).toBe("toast")
  fake.layer().commands[0].run("toggle")
  expect(readState()).toEqual({ turn: 0, toastEnabled: false })
})

test("toastButton.show false keeps the command and drops both slots", () => {
  writeFileSync(configPath, JSON.stringify({ toastButton: { show: false } }))
  const fake = fakeContext()
  const controller = create(fake)!
  registerToastSlots(fake.ctx as never, controller)
  expect(fake.slots).toEqual([])
  expect(fake.layer().commands[0].slash.name).toBe("toast")
})

test("the button registers both slots by default", () => {
  const fake = fakeContext()
  const controller = create(fake)!
  registerToastSlots(fake.ctx as never, controller)
  expect(fake.slots).toEqual(["sidebar.content", "home.footer.status"])
})

test("the button follows an external state change", () => {
  jest.useFakeTimers()
  const fake = fakeContext()
  const controller = create(fake)!
  expect(controller.enabled()).toBe(true)

  writeFileSync(join(directory, "opencode-notifier-state.json"), JSON.stringify({ turn: 0, toastEnabled: false }))
  jest.advanceTimersByTime(TOAST_STATE_POLL_MS)

  expect(controller.enabled()).toBe(false)
  expect(fake.store.enabled).toBe(false)
})

test("/toast creates a missing state directory", () => {
  const nested = join(directory, "nested", "config.json")
  process.env.OPENCODE_NOTIFIER_CONFIG_PATH = nested
  const fake = fakeContext()
  const controller = create(fake)!
  expect(controller.setEnabled(false)).toBe(true)
  expect(JSON.parse(readFileSync(join(directory, "nested", "opencode-notifier-state.json"), "utf-8")).toastEnabled)
    .toBe(false)
})

test("an unwritable state file reports an error instead of toggling the view", () => {
  const blocker = join(directory, "not-a-directory")
  writeFileSync(blocker, "x")
  process.env.OPENCODE_NOTIFIER_CONFIG_PATH = join(blocker, "config.json")
  const fake = fakeContext()
  const controller = create(fake)!
  expect(controller.setEnabled(false)).toBe(false)
  expect(fake.shown.at(-1)).toContain("Could not save")
})
