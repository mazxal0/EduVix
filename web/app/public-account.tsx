'use client';
import {useText} from "./language";
import Link from 'next/link';
import {useEffect,useState} from 'react';
import type {User} from './model';
export function PublicAccount(){
 const tr=useText();
 const [user,setUser]=useState<User>();
 useEffect(()=>{
  const controller=new AbortController();
  fetch('/api/me',{signal:controller.signal}).then(async response=>{if(response.ok){const data:User=await response.json();if(!controller.signal.aborted)setUser(data)}}).catch(()=>{});
  return ()=>controller.abort();
 },[]);
 return <Link className="button" href={user?'/'+user.role:'/login'}>{user?tr("Dashboard"):tr("Sign in")}</Link>;
}

