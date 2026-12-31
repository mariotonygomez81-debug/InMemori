"use client";

import { Check, Heart, PawPrint, UsersRound } from "lucide-react";

export type PreviewStoryPurpose = "memorial" | "personal_story" | "pet_profile" | "family_album" | "celebration" | "legacy";
type PreviewCategory = "person" | "pet";

const paths = [
  {
    category: "person" as const,
    purpose: "memorial" as const,
    label: "Personas",
    eyebrow: "VIDAS QUE NOS INSPIRAN",
    description: "Una vida, sus momentos y todo lo que merece ser contado.",
    image: "https://images.unsplash.com/photo-1511895426328-dc8714191300?auto=format&fit=crop&w=1000&q=85",
    alt: "Familia compartiendo un momento cercano al aire libre",
    Icon: Heart
  },
  {
    category: "pet" as const,
    purpose: "pet_profile" as const,
    label: "Mascotas",
    eyebrow: "VÍNCULOS QUE DEJAN HUELLA",
    description: "Ese amor y compañía que siguen formando parte de tu historia.",
    image: "https://images.unsplash.com/photo-1548199973-03cce0bbc87b?auto=format&fit=crop&w=1000&q=85",
    alt: "Dos perros jugando juntos en un parque",
    Icon: PawPrint
  },
  {
    category: "person" as const,
    purpose: "family_album" as const,
    label: "Familias",
    eyebrow: "RECUERDOS ENTRE GENERACIONES",
    description: "Momentos compartidos que conectan a quienes vienen después.",
    image: "https://images.unsplash.com/photo-1478131143081-80f7f84ca84d?auto=format&fit=crop&w=1000&q=85",
    alt: "Familia reunida al aire libre",
    Icon: UsersRound
  }
];

export function PreviewCategorySelector({
  category,
  storyPurpose,
  disabled,
  onSelect
}: {
  category: PreviewCategory;
  storyPurpose: PreviewStoryPurpose;
  disabled: boolean;
  onSelect: (category: PreviewCategory, purpose: PreviewStoryPurpose) => void;
}) {
  return (
    <fieldset className="inmemori-story-paths" disabled={disabled}>
      <legend className="inmemori-story-paths-legend">¿Qué historia querés comenzar?</legend>
      <p className="inmemori-story-paths-intro">Cada vínculo tiene su propio lugar. Elegí por dónde querés empezar; vas a poder darle forma a la historia paso a paso.</p>
      <div className="inmemori-story-path-grid">
        {paths.map(({ category: pathCategory, purpose, label, eyebrow, description, image, alt, Icon }, index) => {
          const selected = category === pathCategory && (pathCategory === "pet" || (purpose === "family_album" ? storyPurpose === "family_album" : storyPurpose !== "family_album"));
          return (
            <button
              key={label}
              type="button"
              aria-pressed={selected}
              onClick={() => onSelect(pathCategory, purpose)}
              className="inmemori-story-path-card"
            >
              <span className="inmemori-story-path-image">
                <img src={image} alt="" aria-hidden="true" />
                <span className="inmemori-story-path-number">0{index + 1}</span>
                <span className="inmemori-story-path-image-label"><Icon size={15} aria-hidden="true" />{label}</span>
                <span className="inmemori-story-path-selected" aria-hidden="true"><Check size={16}/></span>
              </span>
              <span className="inmemori-story-path-copy">
                <span className="inmemori-story-path-eyebrow">{eyebrow}</span>
                <strong>{label}</strong>
                <span className="inmemori-story-path-description">{description}</span>
                <span className="inmemori-story-path-action">Elegir este camino <span aria-hidden="true">→</span></span>
              </span>
            </button>
          );
        })}
      </div>
      <p className="inmemori-story-paths-footnote">Personas y mascotas tienen el mismo protagonismo. Podés crear una historia para celebrar la vida, compartir recuerdos o rendir homenaje.</p>
    </fieldset>
  );
}
