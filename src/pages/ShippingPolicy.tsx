import { Link } from "react-router-dom";
import { Layout } from "@/components/layout/Layout";
import { FadeIn } from "@/components/anim/Primitives";
import { PolicyPage } from "@/components/legal/PolicyPage";
import { SITE } from "@/lib/site";
import { usePageMeta } from "@/hooks/usePageMeta";

const ShippingPolicy = () => {
  usePageMeta({
    title: "Shipping & Cancellation Policy | Mountain Dweller",
    description:
      "Mountain Dweller delivery areas, dispatch and delivery timelines, delivery charges and how to cancel an order before dispatch.",
    path: "/shipping-and-cancellation-policy",
  });

  return (
    <Layout>
      <PolicyPage
        title="Shipping & Cancellation Policy"
        subtitle="Where we deliver, how long orders take, and how to cancel before dispatch."
        updated="Last updated: 3 December 2026"
      >
        <FadeIn>
          <h2>1. Delivery areas</h2>
          <p>
            We deliver orders across Pakistan through our courier partners. Delivery is made to
            the address you provide at checkout. Please make sure your address, city and phone
            number are complete and correct — incomplete addresses are the most common cause of
            delivery delays.
          </p>

          <h2>2. Dispatch time</h2>
          <p>
            Orders are dispatched within <strong>1–2 business days</strong> after your payment is
            confirmed (online payments are confirmed automatically once the payment gateway
            verifies them; bank transfers are confirmed after we verify your payment proof).
            Orders placed on Sundays or public holidays are processed on the next business day.
          </p>

          <h2>3. Delivery time</h2>
          <p>
            After dispatch, delivery normally takes <strong>3–5 business days</strong> depending
            on your city. Remote or far-flung areas may take longer. The courier may call you
            before delivery, so please keep your phone available. If the recipient is unavailable
            or the address is incorrect, the courier may re-attempt delivery or return the parcel
            to us; re-delivery charges may apply in that case.
          </p>

          <h2>4. Delivery charges</h2>
          <p>
            Any delivery charge for your order is shown in your order total before you pay. If
            your order is returned to us because of an incorrect address or repeated failed
            delivery attempts, we will contact you to arrange re-delivery or a refund of the
            product amount under our{" "}
            <Link to="/refund-policy">Cancellation, Return &amp; Refund Policy</Link>.
          </p>

          <h2>5. Order confirmation and tracking</h2>
          <p>
            Once your order is placed you can see it in your account dashboard. When your parcel
            is dispatched, our team can share the courier tracking details on request — contact
            us on <a href={SITE.telHref}>{SITE.phoneDisplay}</a> or WhatsApp with your order
            number.
          </p>

          <h2>6. Cancelling an order</h2>
          <ul>
            <li>
              You may cancel your order <strong>free of charge any time before it is
              dispatched</strong>. Contact us by email, phone or WhatsApp with your order number
              and we will cancel it and refund the full amount to your original payment method.
            </li>
            <li>
              Once the parcel has been handed to the courier, cancellation is no longer possible.
              You may instead use the return process in our{" "}
              <Link to="/refund-policy">Cancellation, Return &amp; Refund Policy</Link> after
              delivery.
            </li>
            <li>
              We may cancel an order if a product is out of stock, a payment cannot be verified,
              or the delivery address is invalid. In those cases the full amount paid is refunded.
            </li>
          </ul>

          <h2>7. Damaged or wrong items</h2>
          <p>
            If your parcel arrives damaged, leaking or with the wrong items, please contact us
            within 48 hours of delivery with clear photographs of the parcel and products, and we
            will arrange a free replacement or refund as described in our refund policy.
          </p>

          <h2>8. Contact</h2>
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

export default ShippingPolicy;
