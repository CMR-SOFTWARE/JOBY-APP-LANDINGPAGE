export interface AdvertisementModel {
  id: string;
  name: string;
  imageUrl: string;
  isAvailable: boolean;
  isExternalUrl: boolean;
  link?: string;
  phoneNumber?: string;
}

export function advertisementFromFirestore(data: Record<string, any>, id: string): AdvertisementModel {
  let imageUrl: string =
    data['imageUrl'] ||
    data['imageURL'] ||
    data['image_url'] ||
    data['url'] ||
    data['photoUrl'] ||
    data['photoURL'] ||
    '';

  const rawImage = data['image'];
  if (!imageUrl && rawImage) {
    if (typeof rawImage === 'string') {
      imageUrl = rawImage;
    } else if (typeof rawImage === 'object') {
      const imageMap = rawImage as Record<string, any>;
      imageUrl =
        imageMap['imageUrl'] ||
        imageMap['imageURL'] ||
        imageMap['image_url'] ||
        imageMap['url'] ||
        imageMap['photoUrl'] ||
        imageMap['photoURL'] ||
        '';
    }
  }

  return {
    id,
    name: data['name'] ?? '',
    imageUrl: imageUrl || '',
    isAvailable: data['isAvailable'] ?? true,
    isExternalUrl: data['isExternalUrl'] ?? false,
    link: data['link'] ?? undefined,
    phoneNumber: data['phoneNumber'] ?? undefined,
  };
}

export function advertisementFromRow(row: Record<string, any>, id: string): AdvertisementModel {
  return {
    id,
    name: row.name ?? '',
    imageUrl: row.image_url ?? '',
    isAvailable: row.is_available ?? true,
    isExternalUrl: row.is_external_url ?? false,
    link: row.link ?? undefined,
    phoneNumber: row.phone_number ?? undefined,
  };
}

export function advertisementToRow(ad: AdvertisementModel): Record<string, unknown> {
  return {
    name: ad.name,
    image_url: ad.imageUrl,
    is_available: ad.isAvailable,
    is_external_url: ad.isExternalUrl,
    link: ad.link ?? null,
    phone_number: ad.phoneNumber ?? null,
  };
}
