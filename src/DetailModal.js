import MenuPhoto from "./MenuPhoto.jsx";
import { X } from "lucide-react";

(function attachDetailModal(global) {
  const app = (global.LunchApp = global.LunchApp || {});

  function DetailModal({ menu, reason, hasActiveFilters, onClose, onFeedback, saveBlocked, syncNotice, onNearbySearch, isFindingNearby, nearbyStatus = "" }) {
    if (!menu) {
      return null;
    }

    const modalRef = app.modal.useModalFocus({ onClose });

    return (
      <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
        <section
          ref={modalRef}
          className="modal compact-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="detail-title"
          tabIndex="-1"
          onMouseDown={(event) => event.stopPropagation()}
        >
          <header className="modal-head">
            <div>
              <h2 id="detail-title">{menu.name}</h2>
            </div>
            <button className="close-btn" type="button" onClick={onClose} aria-label="닫기">
              <X size={20} aria-hidden="true" />
            </button>
          </header>

          <div className="modal-body">
            <MenuPhoto menu={menu} className="detail-photo" />

            <section className="decision-note">
              <p>{hasActiveFilters ? reason : menu.description}</p>
            </section>

            <div className="detail-list lean-list">
              <div className="detail-tile">
                <span>계열</span>
                <strong>{menu.category}</strong>
              </div>
              <div className="detail-tile">
                <span>예산</span>
                <strong>{menu.budget_tag || menu.priceLevel}</strong>
              </div>
              <div className="detail-tile">
                <span>느낌</span>
                <strong>{menu.spiceLevel >= 2 ? "매콤" : menu.healthy ? "가벼움" : "무난"}</strong>
              </div>
            </div>

            <section className="filter-section">
              <h3>{menu.exampleName && menu.exampleName !== menu.name ? `${menu.exampleName}의 주요 재료` : "주요 재료"}</h3>
              <ul className="ingredient-list">
                {menu.ingredients.map((ingredient) => (
                  <li className="chip" key={ingredient}>
                    {ingredient}
                  </li>
                ))}
              </ul>
            </section>

            <section className="feedback-box">
              {syncNotice}
              <div className="feedback-actions">
                <button
                  className="btn btn-primary"
                  type="button"
                  disabled={saveBlocked}
                  onClick={() => onFeedback("accepted")}
                >
                  이걸로 결정!
                </button>
                <button
                  className="btn"
                  type="button"
                  onClick={() => onFeedback("rejected")}
                >
                  오늘은 아님
                </button>
                <button className="btn" type="button" onClick={onNearbySearch} disabled={isFindingNearby}>
                  {isFindingNearby ? "위치 확인 중" : "근처에서 찾기"}
                </button>
              </div>
              {nearbyStatus && (
                <p className="nearby-status" role="status">
                  {nearbyStatus}
                </p>
              )}
            </section>
          </div>
        </section>
      </div>
    );
  }

  app.DetailModal = DetailModal;
})(window);
