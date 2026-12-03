/**
 * Shared site constants. Single source of truth for domain, contact
 * details and links used across public pages and the footer.
 */
export const SITE = {
  name: "Mountain Dweller",
  legalName: "MOUNTAINDWELLER (PRIVATE) LIMITED",
  domain: "mountaindweller.shop",
  url: "https://www.mountaindweller.shop",
  // TODO(owner): confirm email spelling. The published site uses
  // "officialmountaidweller" (missing "n") while the Supabase email
  // functions use "officialmountaindweller". Kept exactly as published
  // until the owner confirms which mailbox is real.
  email: "officialmountaidweller@gmail.com",
  emailHref: "mailto:officialmountaidweller@gmail.com",
  phoneDisplay: "0330-4260609",
  phoneIntl: "+92-330-4260609",
  telHref: "tel:03304260609",
  whatsappHref: "https://wa.me/923304260609",
  address: "House No. 25, Street 11, Noor Shah Wali Road, Kasur, Punjab, Pakistan",
  city: "Kasur, Pakistan",
  secpCuin: "0346050",
  secpVerifyUrl: "https://leap.secp.gov.pk/#/verify-company-info/0346050",
  ntn: "J466026",
  incorporated: "17 July 2026",
  // Complaints handling timeframes (Safepay website checklist).
  complaintsAck: "2 business days",
  complaintsResolve: "7–10 business days",
} as const;
