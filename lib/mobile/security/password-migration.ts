export function shouldSkipPasswordMigration(value: unknown): boolean {
  return typeof value !== 'string' || value.startsWith('scrypt$')
}
