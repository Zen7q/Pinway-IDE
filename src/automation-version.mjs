import {canonical} from './document-utils.mjs';
export async function version(value){const text=typeof value==='string'?value:canonical(value);const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');}
export async function checkBase(value,base){if(typeof base!=='string'||base!==await version(value))throw Error('Document changed. Read it again and use its current base token.');}
export function relativePath(path){if(typeof path!=='string'||path.length>1000||path.split('/').some(s=>!s||s==='.'||s==='..'||/[\\:\x00-\x1f]/.test(s)))throw Error('Use a project-relative path without .. or symlinks.');return path;}
