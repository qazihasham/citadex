import type { AppDatabase } from './database'
import { randomUUID } from 'node:crypto'
import type { LineUp, Role, RoleInput } from '../shared/citadex'

export function createLineUp(database: AppDatabase): LineUp {
  return {
    updateRole(id: string, input: RoleInput): Role {
      if (!input.name.trim()) throw new Error('Enter a Role name')
      const row = database.get('SELECT predefined FROM roles WHERE id = ? AND deleted_at IS NULL', id)
      if (!row) throw new Error('Role not found')
      const role = { id, name: input.name.trim(), instructions: input.instructions, predefined: row.predefined === 1 }
      database.run('UPDATE roles SET name = ?, instructions = ? WHERE id = ? AND deleted_at IS NULL', role.name, role.instructions, id)
      return role
    },
    addRole(input: RoleInput): Role {
      if (!input.name.trim()) throw new Error('Enter a Role name')
      const role = { id: randomUUID(), name: input.name.trim(), instructions: input.instructions, predefined: false }
      database.run('INSERT INTO roles (id, name, instructions, predefined, sort_order) VALUES (?, ?, ?, 0, (SELECT COALESCE(MAX(sort_order), -1) + 1 FROM roles))', role.id, role.name, role.instructions)
      return role
    },
    listRoles(): Role[] {
      return database.all('SELECT id, name, instructions, predefined FROM roles WHERE deleted_at IS NULL ORDER BY sort_order')
        .map((row) => ({ id: row.id as string, name: row.name as string, instructions: row.instructions as string, predefined: row.predefined === 1 }))
    },
  }
}
