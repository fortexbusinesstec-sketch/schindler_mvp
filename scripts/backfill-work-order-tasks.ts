import db from '../lib/db'
import { backfillWorkOrderTasks } from '../lib/mobile/orders/backfill-work-order-tasks'

const ids = process.argv.slice(2).filter((arg) => !arg.startsWith('-'))

backfillWorkOrderTasks({
  client: db,
  ensureTemplates: true,
  workOrderIds: ids.length > 0 ? ids : undefined,
})
  .then((result) => {
    console.log(JSON.stringify(result, null, 2))
  })
  .catch((error) => {
    console.error('Failed to backfill work order tasks', error)
    process.exitCode = 1
  })
