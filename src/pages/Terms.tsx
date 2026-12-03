import { Layout } from "@/components/layout/Layout";
import { FadeIn } from "@/components/anim/Primitives";
import { PolicyPage } from "@/components/legal/PolicyPage";
import { SITE } from "@/lib/site";
import { usePageMeta } from "@/hooks/usePageMeta";

const Terms = () => {
  usePageMeta({
    title: "Terms and Conditions | Mountain Dweller",
    description:
      "The terms that apply when you shop on mountaindweller.shop, operated by MOUNTAINDWELLER (PRIVATE) LIMITED, Kasur, Pakistan.",
    path: "/terms-and-conditions",
  });

  return (
  <Layout>
    <PolicyPage
      title="Terms and Conditions"
      subtitle="The rules that apply when you use the Mountain Dweller website and services."
      updated="Last updated: 3 December 2026"
    >
      <FadeIn>
        <h2>1. Agreement</h2>
        <p>
          These Terms and Conditions govern your use of {SITE.domain}, operated by{" "}
          {SITE.legalName} (SECP Incorporation No. {SITE.secpCuin}, NTN {SITE.ntn}), registered
          address: {SITE.address}. By registering an account, placing an order or making a
          payment you accept these terms.
        </p>

        <h2>2. Eligibility &amp; account</h2>
        <ul>
          <li>You must be at least 18 years old and legally able to enter a contract.</li>
          <li>You must provide accurate registration and shipping details and keep them up to date.</li>
          <li>You are responsible for keeping your password confidential and for all activity on your account.</li>
          <li>One person may hold one account. Duplicate or fake accounts may be suspended.</li>
        </ul>

        <h2>3. Products &amp; pricing</h2>
        <p>
          All prices are shown in Pakistani Rupees (PKR) and include applicable taxes unless stated
          otherwise. We may change prices, packages or product availability at any time. If a product
          is unavailable after your order is placed, we will replace it with your consent or refund
          that portion.
        </p>

        <h2>4. Orders, shipping &amp; cancellation</h2>
        <p>
          Orders are confirmed once payment is received and verified. We dispatch orders within
          1–2 business days of payment confirmation, and delivery across Pakistan normally takes
          3–5 business days after dispatch through our courier partners (remote areas may take
          longer). Any delivery charge is shown in your order total before you pay. You may
          cancel an order free of charge any time before it is dispatched; after dispatch, our
          return process applies. Full details are in our{" "}
          <a href="/shipping-and-cancellation-policy">Shipping &amp; Cancellation Policy</a> and{" "}
          <a href="/refund-policy">Cancellation, Return &amp; Refund Policy</a>. Delays caused by
          courier services, incorrect addresses or unavailability of the recipient are outside
          our control.
        </p>

        <h2>5. Payments</h2>
        <ul>
          <li>Product orders may be paid online by card or wallet through our authorised payment gateway (Safepay), from your Mountain Dweller wallet balance, or by bank transfer to the account shown in your dashboard.</li>
          <li>Online payments are confirmed by the payment gateway; an order is treated as paid only after that confirmation. Card details are entered on the gateway's secure checkout and are never stored by us.</li>
          <li>Bank-transfer deposits require a valid payment proof and are credited after manual verification.</li>
          <li>Refunds for online payments are issued to the original payment method through the gateway; see our refund policy for timelines.</li>
          <li>Submitting false, edited or duplicate payment proof is fraud and will result in permanent account termination.</li>
        </ul>

        <h2>6. Business opportunity, bonuses &amp; withdrawals</h2>
        <ul>
          <li>Participation in our referral and rank programme is voluntary. Earnings depend on genuine product sales and team activity — no income is guaranteed.</li>
          <li>Starter kits are bundles of our products. Unsold, unopened kit products may be returned under the buy-back terms in our refund policy.</li>
          <li>Bonuses are calculated according to the published business plan, which we may update with notice.</li>
          <li>Withdrawals are processed to the bank or wallet account you provide, after verification, and may be held where fraud or chargeback risk is suspected.</li>
          <li>Self-referrals, fake orders, and manipulating the bonus system will result in forfeiture of earnings.</li>
        </ul>

        <h2>7. Acceptable use</h2>
        <p>
          You may not misuse the website, attempt to gain unauthorised access, upload malicious files,
          scrape data, misrepresent the company or its products, or make unauthorised medical,
          financial or income claims on our behalf.
        </p>

        <h2>8. Intellectual property</h2>
        <p>
          The Mountain Dweller name, logo, website content, product imagery and business material are
          our property and may not be copied or used commercially without written permission.
        </p>

        <h2>9. Limitation of liability</h2>
        <p>
          The website and services are provided on an "as is" basis. To the extent permitted by law,
          our total liability for any claim is limited to the amount you paid for the specific product
          or package giving rise to the claim.
        </p>

        <h2>10. Suspension &amp; termination</h2>
        <p>
          We may suspend or terminate accounts that breach these terms, engage in fraud, or harm other
          members. You may close your account at any time by contacting support.
        </p>

        <h2>11. Governing law</h2>
        <p>
          These terms are governed by the laws of the Islamic Republic of Pakistan, and disputes are
          subject to the jurisdiction of the courts of Kasur, Punjab.
        </p>

        <h2>12. Complaints</h2>
        <p>
          If something goes wrong with your order, payment or product, contact us through the
          channels below. We acknowledge complaints within {SITE.complaintsAck} and aim to
          resolve them within {SITE.complaintsResolve}. See our{" "}
          <a href="/complaints">Complaints &amp; Redressal</a> page for the full process.
        </p>

        <h2>13. Contact</h2>
        <p>
          {SITE.legalName} (SECP Incorporation No. {SITE.secpCuin})<br />
          Registered address: {SITE.address}<br />
          Email: <a href={SITE.emailHref}>{SITE.email}</a><br />
          Phone / WhatsApp: <a href={SITE.telHref}>{SITE.phoneDisplay}</a>
        </p>
      </FadeIn>
    </PolicyPage>
  </Layout>
  );
};

export default Terms;
