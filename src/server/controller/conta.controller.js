import { npmVersion } from 'drizzle-orm/version'
import {pushUsers} from '../repository/conta.repository.js'
import {checkUser} from '../services/conta.services.js'

export async function createUser(req, res){
    try{
        const { userName, email, senha } = req.body
        const novoUsuario =  await pushUsers(userName, email, senha)
        res.status(401).json(novoUsuario)
    }catch(erro){
        res.error(erro)
    }
}

export async function signIn(req,res){
    try{
        const { email, senha } = req.body
        const autenticate =  await checkUser(email, senha)
        res.status(400)
    }catch(erro){
        res.error(erro)
    }
}