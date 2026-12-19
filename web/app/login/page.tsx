import { Login } from '../ui';
import {privateMetadata} from '../seo';
export const metadata={...privateMetadata,title:'Sign in or register — EduVix'};
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string; register?: string }> }) {
 const {next,register}=await searchParams;
 return <Login next={typeof next==='string'&&/^\/(join|share)\/[a-f0-9]{48}$/.test(next)?next:undefined} initialRegistration={register==='1'} />;
}

