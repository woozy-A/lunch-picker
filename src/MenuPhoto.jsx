import React from "react";
import { ImageOff } from "lucide-react";

function PhotoContent({ menu, info, className = "", compact, eager, onOpen }) {
  const [failed, setFailed] = React.useState(Boolean(info?.isFallback || !info?.url));
  const [loaded, setLoaded] = React.useState(false);
  const credit = window.LunchApp.images.getImageCreditLabel(info);
  const example = menu.exampleName && menu.exampleName !== menu.name ? menu.exampleName : "";
  const Container = compact ? "span" : "figure";
  return (
    <Container className={`${className} menu-photo ${failed ? "is-unavailable" : ""}`}>
      {!failed && !loaded && <span className="photo-placeholder" role="status">사진 불러오는 중</span>}
      {failed ? (
        <span className="photo-placeholder" role="img" aria-label={`${menu.name} 사진 준비 중`}>
          <ImageOff size={compact ? 20 : 28} aria-hidden="true" />
          <span>사진 준비 중</span>
        </span>
      ) : (
        <img src={info.url} alt={compact ? "" : `${example || menu.name} 사진`} loading={eager ? "eager" : "lazy"}
          fetchPriority={eager ? "high" : "auto"}
          onLoad={() => { setLoaded(true); window.LunchApp.images.recordImageUse(menu, info); }}
          onError={() => setFailed(true)} />
      )}
      {onOpen && <button className="photo-open" aria-label={`${menu.name} 자세히 보기`} onClick={onOpen} />}
      {!compact && loaded && !failed && (info.sourceUrl || !onOpen) && (
        <figcaption>{info.sourceUrl ?
          <a href={info.sourceUrl} target="_blank" rel="noreferrer">{credit || "사진 출처"}</a>
          : [example, credit === "밥픽 제작 이미지" ? "AI 예시 이미지" : credit || "밥픽"].filter(Boolean).join(" · ")}</figcaption>
      )}
    </Container>
  );
}

export default function MenuPhoto({ menu, imageSeed = "", ...props }) {
  const info = window.LunchApp.images.getMenuImageInfo(menu, imageSeed);
  return <PhotoContent key={`${menu.id}:${info.url}`} menu={menu} info={info} {...props} />;
}
