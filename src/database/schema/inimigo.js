import { varchar, integer, boolean, pgTable, uuid, check } from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import { run } from './run.js'

export const inimigo = pgTable('inimigo', {
    id: uuid().primaryKey().defaultRandom().notNull(),
    run_id: uuid().references(() => run.id).notNull(),
    codigo: varchar({ length: 50 }).notNull(),      // tipo do inimigo (catálogo ou personalizado)
    nome: varchar({ length: 255 }),                 // null => nome padrão do catálogo
    img_idle: varchar({ length: 255 }),             // null => imagem padrão do catálogo
    img_act: varchar({ length: 255 }),              // null => fallback para img_idle
    personalizado: boolean().notNull().default(false),
    ordem: integer().notNull().default(0),          // índice da onda (0 = slime, 1 = goblin, 2 = esqueleto)
    hp: integer().notNull().default(50),
    hpMax: integer().notNull().default(50)
}, (table) => [
    check('inimigo_hp_check', sql`${table.hp} >= 0 AND ${table.hp} <= ${table.hpMax}`),
    check('inimigo_max_check', sql`${table.hpMax} > 0`)
])
