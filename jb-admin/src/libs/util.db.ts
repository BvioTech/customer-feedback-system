import { LocalStoragePreset } from 'lowdb/browser'
import util from '@/libs/util'

type Data = {
  sys: object
  database: object
}

const defaultData: Data = { sys: {}, database: {} }
const _db = LocalStoragePreset<Data>('db', defaultData)
_db.read()
_db.write()

export const db = {
  db: _db,
  get: (path: string, defaultValue?: any) => {
    const layers = path.split('.')
    let result: any = _db.data
    for (const layer of layers) {
      if (result[layer] === undefined) {
        return defaultValue
      }
      result = result[layer]
    }
    return result
  },
  set: (path: string, value: any) => {
    const layers = path.split('.')
    let result: any = _db.data
    for (let i = 0; i < layers.length; i += 1) {
      const layer = layers[i]
      if (i == layers.length - 1) {
        result[layer] = JSON.parse(JSON.stringify(value))
      } else {
        if (result[layer] === undefined) {
          result[layer] = {}
        }
        result = result[layer]
      }
    }
    _db.write()
  }
}

export function pathInit({
  dbName = 'database',
  path = '',
  user = true,
  validator = (v: any) => true,
  defaultValue = ''
}) {
  const uuid = util.cookies.get('userId') || 'ghost-uuid'
  const currentPath = `${dbName}.${user ? `user.${uuid}` : 'public'}${path ? `.${path}` : ''}`
  const value = db.get(currentPath)
  if (!(value !== undefined && validator(value))) {
    db.set(currentPath, defaultValue)
  }
  return currentPath
}

export function dbSet({
  dbName = 'database',
  path = '',
  value = '',
  user = false
}: { dbName?: string; path?: string; value?: any; user?: boolean } = {}) {
  db.set(pathInit({ dbName, path, user }), value)
}

export function dbGet({
  dbName = 'database',
  path = '',
  defaultValue,
  user = false
}: { dbName?: string; path?: string; defaultValue?: any; user?: boolean } = {}) {
  return db.get(pathInit({ dbName, path, user, defaultValue }), defaultValue)
}

export function database({
  dbName = 'database',
  path = '',
  user = false,
  validator = () => true,
  defaultValue = ''
}: { dbName?: string; path?: string; user?: boolean; validator?: any; defaultValue?: any } = {}) {
  return db.get(pathInit({ dbName, path, user, validator, defaultValue }), defaultValue)
}
