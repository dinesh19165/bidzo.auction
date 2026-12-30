import { fetchJson } from './apiClient';
import type { ProductResponse } from './homeApi';
import type { ApiResponse } from '../types';

export interface PublicSeller {
  id: number;
  companyName?: string | null;
  businessName?: string | null;
  storeName?: string | null;
  name?: string | null;
  sellerName?: string | null;
  vendorName?: string | null;
  ownerName?: string | null;
  profileImageUrl?: string | null;
  profileImage?: string | null;
  avatarUrl?: string | null;
  avatar?: string | null;
  imageUrl?: string | null;
  logoUrl?: string | null;
  description?: string | null;
  email?: string | null;
  phone?: string | null;
  phoneNumber?: string | null;
  location?: string | null;
  city?: string | null;
  state?: string | null;
  verified: boolean;
  productCount: number;
}

export interface PublicSellerPage {
  content: PublicSeller[];
}

export interface PublicSellerProfile extends PublicSeller {
  products: ProductResponse[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function firstString(...values: unknown[]): string | undefined {
  return values.find((value): value is string => typeof value === 'string' && value.trim().length > 0)?.trim();
}

function normalizePublicSellerProfile(value: unknown): PublicSellerProfile {
  if (!isRecord(value)) throw new Error('The seller profile response is invalid.');
  const user = isRecord(value.user) ? value.user : {};
  const vendor = isRecord(value.vendor) ? value.vendor : {};
  const profile = { ...vendor, ...value };
  const profileUser = isRecord(profile.user) ? profile.user : user;
  const companyName = firstString(
    profile.companyName,
    profile.company_name,
    profile.businessName,
    profile.business_name,
    profile.storeName,
    profile.store_name,
  );
  const name = firstString(
    profile.name,
    profile.sellerName,
    profile.seller_name,
    profile.vendorName,
    profile.vendor_name,
    profile.ownerName,
    profile.owner_name,
    profileUser.name,
    profileUser.fullName,
  );
  const profileImageUrl = firstString(
    profile.profileImageUrl,
    profile.profile_image_url,
    profile.profileImage,
    profile.profile_image,
    profile.avatarUrl,
    profile.avatar_url,
    profile.avatar,
    profile.imageUrl,
    profile.image_url,
    profile.logoUrl,
    profile.logo_url,
    profileUser.profileImageUrl,
    profileUser.profile_image_url,
    profileUser.avatarUrl,
    profileUser.avatar_url,
    profileUser.avatar,
  );
  const products = Array.isArray(profile.products) ? profile.products as ProductResponse[] : [];
  const productCountValue = Number(profile.productCount ?? profile.product_count ?? profile.productsCount ?? products.length);
  const verifiedValue = profile.verified ?? profile.isVerified ?? profile.is_verified;

  return {
    ...profile,
    id: Number(profile.id),
    companyName,
    businessName: firstString(profile.businessName, companyName),
    storeName: firstString(profile.storeName, companyName),
    name,
    sellerName: firstString(profile.sellerName, name),
    vendorName: firstString(profile.vendorName, name),
    ownerName: firstString(profile.ownerName, profileUser.name),
    profileImageUrl,
    profileImage: firstString(profile.profileImage, profileImageUrl),
    avatarUrl: firstString(profile.avatarUrl, profileImageUrl),
    avatar: firstString(profile.avatar, profileImageUrl),
    imageUrl: firstString(profile.imageUrl, profileImageUrl),
    logoUrl: firstString(profile.logoUrl, profileImageUrl),
    location: firstString(profile.location, [profile.city, profile.state].filter((part) => typeof part === 'string' && part.trim()).join(', ')),
    phone: firstString(profile.phone, profile.phoneNumber, profile.phone_number),
    phoneNumber: firstString(profile.phoneNumber, profile.phone_number, profile.phone),
    verified: verifiedValue === true || verifiedValue === 'true',
    productCount: Number.isFinite(productCountValue) ? productCountValue : products.length,
    products,
  };
}

export async function getPublicSellers(page = 0, size = 20): Promise<PublicSeller[]> {
  const response = await fetchJson<ApiResponse<PublicSeller[] | PublicSellerPage>>(
    `/api/public/sellers?page=${encodeURIComponent(String(page))}&size=${encodeURIComponent(String(size))}`,
    { method: 'GET' },
    false,
  );
  if (!response?.data) throw new Error(response?.message || 'Unable to load verified sellers.');
  return Array.isArray(response.data) ? response.data : response.data.content;
}

export async function getPublicSellerById(vendorId: number): Promise<PublicSellerProfile> {
  const response = await fetchJson<ApiResponse<unknown>>(
    `/api/public/sellers/${encodeURIComponent(String(vendorId))}`,
    { method: 'GET' },
    false,
  );
  if (!response?.data) throw new Error(response?.message || 'Unable to load seller profile.');
  return normalizePublicSellerProfile(response.data);
}