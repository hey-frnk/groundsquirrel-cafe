import Link from "next/link";

/**
 * The collaboration page used to live at /tour/. The export is static and
 * GitHub Pages has no server-side redirects, so the old address answers with
 * this stub instead: an instant meta refresh, which Google treats as a
 * permanent redirect, plus a canonical pointing at the new page. No noindex:
 * next to a canonical it sends Google a mixed signal that could reach /collabs/.
 * The script carries a link's fragment along (/tour#book lands on
 * /collabs/#book), which the meta refresh alone would drop.
 */
export const metadata = {
  title: "Collabs",
  alternates: { canonical: "/collabs/" },
};

const TARGET = "/collabs/";

export default function TourRedirect() {
  return (
    <div className="mx-auto max-w-xl px-6 py-24 text-center">
      {/* React hoists both into <head>. */}
      <meta httpEquiv="refresh" content={`0; url=${TARGET}`} />
      <script
        dangerouslySetInnerHTML={{
          __html: `location.replace(${JSON.stringify(TARGET)} + location.hash);`,
        }}
      />
      <p>
        This page has moved to{" "}
        <Link href={TARGET} className="underline">
          Collabs
        </Link>
        .
      </p>
    </div>
  );
}
