import { afterEach, beforeEach, expect, mock, test } from "bun:test"
import { mkdtempSync, rmSync, writeFileSync } from "fs"
import { tmpdir } from "os"
import { join } from "path"

// The real renderer creates nodes through @opentui/core; a plain object is enough to prove that a
// render falls back instead of throwing when the host theme is missing.
mock.module("@opentui/solid/jsx-runtime", () => ({
  jsx: (type: unknown, props: unknown) => ({ type, props }),
  jsxs: (type: unknown, props: unknown) => ({ type, props }),
}))

const { registerNotifySlots } = await import("./notify-switch-view")

let directory: string
let previous: string | undefined

function fakeContext() {
  const claims: { append: string; render: () => { type: unknown } }[] = []
  const ctx = {
    ui: {
      slot(claim: { append: string; render: () => { type: unknown } }) {
        claims.push(claim)
        return () => {}
      },
    },
  }
  return { ctx, claims }
}

const controller = {
  store: { enabled: true },
  enabled: () => true,
  setEnabled: () => true,
  dispose: () => {},
}

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), "notifier-notify-view-test-"))
  previous = process.env.OPENCODE_NOTIFIER_CONFIG_PATH
  process.env.OPENCODE_NOTIFIER_CONFIG_PATH = join(directory, "config.json")
  writeFileSync(join(directory, "config.json"), "{}")
})

afterEach(() => {
  if (previous === undefined) delete process.env.OPENCODE_NOTIFIER_CONFIG_PATH
  else process.env.OPENCODE_NOTIFIER_CONFIG_PATH = previous
  rmSync(directory, { recursive: true, force: true })
})

test("a missing host theme falls back to plain text instead of throwing", () => {
  const fake = fakeContext()
  registerNotifySlots(fake.ctx as never, controller)

  const rendered = fake.claims.map(claim => claim.render())
  expect(rendered).toHaveLength(2)
  expect(rendered[0].type).toBe("text")
  expect(rendered[1].type).toBe("text")
})
