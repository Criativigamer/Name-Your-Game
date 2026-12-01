import { eq } from 'drizzle-orm'
import { db } from '../../database/db.js'
import { conta } from '../../database/schema/conta.js'

export async function insertConta(data) {
    const [row] = await db
        .insert(conta)
        .values(data)
        .returning({ id: conta.id, userName: conta.userName, email: conta.email })
    return row
}

export async function findContaByEmail(email) {
    const [row] = await db.select().from(conta).where(eq(conta.email, email)).limit(1)
    return row ?? null
}
