import {json} from "../../../lib/auth/session";
import {store} from "../../../lib/auth/store";
export async function GET(){
  try{return json(await store({op:"featuredFeed"}));}
  catch{return json({error:"service"},503);}
}
