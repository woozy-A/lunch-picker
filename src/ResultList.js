(function attachResultList(global) {
  const app = (global.LunchApp = global.LunchApp || {});
  const { MenuCard } = app;

  function ResultList({ featured, menus, onOpen, onPick, getReason, imageSeed = "" }) {
    if (!menus.length) {
      return null;
    }

    return (
      <section className="results-band" id="results">
        <div className="result-toolbar">
          <div>
            <h2>이런 메뉴는 어때요?</h2>
          </div>
        </div>

        <div className="candidate-list">
          {menus.map((menu) => (
            <div className="candidate-wrap" key={menu.id}>
              <MenuCard menu={menu} reason={getReason(menu)} onOpen={onOpen} onPick={onPick} imageSeed={`${imageSeed}:${menu.id}`} />
            </div>
          ))}
        </div>
      </section>
    );
  }

  app.ResultList = ResultList;
})(window);
