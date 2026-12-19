import {serverText} from "../server-language";
import { Login } from '../ui';
import {privateMetadata} from '../seo';
export async function generateMetadata(){const tr=await serverText();return {...privateMetadata,title:tr("Sign in or register — EduVix")};}
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string; register?: string }> }) {
 const {next,register}=await searchParams;
 return <Login next={typeof next==='string'&&/^\/(join|share)\/[a-f0-9]{48}$/.test(next)?next:undefined} initialRegistration={register==='1'} />;
}

