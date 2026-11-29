import {db} from "../../database/index.js"
import { eq } from "drizzle-orm";
import { conta } from "../../database/schema/conta.js" 
import { run } from "../../database/schema/run.js" 


export async function contaId(runId) {
  const [row] = await db.select({ contaId: conta.id }).from(run).innerJoin(conta, eq(run.contaId, conta.id)).where(eq(run.id, runId)).limit(1);

  return row ? row.contaId : null;
}

export async function waveNumber(runId) {  
    const [row] = await db.select({ turnoAtual: run.turnoAtual }).from(run).where(eq(run.id, runId)).limit(1);

  return row ? row.turnoAtual : null;
}