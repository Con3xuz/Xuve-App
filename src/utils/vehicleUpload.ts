import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import api from '../lib/api';
import { API_ROUTES } from '../lib/api-contract';
import type { User } from '../entities/user';

export interface PickedVehicleImage {
  uri: string;
  mimeType: string;
  fileName: string;
}

export async function pickVehiclePhoto(
  source: 'camera' | 'gallery'
): Promise<PickedVehicleImage | null> {
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      throw new Error('Necesitamos permiso de cámara para tomar la foto de tu vehículo.');
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.78,
    });
    if (result.canceled || !result.assets?.[0]) return null;
    const asset = result.assets[0];
    return {
      uri: asset.uri,
      mimeType: asset.mimeType || 'image/jpeg',
      fileName: asset.fileName || `vehiculo_${Date.now()}.jpg`,
    };
  }

  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    throw new Error('Necesitamos permiso de galería para seleccionar la foto de tu vehículo.');
  }
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [4, 3],
    quality: 0.78,
  });
  if (result.canceled || !result.assets?.[0]) return null;
  const asset = result.assets[0];
  return {
    uri: asset.uri,
    mimeType: asset.mimeType || 'image/jpeg',
    fileName: asset.fileName || `vehiculo_${Date.now()}.jpg`,
  };
}

export async function uploadVehicleImage(image: PickedVehicleImage): Promise<string> {
  const formData = new FormData();
  const ext = image.fileName.includes('.')
    ? image.fileName.split('.').pop()?.toLowerCase() || 'jpg'
    : image.mimeType.includes('png')
      ? 'png'
      : 'jpg';
  const safeName = `vehicle_${Date.now()}.${ext === 'jpeg' ? 'jpg' : ext}`;

  if (Platform.OS === 'web') {
    const blobRes = await fetch(image.uri);
    const blob = await blobRes.blob();
    formData.append('file', blob, safeName);
  } else {
    formData.append('file', {
      uri: image.uri,
      name: safeName,
      type: image.mimeType || 'image/jpeg',
    } as unknown as Blob);
  }

  const response = await api.post(API_ROUTES.upload.image, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  const url = response.data?.url;
  if (!url || typeof url !== 'string') {
    throw new Error('No se recibió la URL de la foto subida.');
  }
  return url;
}

export async function submitDriverVehicleVerification(params: {
  plateNumber: string;
  vehicleType?: string;
  image: PickedVehicleImage;
}): Promise<User> {
  const cleanPlate = params.plateNumber.trim().toUpperCase();
  if (cleanPlate.length < 4) {
    throw new Error('Ingresa una placa válida (mínimo 4 caracteres).');
  }
  const uploadedUrl = await uploadVehicleImage(params.image);
  const res = await api.patch(API_ROUTES.auth.driverProfile, {
    plate_number: cleanPlate,
    vehicle_type: params.vehicleType || undefined,
    vehicle_photo_url: uploadedUrl,
  });
  return res.data?.user as User;
}
