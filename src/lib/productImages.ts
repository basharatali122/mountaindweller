import shampooImg from "@/assets/products/shampoo.png";
import sunblockImg from "@/assets/products/sunblock.png";
import facewashImg from "@/assets/products/facewash.png";
import vitaminCSerumImg from "@/assets/products/vitamin-c-serum.png";
import nevolisImg from "@/assets/products/nevolis-cream.png";
import tuttiFruttiFacialImg from "@/assets/products/tutti-frutti-facial.png";
import alpineGlowImg from "@/assets/products/alpine-glow.png";
import hairConditionerImg from "@/assets/products/hair-conditioner.png";
import urgentFacialImg from "@/assets/products/urgent-facial.png";

export interface Product {
  id: string;
  name: string;
  description: string | null;
  price: number | null;
  features: string[] | null;
  image_url: string | null;
  is_active: boolean | null;
}

/** Bundled fallback photos keyed by lower-cased product name. */
const defaultImages: Record<string, string> = {
  "md shampoo": shampooImg,
  "sun block spf50": sunblockImg,
  "face wash": facewashImg,
  "serum vitamin c": vitaminCSerumImg,
  "cream nevolis": nevolisImg,
  "tutti frutti urgent facial": tuttiFruttiFacialImg,
  "pure alpine glow": alpineGlowImg,
  "hair conditioner": hairConditionerImg,
  "urgent facial": urgentFacialImg,
};

/**
 * Resolve a product's display image: uploaded image first, then the
 * bundled photo for known products, then a neutral placeholder.
 * Never falls back to an unrelated product photo.
 */
export function getProductImage(product: Pick<Product, "name" | "image_url">): string {
  if (product.image_url) return product.image_url;
  return defaultImages[product.name.toLowerCase()] ?? "/placeholder.svg";
}
