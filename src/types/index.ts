// ─── Product Types ───────────────────────────────────────────────────────────

export type ProductCategory =
  | "apparels"
  | "jewellery"
  | "home-living"
  | "conscious-gifting"
  | "tribal-crafts"
  | "upcycled-waste";

export type ProductOrderType = "buy_now" | "pre_order" | "custom_order";

export type OrderShippingScope = "domestic" | "international";

export type PaymentPolicy =
  | "full_upfront"
  | "advance_balance"
  | "after_confirmation"
  | "quotation_based";

export type CustomOrderStatus =
  | "request_received"
  | "under_review"
  | "quotation_sent"
  | "customer_approved"
  | "payment_pending"
  | "confirmed"
  | "in_production"
  | "quality_check"
  | "shipped"
  | "delivered"
  | "rejected"
  | "cancelled"
  | "on_hold";

export type ProductTag =
  | "handmade"
  | "eco-friendly"
  | "tribal"
  | "limited-edition"
  | "bestseller"
  | "new-arrival";

export interface ProductImage {
  url: string;
  alt: string;
  isPrimary?: boolean;
}

export interface ProductSpecification {
  key: string;
  value: string;
}

export interface ProductVariant {
  id: string;
  size?: string;
  color?: string;
  colorHex?: string;
  imageUrl?: string;
  stock: number;
  price: number;
}

export interface Review {
  id: string;
  userName: string;
  rating: number;
  comment: string;
  date: string;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  subtitle?: string;
  description: string;
  shortDescription: string;
  category: ProductCategory;
  subcategory?: string;
  price: number;
  compareAtPrice?: number;
  discountPrice?: number;
  dimensions?: string;
  specifications?: ProductSpecification[];
  videoUrl?: string;
  videoPosterUrl?: string;
  publicNotes?: string;
  internalNotes?: string;
  seoTitle?: string;
  seoDescription?: string;
  images: ProductImage[];
  variants: ProductVariant[];
  tags: ProductTag[];
  artisan?: Artisan;
  region?: string;
  material?: string;
  careInstructions?: string;
  sku?: string;
  isAvailable: boolean;
  isFeatured: boolean;
  createdAt: string;
  rating?: number;
  reviewsCount?: number;
  reviews?: Review[];
  // Order Type & International Shipping Configuration
  orderType?: ProductOrderType;
  isInternationalShippingAvailable?: boolean;
  preOrderEnabled?: boolean;
  preOrderManufacturingDays?: number;
  preOrderDispatchDays?: number;
  preOrderDescription?: string;
  customOrderEnabled?: boolean;
  customizationInstructions?: string;
  customizationOptions?: string[];
  allowReferenceImage?: boolean;
  customMinQuantity?: number;
  customEstimatedProductionDays?: number;
}

// ─── Collection Types ─────────────────────────────────────────────────────────

export interface Collection {
  id: string;
  slug: string;
  name: string;
  description: string;
  coverImage: ProductImage;
  products?: Product[];
  theme?: string;
}

// ─── Artisan Types ────────────────────────────────────────────────────────────

export interface Artisan {
  id: string;
  name: string;
  bio: string;
  region: string;
  tribe?: string;
  avatar: string;
  craft: string;
}

// ─── Cart Types ───────────────────────────────────────────────────────────────

export interface GiftDetails {
  isGift: boolean;
  packaging: boolean;
  message?: string;
  charge?: number;
}

export interface CartItem {
  id?: string;
  product: Product;
  variant: ProductVariant;
  quantity: number;
  giftDetails?: GiftDetails;
}

export interface Cart {
  items: CartItem[];
  subtotal: number;
  shipping: number;
  giftCharge: number;
  discount: number;
  total: number;
}

// ─── Order Types ──────────────────────────────────────────────────────────────

export type OrderStatus =
  | "new"
  | "pending"
  | "confirmed"
  | "processing"
  | "manufacturing"
  | "quality_check"
  | "ready_for_dispatch"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "failed_inventory";

export interface CustomOrderRequest {
  id: string;
  requestNumber: string;
  customerId?: string | null;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  productId: string;
  productNameSnapshot: string;
  quantity: number;
  customizationDescription: string;
  preferredSize?: string | null;
  preferredColor?: string | null;
  preferredDesign?: string | null;
  preferredMaterial?: string | null;
  otherSpecifications?: string | null;
  referenceImages: string[];
  destinationCountry: string;
  isInternational: boolean;
  status: CustomOrderStatus;
  quotationAmount?: number | null;
  quotationCurrency: string;
  quotationValidUntil?: string | null;
  estimatedProductionDays?: number | null;
  quotationNotes?: string | null;
  customerApprovedAt?: string | null;
  linkedOrderId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Order {
  id: string;
  userId: string;
  items: CartItem[];
  status: OrderStatus;
  shippingAddress: Address;
  total: number;
  createdAt: string;
}

// ─── User & Address Types ─────────────────────────────────────────────────────

export interface Address {
  fullName: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  avatar?: string;
  addresses: Address[];
  wishlist: string[]; // product IDs
}

// ─── Blog Types ───────────────────────────────────────────────────────────────

export interface BlogPost {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  coverImage: ProductImage;
  author: string;
  publishedAt: string;
  tags: string[];
}

// ─── Navigation Types ─────────────────────────────────────────────────────────

export interface NavLink {
  label: string;
  href: string;
  children?: NavLink[];
}
