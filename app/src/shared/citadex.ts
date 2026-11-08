export interface Role {
  id: string
  name: string
  instructions: string
  predefined: boolean
  matchesDefaults?: boolean
}

export interface RoleInput {
  name: string
  instructions: string
}

export interface LineUp {
  listRoles(): Role[]
  addRole(input: RoleInput): Role
  updateRole(id: string, input: RoleInput): Role
  deleteRole(id: string): void
  restoreRoleDefault(id: string): Role
  restoreAllDefaults(): void
}

export interface Settings {
  get(key: string): string | null
  set(key: string, value: string): void
}

export interface Citadex {
  roles: {
    list(): Promise<Role[]>
    add(input: RoleInput): Promise<Role>
    update(id: string, input: RoleInput): Promise<Role>
    delete(id: string): Promise<void>
    restoreDefault(id: string): Promise<Role>
    restoreAll(): Promise<void>
  }
  settings: {
    [Method in keyof Settings]: (...args: Parameters<Settings[Method]>) => Promise<ReturnType<Settings[Method]>>
  }
}

export const settingsChannels = {
  get: 'settings:get',
  set: 'settings:set',
} as const

export const rolesChannels = {
  list: 'roles:list',
  add: 'roles:add',
  update: 'roles:update',
  delete: 'roles:delete',
  restoreDefault: 'roles:restore-default',
  restoreAll: 'roles:restore-all',
} as const
