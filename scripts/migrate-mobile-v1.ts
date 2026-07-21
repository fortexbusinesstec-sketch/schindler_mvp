import db from '../lib/db'
import { runMobileV1Migration } from '../lib/db/mobile-v1-schema'
import { seedDefaultTaskTemplates } from '../lib/mobile/orders/seed-task-templates'

async function main() {
  await runMobileV1Migration(db)
  const seeded = await seedDefaultTaskTemplates(db)
  console.log('Mobile v1 migration complete')
  console.log(`Default task templates ready: ${seeded.insertedOrPresent}`)
}

main().catch((error) => {
  console.error('Mobile v1 migration failed', error)
  process.exitCode = 1
})
