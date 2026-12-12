import { mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "fs"
import { dirname } from "path"
import { getStatePath } from "./config"

// Runtime state shared by every host and process through a small JSON file next to the config.
// `notifyEnabled` is the master switch behind the TUI button and `/notify on|off`; `turn` is the
// alert counter used by `{turn}`.
export interface NotifierState {
  turn: number
  notifyEnabled: boolean
}

const DEFAULT_STATE: NotifierState = { turn: 0, notifyEnabled: true }

export function loadState(): NotifierState {
  try {
    const raw = JSON.parse(readFileSync(getStatePath(), "utf-8"))
    return {
      turn: typeof raw.turn === "number" && Number.isFinite(raw.turn) && raw.turn >= 0 ? raw.turn : DEFAULT_STATE.turn,
      notifyEnabled: typeof raw.notifyEnabled === "boolean" ? raw.notifyEnabled : DEFAULT_STATE.notifyEnabled,
    }
  } catch {
    return { ...DEFAULT_STATE }
  }
}

// Read-merge-write so a turn increment and a toggle from another process do not erase each other.
// The rename is atomic, so a reader never sees a half-written file. Returns false when neither
// write path works, so the caller can tell the user instead of pretending the switch changed.
export function saveState(patch: Partial<NotifierState>): boolean {
  const path = getStatePath()
  const next = { ...loadState(), ...patch }
  const serialized = JSON.stringify(next)
  const temp = `${path}.${process.pid}.tmp`
  try {
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(temp, serialized)
    renameSync(temp, path)
    return true
  } catch {
    try { unlinkSync(temp) } catch {}
    try {
      writeFileSync(path, serialized)
      return true
    } catch {
      return false
    }
  }
}

export function isNotifyEnabled(): boolean {
  return loadState().notifyEnabled
}
