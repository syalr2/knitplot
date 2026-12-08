import Link from "next/link";
import { AttributionChoices } from "@/components/attribution-choices";
export default function Privacy() {
  return (
    <main
      style={{
        maxWidth: 720,
        margin: "3rem auto",
        padding: "0 20px",
        lineHeight: 1.6,
      }}
    >
      <h1>Campaign measurement and choices</h1>
      <p>
        {process.env.NEXT_PUBLIC_PRIVATE_ATTRIBUTION_ENABLED === "true"
          ? "KnitPlot uses first-party campaign measurement to understand which shared links help people use the site."
          : "The new first-party campaign measurement described here is currently disabled."}
      </p>
      <p>
        A reviewed campaign link can record its platform, creative and ad
        placement. An opaque cookie keeps the same browser’s visit, first chart
        edit, initiated export and completed new signup together. A visit lasts
        30 minutes; signup started in that period can finish within 24 hours.
        These counts describe tracked browsers, not people across devices.
      </p>
      <p>
        If you create an account, a private record can link that account to the
        campaign. Only the site operator can access account attribution.
        Campaign measurement does not collect chart contents, email addresses,
        raw referrers or ad click IDs, and does not send account identifiers to
        Vercel Analytics or Meta.
      </p>
      <p>
        The visit and linked campaign record are kept for up to 90 days. Turning
        measurement off stops collection for this browser and requests removal
        of its existing visit record. Deleting your account removes its private
        campaign link. Your choice cookie lasts one year. Do Not Track also
        stops this campaign collection.
      </p>
      <p>
        These choices cover this first-party campaign measurement. They do not
        change sign-in, local charts or existing aggregate site analytics.
      </p>
      <AttributionChoices />
      <p>
        <Link href="/">Back to KnitPlot</Link>
      </p>
    </main>
  );
}
