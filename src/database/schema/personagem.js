import { varchar, integer, boolean, pgTable, uuid, unique } from 'drizzle-orm/pg-core'
import { run } from './run.js'

export const personagem = pgTable('personagem', {
    id: uuid().primaryKey().defaultRandom().notNull(),
    run_id: uuid().references(() => run.id).notNull(),
    codigo: varchar({ length: 50 }).notNull(),      // chave no catálogo (src/server/catalog)
    nome: varchar({ length: 255 }),                 // null => nome padrão
    img: varchar({ length: 255 }),                  // null => imagem padrão
    personalizado: boolean().notNull().default(false),
    hp: integer().notNull(),
    mp: integer().notNull()
}, (t) => [unique('personagem_run_codigo_uq').on(t.run_id, t.codigo)])