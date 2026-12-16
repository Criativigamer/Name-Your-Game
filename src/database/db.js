import { Pool } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-serverless'
import 'dotenv/config'

const url = process.env.DATABASE_URL

if (!url && process.env.NODE_ENV !== 'test') {
    throw new Error('DATABASE_URL não definida no .env')
}

export const pool = url ? new Pool({ connectionString: url }) : null
export const db = pool ? drizzle({ client: pool }) : null
