import type { MediaAvailability } from "@wathiqa/shared-types";

export function MediaAvailabilityBadges({
  media,
  labels
}: {
  media: MediaAvailability;
  labels: {
    document: string;
    photo: string;
    video: string;
  };
}) {
  const items = [
    { key: "document", active: media.document, label: labels.document },
    { key: "photo", active: media.photo, label: labels.photo },
    { key: "video", active: media.video, label: labels.video }
  ] as const;

  return (
    <div className="media-badges">
      {items.map((item) => (
        <span className={item.active ? "media-badge active" : "media-badge"} key={item.key}>
          {item.label}
        </span>
      ))}
    </div>
  );
}
