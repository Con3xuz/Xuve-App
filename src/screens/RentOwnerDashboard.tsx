import React from 'react';
import { useRouter } from 'expo-router';
import RoadmapPlaceholder from '../components/RoadmapPlaceholder';

export default function RentOwnerDashboard() {
  const router = useRouter();

  return (
    <RoadmapPlaceholder
      icon="key-outline"
      title="Xuve Rent"
      subtitle="Próximamente"
      description="El panel de alquileres estará disponible en una próxima actualización de Xuve."
      secondaryActionLabel="VOLVER AL INICIO"
      onSecondaryAction={() => router.push('/(main)/home')}
    />
  );
}
