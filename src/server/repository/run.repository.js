import {db} from "../../database/index.js"
import { conta } from "../../database/schema/conta.js" 
import { run } from "../../database/schema/run.js" 


export async function contaId(conta, run) {
    await db.select().from(run).crossJoin(conta);
}

export async function waveNumber(run) {
    
}