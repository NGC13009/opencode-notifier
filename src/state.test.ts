import { afterEach, beforeEach, expect, test } from "bun:test"
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "fs"
import { tmpdir } from "os"
import { join } from "path"
import { isNotifyEnabled, loadState, saveState } from "./state"

let directory: string
let configPath: string
let previous: string | undefined

function statePath() {
  return join(directory, "opencode-notifier-state.json")
}

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), "notifier-state-test-"))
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

test("missing state enables notifications and starts the counter at zero", () => {
  expect(loadState()).toEqual({ turn: 0, notifyEnabled: true })
  expect(isNotifyEnabled()).toBe(true)
})

test("saving one field keeps the other", () => {
  expect(saveState({ notifyEnabled: false })).toBe(true)
  expect(saveState({ turn: 7 })).toBe(true)
  expect(loadState()).toEqual({ turn: 7, notifyEnabled: false })
  expect(JSON.parse(readFileSync(statePath(), "utf-8"))).toEqual({ turn: 7, notifyEnabled: false })
})

test("a missing state directory is created", () => {
  const nested = join(directory, "nested", "config.json")
  process.env.OPENCODE_NOTIFIER_CONFIG_PATH = nested
  expect(saveState({ notifyEnabled: false })).toBe(true)
  expect(existsSync(join(directory, "nested", "opencode-notifier-state.json"))).toBe(true)
  expect(loadState()).toEqual({ turn: 0, notifyEnabled: false })
})

test("an unwritable state path reports failure", () => {
  const blocker = join(directory, "not-a-directory")
  writeFileSync(blocker, "x")
  process.env.OPENCODE_NOTIFIER_CONFIG_PATH = join(blocker, "config.json")
  expect(saveState({ notifyEnabled: false })).toBe(false)
})

test("invalid state falls back to defaults", () => {
  writeFileSync(statePath(), "not json")
  expect(loadState()).toEqual({ turn: 0, notifyEnabled: true })
})
