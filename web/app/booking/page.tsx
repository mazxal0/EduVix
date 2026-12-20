import { PublicShell } from "../public-site";
import { privateMetadata } from "../seo";
import { Withdraw } from "./withdraw";
export const metadata = privateMetadata;
export default function Booking() {
  return (
    <PublicShell>
      <section className="tutor-public">
        <Withdraw />
      </section>
    </PublicShell>
  );
}
