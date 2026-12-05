/**
 * jangkimPlace UI 렌더러 (renderer.js)
 * - 지명 검증 경고, 단계별 로딩 표시, 매거진 여행 블로그 DOM 렌더링,
 *   라이트박스 확대, 복사/인쇄/추가 추천지 및 스크롤 진행률 바를 담당한다.
 */
window.jangkimPlace = window.jangkimPlace || {};

window.jangkimPlace.Renderer = (function () {
  /** HTML XSS 방지 이스케이프 */
  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /** 토스트 메시지 출력 */
  let toastTimer = null;
  function showToast(message) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  /** 지명 검증 실패 경고 배너 표시 */
  function showValidationError(message) {
    const alertBox = document.getElementById('validation-alert');
    const msgEl = document.getElementById('validation-alert-msg');
    const searchCard = document.getElementById('search-card');

    if (msgEl) msgEl.textContent = message;
    if (alertBox) {
      alertBox.classList.remove('hidden');
      // 화면이 아래로 내려가 있어도 안내가 보이게 한다
      alertBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    if (searchCard) {
      searchCard.classList.remove('shake');
      void searchCard.offsetWidth;
      searchCard.classList.add('shake');
    }
  }

  function hideValidationError() {
    const alertBox = document.getElementById('validation-alert');
    if (alertBox) alertBox.classList.add('hidden');
  }

  /** 단계별 로딩 UI 제어 */
  function showLoading(placeQuery, step = 1, message = '') {
    const loadingSec = document.getElementById('loading-section');
    const blogSec = document.getElementById('blog-section');
    const titleEl = document.getElementById('loading-title');
    const msgEl = document.getElementById('loading-message');

    if (blogSec) blogSec.classList.add('hidden');
    if (loadingSec?.classList.contains('hidden')) {
      loadingSec.classList.remove('hidden');
      // 모바일에서는 진행 상태가 화면 아래쪽에 있어 멈춘 것처럼 보이므로 바로 보여 준다
      loadingSec.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    if (titleEl) titleEl.textContent = `'${placeQuery}' 여행 블로그를 준비하고 있습니다`;
    if (msgEl) {
      msgEl.textContent = message || '입력하신 여행지가 실제 지명인지 확인하고 있습니다...';
    }

    const stepNodes = document.querySelectorAll('.progress-step');
    stepNodes.forEach((node) => {
      const idx = Number(node.dataset.step);
      node.classList.remove('active', 'done');
      if (idx < step) node.classList.add('done');
      if (idx === step) node.classList.add('active');
    });
  }

  function hideLoading() {
    const loadingSec = document.getElementById('loading-section');
    if (loadingSec) loadingSec.classList.add('hidden');
  }

  /** 위키백과 본문 발췌에 적용되는 라이선스 */
  const WIKI_TEXT_LICENSE = 'CC BY-SA 4.0';
  const WIKI_TEXT_LICENSE_URL = 'https://creativecommons.org/licenses/by-sa/4.0/deed.ko';

  function externalLink(url, label) {
    return `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`;
  }

  /** 사진 작가 · 라이선스 · 원본 링크 (화면용 HTML) */
  function photoCreditHtml(photo) {
    const license = photo.license || '라이선스는 원본에서 확인';
    return [
      escapeHtml(photo.author || '작가 정보는 원본에서 확인'),
      photo.licenseUrl ? externalLink(photo.licenseUrl, license) : escapeHtml(license),
      photo.sourceUrl ? externalLink(photo.sourceUrl, '원본 보기') : '',
    ]
      .filter(Boolean)
      .join(' · ');
  }

  /** 사진 작가 · 라이선스 · 원본 주소 (복사용 텍스트) */
  function photoCreditText(photo) {
    const license = photo.license || '라이선스는 원본에서 확인';
    return [
      photo.author || '작가 정보는 원본에서 확인',
      photo.licenseUrl ? `${license} (${photo.licenseUrl})` : license,
      photo.sourceUrl,
    ]
      .filter(Boolean)
      .join(' · ');
  }

  /**
   * 위키미디어 썸네일 주소로 작은 화면용 srcset 속성 생성
   * (500/960/1280px는 위키미디어가 제공하는 표준 썸네일 폭)
   */
  function srcsetAttr(url, sizes) {
    const match = /\/(\d+)px-[^/]+$/.exec(url);
    if (!match) return '';
    const fullWidth = Number(match[1]);
    const candidates = [500, 960, 1280]
      .filter((w) => w < fullWidth)
      .map((w) => `${url.replace(/\/\d+px-([^/]+)$/, `/${w}px-$1`)} ${w}w`);
    candidates.push(`${url} ${fullWidth}w`);
    return `srcset="${escapeHtml(candidates.join(', '))}" sizes="${sizes}"`;
  }

  /** 라이트박스 열기/닫기 (열면 닫기 버튼으로, 닫으면 원래 사진으로 포커스 이동) */
  let lightboxOpener = null;

  function isLightboxOpen() {
    const modal = document.getElementById('lightbox');
    return Boolean(modal) && !modal.classList.contains('hidden');
  }

  function openLightbox(url, caption) {
    const modal = document.getElementById('lightbox');
    const img = document.getElementById('lightbox-img');
    const cap = document.getElementById('lightbox-caption');
    if (!modal || !img || !cap) return;
    lightboxOpener = document.activeElement;
    img.src = url;
    img.alt = caption;
    cap.textContent = caption;
    modal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    document.getElementById('lightbox-close')?.focus();
  }

  function closeLightbox() {
    if (!isLightboxOpen()) return;
    document.getElementById('lightbox').classList.add('hidden');
    document.getElementById('lightbox-img')?.removeAttribute('src');
    document.body.style.overflow = '';
    lightboxOpener?.focus?.({ preventScroll: true });
    lightboxOpener = null;
  }

  /** 블로그 본문을 클립보드 복사용 플레인 텍스트로 변환 */
  function buildPlainTextBlog(post) {
    const lines = [
      `${post.title}`,
      `${post.subtitle}`,
      `※ ${post.notice}`,
      `위치: ${post.regionSub} (${post.coordinatesText}) | 생성일: ${post.publishedDate}`,
    ];
    if (post.coverImage) lines.push(`대표 사진: ${photoCreditText(post.coverImage)}`);
    lines.push('', '[여행지 소개]', post.prologueIntro, post.prologueContext);
    if (post.overviewWikiUrl) {
      lines.push(`- 소개 글 출처: 위키백과 ${post.overviewWikiUrl} (${WIKI_TEXT_LICENSE})`);
    }
    lines.push('');

    post.entries.forEach((entry) => {
      lines.push(`========================================`);
      lines.push(`${entry.index}. ${entry.title} (${entry.timeSlot} · ${entry.category})`);
      lines.push(entry.storyOpening);
      lines.push(`- 알고 가면 좋은 정보: ${entry.factHighlight}`);
      if (entry.wikiUrl) lines.push(`- 정보 출처: 위키백과 ${entry.wikiUrl} (${WIKI_TEXT_LICENSE})`);
      lines.push(entry.storyClosing);
      lines.push(`- 여행 팁: ${entry.travelTip}`);
      if (entry.photo) lines.push(`- 사진: ${photoCreditText(entry.photo)}`);
      lines.push('');
    });

    lines.push('[코스 정리]');
    lines.push(post.epilogue);
    lines.push('지도 데이터: © OpenStreetMap contributors (https://www.openstreetmap.org/copyright)');
    lines.push('');
    lines.push(post.tags.join(' '));
    return lines.join('\n');
  }

  /** 현재 렌더링된 포스트 보관 (상단 탭메뉴 복사 기능 연동용) */
  let currentPost = null;

  async function copyCurrentBlogPost() {
    if (!currentPost) return;
    const text = buildPlainTextBlog(currentPost);
    try {
      await navigator.clipboard.writeText(text);
      showToast('여행 블로그 글이 클립보드에 복사되었습니다.');
    } catch (_err) {
      showToast('클립보드 복사를 지원하지 않는 환경입니다.');
    }
  }

  /** 완성된 여행 블로그 포스트를 화면에 렌더링 */
  function renderBlogPost(post, handlers = {}) {
    currentPost = post;
    const { onNewSearchClick, onMoreSpotsClick } = handlers;
    const container = document.getElementById('blog-section');
    const landingHero = document.getElementById('landing-hero');
    const tabNav = document.getElementById('blog-tab-nav');
    if (!container) return;

    if (landingHero) landingHero.classList.add('compact');
    if (tabNav) tabNav.classList.remove('hidden');

    const coverImgHtml = post.coverImage?.url
      ? `<img class="blog-hero-bg" src="${escapeHtml(post.coverImage.url)}" ${srcsetAttr(post.coverImage.url, '100vw')} alt="${escapeHtml(post.placeName)} 대표 풍경" loading="eager" referrerpolicy="no-referrer" />`
      : '';

    const coverCreditHtml = post.coverImage?.url
      ? `<div class="blog-cover-credit">대표 사진: ${photoCreditHtml(post.coverImage)}</div>`
      : '';

    const itineraryHtml = post.entries
      .map(
        (entry) => `
        <li>
          <a class="itinerary-link" href="#${escapeHtml(entry.anchorId)}">
            <span class="itinerary-num">${entry.index}</span>
            <div class="itinerary-info">
              <span class="itinerary-spot-name">${escapeHtml(entry.title)}</span>
              <span class="itinerary-spot-sub">${escapeHtml(entry.category)} · ${escapeHtml(entry.distanceLabel)}</span>
            </div>
            <span class="itinerary-time">${escapeHtml(entry.timeSlot)}</span>
          </a>
        </li>`
      )
      .join('');

    const spotsHtml = post.entries
      .map((entry) => {
        const photo = entry.photo;
        const captionText = `${entry.title} — ${post.placeName} 추천 명소 ${entry.index}`;

        const photoBlock = photo
          ? `
            <button type="button" class="spot-photo-wrap" aria-label="${escapeHtml(entry.title)} 사진 크게 보기" data-lightbox-url="${escapeHtml(photo.url)}" data-lightbox-caption="${escapeHtml(`${captionText} (사진: ${photo.author || '작가 정보는 원본에서 확인'}${photo.license ? `, ${photo.license}` : ''})`)}">
              <img
                class="spot-photo"
                src="${escapeHtml(photo.url)}"
                ${srcsetAttr(photo.url, '(max-width: 840px) 100vw, 840px')}
                alt=""
                loading="lazy"
                referrerpolicy="no-referrer"
                data-fallback-title="${escapeHtml(entry.title)}"
              />
              <span class="spot-photo-zoom-hint">사진 크게 보기</span>
            </button>
          `
          : `<div class="spot-photo-wrap"><div class="spot-photo-fallback">${escapeHtml(entry.title)}</div></div>`;
        const photoCredit = photo ? `<span class="spot-photo-credit">사진: ${photoCreditHtml(photo)}</span>` : '';

        const wikiLinkHtml = entry.wikiUrl
          ? `<div class="spot-links"><a class="spot-wiki-link" href="${escapeHtml(entry.wikiUrl)}" target="_blank" rel="noopener noreferrer">출처: 위키백과에서 자세히 보기 →</a>${externalLink(WIKI_TEXT_LICENSE_URL, WIKI_TEXT_LICENSE)}</div>`
          : '';

        return `
          <article class="spot-article" id="${escapeHtml(entry.anchorId)}">
            <header class="spot-header">
              <div class="spot-badges">
                <span class="spot-badge-primary">${escapeHtml(entry.badge)}</span>
                <span class="spot-badge-category">${escapeHtml(entry.category)}</span>
                <span class="spot-badge-pop">${escapeHtml(entry.popularityLabel)}</span>
              </div>
              <h3 class="spot-title">${entry.index}. ${escapeHtml(entry.title)}</h3>
              <div class="spot-submeta">
                <span>추천 시간 · ${escapeHtml(entry.timeSlot)}</span>
                <span>위치 · ${escapeHtml(entry.distanceLabel)}</span>
                <span>테마 · ${escapeHtml(entry.mood)}</span>
              </div>
            </header>

            <figure class="spot-figure">
              ${photoBlock}
              <figcaption class="spot-figcaption">
                <span>${escapeHtml(captionText)}</span>
                ${photoCredit}
              </figcaption>
            </figure>

            <div class="spot-body">
              <p class="spot-story">${escapeHtml(entry.storyOpening)}</p>

              <div class="spot-fact-box">
                <div class="spot-fact-label">
                  <span>위키백과로 보는 '${escapeHtml(entry.title)}'</span>
                </div>
                <p>${escapeHtml(entry.factHighlight)}</p>
              </div>

              <p class="spot-story">${escapeHtml(entry.storyClosing)}</p>

              <div class="spot-tip-box">
                <strong>여행자 팁</strong>
                <span>${escapeHtml(entry.travelTip)}</span>
              </div>

              ${wikiLinkHtml}
            </div>
          </article>
        `;
      })
      .join('');

    const tagsHtml = post.tags.map((t) => `<span class="blog-tag">${escapeHtml(t)}</span>`).join('');

    const overviewLinkHtml = post.overviewWikiUrl
      ? `<a href="${escapeHtml(post.overviewWikiUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(post.placeName)} 소개 글 출처: 위키백과 →</a> ${externalLink(WIKI_TEXT_LICENSE_URL, WIKI_TEXT_LICENSE)}`
      : '';

    container.innerHTML = `
      <div class="blog-view">
        <section class="blog-hero">
          ${coverImgHtml}
          <div class="blog-hero-overlay"></div>
          <div class="blog-hero-content">
            <div class="blog-location-pill">📍 ${escapeHtml(post.regionSub)}</div>
            <h1 class="blog-title">${escapeHtml(post.title)}</h1>
            <p class="blog-subtitle">${escapeHtml(post.subtitle)}</p>
            <div class="blog-meta-row">
              <span>생성일 ${escapeHtml(post.publishedDate)}</span>
              <span>·</span>
              <span>읽는 시간 약 ${post.readMinutes}분</span>
              <span>·</span>
              <span>추천 명소 ${post.entries.length}곳</span>
              <span>·</span>
              <span>좌표 ${escapeHtml(post.coordinatesText)}</span>
            </div>
            ${coverCreditHtml}
          </div>
        </section>

        <div class="blog-article">
          <p class="auto-notice"><strong>안내</strong> ${escapeHtml(post.notice)}</p>

          <section class="blog-prologue">
            <span class="section-kicker">GUIDE · 여행지 소개</span>
            <h2>${escapeHtml(post.placeName)} 한눈에 알아보기</h2>
            <p>${escapeHtml(post.prologueIntro)}</p>
            <blockquote class="place-fact-quote">
              <div>${escapeHtml(post.prologueContext)}</div>
              ${overviewLinkHtml}
            </blockquote>
          </section>

          <nav class="itinerary-card" aria-label="추천 여행 5곳 목차">
            <div class="itinerary-header">
              <h2>${post.isAdditional ? `${escapeHtml(post.placeName)} 추가 추천지 ${post.round}탄 (${post.entries.length}곳)` : `한눈에 보는 ${escapeHtml(post.placeName)} 인기 코스 TOP ${post.entries.length}`}</h2>
              <span>장소를 클릭하면 해당 안내로 이동합니다</span>
            </div>
            <ol class="itinerary-list">${itineraryHtml}</ol>
          </nav>

          <section class="spot-list" aria-label="추천 명소 상세 안내">
            ${spotsHtml}
          </section>

          <section class="blog-epilogue">
            <span class="section-kicker">SUMMARY · 코스 정리</span>
            <h2>${escapeHtml(post.placeName)} 추천 코스 정리</h2>
            <p>${escapeHtml(post.epilogue)}</p>
            <div class="blog-tags">${tagsHtml}</div>
            <div class="blog-action-bar">
              <button type="button" class="btn btn-outline" id="copy-blog-btn">블로그 글 복사하기</button>
              <button type="button" class="btn btn-outline" id="print-blog-btn">인쇄/저장</button>
              <button type="button" class="btn btn-primary" id="more-spots-btn">추가 추천지</button>
              <button type="button" class="btn btn-outline" id="another-place-btn">다른 여행지 검색하기</button>
            </div>
          </section>
        </div>
      </div>
    `;

    container.classList.remove('hidden');

    // 이미지 로드 실패 시 제목 카드로 교체 (표시되지 않는 사진의 출처도 함께 제거)
    container.querySelectorAll('img.spot-photo').forEach((img) => {
      img.addEventListener('error', () => {
        const fallback = document.createElement('div');
        fallback.className = 'spot-photo-wrap';
        fallback.innerHTML = `<div class="spot-photo-fallback">${escapeHtml(img.dataset.fallbackTitle || post.placeName)}</div>`;
        img.closest('.spot-figure')?.querySelector('.spot-photo-credit')?.remove();
        img.closest('.spot-photo-wrap')?.replaceWith(fallback);
      });
    });

    const heroBg = container.querySelector('img.blog-hero-bg');
    if (heroBg) {
      heroBg.addEventListener('error', () => {
        heroBg.remove();
        container.querySelector('.blog-cover-credit')?.remove();
      });
    }

    // 사진 라이트박스 이벤트 바인딩
    container.querySelectorAll('[data-lightbox-url]').forEach((wrap) => {
      wrap.addEventListener('click', () => {
        openLightbox(wrap.dataset.lightboxUrl, wrap.dataset.lightboxCaption || '');
      });
    });

    // 복사/인쇄/추가 추천지/재검색 버튼 이벤트 바인딩
    const copyBtn = document.getElementById('copy-blog-btn');
    if (copyBtn) {
      copyBtn.addEventListener('click', copyCurrentBlogPost);
    }

    const printBtn = document.getElementById('print-blog-btn');
    if (printBtn) {
      printBtn.addEventListener('click', () => window.print());
    }

    const moreBtn = document.getElementById('more-spots-btn');
    if (moreBtn && typeof onMoreSpotsClick === 'function') {
      moreBtn.addEventListener('click', onMoreSpotsClick);
    }

    const anotherBtn = document.getElementById('another-place-btn');
    if (anotherBtn && typeof onNewSearchClick === 'function') {
      anotherBtn.addEventListener('click', onNewSearchClick);
    }

    // 블로그 상단으로 부드럽게 스크롤
    container.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /** 읽기 진행률 바 업데이트 */
  function updateReadingProgress() {
    const bar = document.getElementById('reading-progress');
    const blogSec = document.getElementById('blog-section');
    if (!bar || !blogSec || blogSec.classList.contains('hidden')) {
      if (bar) bar.style.width = '0%';
      return;
    }
    const scrollTop = window.scrollY;
    const docHeight = document.documentElement.scrollHeight - window.innerHeight;
    const ratio = docHeight > 0 ? Math.min(100, Math.max(0, (scrollTop / docHeight) * 100)) : 0;
    bar.style.width = `${ratio}%`;
  }

  return {
    showValidationError,
    hideValidationError,
    showLoading,
    hideLoading,
    renderBlogPost,
    copyCurrentBlogPost,
    openLightbox,
    closeLightbox,
    isLightboxOpen,
    showToast,
    updateReadingProgress,
  };
})();
