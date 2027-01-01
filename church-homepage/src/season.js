/* <head>에 그대로 들어가 화면이 그려지기 전에 계절을 정합니다. SETTING은 src/site.js의 season 값입니다. */
(function () {
  var names = ['spring', 'summer', 'autumn', 'winter'];
  var season = SETTING;
  if (season === 'auto') {
    // 방문자가 어디에 있든 성당이 있는 런던(온타리오)의 달을 기준으로 합니다.
    var month = Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', month: 'numeric' }).format(new Date()));
    season = names[Math.floor(((month + 9) % 12) / 3)];
  }
  // 미리보기: 주소 뒤에 ?season=spring 처럼 붙입니다. none은 평소 디자인입니다.
  var preview = new URLSearchParams(location.search).get('season');
  if (preview === 'none') season = '';
  else if (names.indexOf(preview) >= 0) season = preview;
  if (season) document.documentElement.dataset.season = season;

  /** 바로 앞 요소의 data-photos에서 이번 계절 사진을 골라 넣습니다. */
  window.applySeason = function () {
    var element = document.currentScript.previousElementSibling;
    var photos = JSON.parse(element.dataset.photos);
    var photo = photos[season] || photos[''];
    var phone = matchMedia('(max-width: 600px)').matches;
    var small = function (kind, src) { return src.replace(/.*\//, '/images/phone/' + kind + '/'); };
    if (Array.isArray(photo)) {
      photo.forEach(function (full, index) {
        var src = phone ? small('tall', full) : full;
        var image = new Image();
        image.alt = '';
        if (index === 0) {
          image.className = 'on';
          image.src = src;
        } else image.dataset.src = src;
        element.append(image);
      });
    } else if (element.tagName === 'IMG') {
      element.style.objectPosition = photo.position || '';
      element.src = phone ? small('wide', photo.src) : photo.src;
    } else {
      element.style.backgroundPosition = photo.position || '';
      element.style.setProperty('--photo', 'url("' + photo.src + '")');
      element.style.setProperty('--phone', 'url("' + small('wide', photo.src) + '")');
    }
  };
})();
