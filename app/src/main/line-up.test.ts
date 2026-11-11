import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { openDatabase, type AppDatabase } from './database'
import { createLineUp, getVoiceReference, PREDEFINED_ROLES } from './line-up'

let directory: string
let database: AppDatabase
let lineUp: ReturnType<typeof createLineUp>

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'citadex-line-up-'))
  writeFileSync(join(directory, 'catalogue.json'), JSON.stringify({ voices: [
    { id: 'siren', name: 'Siren', description: 'Warm and upbeat' },
    { id: 'david', name: 'David', description: 'Friendly and relaxed' },
    { id: 'ryan', name: 'Ryan', description: 'Warm and steady' },
    { id: 'lauren', name: 'Lauren', description: 'Warm and articulate' },
    { id: 'mike', name: 'Mike', description: 'Expressive' },
    { id: 'karina', name: 'Karina', description: 'Clear and warm' },
  ] }))
  database = openDatabase(join(directory, 'citadex.db'))
  lineUp = createLineUp(database, directory, () => 12282)
})

test('first start seeds the Default Line-up with two Hosts and all four slots', () => {
  expect(lineUp.getDefaultLineUp()).toEqual({ hostCount: 2, effectiveHostCount: 2, hosts: [
    { slot: 1, voiceId: 'ryan', roleId: 'lead' },
    { slot: 2, voiceId: 'lauren', roleId: 'curious-co-host' },
    { slot: 3, voiceId: 'siren', roleId: 'skeptic' },
    { slot: 4, voiceId: 'jarnathan', roleId: 'practitioner' },
  ] })
})

test('getVoiceReference returns the local reference clip path and transcript without changing Voice list shape', () => {
  writeFileSync(join(directory, 'catalogue.json'), JSON.stringify({ voices: [
    { id: 'david', name: 'David', description: 'Real and laid back', reference: 'david/reference.wav', preview: 'david/preview.wav', referenceText: 'Reference transcript.' },
  ] }))
  expect(lineUp.listVoices()).toEqual([{ id: 'david', name: 'David', description: 'Real and laid back', previewUrl: 'citadex-media://voices/david/preview.wav' }])
  expect(getVoiceReference(directory, 'david')).toEqual({ path: join(directory, 'david/reference.wav'), text: 'Reference transcript.', name: 'David' })
  expect(() => getVoiceReference(directory, 'missing')).toThrow('Voice not found')
})

test('listVoices returns catalogue order, descriptions and local preview URLs', () => {
  expect(lineUp.listVoices()).toEqual([
    { id: 'siren', name: 'Siren', description: 'Warm and upbeat', previewUrl: 'citadex-media://voices/siren/preview.wav' },
    { id: 'david', name: 'David', description: 'Friendly and relaxed', previewUrl: 'citadex-media://voices/david/preview.wav' },
    { id: 'ryan', name: 'Ryan', description: 'Warm and steady', previewUrl: 'citadex-media://voices/ryan/preview.wav' },
    { id: 'lauren', name: 'Lauren', description: 'Warm and articulate', previewUrl: 'citadex-media://voices/lauren/preview.wav' },
    { id: 'mike', name: 'Mike', description: 'Expressive', previewUrl: 'citadex-media://voices/mike/preview.wav' },
    { id: 'karina', name: 'Karina', description: 'Clear and warm', previewUrl: 'citadex-media://voices/karina/preview.wav' },
  ])
})

test('Host count changes persist across starts without losing hidden slots', () => {
  lineUp.setDefaultHostCount(4)
  expect(lineUp.getDefaultLineUp().hostCount).toBe(4)
  lineUp.setDefaultHostCount(3)
  database.close()
  database = openDatabase(join(directory, 'citadex.db'))
  lineUp = createLineUp(database, directory, () => 12282)
  expect(lineUp.getDefaultLineUp().hostCount).toBe(3)
  lineUp.setDefaultHostCount(2)
  expect(lineUp.getDefaultLineUp().hosts).toHaveLength(4)
})

test('Host count options follow measured VRAM and clamp the effective Default Line-up', () => {
  const smallGpu = createLineUp(database, directory, () => 8192)
  expect(smallGpu.hostCountOptions()).toEqual([
    { hosts: 2, allowed: true },
    { hosts: 3, allowed: false, reason: 'Needs about 10.0 GB of GPU memory; this GPU has 7.0 GB usable.' },
    { hosts: 4, allowed: false, reason: 'Needs about 10.0 GB of GPU memory; this GPU has 7.0 GB usable.' },
  ])
  database.run('UPDATE settings SET value = ? WHERE key = ?', '4', 'defaultLineUp.hostCount')
  expect(smallGpu.getDefaultLineUp().effectiveHostCount).toBe(2)
  expect(smallGpu.getDefaultLineUp().hostCount).toBe(4)
  expect(() => smallGpu.setDefaultHostCount(3)).toThrow('Host count is not available on this GPU')
})

test('Host count options allow measured counts for 12282 MiB and offer only two when GPU memory is unknown', () => {
  expect(createLineUp(database, directory, () => 12282).hostCountOptions().map(({ allowed }) => allowed)).toEqual([true, true, true])
  const unreadableGpu = createLineUp(database, directory, () => null)
  expect(unreadableGpu.hostCountOptions()).toEqual([
    { hosts: 2, allowed: true },
    { hosts: 3, allowed: false, reason: "Couldn't read this computer's GPU memory, so only 2 Hosts are offered." },
    { hosts: 4, allowed: false, reason: "Couldn't read this computer's GPU memory, so only 2 Hosts are offered." },
  ])
})

test('the injected GPU reader is called once for the lifetime of a Line-up module', () => {
  const readGpuMemory = vi.fn(() => 12282)
  const measuredLineUp = createLineUp(database, directory, readGpuMemory)
  measuredLineUp.hostCountOptions()
  measuredLineUp.hostCountOptions()
  measuredLineUp.getDefaultLineUp()
  expect(readGpuMemory).toHaveBeenCalledOnce()
})

test('choosing a hidden or visible Host Voice swaps Voices and keeps Roles in their slots', () => {
  lineUp.setDefaultHost(1, { voiceId: 'ryan' })
  expect(lineUp.getDefaultLineUp()).toEqual({ hostCount: 2, effectiveHostCount: 2, hosts: [
    { slot: 1, voiceId: 'ryan', roleId: 'lead' },
    { slot: 2, voiceId: 'lauren', roleId: 'curious-co-host' },
    { slot: 3, voiceId: 'siren', roleId: 'skeptic' },
    { slot: 4, voiceId: 'jarnathan', roleId: 'practitioner' },
  ] })
  lineUp.setDefaultHost(2, { voiceId: 'ryan' })
  expect(lineUp.getDefaultLineUp().hosts.slice(0, 2)).toEqual([
    { slot: 1, voiceId: 'lauren', roleId: 'lead' },
    { slot: 2, voiceId: 'ryan', roleId: 'curious-co-host' },
  ])
  database.close()
  database = openDatabase(join(directory, 'citadex.db'))
  lineUp = createLineUp(database, directory, () => 12282)
  expect(lineUp.getDefaultLineUp().hosts[2].voiceId).toBe('siren')
})

test('a Voice chosen in Settings is kept after reopening', () => {
  lineUp.setDefaultHost(1, { voiceId: 'karina' })
  database.close()
  database = openDatabase(join(directory, 'citadex.db'))
  lineUp = createLineUp(database, directory, () => 12282)

  expect(lineUp.getDefaultLineUp().hosts[0]).toEqual({ slot: 1, voiceId: 'karina', roleId: 'lead' })
})

test('a Host can use an unassigned Voice and repeat another Host Role, including a user Role', () => {
  const role = lineUp.addRole({ name: 'Historian', instructions: 'Explain the context.' })
  lineUp.setDefaultHost(1, { voiceId: 'mike', roleId: role.id })
  lineUp.setDefaultHost(2, { roleId: role.id })
  lineUp.setDefaultHost(1, { voiceId: 'mike' })
  expect(lineUp.getDefaultLineUp().hosts.slice(0, 2)).toEqual([
    { slot: 1, voiceId: 'mike', roleId: role.id },
    { slot: 2, voiceId: 'lauren', roleId: role.id },
  ])
})

test('unknown Voice and Role ids, including deleted Roles, are rejected without changing the Default Line-up', () => {
  lineUp.deleteRole('connector')
  const before = lineUp.getDefaultLineUp()
  expect(() => lineUp.setDefaultHost(1, { voiceId: 'missing', roleId: 'skeptic' })).toThrow('Voice not found')
  expect(() => lineUp.setDefaultHost(1, { voiceId: 'siren', roleId: 'missing' })).toThrow('Role not found')
  expect(() => lineUp.setDefaultHost(1, { roleId: 'connector' })).toThrow('Role not found')
  expect(lineUp.getDefaultLineUp()).toEqual(before)
})

afterEach(() => {
  database.close()
  rmSync(directory, { recursive: true })
})

test('first start seeds the six Predefined Roles with exact instructions and order', () => {
  expect(lineUp.listRoles()).toEqual([
    { id: 'lead', name: 'Lead', predefined: true, matchesDefaults: true, instructions: 'Guide the conversation: introduce the topic, explain the main ideas from the Sources in plain language, and bring the discussion back on track when it drifts.' },
    { id: 'curious-co-host', name: 'Curious co-host', predefined: true, matchesDefaults: true, instructions: 'Ask the questions a smart listener new to the topic would ask, react naturally, and ask for an example or a simpler explanation when something gets dense.' },
    { id: 'skeptic', name: 'Skeptic', predefined: true, matchesDefaults: true, instructions: "Ask how strong the evidence is: sample sizes, methods, limits and what the Sources don't show. Push back politely, and accept a good answer." },
    { id: 'practitioner', name: 'Practitioner', predefined: true, matchesDefaults: true, instructions: 'Connect the ideas to practice: how they could be used, by whom, and what it would take. Keep every suggestion tied to what the Sources actually report.' },
    { id: 'connector', name: 'Connector', predefined: true, matchesDefaults: true, instructions: 'Link ideas across Sources and to earlier points in the conversation, and say where findings agree, differ or build on each other.' },
    { id: 'summariser', name: 'Summariser', predefined: true, matchesDefaults: true, instructions: 'At turning points and at the end, recap the key points in a few clear sentences so listeners can follow and remember them.' },
  ])
})

test('migration seed matches the Predefined Role defaults', () => {
  expect(database.all('SELECT id, name, instructions FROM roles WHERE predefined = 1 ORDER BY sort_order')).toEqual(
    PREDEFINED_ROLES.map(({ id, name, instructions }) => ({ id, name, instructions })),
  )
})

test('deleting a user Role removes it and deleting a Predefined Role hides it', () => {
  const userRole = lineUp.addRole({ name: 'Historian', instructions: 'Explain the context.' })
  lineUp.deleteRole(userRole.id)
  lineUp.deleteRole('lead')

  expect(lineUp.listRoles().map(({ id }) => id)).not.toContain(userRole.id)
  expect(lineUp.listRoles().map(({ id }) => id)).not.toContain('lead')
})

test('deleting a used user Role switches every Host to its slot default before removing the Role', () => {
  const role = lineUp.addRole({ name: 'Historian', instructions: 'Explain the context.' })
  lineUp.setDefaultHost(1, { roleId: role.id })
  lineUp.setDefaultHost(3, { roleId: role.id })

  expect(lineUp.rolesUsage(role.id)).toEqual([
    { slot: 1, fallbackRole: { id: 'lead', name: 'Lead' } },
    { slot: 3, fallbackRole: { id: 'skeptic', name: 'Skeptic' } },
  ])
  lineUp.deleteRole(role.id)

  expect(lineUp.getDefaultLineUp().hosts.map(({ roleId }) => roleId)).toEqual(['lead', 'curious-co-host', 'skeptic', 'practitioner'])
  expect(lineUp.listRoles().map(({ id }) => id)).not.toContain(role.id)
})

test('deleting a used Predefined Role falls back to the next Predefined Role when it is the slot default', () => {
  lineUp.deleteRole('lead')

  expect(lineUp.getDefaultLineUp().hosts[0].roleId).toBe('curious-co-host')
})

test('a used slot falls back to the first user Role when no Predefined Role remains', () => {
  const role = lineUp.addRole({ name: 'Historian', instructions: 'Explain the context.' })
  lineUp.setDefaultHost(1, { roleId: 'curious-co-host' })
  for (const predefined of PREDEFINED_ROLES) {
    if (predefined.id !== 'curious-co-host') lineUp.deleteRole(predefined.id)
  }

  lineUp.deleteRole('curious-co-host')

  expect(lineUp.getDefaultLineUp().hosts[0].roleId).toBe(role.id)
})

test('deleting the last remaining Role is refused, including when it is unused', () => {
  for (const role of PREDEFINED_ROLES.slice(0, -1)) lineUp.deleteRole(role.id)

  expect(() => lineUp.deleteRole('summariser')).toThrow('Keep at least one Role: Hosts need one.')
  expect(lineUp.listRoles().map(({ id }) => id)).toEqual(['summariser'])
})

test('deleting an unused Role leaves every Host slot unchanged', () => {
  const role = lineUp.addRole({ name: 'Historian', instructions: 'Explain the context.' })
  const before = lineUp.getDefaultLineUp()

  expect(lineUp.rolesUsage(role.id)).toEqual([])
  lineUp.deleteRole(role.id)

  expect(lineUp.getDefaultLineUp()).toEqual(before)
})

test('a failed Host reassignment rolls back all fallbacks and the Role deletion', () => {
  const role = lineUp.addRole({ name: 'Historian', instructions: 'Explain the context.' })
  lineUp.setDefaultHost(1, { roleId: role.id })
  lineUp.setDefaultHost(3, { roleId: role.id })
  const before = lineUp.getDefaultLineUp()
  database.run(`CREATE TRIGGER stop_host_three BEFORE UPDATE ON default_line_up WHEN OLD.slot = 3 BEGIN SELECT RAISE(ABORT, 'injected failure'); END`)

  expect(() => lineUp.deleteRole(role.id)).toThrow('injected failure')
  expect(lineUp.getDefaultLineUp()).toEqual(before)
  expect(lineUp.listRoles().some(({ id }) => id === role.id)).toBe(true)
})

test('restoring a Predefined Role resets its name and instructions', () => {
  lineUp.updateRole('lead', { name: 'Guide', instructions: 'Edited.' })
  expect(lineUp.restoreRoleDefault('lead')).toEqual(PREDEFINED_ROLES[0])
  expect(lineUp.listRoles()[0]).toEqual(PREDEFINED_ROLES[0])
})

test('restoring a user Role default is an error', () => {
  const userRole = lineUp.addRole({ name: 'Historian', instructions: 'Explain the context.' })
  expect(() => lineUp.restoreRoleDefault(userRole.id)).toThrow('Role is not Predefined')
})

test('restoring all defaults restores deleted Predefined Roles and preserves user Roles and order', () => {
  const first = lineUp.addRole({ name: 'Historian', instructions: 'Explain the context.' })
  const second = lineUp.addRole({ name: 'Reviewer', instructions: 'Check the evidence.' })
  lineUp.updateRole('lead', { name: 'Guide', instructions: 'Edited.' })
  lineUp.deleteRole('skeptic')
  lineUp.restoreAllDefaults()

  expect(lineUp.listRoles()).toEqual([...PREDEFINED_ROLES, first, second])
})

test('a failed Restore all defaults restores no Predefined Role changes', () => {
  lineUp.updateRole('lead', { name: 'Guide', instructions: 'Edited.' })
  lineUp.deleteRole('skeptic')
  const before = lineUp.listRoles()
  database.run(`CREATE TRIGGER stop_role_restore BEFORE UPDATE ON roles WHEN OLD.id = 'skeptic' BEGIN SELECT RAISE(ABORT, 'injected failure'); END`)

  expect(() => lineUp.restoreAllDefaults()).toThrow('injected failure')
  expect(lineUp.listRoles()).toEqual(before)
})

test('adding Roles trims names, generates unique ids and preserves addition order after Predefined Roles', () => {
  const first = lineUp.addRole({ name: '  Historian  ', instructions: 'Explain the background.' })
  const second = lineUp.addRole({ name: 'Reviewer', instructions: '' })

  expect(first).toEqual({ id: expect.any(String), name: 'Historian', instructions: 'Explain the background.', predefined: false, matchesDefaults: false })
  expect(second.id).not.toBe(first.id)
  expect(lineUp.listRoles().slice(6)).toEqual([first, second])
})

test('editing a Predefined Role and a user Role preserves their ids and order across a second start', () => {
  const added = lineUp.addRole({ name: 'Reviewer', instructions: '' })
  const instructions = 'Long Role instructions. '.repeat(30)
  const edited = lineUp.updateRole('lead', { name: '  Guide  ', instructions })
  lineUp.updateRole(added.id, { name: 'Historian', instructions: '  Keep this whitespace.\nAnd this line.  ' })
  database.close()
  database = openDatabase(join(directory, 'citadex.db'))
  lineUp = createLineUp(database)

  expect(edited).toEqual({ id: 'lead', name: 'Guide', instructions, predefined: true, matchesDefaults: false })
  expect(lineUp.listRoles()).toHaveLength(7)
  expect(lineUp.listRoles()[0]).toEqual(edited)
  expect(lineUp.listRoles()[6]).toEqual({ ...added, name: 'Historian', instructions: '  Keep this whitespace.\nAnd this line.  ' })
})

test.each(['', ' \t\n '])('rejects the empty Role name %j on add and update without changing Roles', (name) => {
  const before = lineUp.listRoles()
  expect(() => lineUp.addRole({ name, instructions: '' })).toThrow('Enter a Role name')
  expect(() => lineUp.updateRole('lead', { name, instructions: '' })).toThrow('Enter a Role name')
  expect(lineUp.listRoles()).toEqual(before)
})

test('adding saves Role instructions longer than 300 characters unchanged', () => {
  const instructions = 'Explain with examples.\n'.repeat(30)
  const added = lineUp.addRole({ name: 'Explainer', instructions })
  expect(lineUp.listRoles()[6]).toEqual({ ...added, instructions })
})

test('updating a missing Role reports it without adding a Role', () => {
  expect(() => lineUp.updateRole('missing', { name: 'Guide', instructions: '' })).toThrow('Role not found')
  expect(lineUp.listRoles()).toHaveLength(6)
})
