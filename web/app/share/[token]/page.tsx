import {privateMetadata} from '../../seo';
export const metadata={...privateMetadata,title:'Shared assignment — EduVix'};
import { LinkLanding } from '../../links';
export default async function Page({params}:{params:Promise<{token:string}>}) {
 return <LinkLanding mode="share" token={(await params).token} />;
}
