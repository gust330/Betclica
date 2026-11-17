import {createApplication} from './application.js';
import {waitUntil} from '@vercel/functions';
let runtime;
export function cloudApplication(){return runtime??=createApplication({defer:task=>waitUntil(task)}).catch(error=>{runtime=null;throw error;});}
