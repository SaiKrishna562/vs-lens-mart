/* A review's star rating, as in the signed-off mockup (mockups/home.html,
   .stars in pages.css): one gold star per point, read out as "4 out of 5 stars".
   Nothing is drawn without a rating, so no review shows an invented score. */
import { Icon } from "./icons";

export function Stars({ rating }: { rating: number | null }) {
  if (!rating) return null;
  return (
    <div className="stars" role="img" aria-label={`${rating} out of 5 stars`}>
      {Array.from({ length: rating }, (_, i) => <Icon key={i} name="star" />)}
    </div>
  );
}
