import db from '../lib/db'
import { seedDefaultTaskTemplates } from '../lib/mobile/orders/seed-task-templates'

seedDefaultTaskTemplates(db)
  .then((result) => {
    console.log(JSON.stringify(result, null, 2))
  })
  .catch((error) => {
    console.error('Failed to seed task templates', error)
    process.exitCode = 1
  })
