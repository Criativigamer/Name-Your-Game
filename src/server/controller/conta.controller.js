import { npmVersion } from 'drizzle-orm/version'
import {pushUsers} from '../repository/conta.repository.js'

export async function createUser(req, res){
    try{
        const { userName, email, senha } = req.body
        const novoUsuario =  await pushUsers(userName, email, senha)
        res.status(400).json(novoUsuario)
    }catch(erro){
        res.error(erro)
    }
}