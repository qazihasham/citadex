import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { openDatabase, type AppDatabase } from './database'
import { createLineUp, PREDEFINED_ROLES } from './line-up'

let directory: string
let database: AppDatabase
let lineUp: ReturnType<typeof createLineUp>

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'citadex-line-up-'))
  database = openDatabase(join(directory, 'citadex.db'))
  lineUp = createLineUp(database)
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
