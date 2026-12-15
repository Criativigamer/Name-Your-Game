import { varchar, integer, boolean, pgTable, uuid, check, unique } from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import { personagem } from './personagem.js'
import { inimigo } from './inimigo.js'

export const skill = pgTable('skill', {
    id: uuid().primaryKey().defaultRandom().notNull(),
    codigo: varchar({ length: 50 }).notNull(),      // chave no catálogo
    nome: varchar({ length: 255 }),                 // null => nome padrão
    img: varchar({ length: 255 }),                  // null => imagem padrão
    personalizado: boolean().notNull().default(false),
    dmg: integer(),                                 // copiados do catálogo na criação; o cliente nunca grava
    cost: integer(),
    descricao: varchar({ length: 255 }),
    personagem_id: uuid().references(() => personagem.id),
    inimigo_id: uuid().references(() => inimigo.id),
    ordem: integer().notNull().default(0),
}, (t) => [
    check('skill_dono_check', sql`num_nonnulls(${t.personagem_id}, ${t.inimigo_id}) = 1`),
    unique('skill_personagem_codigo_uq').on(t.personagem_id, t.codigo),
    unique('skill_inimigo_codigo_uq').on(t.inimigo_id, t.codigo)
])