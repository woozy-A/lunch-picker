import { X } from "lucide-react";

(function attachFilterModal(global) {
  const app = (global.LunchApp = global.LunchApp || {});

  function toggleInList(list, value) {
    return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
  }

  function FilterModal({ categories, moodOptions, filters, count, onChange, onClose, onApply, onReset }) {
    const draft = filters;
    const modalRef = app.modal.useModalFocus({ onClose });

    function update(nextPatch) {
      onChange({ ...draft, ...nextPatch });
    }

    return (
      <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
        <section
          ref={modalRef}
          className="modal compact-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="filter-title"
          tabIndex="-1"
          onMouseDown={(event) => event.stopPropagation()}
        >
          <header className="modal-head">
            <div>
              <h2 id="filter-title">입맛 맞추기</h2>
            </div>
            <button className="close-btn" type="button" onClick={onClose} aria-label="닫기">
              <X size={20} aria-hidden="true" />
            </button>
          </header>

          <div className="modal-body">
            <section className="filter-section">
              <h3>오늘은 어떤 점심이 좋아요?</h3>
              <div className="option-grid mood-grid">
                {moodOptions.map((option) => (
                  <button
                    key={option.key}
                    className={`option-btn ${draft.moods.includes(option.key) ? "is-selected" : ""}`}
                    type="button"
                    aria-pressed={draft.moods.includes(option.key)}
                    onClick={() => update({ moods: toggleInList(draft.moods, option.key) })}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </section>

            <section className="filter-section">
              <h3>음식 종류</h3>
              <div className="option-grid">
                {categories.map((category) => (
                  <button
                    key={category}
                    className={`option-btn ${draft.categories.includes(category) ? "is-selected" : ""}`}
                    type="button"
                    aria-pressed={draft.categories.includes(category)}
                    onClick={() => update({ categories: toggleInList(draft.categories, category) })}
                  >
                    {category}
                  </button>
                ))}
              </div>
            </section>

            <section className="filter-section">
              <h3>점심 예산</h3>
              <div className="option-grid budget-grid">
                {["상관없음", "월급 전", "월급날", "법카"].map((budget) => (
                  <button
                    key={budget}
                    className={`option-btn ${draft.budget === budget ? "is-selected" : ""}`}
                    type="button"
                    aria-pressed={draft.budget === budget}
                    onClick={() => update({ budget })}
                  >
                    {budget}
                  </button>
                ))}
              </div>
            </section>

          </div>
          <div className="modal-actions filter-modal-actions">
              <span aria-live="polite" className="filter-count">
                {count ? `조건에 맞는 메뉴 ${count}개` : "조건에 맞는 메뉴 0개. 조건을 줄여보세요."}
              </span>
              <button className="btn" type="button" onClick={onReset}>
                아무거나
              </button>
              <button className="btn btn-primary" type="button" disabled={!count} onClick={onApply}>
                이 입맛으로 뽑기
              </button>
          </div>
        </section>
      </div>
    );
  }

  app.FilterModal = FilterModal;
})(window);
