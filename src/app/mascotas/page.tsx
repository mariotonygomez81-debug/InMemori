import { StoryUniversePage } from "@/components/marketing/StoryUniversePage";

export const metadata = { title: "Historias de mascotas | InMemori", description: "Un espacio para conservar las fotos, aventuras y recuerdos de las mascotas que forman parte de tu vida." };

export default function PetsPage() {
  return <StoryUniversePage universe="pets" />;
}
