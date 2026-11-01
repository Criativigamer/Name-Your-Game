import {db} from "../../database/index.js"
import { conta } from "../../database/schema/conta.js" 

export async function pushUsers(userName, email, senha){
    await db.insert(conta).values({userName: userName, email: email, senha: senha});
}

export async function userInServer(email, senha){
    await db.(conta).values({email: email, senha: senha});
}