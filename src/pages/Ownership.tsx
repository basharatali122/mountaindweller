import { Layout } from "@/components/layout/Layout";
import { FadeIn } from "@/components/anim/Primitives";
import { PolicyPage } from "@/components/legal/PolicyPage";
import { SITE } from "@/lib/site";
import { usePageMeta } from "@/hooks/usePageMeta";

const orgSchema = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "MOUNTAINDWELLER (PRIVATE) LIMITED",
  alternateName: "Mountain Dweller",
  legalName: "MOUNTAINDWELLER (PRIVATE) LIMITED",
  url: SITE.url,
  foundingDate: "2026-07-17",
  taxID: SITE.ntn,
  identifier: {
    "@type": "PropertyValue",
    name: "SECP Corporate Unique Identification No.",
    value: SITE.secpCuin,
  },
  address: {
    "@type": "PostalAddress",
    streetAddress: "House No. 25, Street 11, Noor Shah Wali Road",
    addressLocality: "Kasur",
    addressRegion: "Punjab",
    addressCountry: "PK",
  },
  contactPoint: {
    "@type": "ContactPoint",
    telephone: SITE.phoneIntl,
    email: SITE.email,
    contactType: "customer support",
  },
  sameAs: SITE.secpVerifyUrl,
};

const Ownership = () => {
  usePageMeta({
    title: "Ownership & Company Registration | Mountain Dweller",
    description:
      "Mountain Dweller is owned and operated by MOUNTAINDWELLER (PRIVATE) LIMITED, a SECP-registered company (UIN 0346050) based in Kasur, Punjab, Pakistan.",
    path: "/ownership",
  });

  return (
  <Layout>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(orgSchema) }} />
    <PolicyPage
      title="Ownership & Company Registration"
      subtitle="MOUNTAINDWELLER (PRIVATE) LIMITED — a company registered with the SECP and FBR in Pakistan."
      updated="Last updated: 3 December 2026"
    >
      <FadeIn>
        <h2>Website ownership</h2>
        <p>
          This website, <strong>{SITE.domain}</strong>, together with the Mountain Dweller
          brand, logo and all content published on it, is owned and operated by{" "}
          <strong>MOUNTAINDWELLER (PRIVATE) LIMITED</strong> — a private limited company
          incorporated under the Companies Act, 2017 and registered with the{" "}
          <strong>Securities and Exchange Commission of Pakistan (SECP)</strong>, based in Kasur,
          Punjab, Pakistan. The company is solely responsible for the products sold, the payments
          collected and the customer service provided through this website.
        </p>

        <h2>Registration &amp; legal status</h2>
        <ul>
          <li><strong>Registered company name:</strong> MOUNTAINDWELLER (PRIVATE) LIMITED</li>
          <li><strong>Legal status:</strong> Private limited company, limited by shares</li>
          <li><strong>SECP Corporate Unique Identification No. (Incorporation No.):</strong> {SITE.secpCuin}</li>
          <li><strong>Date of incorporation:</strong> {SITE.incorporated} (SECP, Islamabad)</li>
          <li><strong>FBR National Tax Number (NTN) / Registration No.:</strong> {SITE.ntn}</li>
          <li><strong>FBR date of registration:</strong> 17 July 2026 — Type of person: Company</li>
          <li><strong>Tax office:</strong> CTO Lahore</li>
          <li>
            <strong>Verify our registration:</strong>{" "}
            <a href={SITE.secpVerifyUrl} target="_blank" rel="noopener noreferrer">
              SECP company verification (UIN {SITE.secpCuin})
            </a>
          </li>
        </ul>

        <h2>Business details</h2>
        <ul>
          <li><strong>Trading name:</strong> Mountain Dweller</li>
          <li><strong>Nature of business:</strong> Retail and direct sales of skincare and personal-care products</li>
          <li><strong>Registered address:</strong> {SITE.address}</li>
          <li><strong>Bank account title:</strong> MOUNTAIN DWELLER (UBL United Bank Limited)</li>
        </ul>


        <h2>Contact</h2>
        <ul>
          <li>Email: <a href={SITE.emailHref}>{SITE.email}</a></li>
          <li>
            Phone / WhatsApp: <a href={SITE.telHref}>{SITE.phoneDisplay}</a>
            {" · "}
            <a href={SITE.whatsappHref} target="_blank" rel="noopener noreferrer">Chat on WhatsApp</a>
          </li>
          <li>Support hours: Monday – Saturday, 10:00 – 18:00 (PKT)</li>
          <li>Complaints: we acknowledge within {SITE.complaintsAck} and aim to resolve within {SITE.complaintsResolve} — see our <a href="/complaints">Complaints &amp; Redressal</a> page</li>
        </ul>

        <h2>Payments</h2>
        <p>
          All payments made on this website are collected by MOUNTAINDWELLER (PRIVATE) LIMITED. Card and wallet
          payments are handled by our authorised payment gateway partner, and bank transfers are
          received in the business bank account named above. Charges on your statement will appear in
          the name of Mountain Dweller.
        </p>

        <h2>Content ownership</h2>
        <p>
          All text, graphics, product photographs and business material on this website are the
          property of MOUNTAINDWELLER (PRIVATE) LIMITED unless otherwise credited, and may not be
          reproduced without written permission.
        </p>
      </FadeIn>
    </PolicyPage>
  </Layout>
  );
};

export default Ownership;
