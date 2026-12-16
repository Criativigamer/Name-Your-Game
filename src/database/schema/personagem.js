import { varchar, integer, boolean, pgTable, uuid, check } from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import { run } from './run.js'

export const personagem = pgTable('personagem', {
    id: uuid().primaryKey().defaultRandom().notNull(),
    run_id: uuid().references(() => run.id).notNull(),
    codigo: varchar({ length: 50 }).notNull().default('guerreiro'),
    nome: varchar({ length: 255 }),
    img_idle: varchar({ length: 255 }),
    img_act: varchar({ length: 255 }),
    img_down: varchar({ length: 255 }),
    personalizado: boolean().notNull().default(false),
    // posição na tela (zigue-zague) — mantém a ordem determinística dos 3 personagens
    ordem: integer().notNull().default(0),
    // hp/mp atuais; hpMax/mpMax são os tetos exibidos na BarraStatus como "atual/máximo"
    hp: integer().notNull().default(100),
    hpMax: integer().notNull().default(100),
    mp: integer().notNull().default(100),
    mpMax: integer().notNull().default(100)
}, (table) => [
    check('personagem_hp_check', sql`${table.hp} >= 0 AND ${table.hp} <= ${table.hpMax}`),
    check('personagem_mp_check', sql`${table.mp} >= 0 AND ${table.mp} <= ${table.mpMax}`),
    check('personagem_max_check', sql`${table.hpMax} > 0 AND ${table.mpMax} >= 0`)
])
