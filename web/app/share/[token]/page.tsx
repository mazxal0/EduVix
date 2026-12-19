import {serverText} from "../../server-language";
import {privateMetadata} from '../../seo';
export async function generateMetadata(){const tr=await serverText();return {...privateMetadata,title:tr("Shared assignment — EduVix")};}
import { LinkLanding } from '../../links';
export default async function Page({params}:{params:Promise<{token:string}>}) {
 return <LinkLanding mode="share" token={(await params).token} />;
}
