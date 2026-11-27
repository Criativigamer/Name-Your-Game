import {waveEnemys} from '../services/run.services.js'
import {waveNumber} from '../repository/run.repository.js'
import {contaId} from '../repository/run.repository.js'


export async function wave(req, res){
    try{
        const enemys = await waveEnemys(waveNumber, contaId)

        res.status(400)
    }catch(erro){
        res.error(erro)
    }
}