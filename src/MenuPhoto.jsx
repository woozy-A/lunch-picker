import React from "react";
import { ImageOff } from "lucide-react";

function PhotoContent({ menu, info, className = "", compact, eager }) {
  const [failed, setFailed] = React.useState(Boolean(info?.isFallback || !info?.url));
  const credit = window.LunchApp.images.getImageCreditLabel(info);
  const Container = compact ? "span" : "figure";
  return (
    <Container className={`${className} menu-photo ${failed ? "is-unavailable" : ""}`}>
      {failed ? (
        <span className="photo-placeholder" role="img" aria-label={`${menu.name} 사진 준비 중`}>
          <ImageOff size={compact ? 20 : 28} aria-hidden="true" />
          <span>사진 준비 중</span>
        </span>
      ) : (
        <img src={info.url} alt={compact ? "" : `${menu.name} 사진`} loading={eager ? "eager" : "lazy"}
          onLoad={() => window.LunchApp.images.recordImageUse(menu, info)} onError={() => setFailed(true)} />
      )}
      {!compact && !failed && (
        <figcaption>
          <span>{menu.category}</span>
          {credit && info.sourceUrl ? <a href={info.sourceUrl} target="_blank" rel="noreferrer">사진: {credit}</a> : <span>메뉴 사진</span>}
        </figcaption>
      )}
    </Container>
  );
}

export default function MenuPhoto({ menu, imageSeed = "", ...props }) {
  const info = window.LunchApp.images.getMenuImageInfo(menu, imageSeed);
  return <PhotoContent key={`${menu.id}:${info.url}`} menu={menu} info={info} {...props} />;
}
