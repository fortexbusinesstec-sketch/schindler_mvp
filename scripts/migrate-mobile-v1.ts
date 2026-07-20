import db from '../lib/db'
import { runMobileV1Migration } from '../lib/db/mobile-v1-schema'

runMobileV1Migration(db)
  .then(() => {
    console.log('Mobile v1 migration complete')
  })
  .catch(() => {
    console.error('Mobile v1 migration failed')
    process.exitCode = 1
  })
