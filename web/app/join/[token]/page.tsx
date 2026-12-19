import {privateMetadata} from '../../seo';
export const metadata={...privateMetadata,title:'Приглашение — Вектор'};
import { LinkLanding } from '../../links';
export default async function Page({params}:{params:Promise<{token:string}>}) {
 return <LinkLanding mode="join" token={(await params).token} />;
}
