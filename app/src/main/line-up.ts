import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { AppDatabase } from './database'
import type { DefaultHostInput, DefaultLineUp, HostCount, HostCountOption, HostSlot, LineUp, Role, RoleInput, RoleUsage, Voice } from '../shared/citadex'

const hostCountMeasurements = JSON.parse(readFileSync(join(import.meta.dirname, '../../resources/host-count-vram.json'), 'utf8')) as {
  hostCounts: { hosts: HostCount; peakVramTotalMiB: number }[]
}
const hostCounts: HostCount[] = [2, 3, 4]

export const PREDEFINED_ROLES: Role[] = [
  { id: 'lead', name: 'Lead', instructions: 'Guide the conversation: introduce the topic, explain the main ideas from the Sources in plain language, and bring the discussion back on track when it drifts.', predefined: true, matchesDefaults: true },
  { id: 'curious-co-host', name: 'Curious co-host', instructions: 'Ask the questions a smart listener new to the topic would ask, react naturally, and ask for an example or a simpler explanation when something gets dense.', predefined: true, matchesDefaults: true },
  { id: 'skeptic', name: 'Skeptic', instructions: "Ask how strong the evidence is: sample sizes, methods, limits and what the Sources don't show. Push back politely, and accept a good answer.", predefined: true, matchesDefaults: true },
  { id: 'practitioner', name: 'Practitioner', instructions: 'Connect the ideas to practice: how they could be used, by whom, and what it would take. Keep every suggestion tied to what the Sources actually report.', predefined: true, matchesDefaults: true },
  { id: 'connector', name: 'Connector', instructions: 'Link ideas across Sources and to earlier points in the conversation, and say where findings agree, differ or build on each other.', predefined: true, matchesDefaults: true },
  { id: 'summariser', name: 'Summariser', instructions: 'At turning points and at the end, recap the key points in a few clear sentences so listeners can follow and remember them.', predefined: true, matchesDefaults: true },
]

function matchesDefault(id: string, name: string, instructions: string): boolean {
  const defaults = PREDEFINED_ROLES.find((role) => role.id === id)
  return defaults?.name === name && defaults.instructions === instructions
}

const slotDefaultRoleIds = ['lead', 'curious-co-host', 'skeptic', 'practitioner'] as const

interface VoiceCatalogueEntry {
  id: string
  name: string
  reference: string
  referenceText: string
}

export interface VoiceReference {
  path: string
  text: string
  name: string
}

export function getVoiceReference(voicesDirectory: string, id: string): VoiceReference {
  const catalogue = JSON.parse(readFileSync(join(voicesDirectory, 'catalogue.json'), 'utf8')) as { voices: VoiceCatalogueEntry[] }
  const voice = catalogue.voices.find((entry) => entry.id === id)
  if (!voice) throw new Error('Voice not found')
  return { path: resolve(voicesDirectory, voice.reference), text: voice.referenceText, name: voice.name }
}

export function createLineUp(
  database: AppDatabase,
  voicesDirectory = join(import.meta.dirname, '../../resources/voices'),
  readGpuMemory: () => number | null = () => null,
): LineUp {
  let cachedHostCountOptions: HostCountOption[] | undefined
  function getHostCountOptions(): HostCountOption[] {
    if (cachedHostCountOptions) return cachedHostCountOptions
    let totalMemoryMiB: number | null = null
    try { totalMemoryMiB = readGpuMemory() } catch { /* An unreadable GPU only supports the smallest Host count. */ }
    if (totalMemoryMiB !== null && (!Number.isFinite(totalMemoryMiB) || totalMemoryMiB <= 0)) totalMemoryMiB = null
    const usableMemoryMiB = totalMemoryMiB === null ? null : totalMemoryMiB * 0.875
    const unreadableReason = "Couldn't read this computer's GPU memory, so only 2 Hosts are offered."
    cachedHostCountOptions = hostCounts.map((hosts) => {
      if (hosts === 2 || (usableMemoryMiB !== null && hostCountMeasurements.hostCounts.find((measurement) => measurement.hosts === hosts)!.peakVramTotalMiB <= usableMemoryMiB)) {
        return { hosts, allowed: true }
      }
      if (usableMemoryMiB === null) return { hosts, allowed: false, reason: unreadableReason }
      const requiredMemoryMiB = hostCountMeasurements.hostCounts.find((measurement) => measurement.hosts === hosts)!.peakVramTotalMiB
      return { hosts, allowed: false, reason: `Needs about ${(requiredMemoryMiB / 1024).toFixed(1)} GB of GPU memory; this GPU has ${(usableMemoryMiB / 1024).toFixed(1)} GB usable.` }
    })
    return cachedHostCountOptions
  }
  return {
    hostCountOptions: getHostCountOptions,
    setDefaultHost(slot: HostSlot, input: DefaultHostInput): void {
      if (input.voiceId !== undefined && !this.listVoices().some((voice) => voice.id === input.voiceId)) throw new Error('Voice not found')
      if (input.roleId !== undefined && !database.get('SELECT id FROM roles WHERE id = ? AND deleted_at IS NULL', input.roleId)) throw new Error('Role not found')
      const current = database.get('SELECT voice_id FROM default_line_up WHERE slot = ?', slot)!
      const voiceId = input.voiceId ?? current.voice_id as string
      database.run(`UPDATE default_line_up SET
        voice_id = CASE WHEN slot = ? THEN ? ELSE ? END,
        role_id = CASE WHEN slot = ? THEN COALESCE(?, role_id) ELSE role_id END
        WHERE slot = ? OR voice_id = ?`, slot, voiceId, current.voice_id as string, slot, input.roleId ?? null, slot, voiceId)
    },
    setDefaultHostCount(hostCount: HostCount): void {
      if (!getHostCountOptions().find((option) => option.hosts === hostCount)?.allowed) throw new Error('Host count is not available on this GPU')
      database.run('UPDATE settings SET value = ? WHERE key = ?', String(hostCount), 'defaultLineUp.hostCount')
    },
    listVoices(): Voice[] {
      const catalogue = JSON.parse(readFileSync(join(voicesDirectory, 'catalogue.json'), 'utf8')) as { voices: Voice[] }
      return catalogue.voices.map(({ id, name, description }) => ({ id, name, description, previewUrl: `citadex-media://voices/${id}/preview.wav` }))
    },
    getDefaultLineUp(): DefaultLineUp {
      const hostCount = Number(database.get('SELECT value FROM settings WHERE key = ?', 'defaultLineUp.hostCount')!.value) as DefaultLineUp['hostCount']
      const effectiveHostCount = [...getHostCountOptions()].reverse().find((option) => option.allowed && option.hosts <= hostCount)!.hosts
      return {
        hostCount,
        effectiveHostCount,
        hosts: database.all('SELECT slot, voice_id, role_id FROM default_line_up ORDER BY slot')
          .map((row) => ({ slot: row.slot as 1 | 2 | 3 | 4, voiceId: row.voice_id as string, roleId: row.role_id as string })),
      }
    },
    updateRole(id: string, input: RoleInput): Role {
      if (!input.name.trim()) throw new Error('Enter a Role name')
      const row = database.get('SELECT predefined FROM roles WHERE id = ? AND deleted_at IS NULL', id)
      if (!row) throw new Error('Role not found')
      const role = { id, name: input.name.trim(), instructions: input.instructions, predefined: row.predefined === 1, matchesDefaults: row.predefined === 1 && matchesDefault(id, input.name.trim(), input.instructions) }
      database.run('UPDATE roles SET name = ?, instructions = ? WHERE id = ? AND deleted_at IS NULL', role.name, role.instructions, id)
      return role
    },
    addRole(input: RoleInput): Role {
      if (!input.name.trim()) throw new Error('Enter a Role name')
      const role = { id: globalThis.crypto.randomUUID(), name: input.name.trim(), instructions: input.instructions, predefined: false, matchesDefaults: false }
      database.run('INSERT INTO roles (id, name, instructions, predefined, sort_order) VALUES (?, ?, ?, 0, (SELECT COALESCE(MAX(sort_order), -1) + 1 FROM roles))', role.id, role.name, role.instructions)
      return role
    },
    listRoles(): Role[] {
      return database.all('SELECT id, name, instructions, predefined FROM roles WHERE deleted_at IS NULL ORDER BY sort_order')
        .map((row) => ({ id: row.id as string, name: row.name as string, instructions: row.instructions as string, predefined: row.predefined === 1, matchesDefaults: row.predefined === 1 && matchesDefault(row.id as string, row.name as string, row.instructions as string) }))
    },
    rolesUsage(id: string): RoleUsage[] {
      if (!database.get('SELECT id FROM roles WHERE id = ? AND deleted_at IS NULL', id)) throw new Error('Role not found')
      const roles = this.listRoles()
      const hosts = database.all('SELECT slot FROM default_line_up WHERE role_id = ? ORDER BY slot', id)
      return hosts.map(({ slot }) => {
        const ownDefaultId = slotDefaultRoleIds[Number(slot) - 1]
        const fallbackRole = roles.find((role) => role.id === ownDefaultId && role.id !== id)
          ?? PREDEFINED_ROLES.map(({ id: roleId }) => roles.find((role) => role.id === roleId && roleId !== id)).find(Boolean)
          ?? roles.find((role) => !role.predefined && role.id !== id)
        if (!fallbackRole) throw new Error('Keep at least one Role: Hosts need one.')
        return { slot: slot as HostSlot, fallbackRole: { id: fallbackRole.id, name: fallbackRole.name } }
      })
    },
    deleteRole(id: string): void {
      database.transaction(() => {
        const row = database.get('SELECT predefined FROM roles WHERE id = ? AND deleted_at IS NULL', id)
        if (!row) throw new Error('Role not found')
        const remainingRoles = this.listRoles().filter((role) => role.id !== id)
        if (remainingRoles.length === 0) throw new Error('Keep at least one Role: Hosts need one.')
        const usage = this.rolesUsage(id)
        usage.forEach(({ slot, fallbackRole }) => {
          database.run('UPDATE default_line_up SET role_id = ? WHERE slot = ?', fallbackRole.id, slot)
        })
        if (row.predefined === 1) database.run('UPDATE roles SET deleted_at = ? WHERE id = ?', new Date().toISOString(), id)
        else database.run('DELETE FROM roles WHERE id = ?', id)
      })
    },
    restoreRoleDefault(id: string): Role {
      const existing = database.get('SELECT predefined FROM roles WHERE id = ? AND deleted_at IS NULL', id)
      if (!existing) throw new Error('Role not found')
      if (existing.predefined !== 1) throw new Error('Role is not Predefined')
      const role = PREDEFINED_ROLES.find((item) => item.id === id)
      if (!role) throw new Error('Role not found')
      database.run('UPDATE roles SET name = ?, instructions = ? WHERE id = ? AND predefined = 1 AND deleted_at IS NULL', role.name, role.instructions, id)
      return { ...role, matchesDefaults: true }
    },
    restoreAllDefaults(): void {
      database.transaction(() => {
        PREDEFINED_ROLES.forEach((role, sortOrder) => {
          database.run('UPDATE roles SET name = ?, instructions = ?, sort_order = ?, deleted_at = NULL WHERE id = ? AND predefined = 1', role.name, role.instructions, sortOrder, role.id)
        })
      })
    },
  }
}
