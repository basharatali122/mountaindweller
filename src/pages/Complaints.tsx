import { Link } from "react-router-dom";
import { Layout } from "@/components/layout/Layout";
import { FadeIn } from "@/components/anim/Primitives";
import { PolicyPage } from "@/components/legal/PolicyPage";
import { SITE } from "@/lib/site";
import { usePageMeta } from "@/hooks/usePageMeta";

const Complaints = () => {
  usePageMeta({
    title: "Complaints & Redressal | Mountain Dweller",
    description:
      "How to raise a complaint with Mountain Dweller about an order, payment or product, and how long we take to acknowledge and resolve it.",
    path: "/complaints",
  });

  return (
    <Layout>
      <PolicyPage
        title="Complaints & Redressal"
        subtitle="If something goes wrong with your order, payment or product, here is exactly how to reach us and how long resolution takes."
        updated="Last updated: 3 December 2026"
      >
        <FadeIn>
          <h2>1. How to make a complaint</h2>
          <p>You can reach our support team through any of these channels:</p>
          <ul>
            <li>
              Email: <a href={SITE.emailHref}>{SITE.email}</a> (please include your order
              number in the subject line)
            </li>
            <li>
              Phone: <a href={SITE.telHref}>{SITE.phoneDisplay}</a>
            </li>
            <li>
              WhatsApp:{" "}
              <a href={SITE.whatsappHref} target="_blank" rel="noopener noreferrer">
                {SITE.phoneDisplay}
              </a>
            </li>
            <li>
              Contact form: <Link to="/contact">mountaindweller.shop/contact</Link>
            </li>
          </ul>
          <p>
            To help us resolve your complaint quickly, please include your order number, the
            phone number used at checkout, and — for damaged or wrong items — clear photographs
            of the parcel and products.
          </p>

          <h2>2. How long resolution takes</h2>
          <ul>
            <li>
              We acknowledge every complaint within <strong>{SITE.complaintsAck}</strong> of
              receiving it.
            </li>
            <li>
              We aim to resolve complaints within <strong>{SITE.complaintsResolve}</strong>.
              Where a refund is approved, it is issued to your original payment method within
              the timelines in our{" "}
              <Link to="/refund-policy">Cancellation, Return &amp; Refund Policy</Link> (online
              payments are refunded through the payment gateway; bank transfers are refunded to
              your bank account).
            </li>
            <li>
              If your complaint needs more time — for example, while a courier investigation is
              under way — we will tell you the reason and the new expected date instead of
              leaving you waiting without an update.
            </li>
          </ul>

          <h2>3. What we can do</h2>
          <p>
            Depending on the issue, we can re-deliver your parcel, replace a damaged or wrong
            item free of charge, correct an order, or refund the amount you paid. Damaged, wrong
            or missing items caused by our error are always fixed at our cost, including return
            pickup.
          </p>

          <h2>4. If you are not satisfied</h2>
          <p>
            If your complaint is not resolved within the time above, reply to the same email
            thread with "Escalation" in the subject line and it will be reviewed again by a
            senior member of our team. If your complaint is about a card payment and remains
            unresolved after contacting us, you may also contact your card-issuing bank about
            the transaction.
          </p>

          <h2>5. Our details</h2>
          <p>
            {SITE.legalName} (SECP Incorporation No. {SITE.secpCuin}, NTN {SITE.ntn})<br />
            Registered address: {SITE.address}<br />
            Email: <a href={SITE.emailHref}>{SITE.email}</a><br />
            Phone / WhatsApp: <a href={SITE.telHref}>{SITE.phoneDisplay}</a>
          </p>
        </FadeIn>
      </PolicyPage>
    </Layout>
  );
};

export default Complaints;
