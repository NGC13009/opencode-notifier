import { afterAll, afterEach, beforeEach, expect, test } from "bun:test"
import { mkdtempSync, rmSync, writeFileSync } from "fs"
import { tmpdir } from "os"
import { join } from "path"
import { createNotifier } from "./notifier"
import { loadState } from "./state"

const directory = mkdtempSync(join(tmpdir(), "notifier-notify-switch-test-"))
const configPath = join(directory, "config.json")
const statePath = join(directory, "opencode-notifier-state.json")
let previous: string | undefined
let previousWrite: typeof process.stdout.write
let writes: string[]
let notifier: ReturnType<typeof createNotifier>

beforeEach(() => {
  previous = process.env.OPENCODE_NOTIFIER_CONFIG_PATH
  process.env.OPENCODE_NOTIFIER_CONFIG_PATH = configPath
  writeFileSync(configPath, JSON.stringify({
    sound: false, bell: false, suppressWhenFocused: false, notificationSystem: "ghostty",
    events: { session_started: false, client_connected: false },
    messages: { complete: "NOTIFY_GATE_DONE" },
  }))
  writes = []
  previousWrite = process.stdout.write
  process.stdout.write = ((chunk: unknown, ...args: unknown[]) => {
    writes.push(String(chunk))
    const callback = args.find(value => typeof value === "function") as (() => void) | undefined
    callback?.()
    return true
  }) as typeof process.stdout.write
  notifier = createNotifier({
    info: async id => ({ isChild: false, title: id }),
    elapsed: async () => null,
    permissionPending: async () => true,
  }, directory)
})

afterEach(() => {
  notifier.dispose()
  process.stdout.write = previousWrite
  if (previous === undefined) delete process.env.OPENCODE_NOTIFIER_CONFIG_PATH
  else process.env.OPENCODE_NOTIFIER_CONFIG_PATH = previous
})

afterAll(() => rmSync(directory, { recursive: true, force: true }))

test("the master switch silences every channel", async () => {
  writeFileSync(statePath, JSON.stringify({ turn: 0, notifyEnabled: false }))
  await notifier.notify("complete")
  expect(writes.filter(value => value.includes("NOTIFY_GATE_DONE"))).toHaveLength(0)
  // A silenced event never reaches handleEvent, so no channel runs.
  expect(loadState().turn).toBe(0)

  writeFileSync(statePath, JSON.stringify({ turn: 0, notifyEnabled: true }))
  await notifier.notify("complete")
  expect(writes.filter(value => value.includes("NOTIFY_GATE_DONE"))).toHaveLength(1)
})

test("the counter reaches the state file only when a message shows {turn}", async () => {
  // A distinct message skips the popup debounce shared with the test above.
  writeFileSync(configPath, JSON.stringify({
    sound: false, bell: false, suppressWhenFocused: false, notificationSystem: "ghostty",
    events: { session_started: false, client_connected: false },
    messages: { complete: "COUNTER_GATE_DONE" },
  }))
  writeFileSync(statePath, JSON.stringify({ turn: 5, notifyEnabled: true }))
  await notifier.notify("complete")
  expect(writes.filter(value => value.includes("COUNTER_GATE_DONE"))).toHaveLength(1)
  expect(loadState().turn).toBe(5)

  writeFileSync(configPath, JSON.stringify({
    sound: false, bell: false, suppressWhenFocused: false, notificationSystem: "ghostty",
    events: { session_started: false, client_connected: false },
    messages: { complete: "COUNTER_TURN_DONE {turn}" },
  }))
  await notifier.notify("complete")
  // The in-memory count wins over a stale file value, so a write shows up as a different number.
  expect(loadState().turn).not.toBe(5)
})
