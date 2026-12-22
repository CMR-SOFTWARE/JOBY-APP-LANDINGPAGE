export interface AreaModel {
  id: string;
  name: string;
  icon: string;
  description: string;
  imageUrl?: string;
}

export function areaFromFirestore(data: Record<string, any>, id: string): AreaModel {
  // Buscar imageUrl con tolerancia de formatos/campos heredados desde Firebase/Flutter
  let imageUrl: string | undefined =
    data['imageUrl'] ||
    data['imageURL'] ||
    data['image_url'] ||
    data['url'] ||
    data['photoUrl'] ||
    data['photoURL'] ||
    undefined;

  const rawImage = data['image'];
  if ((!imageUrl || imageUrl === '') && rawImage) {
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
        undefined;
    }
  }

  return {
    id,
    name: data['name'] ?? '',
    icon: data['icon'] ?? '',
    description: data['description'] ?? '',
    imageUrl: imageUrl || undefined,
  };
}

export function areaToFirestore(area: AreaModel): Record<string, any> {
  const data: Record<string, any> = {
    name: area.name,
    icon: area.icon,
    description: area.description,
  };
  if (area.imageUrl) {
    data['imageUrl'] = area.imageUrl;
  }
  return data;
}

export function areaFromRow(row: Record<string, any>, id: string): AreaModel {
  return areaFromFirestore(
    {
      name: row.name,
      icon: row.icon,
      description: row.description,
      imageUrl: row.image_url,
    },
    id
  );
}

export function areaToRow(area: AreaModel): Record<string, unknown> {
  const row: Record<string, unknown> = {
    name: area.name,
    icon: area.icon,
    description: area.description,
  };
  if (area.imageUrl) {
    row.image_url = area.imageUrl;
  }
  return row;
}
