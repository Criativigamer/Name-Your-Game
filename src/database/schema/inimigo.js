import { varchar, boolean, pgTable, uuid } from 'drizzle-orm/pg-core'
import { run } from './run.js'

export const inimigo = pgTable('inimigo', {
    id: uuid().primaryKey().defaultRandom().notNull(),
    run_id: uuid().references(() => run.id).notNull(),
    codigo: varchar({ length: 50 }).notNull(),      // tipo fixo do catálogo (slime, goblin...)
    nome: varchar({ length: 255 }),                 // null => nome padrão
    img: varchar({ length: 255 }),                  // null => imagem padrão
    personalizado: boolean().notNull().default(false)
})