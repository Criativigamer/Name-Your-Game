import { varchar, integer, pgTable, uuid, check } from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import { run } from './run.js'

export const personagem = pgTable('personagem', {
    id: uuid().primaryKey().defaultRandom().notNull(),
    run_id: uuid().references(() => run.id).notNull(),
    nome: varchar({ length: 255 }).notNull(),
    img_idle: varchar({ length: 255 }).notNull(),
    img_act: varchar({ length: 255 }).notNull(),
    img_down: varchar({ length: 255 }).notNull(),
    // posição na tela (zigue-zague) — sem isso a ordem dos 3 personagens varia a cada consulta
    ordem: integer().notNull().default(0),
    // hp/mp atuais; hpMax/mpMax são os tetos que a BarraStatus do front exibe como "atual/máximo"
    hp: integer().notNull().default(100),
    hpMax: integer().notNull().default(100),
    mp: integer().notNull().default(100),
    mpMax: integer().notNull().default(100)
}, (table) => [
    check('personagem_hp_check', sql`${table.hp} >= 0 AND ${table.hp} <= ${table.hpMax}`),
    check('personagem_mp_check', sql`${table.mp} >= 0 AND ${table.mp} <= ${table.mpMax}`),
    check('personagem_max_check', sql`${table.hpMax} > 0 AND ${table.mpMax} >= 0`)
])

//lembra de fazer um .default() para nome: e img: