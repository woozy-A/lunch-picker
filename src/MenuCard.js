import { Info } from "lucide-react";
import MenuPhoto from "./MenuPhoto.jsx";

(function attachMenuCard(global) {
  const app = (global.LunchApp = global.LunchApp || {});

  function MenuCard({ menu, reason, onOpen, onPick }) {
    return (
      <article className="candidate-item">
        <button className="candidate-main" type="button" onClick={() => onPick(menu)} aria-label={`${menu.name} 선택`}>
          <MenuPhoto menu={menu} compact />
          <span className="candidate-copy">
            <span className="candidate-category">{menu.category}</span>
            <strong>{menu.name}</strong>
            <span className="candidate-reason">{reason}</span>
          </span>
        </button>
        <button className="icon-button" type="button" onClick={() => onOpen(menu)}
          title="메뉴 정보" aria-label={`${menu.name} 메뉴 정보`}><Info size={19} /></button>
      </article>
    );
  }

  app.MenuCard = MenuCard;
})(window);
